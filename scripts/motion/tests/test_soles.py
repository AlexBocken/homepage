import numpy as np

import pytest

from lib import choreo, figure, quat, skeleton, soles, spec, strides


@pytest.mark.parametrize('sole', (soles.BARE, soles.BOOT))
def test_a_sole_rolls_without_slipping(sole):
	pitch = np.linspace(-25, 60, 400)
	ahead, high = sole.roll(pitch)
	at = np.radians(sole.toes(pitch))
	assert abs(sole.roll(0.0)[0]) < 1e-3 and abs(sole.roll(0.0)[1] - sole.ball) < 1e-3
	x, y = sole.outline.T
	sole_x = ahead[:, None] + x * np.cos(at)[:, None] + y * np.sin(at)[:, None]
	sole_y = high[:, None] + y * np.cos(at)[:, None] - x * np.sin(at)[:, None]
	# It stays on the ground, and what touches it doesn't move while it does.
	assert np.abs(sole_y.min(axis=1)).max() < 1e-3
	down = (sole_y[1:] < 4e-4) & (sole_y[:-1] < 4e-4)
	assert np.abs(np.diff(sole_x, axis=0)[down]).max() < 5e-4


TRACKS = {'hiking': choreo.TRAIL, 'walking': choreo.WALK, 'walking-on-treadmill': choreo.BELT_WALK, 'walking-on-incline-treadmill': choreo.RAMP, 'running': choreo.RUN,
	'run-on-treadmill': choreo.BELT_RUN}


def solved(slug):
	a = choreo.build(slug)
	joints, world = skeleton.fk(a['local_q'], a['root_pos'], figure.REST)
	return choreo.EXERCISES[slug], joints, world


def sole_points(g, joints, world, s, sx):
	"""The outline of a sole over the loop, (T, points, 3), from the height of the ground under the pelvis."""
	toes, foot = (world[:, skeleton.J[f'{s}_{n}']] for n in ('foot', 'ankle'))
	ball = joints[:, skeleton.J[f'{s}_foot']] - [0, g.floor, 0]
	a = np.radians(soles.TURN)
	x, y = g.sole.outline.T
	points = x[:, None] * np.array([sx * np.sin(a), 0, np.cos(a)]) + y[:, None] * [0, 1, 0]
	# What lies behind the ball turns with the foot, the rest with the toes.
	return np.stack([ball + quat.rotate(foot if q < -0.04 else toes, np.broadcast_to(p, ball.shape)) for p, q in zip(points, x)], axis=1)


@pytest.mark.parametrize('slug', TRACKS)
def test_soles_stand_on_the_ground_and_move_with_it(slug):
	g, c = TRACKS[slug], strides.stored(slug)
	ex, joints, world = solved(slug)
	for p in spec.load(slug)['props']:
		if p['type'] in ('slope', 'treadmill'):
			assert p.get('slope_deg', 0) == g.slope and p['height_m'] == g.floor
	up = np.radians(g.slope)
	along, normal = np.array([0, np.sin(up), np.cos(up)]), np.array([0, np.cos(up), -np.sin(up)])
	speed = g.reach * c['speed'] * c['seconds'] * ex.fps / len(joints)
	for s, sx in (('left', 1), ('right', -1)):
		sole = sole_points(g, joints, world, s, sx)
		height, way = sole @ normal, sole @ along
		assert height.min() > -2e-3
		down = (height < 1.5e-3) & (np.roll(height, -1, axis=0) < 1.5e-3)
		on_ground = np.mean([m[2] - m[1] for m in c['steps'] if m[0] == s]) * 2 / c['seconds']
		assert abs(down.any(axis=1).mean() - on_ground) < 0.12
		slip = np.abs((np.roll(way, -1, axis=0) - way) * ex.fps + speed)[down]
		assert (slip < 0.08 * speed).mean() > 0.85  # more only for the moment in which a foot lands or leaves
		assert height.min(axis=1).max() > 0.03


@pytest.mark.parametrize('slug', TRACKS)
def test_recorded_strides_differ_but_the_loop_has_no_seam(slug):
	ex, joints, _ = solved(slug)
	half = len(joints) // 2
	assert 0.02 < np.linalg.norm(joints[:half] - joints[half:2 * half], axis=-1).max() < 0.35
	jerk = np.linalg.norm(sum(c * np.roll(joints, -k, axis=0) for k, c in enumerate((-1, 3, -3, 1))), axis=-1).max(axis=1)
	assert jerk[-3:].max() < 1.3 * jerk[5:-5].max()  # it lies where a foot lands, and the other landings are no softer


@pytest.mark.parametrize('slug', ('running', 'run-on-treadmill'))
def test_a_runner_falls_while_he_flies(slug):
	g = TRACKS[slug]
	ex, joints, world = solved(slug)
	air = np.min([sole_points(g, joints, world, s, sx)[..., 1].min(axis=1) for s, sx in (('left', 1), ('right', -1))], axis=0) > 1.5e-3
	assert 0.2 < air.mean() < 0.45
	y = joints[:, skeleton.J['pelvis'], 1]
	a = (np.roll(y, 1) - 2 * y + np.roll(y, -1)) * ex.fps**2
	# The pelvis isn't the whole body: arms and legs move against it.
	assert abs(a[air & np.roll(air, 1) & np.roll(air, -1)].mean() + 9.81) < 1.2


@pytest.mark.parametrize('slug, g', (('stair-up', choreo.STAIRS), ('stair-climber', choreo.CLIMBER)))
def test_feet_go_with_the_stairs_and_never_through_them(slug, g):
	ex, joints, world = solved(slug)
	stairs = next(p for p in spec.load(slug)['props'] if p['type'] == 'stairs')
	assert (stairs['tread_m'], stairs['rise_m'], stairs['height_m']) == (g.stride, g.rise, g.floor) and stairs['turns'] == len(g.trail)
	gone = np.arange(len(joints))[:, None] / ex.fps / g.step
	for s, sx in (('left', 1), ('right', -1)):
		sole = sole_points(g, joints, world, s, sx)
		ahead, up = sole[..., 2] + gone * g.stride, sole[..., 1] + gone * g.rise
		over = up - np.floor((ahead - stairs['at_m']) / g.stride) * g.rise
		assert over.min() > -4e-3
		down = (over < 1.5e-3) & (np.roll(over, -1, axis=0) < 1.5e-3)
		down[-1] = False
		assert down.any(axis=1).mean() > 0.55
		for way, limit in ((ahead, 4e-3), (up, 4e-3)):
			assert np.abs(np.roll(way, -1, axis=0) - way)[down].max() < limit
