"""The laptop-side stages: raw estimate (gvhmr.npz) -> motion.npz + props.json -> qa.json."""

from __future__ import annotations

import json
import os
from pathlib import Path

import numpy as np

from . import character, choreo, cycle, figure, filters, ground, ik, metrics, muscles, props, qa, rig, skeleton

FPS = 30.0


def load_estimate(path: Path) -> dict:
	"""Read gvhmr.npz (from remote/extract.py or synth.py) into the standard skeleton."""
	d = np.load(path)
	rest = d['rest_joints'][:22].astype(float)
	local_q, root_pos = skeleton.from_smplx_params(
		d['global_orient'].astype(float), d['body_pose'].astype(float), d['transl'].astype(float), rest
	)
	est = {'local_q': local_q, 'root_pos': root_pos, 'rest_joints': rest, 'fps': float(d['fps'])}
	if 'joints_check' in d.files:
		# SMPL-X's own forward pass, from the GPU host: our FK must reproduce it, or
		# every angle downstream is measured on the wrong skeleton.
		ours, _ = skeleton.fk(local_q, root_pos, rest)
		est['fk_error_cm'] = float(np.abs(ours - d['joints_check'][:, :22]).max() * 100.0)
	return est


def clean(est: dict, spec: dict) -> dict:
	"""Resample, smooth, canonicalize, plant the feet and cut one looping rep."""
	q, pos = filters.resample(est['local_q'], est['root_pos'], est['fps'], FPS)
	rest = est['rest_joints']
	q = filters.smooth_rotations(q, FPS)
	pos = filters.smooth_positions(pos, FPS)

	g = spec.get('ground', {})
	q, pos = ground.canonicalize(q, pos, rest, g)
	joints, _ = skeleton.fk(q, pos, rest)
	if g.get('lock_feet', True) and g.get('mode', 'feet') == 'feet':
		contacts = ground.foot_contacts(joints, FPS)
		pos = ground.lock_feet(pos, joints, contacts, FPS)
		joints, _ = skeleton.fk(q, pos, rest)
		# Root shift removes common drift; per-leg jitter needs IK.
		contacts = ground.foot_contacts(joints, FPS)
		q = ik.pin_feet(q, pos, rest, contacts, FPS)
		joints, _ = skeleton.fk(q, pos, rest)

	cut = cycle.cut(q, pos, joints, FPS, spec['cycle'])
	lq, lpos = cycle.make_loop(q, pos, cut.start, cut.end, FPS)
	# Re-centre the loop itself horizontally (the rep may sit off the clip's median).
	center = lpos[:, [0, 2]].mean(axis=0)
	lpos = lpos - np.array([center[0], 0.0, center[1]])
	ljoints, _ = skeleton.fk(lq, lpos, rest)
	if g.get('mode', 'feet') == 'feet':
		lcontacts = ground.foot_contacts(ljoints, FPS)
		if g.get('lock_feet', True):
			# The seam blend touches every joint, legs included: pin again on the loop.
			lq = ik.pin_feet(lq, lpos, rest, lcontacts, FPS)
			ljoints, _ = skeleton.fk(lq, lpos, rest)
	else:
		lcontacts = np.zeros((len(lq), 2), bool)

	return {
		'local_q': lq, 'root_pos': lpos, 'rest_joints': rest, 'joints': ljoints,
		'contacts': lcontacts, 'fps': FPS,
		'cut': {
			'kind': cut.kind, 'start': cut.start, 'end': cut.end, 'frames': int(len(lq)),
			'reps': [{'start': r.start, 'end': r.end, 'score': round(r.score, 4)} for r in cut.reps],
		},
	}


def save_motion(out_dir: Path, m: dict) -> None:
	np.savez_compressed(
		out_dir / 'motion.npz',
		fps=m['fps'], local_q=m['local_q'], root_pos=m['root_pos'], rest_joints=m['rest_joints'],
		joints=m['joints'], contacts=m['contacts'],
		names=np.array(skeleton.NAMES), parents=np.array(skeleton.PARENTS),
	)
	(out_dir / 'cut.json').write_text(json.dumps(m['cut'], indent='\t') + '\n')


def load_motion(out_dir: Path) -> dict:
	d = np.load(out_dir / 'motion.npz')
	return {k: d[k] for k in d.files} | {'fps': float(d['fps'])}


