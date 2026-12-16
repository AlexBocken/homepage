import numpy as np
import pytest

from lib import cardio, choreo, figure, metrics, skeleton

RIDES = {'cycling-indoor': 'spin_bike', 'cycling-outdoor': 'road_bike', 'assault-bike-run': 'air_bike', 'elliptical': 'elliptical'}


@pytest.mark.parametrize('machine', ['air_bike', 'elliptical'])
def test_levers_and_rods_keep_their_length(machine):
	m, a = cardio.MACHINES[machine], cardio.angle(120, 1)
	for side in (0, 1):
		lever, rod = cardio.linkage(machine, side, a)
		foot = np.array([0.0, *m['joint']]) + cardio.turned((0, -m['arm'], 0), lever)
		end = cardio.pin(machine, side, a) * [0, 1, 1] + cardio.turned((0, 0, m['rod']), rod)
		np.testing.assert_allclose(foot, end, atol=1e-9)
	# The same movement on both sides, half a turn apart.
	np.testing.assert_allclose(cardio.linkage(machine, 1, a)[0], np.roll(cardio.linkage(machine, 0, a)[0], 60), atol=1e-9)


@pytest.mark.parametrize('slug', sorted(RIDES))
def test_feet_and_hands_stay_where_the_machine_is(slug):
	machine, r = RIDES[slug], choreo.build(slug)
	joints, _ = skeleton.fk(r['local_q'], r['root_pos'], figure.REST)
	a = cardio.angle(len(joints), 2)
	lean = np.radians(cardio.sway(machine, a))
	upright = lambda p: np.stack([p[:, 0] * np.cos(lean) - p[:, 1] * np.sin(lean), p[:, 0] * np.sin(lean) + p[:, 1] * np.cos(lean), p[:, 2]], axis=1)
	m = cardio.MACHINES[machine]
	for side, s in enumerate(cardio.SIDES):
		ball, palm = upright(joints[:, skeleton.J[f'{s}_foot']]), upright(r['palms'][side])
		far = np.linalg.norm((ball - cardio.pin(machine, side, a))[:, 1:], axis=1)
		grip = cardio.lever_point(machine, side, a, m['grip']) if 'joint' in m else np.array([cardio.SIGN[side], 1, 1]) * m['grip']
		assert np.ptp(far) < 1e-3
		assert np.abs(palm - grip).max() < 1e-3
	# Two turns of the cranks, the second one a little different.
	knee, half = metrics.series(joints, 'knee_flexion_l'), len(joints) // 2
	assert 0.05 < np.abs(knee[half:] - knee[:half]).max() < 4


def test_road_wheels_turn_forward_without_strobing_and_close_the_loop():
	frames = len(choreo.EXERCISES['cycling-outdoor'].tempo)
	turns = cardio.GEAR * 2
	assert turns == int(turns)
	assert 3 * turns / frames < 0.25  # waves of the haze per frame (Builder._haze)
