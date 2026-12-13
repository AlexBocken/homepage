import json

import numpy as np
import pytest

from lib import pipeline, spec, synth


@pytest.mark.parametrize('seed', [0, 1, 2])
def test_synthetic_squat_passes_qa(tmp_path, seed):
	synth.write(tmp_path / 'gvhmr.npz', seed=seed)
	s = spec.load('squat-barbell')
	m = pipeline.run_clean(tmp_path, s)
	assert len(m['cut']['reps']) == 3
	r = pipeline.run_qa(tmp_path, s)
	failed = [c for c in r['checks'] if c['status'] != 'pass']
	assert r['verdict'] == 'pass', failed
	assert json.loads((tmp_path / 'qa.json').read_text())['verdict'] == 'pass'


def test_fk_check_catches_a_wrong_skeleton(tmp_path):
	d = synth.squat()
	d['joints_check'] = np.zeros((len(d['transl']), 22, 3))
	np.savez(tmp_path / 'gvhmr.npz', **d)
	est = pipeline.load_estimate(tmp_path / 'gvhmr.npz')
	assert est['fk_error_cm'] > 50


@pytest.mark.parametrize('slug', spec.all_slugs())
def test_specs_validate(slug):
	spec.load(slug)


@pytest.mark.parametrize('slug', spec.all_slugs())
def test_every_specs_props_place(slug, tmp_path):
	from lib import props, skeleton

	s = spec.load(slug)
	d = synth.squat()
	q, root = skeleton.from_smplx_params(d['global_orient'], d['body_pose'], d['transl'], d['rest_joints'])
	j, _ = skeleton.fk(q, root, d['rest_joints'])
	placed = props.place_all(s, j)
	assert len(placed) == len(s.get('props', []))
	for c in s.get('contacts', []):
		assert np.isfinite(props.contact_distance_cm(c, placed, j)).all()
