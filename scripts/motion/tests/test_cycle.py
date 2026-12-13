import numpy as np

from lib import cycle, quat, skeleton


def rep_signal(fps=30, reps=3, rep_s=2.5, pause_s=0.5, hold_s=1.0, depth=100.0, seed=0):
	parts = [np.zeros(int(hold_s * fps))]
	for k in range(reps):
		x = np.linspace(0, 1, int(rep_s * fps), endpoint=False)
		parts.append(depth * (1 - np.cos(2 * np.pi * x)) / 2)
		if k < reps - 1:
			parts.append(np.zeros(int(pause_s * fps)))
	parts.append(np.zeros(int(hold_s * fps)))
	s = np.concatenate(parts)
	return s + np.random.default_rng(seed).normal(0, 1.0, len(s))


def test_detects_every_rep_including_first_and_last():
	reps = cycle.detect_reps(rep_signal(), 30)
	assert len(reps) == 3
	for r in reps:
		assert 2.0 * 30 <= r.end - r.start <= 3.5 * 30


def test_detects_reps_starting_at_max():
	reps = cycle.detect_reps(100 - rep_signal(), 30, start='max')
	assert len(reps) == 3


def test_no_reps_in_a_still_clip():
	assert cycle.detect_reps(np.random.default_rng(0).normal(0, 1, 200), 30) == []


def test_make_loop_closes_the_seam():
	fps = 30
	T = 80
	# A rep that ends 20 degrees off where it started (an imperfect estimate).
	ang = np.concatenate([np.linspace(0, 90, T // 2), np.linspace(90, 20, T - T // 2)])
	q = np.tile(quat.IDENTITY, (T, skeleton.N_JOINTS, 1))
	q[:, 4] = quat.axis_rotation('x', ang)
	pos = np.zeros((T, 3))
	pos[:, 0] = np.linspace(0, 0.05, T)
	lq, lpos = cycle.make_loop(q, pos, 0, T - 1, fps)
	assert len(lq) == T - 1
	steps = quat.angle_between(lq[1:, 4], lq[:-1, 4])
	wrap = quat.angle_between(lq[0, 4], lq[-1, 4])
	assert wrap <= steps.max() * 1.5
	# The start of the rep is untouched.
	np.testing.assert_allclose(quat.angle_between(lq[:20, 4], q[:20, 4]), 0, atol=1e-6)
	assert np.linalg.norm(lpos[0] - lpos[-1]) < 0.01


def test_find_hold_picks_the_stillest_window():
	fps = 30
	T = 300
	j = np.zeros((T, skeleton.N_JOINTS, 3))
	rng = np.random.default_rng(0)
	j += rng.normal(0, 0.02, j.shape)
	j[150:270] = rng.normal(0, 0.001, (120, skeleton.N_JOINTS, 3))  # the still part
	a, b = cycle.find_hold(j, fps, 3.0)
	assert 150 <= a and b <= 271
