import numpy as np

from lib import choreo, icons


def scene(part, depth):
	return {'part': part, 'depth': depth.astype(np.float32), 'body_depth': depth.astype(np.float32)}


def bar_over_body():
	part, depth = np.zeros((1024, 1024), int), np.full((1024, 1024), 99.0)
	part[200:900, 300:700], depth[200:900, 300:700] = 2, 6.0
	part[480:540, 100:900], depth[480:540, 100:900] = icons.BAR, 5.5
	return scene(part, depth)


def test_every_exercise_has_an_icon_at_a_frame_of_its_loop():
	assert set(icons.ICONS) == set(choreo.EXERCISES)
	for slug in icons.ICONS:
		assert 1 <= icons.frame(slug) <= choreo.build(slug)['local_q'].shape[0]


def test_a_bar_in_front_stays_whole_and_the_body_makes_room():
	s = bar_over_body()
	figure, gear = icons.compose(s, join=False)
	assert gear[510, 100:900].mean() > 0.97
	assert not figure[470:550, 320:680].any()  # the bar and a gap on either side of it
	assert not (figure & gear).any()
	assert icons.check(s, figure, gear) == []


def test_the_check_notices_a_lost_bar():
	s = bar_over_body()
	figure, gear = icons.compose(s, join=False)
	assert icons.check(s, figure, np.zeros_like(gear))
