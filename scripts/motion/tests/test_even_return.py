"""A deadlift is lowered at an even speed, not slowly to the knees and then dropped."""

import numpy as np

from lib import choreo, figure, metrics, skeleton


def test_deadlift_is_lowered_evenly():
	m = choreo.build('deadlift-barbell')
	y = metrics.series(skeleton.fk(m['local_q'], m['root_pos'], figure.REST)[0], 'wrist_height')
	way = y[int(np.argmax(y)):]
	u = (way - way.min()) / np.ptp(way)
	speed = -np.diff(way)[(u[:-1] < 0.85) & (u[:-1] > 0.15)]
	assert speed.max() < 1.2 * speed.min()
