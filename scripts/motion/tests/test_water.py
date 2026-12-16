import functools

import numpy as np
import pytest

from lib import choreo, figure, props, sculling, skeleton, spec, swimming, water


def solved(slug):
	a = choreo.build(slug)
	joints, _ = skeleton.fk(a['local_q'], a['root_pos'], figure.REST)
	return a, joints, {p['type']: p for p in props.place_all(spec.load(slug), joints, palms=a['palms'], thumbs=a['thumbs'])}


def test_oars_are_rigid_and_turn_about_locks_that_stay_on_the_boat():
	a, joints, gear = solved('rowing-outdoor')
	boat = np.array(gear['scull']['surge'])
	for side in (0, 1):
		oar = gear['scull']['oars'][side]
		lock = np.array(oar['lock'])
		assert np.ptp(np.linalg.norm(lock - a['palms'][side], axis=1)) < 1e-3
		assert np.ptp(lock[:, 2] - boat) < 1e-9 and np.ptp(lock[:, :2], axis=0).max() == 0
		ankle = joints[:, skeleton.J[f"{('left', 'right')[side]}_ankle"]]
		assert np.ptp(ankle[:, 2] - boat) < 1e-3 and np.ptp(ankle[:, :2], axis=0).max() < 1e-3
	assert 0.04 < np.ptp(boat) < 0.12


def test_blades_go_in_at_the_catch_and_the_left_hand_passes_over_the_right_one():
	a, joints, gear = solved('rowing-outdoor')
	wet, flat = sculling.phases(len(joints))
	for side, oar in enumerate(gear['scull']['oars']):
		blade = np.array(oar['lock']) + sculling.OUTBOARD * np.array(oar['along'])
		assert blade[wet > 0.99, 1].max() < sculling.WATER - 0.05 and blade[wet < 0.01, 1].min() > sculling.WATER + 0.05
		drive = np.diff(blade[:, 2])[(wet[1:] > 0.99) & (wet[:-1] > 0.99)]
		assert (drive > -0.005).all() and drive.mean() > 0.015  # towards the stern
	assert wet[flat > 0.05].max() < 0.05  # never flat in the water
	left, right = a['palms']
	near = np.linalg.norm((left - right)[:, [0, 2]], axis=1) < 0.14
	assert near.any() and (left - right)[near, 1].min() > 0.04
	assert np.linalg.norm(left - right, axis=1).min() > 0.09


def test_the_way_back_takes_longer_than_the_drive():
	s = sculling.stored()
	for catch, finish in s['strokes']:
		assert finish - catch < 0.45 * s['seconds'] / 2


def test_crawl_lies_in_the_water_with_elbows_over_the_hands():
	a, joints, _ = solved('swimming')
	at = lambda n: joints[:, skeleton.J[n]]
	assert abs((at('neck') - at('pelvis'))[:, 1]).max() < 0.16
	for s in ('left', 'right'):
		wrist, elbow, shoulder = (at(f'{s}_{n}') for n in ('wrist', 'elbow', 'shoulder'))
		out = wrist[:, 1] > choreo.SURFACE + 0.06
		assert 0.12 < out.mean() < 0.35 and (elbow - wrist)[out, 1].min() > 0
		assert (wrist - shoulder)[:, 2].max() > 0.5 and (wrist - shoulder)[:, 2].min() < -0.35
		assert wrist[:, 1].min() < choreo.SURFACE - 0.4
		# The feet never leave the water: at most a heel touches its surface from below.
		assert at(f'{s}_ankle')[:, 1].max() < choreo.SURFACE - 0.09 and at(f'{s}_foot')[:, 1].max() < choreo.SURFACE - 0.05


