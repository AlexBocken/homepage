import json
from pathlib import Path

import numpy as np
import pytest

from lib import choreo, figure, metrics, props, quat, rig, skeleton, spec


# Hops, landings and a pull from the floor: quick by nature.
FAST = {'jumping-jack', 'mountain-climber', 'clean-and-press-barbell', 'walking-lunge', 'farmers-walk', 'step-up-on-chair',
	'burpee', 'jump-squat', 'jump-rope', 'v-up', 'squat-thrust', 'dumbbell-burpee', 'dumbbell-jumping-squat', 'dumbbell-clean-and-press',
	'hiking', 'walking', 'walking-on-treadmill', 'walking-on-incline-treadmill', 'running', 'run-on-treadmill', 'stair-up', 'stair-climber',
	'rowing-outdoor', 'swimming',
	'butt-kicks', 'jump-split', 'jump-split-dumbbell', 'jumping-pistol-squat', 'quick-feet', 'kneeling-rotational-push-up', 'walking-high-knees-lunge'}
# Fists and clapping hands stop harder than any leg lands.
QUICK_HANDS = {'clap-push-up', 'alternate-punching', 'left-hook-boxing', 'right-hook-boxing', 'right-cross-boxing'}


@pytest.mark.parametrize('slug', sorted(choreo.EXERCISES))
def test_authored_loop_is_solvable_and_smooth(slug):
	spec.load(slug)
	a = choreo.build(slug)
	assert max(a['miss_cm'].values()) < 0.5
	q = np.concatenate([a['local_q'], a['local_q'][:2]])
	pos = np.concatenate([a['root_pos'], a['root_pos'][:2]])
	assert np.isfinite(q).all()
	# No pops, the loop seam included.
	turn, jolt = (30, 200) if slug in QUICK_HANDS else (30, 130) if slug in FAST else (14, 25)
	assert quat.angle_between(q[1:], q[:-1]).max() < turn
	joints, _ = skeleton.fk(q, pos, figure.REST)
	assert (np.linalg.norm(np.diff(joints, 2, axis=0), axis=-1) * choreo.EXERCISES[slug].fps**2).max() < jolt


@pytest.mark.parametrize('slug', sorted(set(choreo.EXERCISES) - {'lunge-dumbbell', 'kickback-dumbbell', 'reverse-lunge', 'cable-crossover', 'bulgarian-split-squat-dumbbell', 'split-squat', 'dumbbell-row', 'russian-twist', 'calf-raise-standing', 'neck-circle-stretch', 'side-lunge-stretch', 'shoulder-stretch-behind-back', 'thoracic-bridge', 'hyperextension', 'farmers-walk', 'walking-lunge', 'side-lunge', 'step-up-on-chair', 'mountain-climber', 'jump-rope', 'jump-squat', 'squat', 'goblet-squat-dumbbell', 'sumo-squat', 'squat-thrust', 'hiking',
	'nordic-hamstring-curl', 'side-toe-touching', 'cross-body-hammer-curl', 'flutter-kicks', 'kneeling-rotational-push-up', 'walking-high-knees-lunge', 'dumbbell-burpee', 'dumbbell-jumping-squat', 'rotating-neck-stretch',
	'sissy-squat', 'elbow-up-and-down-dynamic-plank',
	'cycling-indoor', 'cycling-outdoor', 'assault-bike-run', 'elliptical', 'hiking',
	'walking', 'walking-on-treadmill', 'walking-on-incline-treadmill', 'running', 'run-on-treadmill', 'stair-up', 'stair-climber', 'lever-stepper', 'rowing-outdoor', 'swimming', 'handstand-push-up',
	'butt-kicks', 'jump-split', 'jump-split-dumbbell', 'jumping-pistol-squat', 'quick-feet', *QUICK_HANDS,
	'dumbbell-side-bend', 'commando-pull-up', 'alternate-lying-floor-leg-raise', 'lying-scissor-kick', 'front-plank-with-leg-lift', 'front-plank-toe-tap', 'shoulder-tap-push-up', 'arnold-press'}
	- {s for s, e in choreo.EXERCISES.items() if e.side}))
def test_bilateral_exercises_are_symmetric(slug):
	a = choreo.build(slug)
	joints, _ = skeleton.fk(a['local_q'], a['root_pos'], figure.REST)
	assert metrics.lr_asymmetry(joints).max() < 0.01


