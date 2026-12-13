"""The laptop-side stages: raw estimate (gvhmr.npz) -> motion.npz + props.json -> qa.json."""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np

from . import cycle, filters, ground, ik, props, qa, skeleton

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


def run_qa(out_dir: Path, spec: dict) -> dict:
	m = load_motion(out_dir)
	placed = json.loads((out_dir / 'props.json').read_text())
	cut = json.loads((out_dir / 'cut.json').read_text())
	extra = {'rep_count': float(len(cut['reps']))}
	if 'fk_error_cm' in cut:
		extra['fk_error_cm'] = cut['fk_error_cm']
	report = qa.evaluate(spec, m['local_q'], m['root_pos'], m['rest_joints'], m['fps'], m['contacts'], placed, extra)
	report['cut'] = cut
	(out_dir / 'qa.json').write_text(json.dumps(report, indent='\t') + '\n')
	return report
