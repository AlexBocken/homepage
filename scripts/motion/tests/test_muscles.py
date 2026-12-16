from lib import choreo, muscles

import motion


def test_every_loop_is_an_exercise_with_muscles():
	for slug in choreo.EXERCISES:
		worked = muscles.worked(slug)
		assert worked['target'] or worked['secondary'], slug
		assert not set(worked['target']) & set(worked['secondary']), slug


def test_wide_words_and_the_nape():
	assert muscles.worked('goblet-squat-dumbbell') == {'target': ['quadriceps'], 'secondary': ['glutes', 'abdominals', 'obliques']}
	assert 'nape' in muscles.worked('forward-flexion-neck-stretch')['target']


def test_retired_exercises_need_no_loop():
	assert 'seated-row-towel' in muscles.exercises() and 'seated-row-towel' not in motion.catalogue()
