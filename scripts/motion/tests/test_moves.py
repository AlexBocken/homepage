import numpy as np
import pytest

from lib import choreo, figure, moves, quat, skeleton
from lib.skeleton import J


def joints(slug):
	a = choreo.build(slug)
	return a, skeleton.fk(a['local_q'], a['root_pos'], figure.REST)[0]


@pytest.mark.parametrize('slug', sorted(moves.MOVES))
def test_a_stored_move_closes_on_itself(slug):
	c = moves.stored(slug)
	t = np.linspace(0, c['seconds'], 400)
	for name, curve in c['curves'].items():
		x = moves.at(curve, t, c['seconds'])
		assert x[0] == pytest.approx(x[-1], abs=1e-6), name


@pytest.mark.parametrize('slug', ('alternate-punching', 'left-hook-boxing', 'right-hook-boxing', 'right-cross-boxing'))
def test_a_foot_that_stands_does_not_slide(slug):
	_, j = joints(slug)
	for side in ('left', 'right'):
		ball = j[:, J[f'{side}_foot']]
		down = ball[:, 1] < ball[:, 1].min() + 0.0005
		step = np.linalg.norm(np.diff(ball[:, [0, 2]], axis=0), axis=1)
		assert down.mean() > 0.5
		assert step[down[1:] & down[:-1]].max() < 0.004


@pytest.mark.parametrize('slug, hand', (('left-hook-boxing', 'left'), ('right-hook-boxing', 'right'), ('right-cross-boxing', 'right')))
def test_only_the_named_hand_leaves_the_guard(slug, hand):
	_, j = joints(slug)
	other = 'right' if hand == 'left' else 'left'
	far = lambda s: np.linalg.norm(j[:, J[f'{s}_wrist']] - j[:, J['head']], axis=1)
	assert far(hand).max() > 0.42 and far(other).max() < 0.42
	assert (j[:, J['left_foot'], 2] > j[:, J['right_foot'], 2]).all()  # the left foot is in front


def test_clap_push_up_falls_freely_and_lands_where_it_left():
	a, j = joints('clap-push-up')
	palm = a['palms'][0]
	air = palm[:, 1] > palm[:, 1].min() + 0.002
	assert np.ptp(palm[~air], axis=0).max() < 0.004
	assert np.linalg.norm(a['palms'][0] - a['palms'][1], axis=1).min() < 0.03  # they meet
	fall = np.diff(j[:, J['neck'], 1], 2) * 60**2
	middle = air & np.roll(air, 4) & np.roll(air, -4)
	assert np.all(np.abs(fall[middle[1:-1]] / -9.81 - 1.2) < 0.35)  # about its toes a straight body falls a little faster at its far end


def test_handstand_push_up_stays_in_balance_on_still_hands():
	a, j = joints('handstand-push-up')
	assert max(np.ptp(p, axis=0).max() for p in a['palms']) < 1e-3
	hips, feet, chest = ((j[:, J[f'left_{n}'], 2] + j[:, J[f'right_{n}'], 2]) / 2 for n in ('hip', 'ankle', 'shoulder'))
	middle = 0.5 * (hips + chest) / 2 + 0.36 * (0.57 * hips + 0.43 * feet) + 0.14 * chest
	assert np.all(np.abs(middle - a['palms'][0][:, 2]) < 0.08)


def test_handstand_push_up_goes_down_twice_and_never_the_same_way():
	_, j = joints('handstand-push-up')
	head = j[:, J['head'], 1]
	low = [k for k in range(len(head)) if head[k] < head.min() + 0.03 and head[k] == head[np.arange(k - 12, k + 13) % len(head)].min()]
	assert len(low) == 2
	lean = (j[:, J['left_ankle'], 2] - j[:, J['left_hip'], 2])
	assert abs(low[1] - low[0] - len(head) / 2) > 3 and np.ptp(lean) > 0.2