def run_clean(out_dir: Path, spec: dict) -> dict:
	est = load_estimate(out_dir / 'gvhmr.npz')
	m = clean(est, spec)
	if 'fk_error_cm' in est:
		m['cut']['fk_error_cm'] = round(est['fk_error_cm'], 3)
	save_motion(out_dir, m)
	placed = props.place_all(spec, m['joints'])
	(out_dir / 'props.json').write_text(json.dumps(placed) + '\n')
	return m


def run_author(out_dir: Path, slug: str, spec: dict) -> dict:
	"""A hand-authored loop (lib/choreo.py) in the same files as a cleaned clip."""
	a = choreo.build(slug)
	q, pos, rest = a['local_q'], a['root_pos'], figure.REST
	joints, _ = skeleton.fk(q, pos, rest)
	fps = choreo.EXERCISES[slug].fps
	standing = spec.get('ground', {}).get('mode', 'feet') == 'feet'
	m = {
		'local_q': q, 'root_pos': pos, 'rest_joints': rest, 'joints': joints, 'fps': fps,
		'contacts': ground.foot_contacts(joints, fps) if standing else np.zeros((len(q), 2), bool),
		'cut': {'kind': 'authored', 'start': 0, 'end': len(q), 'frames': len(q), 'reps': [None] * a['reps'],
			'miss_cm': a['miss_cm'], 'seams': a['seams'], 'references': a['references'],
			'derived': choreo.EXERCISES[slug].derived, 'reviewed': choreo.EXERCISES[slug].reviewed},
	}
	# This body is thicker than the one a spec assumes.
	spec = {**spec, 'props': [{'pad_gap_m': figure.PAD_GAP[p['type']], **p} if p['type'] in figure.PAD_GAP else p
		for p in spec.get('props', [])]}
	# `status` compares dates: a motion that only differs by rounding keeps its own.
	file = out_dir / 'motion.npz'
	before = (load_motion(out_dir), file.stat()) if file.exists() and (out_dir / 'cut.json').exists() else None
	save_motion(out_dir, m)
	if before and all(before[0][k].shape == m[k].shape and np.allclose(before[0][k], m[k], atol=1e-5) for k in ('local_q', 'root_pos')):
		os.utime(file, (before[1].st_atime, before[1].st_mtime))
	np.savez_compressed(out_dir / 'character.npz', **character.pose(q, pos, choreo.EXERCISES[slug].grip if a['closed'] is None else a['closed'], choreo.EXERCISES[slug].thumb, choreo.EXERCISES[slug].fingers))
	(out_dir / 'muscles.json').write_text(json.dumps({**muscles.worked(slug), 'side': choreo.EXERCISES[slug].side, 'glutes': choreo.EXERCISES[slug].glutes, 'delts': choreo.EXERCISES[slug].delts} | ({'soft_hips': soft} if (soft := choreo.EXERCISES[slug].soft_hips) else {})) + '\n')
	placed = props.place_all(spec, joints, rig.BACK_OFFSET, a['palms'], a['thumbs'], rig.BACK_LIFT)
	for p in placed:
		if p['type'] == 'water':
			from . import water

			p['file'] = str(out_dir / 'water.npz')
			water.keep(p, next((q for q in placed if q['type'] == 'scull'), None), out_dir / 'water.npz')
	(out_dir / 'props.json').write_text(json.dumps(placed) + '\n')
	return m


def run_qa(out_dir: Path, spec: dict) -> dict:
	m = load_motion(out_dir)
	placed = json.loads((out_dir / 'props.json').read_text())
	cut = json.loads((out_dir / 'cut.json').read_text())
	extra = {'rep_count': float(len(cut['reps']))}
	if 'fk_error_cm' in cut:
		extra['fk_error_cm'] = cut['fk_error_cm']
	if 'miss_cm' in cut:
		extra['reach_miss_cm'] = max(cut['miss_cm'].values())
	if 'seams' in cut:  # authored loops; what is cut out of a recording keeps some of its noise
		extra['seam_jump_mm'] = metrics.seam_jump_mm(m['joints'], cut['seams'])
	report = qa.evaluate(spec, m['local_q'], m['root_pos'], m['rest_joints'], m['fps'], m['contacts'], placed, extra)
	report['cut'] = cut
	(out_dir / 'qa.json').write_text(json.dumps(report, indent='\t') + '\n')
	return report
