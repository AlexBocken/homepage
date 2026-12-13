import numpy as np

from lib import filters, quat


def test_smoothing_keeps_peak_depth():
	fps = 30
	t = np.arange(0, 6, 1 / fps)
	angle = 60 * (1 - np.cos(2 * np.pi * t / 2.5)) / 2  # 0..60 deg reps
	noisy = angle + np.random.default_rng(0).normal(0, 1.5, len(t))
	q = quat.axis_rotation('x', noisy)[:, None, :]
	sm = filters.smooth_rotations(q, fps)
	got = quat.angle_between(sm[:, 0], np.broadcast_to(quat.IDENTITY, sm[:, 0].shape))
	assert abs(got.max() - 60) < 3.0
	# And the jitter is gone: residual against the clean curve is well under the noise.
	assert np.abs(got - angle).mean() < 1.0


def test_resample_frame_count_and_values():
	q = quat.axis_rotation('z', np.linspace(0, 90, 26))[:, None]
	pos = np.linspace(0, 1, 26)[:, None].repeat(3, axis=1)
	q2, pos2 = filters.resample(q, pos, 25.0, 30.0)
	assert len(q2) == 31  # 1 s at 30 fps, both ends included
	np.testing.assert_allclose(pos2[-1], [1, 1, 1])
	np.testing.assert_allclose(quat.angle_between(q2[15, 0], quat.axis_rotation('z', 45.0)), 0, atol=1e-6)
