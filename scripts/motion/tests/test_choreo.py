import numpy as np
import pytest

from lib import choreo, figure, metrics, quat, rig, skeleton, spec


@pytest.mark.parametrize('slug', sorted(choreo.EXERCISES))
def test_authored_loop_is_solvable_and_smooth(slug):
	spec.load(slug)
	a = choreo.build(slug)
	assert max(a['miss_cm'].values()) < 0.5
	q = np.concatenate([a['local_q'], a['local_q'][:2]])
	pos = np.concatenate([a['root_pos'], a['root_pos'][:2]])
	assert np.isfinite(q).all()
	# No pops, the loop seam included.
	assert quat.angle_between(q[1:], q[:-1]).max() < 14
	joints, _ = skeleton.fk(q, pos, figure.REST)
	assert (np.linalg.norm(np.diff(joints, 2, axis=0), axis=-1) * choreo.FPS**2).max() < 25


@pytest.mark.parametrize('slug', sorted(set(choreo.EXERCISES) - {'lunge-dumbbell', 'reverse-lunge', 'cable-crossover', 'bulgarian-split-squat-dumbbell', 'dumbbell-row', 'russian-twist', 'calf-raise-standing', 'neck-circle-stretch', 'side-lunge-stretch', 'shoulder-stretch-behind-back', 'thoracic-bridge', 'hyperextension'}
	- {s for s, e in choreo.EXERCISES.items() if e.side}))
def test_bilateral_exercises_are_symmetric(slug):
	a = choreo.build(slug)
	joints, _ = skeleton.fk(a['local_q'], a['root_pos'], figure.REST)
	assert metrics.lr_asymmetry(joints).max() < 0.01


def test_mirror_is_its_own_inverse_and_mirrors_joints():
	a = choreo.build('lunge-dumbbell')
	q, pos = rig.mirror(a['local_q'], a['root_pos'])
	j0, _ = skeleton.fk(a['local_q'], a['root_pos'], figure.REST)
	j1, _ = skeleton.fk(q, pos, figure.REST)
	lw, rw = skeleton.J['left_wrist'], skeleton.J['right_wrist']
	np.testing.assert_allclose(j1[:, lw], j0[:, rw] * [-1, 1, 1], atol=1e-9)
	np.testing.assert_allclose(rig.mirror(q, pos)[0], a['local_q'], atol=1e-12)


def test_fixed_bar_stays_fixed():
	a = choreo.build('pull-up')
	assert np.ptp(a['palms'], axis=1).max() < 1e-3


def test_lunge_keeps_moving_between_reps_and_has_no_seam():
	a = choreo.build('lunge-dumbbell')
	joints, _ = skeleton.fk(a['local_q'], a['root_pos'], figure.REST)
	speed = np.linalg.norm(np.roll(joints, -1, axis=0) - joints, axis=-1) * choreo.FPS
	between = np.r_[-6:7]
	assert speed[between, skeleton.J['pelvis']].min() > 0.05
	assert speed[[-1, len(joints) // 2 - 1]].max() < 0.5