def test_crawl_pulls_kicks_and_breathes_as_filmed():
	c = {k: np.array(v) for k, v in swimming.stored()['curves'].items()}
	half = lambda x: (x[:len(x) // 2], x[len(x) // 2:])
	for s in ('left', 'right'):
		assert 0.30 < (c[f'{s}_wrist_z'] > 0.7).mean() < 0.60  # long in front
	bend = {s: c[f'{s}_shin'] - c[f'{s}_thigh'] for s in ('left', 'right')}
	assert all(x.max() > 40 for x in half(bend['left'])) and all(28 < x.max() < 0.92 * bend['left'].max() for x in half(bend['right']))  # a kick of each leg in a stroke
	for s, x in bend.items():  # as that side's hand, still in front, goes down
		for n, part in enumerate(half(x)):
			t = (np.argmax(part) + n * (len(x) // 2)) % len(x)
			assert c[f'{s}_wrist_y'][t] < -0.1 and c[f'{s}_wrist_z'][t] > 0.5
	breath = half(c['breath'])
	assert all(x.max() > 0.95 and (x < 0.05).mean() > 0.4 for x in breath)
	assert c['right_wrist_z'][np.argmax(c['breath'] > 0.5)] < 0.5  # with the right arm
	assert np.abs(half(c['left_wrist_x'])[0] - half(c['left_wrist_x'])[1][:len(half(c['left_wrist_x'])[0])]).max() > 0.05  # two different strokes


@functools.cache
def poured(slug):
	_, _, gear = solved(slug)
	return water.simulate(gear['water'], gear.get('scull'), 0.03), gear


def pictures(d):
	rows, columns = d['grid']
	tall, wide = d['sheet'].shape[0] // rows, d['sheet'].shape[1] // columns
	return np.stack([d['sheet'][t // columns * tall:(t // columns + 1) * tall, t % columns * wide:(t % columns + 1) * wide] for t in range(len(d['high']))]).astype(float)


@pytest.mark.parametrize('slug', ['swimming', 'rowing-outdoor'])
def test_the_water_closes_after_a_loop(slug):
	d, _ = poured(slug)
	assert 0.015 < np.abs(d['high']).max() < 0.16
	for x in (d['high'], d['dx'], d['dz']):
		bend = np.abs(np.roll(x, -1, 0) - 2 * x + np.roll(x, 1, 0)).max(axis=(1, 2))
		assert max(bend[0], bend[-1]) < 1.2 * bend[10:-10].max()  # no jump and no kink at the seam: a blade that goes in just then bends it as much as the next one does
	step = np.abs(np.diff(pictures(d), axis=0, prepend=pictures(d)[-1:])).mean(axis=(1, 2))
	assert (step[0] <= 1.35 * step.max(axis=0)).all() and step[0, 0] < 2 * np.median(step[:, 0])  # nor in the foam and the slopes
	repeats = abs(d['passed'][-1]) / d['tile'][1]
	assert abs(repeats - round(repeats)) < 1e-6  # the lace in the foam comes round as a whole


@pytest.mark.parametrize('slug', ['swimming', 'rowing-outdoor'])
def test_drops_and_bubbles_come_and_go_within_a_loop(slug):
	d, gear = poured(slug)
	level = gear['water']['pos'][1]
	assert d['spray'] > 0
	for name in ('spray', 'bubbles'):
		for k in range(int(d[name])):
			at, size = d[f'{name}_{k}_at'], d[f'{name}_{k}_size']
			assert len(at) < len(d['high']) and not size[0].any() and not size[-1].any()
			seen = at[..., 1][size > 0]
			assert (seen > level - 0.03).all() if name == 'spray' else (seen < level).all()


def test_the_boat_is_slowest_after_the_catch_and_fastest_on_the_way_back():
	_, _, gear = solved('rowing-outdoor')
	boat, (wet, _) = gear['scull'], sculling.phases(len(gear['scull']['speed']))
	speed, T = np.array(boat['speed']), boat['seconds']
	for catch, finish in sculling.stored()['strokes']:
		frames = (np.arange(round(catch / T * len(speed)), round((catch + T / 2) / T * len(speed)))) % len(speed)
		slow, fast = frames[speed[frames].argmin()], frames[speed[frames].argmax()]
		assert 0.25 < slow / len(speed) * T - catch < 0.75 and wet[slow] > 0.9
		assert fast / len(speed) * T > finish and wet[fast] < 0.1
	assert 1.8 < speed.max() / speed.min() < 2.6


def test_the_water_piles_up_before_the_blades():
	_, _, gear = solved('rowing-outdoor')
	boat = gear['scull']
	T = boat['seconds']
	blades = [(np.array(o['lock']) + boat['outboard'] * np.array(o['along']), np.array(o['along'])) for o in boat['oars']]
	d, _ = poured('rowing-outdoor')
	x, z, high = d['x'], d['z'], d['high']
	foam = pictures(d)[..., 0]
	for second in (0.5, 3.4):  # in the middle of both drives
		f = round(second / T * len(high))
		i, j = np.abs(x - blades[0][0][f, 0]).argmin(), np.abs(z - blades[0][0][f, 2]).argmin()
		assert high[f, i, j + 1:j + 5].max() > 0.012 and high[f, i, j - 4:j].min() < -0.012
	assert foam.max() > 200 and foam.mean() < 40


def test_a_blade_in_the_air_leaves_the_water_alone():
	d, gear = poured('rowing-outdoor')
	level = gear['water']['pos'][1]
	blades = [np.array(o['lock']) + gear['scull']['outboard'] * np.array(o['along']) for o in gear['scull']['oars']]
	for k in range(int(d['spray'])):
		at, size, T = d[f'spray_{k}_at'], d[f'spray_{k}_size'], len(d['high'])
		for n in range(at.shape[1]):
			born = np.argmax(size[:, n] > 0)
			side = 0 if at[born, n, 0] > 0 else 1
			assert blades[side][(int(d[f'spray_{k}_first']) + born - 1) % T, 1] < level + 0.06