def test_only_the_hand_moves_in_wrist_exercises():
	for slug, most in (('wrist-flexion-articulations', 80), ('wrist-extension-articulations', 80), ('one-arm-wrist-curl', 85), ('one-arm-reverse-wrist-curl', 80)):
		a = choreo.build(slug)
		joints, _ = skeleton.fk(a['local_q'], a['root_pos'], figure.REST)
		assert np.ptp(joints[:, skeleton.J['left_wrist']], axis=0).max() < 0.015
		assert np.ptp(a['palms'][0][:, 1]) > 0.08
		assert quat.angle_between(a['local_q'][0, skeleton.J['left_wrist']], a['local_q'][len(a['local_q']) // 3, skeleton.J['left_wrist']]) > most


def test_reaching_deadlift_stands_on_the_right_leg_and_reaches_with_the_right_arm():
	a = choreo.build('single-leg-deadlift-arm-extended')
	joints, _ = skeleton.fk(a['local_q'], a['root_pos'], figure.REST)
	assert np.ptp(joints[:, skeleton.J['right_foot']], axis=0).max() < 1e-3
	lowest = joints[:, skeleton.J['neck'], 1].argmin()
	hand, shoulder, heel = a['palms'][1][lowest], joints[lowest, skeleton.J['right_shoulder']], joints[lowest, skeleton.J['left_ankle']]
	assert hand[2] - shoulder[2] > 0.5 and abs(hand[1] - shoulder[1]) < 0.12 and abs(heel[1] - shoulder[1]) < 0.25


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


def test_arnold_press_turns_the_palms_from_the_face_to_the_front():
	a = choreo.build('arnold-press')
	left, s = a['thumbs'][0], a['palms'][0][:, 1]
	assert left[np.argmin(s), 0] > 0.95 and left[np.argmax(s), 0] < -0.95
	assert left[:, 2].min() < -0.95  # by way of palms facing each other, not the other way round


def test_cable_lateral_raise_pulls_from_the_other_side():
	a = choreo.build('lateral-raise-cable')
	joints, _ = skeleton.fk(a['local_q'], a['root_pos'], figure.REST)
	cable = props.place_all(spec.load('lateral-raise-cable'), joints, palms=a['palms'], thumbs=a['thumbs'])[0]
	np.testing.assert_allclose(cable['pos'], a['palms'][0])
	assert cable['pulley'][0] < -0.9 and cable['pulley'][2] > 0.25


def test_single_leg_calf_raises_work_the_side_that_stands():
	for slug in ('one-leg-floor-calf-raise', 'dumbbell-single-leg-calf-raise'):
		side = choreo.EXERCISES[slug].side
		other = 'left' if side == 'right' else 'right'
		a = choreo.build(slug)
		joints, _ = skeleton.fk(a['local_q'], a['root_pos'], figure.REST)
		assert np.ptp(joints[:, skeleton.J[f'{side}_foot']], axis=0).max() < 1e-3
		assert joints[:, skeleton.J[f'{other}_foot'], 1].min() > 0.15


def test_raised_push_ups_keep_hands_and_feet_where_they_are():
	for slug, hands, feet in (('incline-push-up', 0.45, 0), ('decline-push-up', 0, 0.45), ('elevated-push-up', 0.15, 0)):
		a = choreo.build(slug)
		joints, _ = skeleton.fk(a['local_q'], a['root_pos'], figure.REST)
		toes = joints[:, skeleton.J['left_foot']]
		assert np.ptp(a['palms'], axis=1).max() < 1e-3 and np.ptp(toes, axis=0).max() < 1e-3
		assert abs(a['palms'][0][0, 1] - hands - 0.022) < 0.005 and abs(toes[0, 1] - feet - 0.034) < 0.005


def test_seated_barbell_stays_on_the_thighs():
	a = choreo.build('seated-calf-raise-barbell')
	joints, _ = skeleton.fk(a['local_q'], a['root_pos'], figure.REST)
	bar = a['palms'].mean(axis=0)
	for n in ('hip', 'knee'):
		at = (joints[:, skeleton.J[f'left_{n}']] + joints[:, skeleton.J[f'right_{n}']]) / 2
		assert np.ptp(np.linalg.norm(bar - at, axis=1)) < 0.002


def test_hands_and_knees_stay_put_on_the_floor():
	for slug, knees in (('push-up-on-forearms', False), ('cobra-push-up', False), ('pike-to-cobra-push-up', False), ('donkey-calf-raise', False), ('kneeling-push-up-to-child-pose', True)):
		a = choreo.build(slug)
		joints, _ = skeleton.fk(a['local_q'], a['root_pos'], figure.REST)
		assert np.ptp(a['palms'], axis=1).max() < 1e-3, slug
		assert not knees or np.ptp(joints[:, skeleton.J['left_knee']], axis=0).max() < 0.01


def test_kneeling_rotation_stands_on_one_hand_and_raises_the_other():
	a = choreo.build('kneeling-rotational-push-up')
	half = a['palms'].shape[1] // 2
	left, right = a['palms'][:, :half]
	assert np.ptp(left, axis=0).max() < 1e-3 and right[:, 1].max() > 1.1 and right[:, 1].min() > 0.02


def test_weighted_jump_falls_like_anything_else():
	a = choreo.build('dumbbell-jumping-squat')
	joints, _ = skeleton.fk(a['local_q'], a['root_pos'], figure.REST)
	ball = joints[:, skeleton.J['left_foot'], 1]
	high, fps = ball - ball.min(), choreo.EXERCISES['dumbbell-jumping-squat'].fps
	for jump in np.split(high, 2):
		assert abs((jump > 1e-3).sum() / fps - np.sqrt(8 * jump.max() / 9.81)) < 0.05
	assert a['palms'][..., 1].min() > 0.12


def test_dumbbell_burpee_rests_the_weights_on_the_floor_and_gets_them_overhead():
	a = choreo.build('dumbbell-burpee')
	y, t = a['palms'][0][:, 1], choreo.EXERCISES['dumbbell-burpee'].tempo
	down = (t > 0.9) & (t < 2.0)
	assert np.ptp(a['palms'][0][down], axis=0).max() < 0.01 and y.min() > 0.06
	assert np.abs(a['thumbs'][0][down, 1]).max() < 0.05  # the handle is level
	assert y.max() > 2.0


def test_cross_body_curl_goes_past_the_middle():
	a, s = choreo.build('cross-body-hammer-curl'), choreo.EXERCISES['cross-body-hammer-curl'].tempo
	assert a['palms'][0][np.argmax(s), 0] < -0.03 and np.ptp(a['palms'][1][:len(s)], axis=0).max() < 0.09  # it hangs, but swings along a little


def test_lunge_keeps_moving_between_reps_and_has_no_seam():
	a = choreo.build('lunge-dumbbell')
	joints, _ = skeleton.fk(a['local_q'], a['root_pos'], figure.REST)
	speed = np.linalg.norm(np.roll(joints, -1, axis=0) - joints, axis=-1) * choreo.FPS
	between = np.r_[-6:7]
	assert speed[between, skeleton.J['pelvis']].min() > 0.05
	assert speed[[-1, len(joints) // 2 - 1]].max() < 0.5


def test_jump_rope_passes_under_the_feet_in_the_air_and_clears_the_head():
	ex = choreo.EXERCISES['jump-rope']
	a = choreo.build('jump-rope')
	joints, _ = skeleton.fk(a['local_q'], a['root_pos'], figure.REST)
	rope = props.place_all(spec.load('jump-rope'), joints, palms=a['palms'], thumbs=a['thumbs'])[0]
	ball = joints[:, skeleton.J['left_foot'], 1]
	ball = ball - ball.min()
	assert 0.05 < ball.max() < 0.07
	# In the air for as long as that height takes, not longer.
	assert abs((ball > 1e-4).sum() / ex.fps / rope['turns'] - np.sqrt(8 * ball.max() / 9.81)) < 2 / ex.fps
	hands, turn = np.array(rope['pos']), 2 * np.pi * rope['turns'] * (np.arange(len(joints)) - rope['under']) / len(joints)
	radius = hands[rope['under'], 1] - 0.018
	height, depth = hands[:, 1] - radius * np.cos(turn), hands[:, 2] - radius * np.sin(turn)
	assert height.min() > 0.01
	assert ball[height < 0.04].min() > 0.04
	over = np.abs(depth - joints[:, skeleton.J['head'], 2]) < 0.15
	assert (height - joints[:, skeleton.J['head'], 1])[over & (height > 1)].min() > 0.22


def test_ring_straps_hang_from_the_bar_and_keep_their_length():
	a = choreo.build('suspended-row')
	joints, _ = skeleton.fk(a['local_q'], a['root_pos'], figure.REST)
	rings = props.place_all(spec.load('suspended-row'), joints, palms=a['palms'], thumbs=a['thumbs'])[0]
	assert tuple(rings['bar'][1:]) == choreo.RINGS
	strap = np.array(rings['palms']) - np.array(rings['bar'])
	assert np.ptp(strap[..., 0], axis=1).max() < 1e-3
	assert np.ptp(np.linalg.norm(strap[..., 1:], axis=-1)) < 1e-3


def test_up_down_plank_rests_on_still_elbows_and_hands_and_takes_turns():
	a = choreo.build('elbow-up-and-down-dynamic-plank')
	joints, _ = skeleton.fk(a['local_q'], a['root_pos'], figure.REST)
	half = len(joints) // 2
	for side, down in (('left', np.r_[0:11, 107:half]), ('right', np.r_[87:half])):  # while that forearm carries
		elbow = joints[down, skeleton.J[f'{side}_elbow']]
		assert np.ptp(elbow, axis=0).max() < 0.01
	first = [np.argmax(np.linalg.norm(a['palms'][k] - a['palms'][k][0], axis=1) > 0.01) for k in (0, 1)]
	second = [np.argmax(np.linalg.norm(a['palms'][k][half:] - a['palms'][k][half], axis=1) > 0.01) for k in (0, 1)]
	assert first[1] < first[0] and second[0] < second[1]


def test_arms_do_not_wring_in_the_thoracic_bridge():
	a = choreo.build('thoracic-bridge')
	for side in ('left', 'right'):
		turn = metrics.forearm_turn(a['local_q'], a['root_pos'], figure.REST, side)
		assert np.abs(turn).max() < 60
		assert np.abs(np.gradient(turn)).max() * choreo.EXERCISES['thoracic-bridge'].fps < 100


def test_arms_hang_equally_long_on_the_way_to_the_toes():
	a = choreo.build('front-toe-touching')
	elbow = metrics.series(skeleton.fk(a['local_q'], a['root_pos'], figure.REST)[0], 'elbow_flexion')
	assert np.ptp(elbow[30:110]) < 5


def test_nordic_curl_keeps_one_line_until_the_hands_push_off():
	a = choreo.build('nordic-hamstring-curl')
	hips = metrics.series(skeleton.fk(a['local_q'], a['root_pos'], figure.REST)[0], 'hip_flexion')
	assert hips[:105].max() < 11


@pytest.mark.parametrize('slug', ['kneeling-rotational-push-up', 'shoulder-tap-push-up', 'side-toe-touching', 'lying-scissor-kick'])
def test_mirrored_second_rep_begins_where_the_first_one_ends(slug):
	a = choreo.build(slug)
	joints, _ = skeleton.fk(a['local_q'], a['root_pos'], figure.REST)
	assert len(a['seams']) == 2 and metrics.seam_jump_mm(joints, a['seams']) < 1
	moved = joints.copy()
	moved[a['seams'][1]:, skeleton.J['left_foot'], 2] += 0.004
	assert metrics.seam_jump_mm(moved, a['seams']) > 3  # and the check sees a foot that changes places


@pytest.mark.parametrize('slug', ['walking', 'walking-on-treadmill', 'walking-on-incline-treadmill', 'hiking'])
def test_recorded_walks_have_no_jolt_in_the_hips(slug):
	a = choreo.build(slug)
	hips = a['root_pos']
	push = np.linalg.norm(np.roll(hips, -1, axis=0) - 2 * hips + np.roll(hips, 1, axis=0), axis=1) * choreo.EXERCISES[slug].fps ** 2
	assert push.max() < 9  # m/s2; where two recordings were joined it was 17


def test_fading_floors_are_not_level_with_the_studio_floor():
	for f in (Path(__file__).parents[1] / 'specs').glob('*.json'):
		for p in json.loads(f.read_text()).get('props', []):
			assert p.get('type') != 'slope' or p['height_m'] >= 0.002, f.stem
