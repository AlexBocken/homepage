import numpy as np

from lib import metrics, quat, skeleton
from lib.skeleton import J


def pose(**rots):
	q = np.tile(quat.IDENTITY, (1, skeleton.N_JOINTS, 1))
	for name, (axis, deg) in rots.items():
		q[0, J[name]] = quat.axis_rotation(axis, deg)
	j, _ = skeleton.fk(q, skeleton.DEFAULT_REST[None, 0], skeleton.DEFAULT_REST)
	return j


def test_rest_pose_is_straight_and_upright():
	j = pose()
	assert metrics.series(j, 'knee_flexion')[0] < 5
	assert metrics.trunk_lean(j)[0] < 8
	assert metrics.lr_asymmetry(j)[0] < 1e-6


def test_knee_flexion_measures_the_bend():
	j = pose(left_knee=('x', 90.0))
	assert abs(metrics.series(j, 'knee_flexion_l')[0] - 90) < 8
	assert metrics.lr_asymmetry(j)[0] > 80


def test_trunk_lean_follows_the_pelvis():
	j = pose(pelvis=('x', 45.0))
	assert abs(metrics.trunk_lean(j)[0] - 45) < 5


def test_unknown_metric_raises():
	import pytest

	with pytest.raises(KeyError):
		metrics.series(pose(), 'nope')
