"""Exercise icons for lists: a flat figure, its equipment in a second colour, recognisable at 56 px.

blender/icon.py renders which part every pixel shows and how deep it lies. Here a gap is cut wherever
something stands clear in front of something else: that is what makes a flat figure readable. The gap
follows the depth, so it swells and runs out by itself.

The result is a sprite of two masks side by side, figure and equipment. For the site they are traced (potrace)
and go into one SVG, which the page fills with its own colours (ExerciseThumbnail.svelte), so it serves the light
and the dark theme.
"""

from __future__ import annotations

import json
import re
import subprocess
import tempfile
from pathlib import Path

import cv2
import numpy as np

from . import choreo, pipeline, rig, spec as specs

GAP = 17  # pixels of 1024
STANDS_CLEAR = 0.07  # metres
HANDS = 0.14  # as in blender/icon.py
SPRITE = 256
PARTS = {1: 'head', 2: 'torso', 3: 'left arm', 4: 'right arm', 5: 'left leg', 6: 'right leg', 8: 'bar', 9: 'plates', 10: 'equipment'}
BAR, PLATES = 8, 9

# Barbell seen from the front or at an angle. join: no gap between bar and plates, where it would eat the bar.
FRONT = {'plates_at': 0.5, 'bar': 2.4, 'thick': 1.6, 'end': 0.4}
ANGLED = {'plates_at': 0.56, 'bar': 2.4, 'end': 0.4, 'join': True}
RIG = {'tuck': True, 'margin': 1.15, 'hide': ['rig_post', 'rig_arm', 'rig_stay', 'rig_foot', 'rig_brace', 'rig_tie', 'rig_top']}
TORSO = {'cut': 0.93}
DUMBBELLS = {'dumbbell': 1.35}
# A grip on a cable whose tower is left out.
ON_CABLE = {'hide': ['tower', 'low'], 'keep': ['tower_cable'], 'cable': 6, 'fit': 'body', 'margin': 1.35}

# view: direction to the camera (Blender axes; the body faces -Y, its left is +X). at: the moment, as s on the
# way out, or {'frame': n}. Everything else is an option of blender/icon.py. ok: what the checks may find missing,
# after somebody has looked: mostly a far limb that the near one almost hides.
ICONS: dict[str, dict] = {
	'squat-barbell': {'view': (0, -1, 0.08), 'at': {'frame': 64}, **FRONT},
	'bench-press-barbell': {'view': (1, -0.35, 0.25), 'at': {'frame': 1}, **ANGLED},
	'bench-press-close-grip-barbell': {'view': (1, -0.75, 0.25), 'at': {'frame': 1}, **ANGLED},
	'bench-press-dumbbell': {'view': (1, -0.5, 0.25), 'at': 0.45},
	'deadlift-barbell': {'view': (0, -1, 0.10), 'at': 0.1, **FRONT},
	'romanian-deadlift-barbell': {'view': (1, -0.7, 0.12), **ANGLED},
	'romanian-deadlift-dumbbell': {'view': (1, -0.55, 0.12)},
	'bent-over-row-barbell': {'view': (0.6, -1, 0.12), **ANGLED},
	'overhead-press-barbell': {'view': (0, -1, 0.04), 'at': 0.9, **FRONT, 'plates_at': 0.6, 'bar': 2.2, **TORSO},
	'overhead-press-dumbbell': {'view': (0, -1, 0.04), 'at': 0.5, **DUMBBELLS, **TORSO},
	'bicep-curl-barbell': {'view': (0.6, -1, 0.10), 'at': 0.75, **ANGLED, 'plates_at': 0.5, 'bar': 2.2, **TORSO},
	'bicep-curl-dumbbell': {'view': (0.6, -1, 0.10), 'at': 0.75, **DUMBBELLS, **TORSO},
	'hammer-curl-dumbbell': {'view': (0.6, -1, 0.10), 'at': 0.75, **DUMBBELLS, **TORSO},
	'cable-curl': {'view': (0.75, -1, 0.08), 'at': 0.75, 'hide': ['tower', 'low'], 'keep': ['tower_cable'], 'cable': 6, 'fit': 'body', 'margin': 1.35,
		'grow': 0.016, 'shorten': 0.62, 'cut': 0.80},
	'lunge-dumbbell': {'view': (1, -0.35, 0.08), 'at': {'frame': 127}},
	'bulgarian-split-squat-dumbbell': {'view': (1, -0.22, 0.08), 'at': {'frame': 56}, 'bench_length': 0.55, **DUMBBELLS, 'ok': ['right arm']},
	'chest-dip': {'view': (0.8, -1, 0.08), 'hide': ['dip_frame', 'dip_pads'], 'grow': 0.012},
	'tricep-dip': {'view': (1, -0.15, 0.06), 'hide': ['dip_frame', 'dip_pads'], 'grow': 0.012, 'ok': ['right leg']},
	# Told apart by the arms: flat and wide here, a right angle at the elbow from the side there.
	'pull-up': {'view': (0.6, -1, 0.15), 'at': {'frame': 33}, 'bar': 2.6, 'rig_width': 0.8, **RIG},
	'chin-up': {'view': (1, 0, 0.03), 'at': 0.6, 'bar': 4.2, **RIG},
	'lat-pulldown-cable': {'view': (0.55, 1, 0.10), 'at': 0.35, 'hide': ['lat_frame', 'lat_stack', 'lat_run', 'lat_lifted', 'lat_hoist', 'lat_seat', 'lat_roller'],
		'cable': 7, 'fit': 'body', 'margin': 1.6, 'grow': 0.012, 'cut': 0.62},
	'cable-crossover': {'view': (0, -1, 0.05), 'at': 0.75, 'hide': ['cable_left', 'cable_right', 'crossover'],
		'keep': ['cable_left_cable', 'cable_right_cable', 'cable_left_handle', 'cable_right_handle'], 'cable': 7, 'fit': 'body', 'margin': 1.75, **TORSO},
	'incline-bench-press-barbell': {'view': (1, -0.5, 0.22), 'at': {'frame': 1}, **ANGLED},
	'skullcrusher-dumbbell': {'view': (1, -0.35, 0.20), 'at': 0.75},
	'calf-raise-standing': {'view': (1, -0.12, 0.04), 'top': 0.95, **DUMBBELLS, 'hide': ['post', 'post_foot'], 'ok': ['right leg', 'right arm', 'piece of equipment']},
	'flat-leg-raise': {'view': (1, 0, 0.03), 'hide': ['mat']},
	'lateral-raise-dumbbell': {'view': (0, -1, 0.04), 'dumbbell': 1.6, **TORSO},
	'front-raise-dumbbell': {'view': (1, -0.15, 0.05), **DUMBBELLS, **TORSO, 'ok': ['right arm']},
	'upright-row-barbell': {'view': (0, -1, 0.04), **FRONT, **TORSO},
	'goblet-squat-dumbbell': {'view': (0, -1, 0.06), 'at': {'frame': 48}, **DUMBBELLS},
	'hip-thrust-barbell': {'view': (1, -0.12, 0.06), **ANGLED, 'plate': 0.7, 'bench_length': 0.5, 'ok': ['right leg', 'torso']},
	'decline-crunch': {'view': (1, -0.35, 0.20), 'ok': ['right leg', 'piece of equipment']},
	'incline-row-dumbbell': {'view': (1, -0.2, 0.02), 'ok': ['right leg']},
	'side-push-neck-stretch': {'view': (0, -1, 0.04), 'at': {'frame': 60}, 'cut': 0.75},
	'neck-circle-stretch': {'view': (0, -1, 0.04), 'at': {'frame': 46}, 'cut': 0.75, 'ok': ['right arm', 'left arm']},
	'side-lunge-stretch': {'view': (0, -1, 0.06), 'at': {'frame': 60}},
	'shoulder-stretch-behind-back': {'view': (0, 1, 0.04), 'at': {'frame': 60}, 'cut': 0.75},
	'back-pec-stretch': {'view': (1, -0.15, 0.04), 'at': {'frame': 60}, 'ok': ['right leg', 'right arm']},
	'lying-lower-back-stretch': {'view': (1, -0.06, 0.04), 'at': {'frame': 60}, 'hide': ['mat'], 'ok': ['right leg', 'right arm']},
	'kneeling-toe-up-hamstring-stretch': {'view': (1, -0.10, 0.04), 'at': {'frame': 60}, 'ok': ['right leg', 'right arm']},
	'elbows-back-stretch': {'view': (1, -0.20, 0.04), 'at': {'frame': 60}, 'cut': 0.75, 'ok': ['right leg', 'right arm']},
	'calf-stretch-wall': {'view': (1, 0, 0.03), 'at': {'frame': 60}, 'ok': ['right leg', 'right arm']},
	'elbow-flexor-stretch': {'view': (1, -0.25, 0.04), 'at': {'frame': 60}, 'cut': 0.75, 'ok': ['right leg', 'right arm']},
	'cow-stretch': {'view': (1, -0.05, 0.04), 'at': {'frame': 66}, 'hide': ['mat'], 'ok': ['right leg', 'right arm']},
	'butterfly-yoga-pose': {'view': (0, -1, 0.10), 'at': {'frame': 60}, 'hide': ['mat']},
	'seated-single-leg-hamstring-stretch': {'view': (1, -0.10, 0.06), 'at': {'frame': 60}, 'hide': ['mat'], 'ok': ['right leg', 'right arm']},
	'concentration-curl-dumbbell': {'view': (0.30, -1, 0.06), 'at': 0.45, **DUMBBELLS, 'hide': ['bench_frame', 'bench_leg', 'bench_foot'], 'ok': ['piece of equipment']},
	'preacher-curl-barbell': {'view': (1, -0.06, 0.04), 'at': 0.25, 'plate': 0.85, 'hide': ['preacher_foot', 'preacher_base'], 'ok': ['right leg', 'right arm', 'piece of equipment']},
	'cable-crunch': {'view': (1, 0, 0.02), 'at': 0.65, **ON_CABLE},
	't-bar-row': {'view': (1, -0.10, 0.05), 'at': 0.85, 'bar': 2.6, 'fit': 'body', 'margin': 1.45, 'hide': ['landmine_foot', 'landmine_fork'], 'ok': ['right leg', 'right arm']},
	'hyperextension': {'view': (1, -0.10, 0.04), 'at': 0.1},
	'kettlebell-swing': {'view': (1, -0.25, 0.06), 'at': {'frame': 23}, 'ok': ['right leg']},
	'chest-fly-machine': {'view': (0.35, -1, 0.06), 'at': 0.35, 'hide': ['deck_frame', 'deck_stack', 'deck_rods', 'deck_wheels', 'deck_lifted', 'deck_hoist', 'deck_boom', 'deck_axle', 'back_pad'], 'ok': ['piece of equipment', 'right leg']},
	'chest-press-machine': {'view': (1, -0.20, 0.04), 'at': 0.8, 'hide': ['deck_', 'press_boom', 'press_axle'], 'ok': ['right arm', 'right leg', 'piece of equipment']},
	'hip-abduction-machine': {'view': (0.10, -1, 0.30), 'at': 0.95, 'hide': ['tower', 'abd_base', 'abd_foot'], 'ok': ['piece of equipment']},
	'lever-seated-calf-raise': {'view': (1, -0.10, 0.05), 'at': 0.9, 'plate': 0.7, 'ok': ['right leg', 'right arm', 'piece of equipment']},
	'hack-squat-machine': {'view': (1, -0.06, 0.04), 'at': {'frame': 43}, 'hide': ['hack_base', 'hack_cross', 'sled_weight', 'sled_horn'], 'ok': ['right leg', 'right arm', 'piece of equipment']},
	'rowing-machine': {'view': (1, -0.06, 0.06), 'at': 0.45, 'cable': 5, 'ok': ['plates']},
	'rowing-outdoor': {'view': (1, -0.06, 0.05), 'at': {'frame': 57}, 'grow': 0.012, 'fit': 'body', 'margin': 1.7, 'hide': ['water', 'scull_stay', 'scull_pin', 'scull_shoe', 'scull_bar', 'scull_rail', 'scull_carriage', 'scull_seat', 'oar_gate',
		'oar_grip.001', 'oar_loom.001', 'oar_ring.001', 'oar_button.001', 'oar_blade.001']},
	'swimming': {'view': (1, 0.10, 0.10), 'at': {'frame': 64}, 'hide': ['water_top', 'water_front', 'water_back', 'water_edge', 'water_drops', 'water_foam'], 'ok': ['right arm', 'right leg']},
	'farmers-walk': {'view': (1, -0.45, 0.06), 'at': {'frame': 20}, **DUMBBELLS, 'hide': ['slope']},
	'walking-lunge': {'view': (1, -0.10, 0.05), 'at': {'frame': 206}, 'hide': ['slope']},
	'hiking': {'view': (1, -0.05, 0.04), 'at': {'frame': 1}, 'hide': ['slope']},
	'stair-up': {'view': (1, -0.05, 0.04), 'at': {'frame': 42}, 'fit': 'body', 'margin': 1.3},
	'stair-climber': {'view': (1, 0.30, 0.05), 'at': {'frame': 2}, 'fit': 'body', 'margin': 1.3, 'hide': ['climb_back', 'climb_base', 'climb_drum', 'climb_inside', 'climb_side', 'climb_far_side'], 'ok': ['piece of equipment']},
	'lever-stepper': {'view': (1, -0.60, 0.05), 'at': {'frame': 1}, 'hide': ['step_base', 'step_foot']},
	'walking': {'view': (1, -0.05, 0.04), 'at': {'frame': 2}, 'hide': ['slope']},
	'walking-on-treadmill': {'view': (1, -0.05, 0.04), 'at': {'frame': 2}},
	'walking-on-incline-treadmill': {'view': (1, -0.05, 0.04), 'at': {'frame': 2}, 'hide': ['tread_lift', 'tread_base']},
	'running': {'view': (1, -0.05, 0.04), 'at': {'frame': 22}, 'hide': ['slope']},
	'run-on-treadmill': {'view': (1, -0.05, 0.04), 'at': {'frame': 22}},
	'side-lunge': {'view': (0, -1, 0.06), 'at': {'frame': 47}},
	'step-up-on-chair': {'view': (1, -0.10, 0.06), 'at': {'frame': 60}, 'ok': ['torso']},
	'jumping-jack': {'view': (0, -1, 0.04), 'at': {'frame': 13}},
	'mountain-climber': {'view': (1, -0.05, 0.05), 'at': {'frame': 1}, 'ok': ['right arm']},
	'clean-and-press-barbell': {'view': (0, -1, 0.04), 'at': {'frame': 84}, **FRONT, 'plates_at': 0.6, 'bar': 2.2, **TORSO},
	'burpee': {'view': (0.9, -1, 0.05), 'at': {'frame': 210}},
	'jump-squat': {'view': (1, -0.25, 0.05), 'at': {'frame': 14}, 'ok': ['right leg', 'right arm']},
	'jump-rope': {'view': (0.12, -1, 0.04), 'at': {'frame': 17}, 'grow': 0.013, 'ok': ['piece of equipment']},
	'single-leg-squat': {'view': (1, -0.12, 0.05), 'at': {'frame': 61}, 'ok': ['right arm']},
	'v-up': {'view': (1, -0.08, 0.04), 'at': 0.95, 'hide': ['mat'], 'ok': ['right arm', 'right leg']},
	'ab-wheel-rollout': {'view': (1, -0.10, 0.05), 'at': 0.35, 'wheel': 1.5, 'ok': ['right arm', 'right leg', 'piece of equipment']},
	'nordic-hamstring-curl': {'view': (1, -0.10, 0.05), 'at': {'frame': 70}},
	'pike-push-up': {'view': (1, -0.08, 0.04), 'at': 0.1, 'ok': ['right arm', 'right leg']},
	'thoracic-bridge': {'view': (1, -0.10, 0.05), 'at': {'frame': 68}, 'hide': ['mat'], 'ok': ['right leg', 'right arm']},
	'seated-shoulder-flexor-stretch-bent-knee': {'view': (1, -0.05, 0.04), 'at': {'frame': 60}, 'hide': ['mat'], 'ok': ['right leg', 'right arm']},
	'crunch': {'view': (1, -0.15, 0.06), 'at': {'frame': 41}, 'hide': ['mat'], 'ok': ['right leg', 'right arm']},
	'glute-bridge': {'view': (1, -0.12, 0.05), 'hide': ['mat'], 'ok': ['right leg', 'right arm']},
	'chest-fly-dumbbell': {'view': (0, -1, 0.45), 'at': 0.75, **DUMBBELLS, 'hide': ['bench_feet', 'bench_frame', 'bench_head_leg'], 'ok': ['piece of equipment']},
	'overhead-tricep-extension-dumbbell': {'view': (0.25, -1, 0.04), 'at': 0.2, **DUMBBELLS, **TORSO, 'ok': ['head']},
	'kickback-dumbbell': {'view': (1, 0.05, 0.05), **DUMBBELLS, 'ok': ['right arm', 'right leg']},
	'squat': {'view': (1, -0.12, 0.05), 'at': {'frame': 52}, 'ok': ['right arm', 'right leg']},
	'reverse-lunge': {'view': (1, -0.35, 0.08), 'at': {'frame': 127}},
	'wide-hand-push-up': {'view': (0.30, -1, 0.16), 'at': {'frame': 1}, 'ok': ['right leg', 'left leg']},
	'close-grip-push-up': {'view': (1, -0.10, 0.06), 'at': 0.55, 'ok': ['right arm', 'right leg', 'torso']},
	'diamond-push-up': {'view': (0.30, -1, 0.22), 'at': {'frame': 1}},
	'leg-extension-machine': {'view': (1, -0.10, 0.04), 'at': 0.8, 'hide': ['tower', 'leg_base', 'leg_grip', 'leg_back_post', 'leg_wheel', 'leg_foot'], 'ok': ['right leg', 'right arm']},
	'leg-curl-machine': {'view': (1, 0.10, 0.05), 'at': 0.7, 'hide': ['tower', 'leg_base', 'leg_grip', 'leg_wheel', 'leg_foot'], 'ok': ['right leg', 'right arm']},
	'leg-press-machine': {'view': (1, -0.02, 0.03), 'at': 0.6, 'hide': ['press_stand', 'press_base', 'press_low', 'press_cross', 'press_top', 'press_grip', 'press_back_post', 'press_back_rail', 'press_seat_post', 'sled_cross', 'sled_arm'],
		'ok': ['torso', 'right leg', 'right arm', 'piece of equipment']},
	'tricep-pushdown-cable': {'view': (1, -0.30, 0.05), 'at': 0.3, **ON_CABLE, 'cut': 0.75, 'ok': ['right arm', 'piece of equipment']},
	'face-pull-cable': {'view': (1, -0.45, 0.04), 'at': 0.62, **ON_CABLE, 'cut': 0.95, 'margin': 1.5, 'ok': ['right arm', 'piece of equipment']},
	'seated-row-cable': {'view': (1, -0.12, 0.05), 'at': 0.55, **ON_CABLE, 'hide': ['tower', 'low', 'row_post', 'row_axle', 'row_base'], 'ok': ['right leg', 'plates']},
	'front-squat-barbell': {'view': (0, -1, 0.06), 'at': {'frame': 65}, **FRONT, 'ok': ['piece of the bar']},
	'dumbbell-row': {'view': (1, -0.10, 0.06), **DUMBBELLS},
	'reverse-fly-dumbbell': {'view': (0.35, -1, 0.10), **DUMBBELLS},
	'hanging-leg-raise': {'view': (1, -0.55, 0.06), **RIG, 'tuck': False, 'bar': 2.6, 'rig_width': 0.8},
	'russian-twist': {'view': (1, -0.45, 0.10), 'at': {'frame': 1}, 'hide': ['mat'], 'ok': ['right leg']},
	'push-up': {'view': (1, -0.22, 0.10), 'at': {'frame': 1}},
	'plank': {'view': (1, -0.30, 0.10), 'at': {'frame': 1}, 'ok': ['right arm']},
	'shrug-barbell': {'view': (0, -1, 0.04), **FRONT, 'cut': 0.72, 'traps': 0.13},
	'shrug-dumbbell': {'view': (0, -1, 0.04), **DUMBBELLS, 'cut': 0.72, 'traps': 0.13},
	'incline-bench-press-dumbbell': {'view': (1, -0.75, 0.22), 'at': 0.35, 'dumbbell': 1.25},
	'decline-bench-press-barbell': {'view': (1, -0.50, 0.22), 'at': {'frame': 1}, **ANGLED, 'hide': ['ankle_', 'knee_axle', 'roller_post'], 'ok': ['right leg']},
	'skullcrusher-barbell': {'view': (1, -1.0, 0.45), 'at': 0.55, **ANGLED, 'plate': 1.2},
	'arnold-press': {'view': (0.75, -1, 0.06), 'at': 0, 'dumbbell': 1.1, **TORSO},
	'lateral-raise-cable': {'view': (0, -1, 0.05), 'at': 0.95, **ON_CABLE, 'cut': 0.75},
	'split-squat': {'view': (1, -0.15, 0.05), 'at': {'frame': 54}},
	'sumo-squat': {'view': (0, -1, 0.05), 'at': {'frame': 52}},
	'wide-grip-pull-up': {'view': (0, 1, 0.04), 'at': 0.45, 'bar': 2.6, **RIG, 'tuck': False, 'cut': 1.25},
	'chin-ups-neutral': {'view': (1, -0.62, 0.06), 'at': 0.6, **RIG, 'hide': ['rig_post', 'rig_arm', 'rig_stay', 'rig_foot', 'rig_brace', 'rig_tie', 'rig_top', 'rig_bar'], 'grow': 0.024},
	'hammer-curl-cable': {'view': (0.75, -1, 0.08), 'at': 0.75, **ON_CABLE, 'cut': 0.80},
	'palms-in-incline-bench-press': {'view': (1, -0.75, 0.22), 'at': 0.35, 'dumbbell': 1.25},
	'dumbbell-incline-one-arm-hammer-press': {'view': (1, -0.75, 0.22), 'at': 0.35, 'dumbbell': 1.35},
	'dumbbell-decline-one-arm-hammer-press': {'view': (1, -0.50, 0.22), 'at': 0.2, 'hide': ['ankle_', 'knee_axle', 'roller_post']},
	'dumbbell-side-bend': {'view': (0, -1, 0.04), 'at': 1, 'cut': 0.55},
	'l-pull-up': {'view': (1, -0.45, 0.06), 'at': 0.95, 'bar': 2.6, 'rig_width': 0.8, **RIG, 'tuck': False, 'ok': ['right leg']},
	'commando-pull-up': {'view': (1, -0.30, 0.05), 'at': {'frame': 34}, 'bar': 2.6, 'rig_width': 0.9, **RIG, 'tuck': False, 'ok': ['right arm', 'right leg']},
	'single-leg-squat-with-support': {'view': (1, -0.30, 0.05), 'at': {'frame': 57}, 'ok': ['right arm']},
	'alternate-lying-floor-leg-raise': {'view': (1, -0.05, 0.04), 'at': 0.95, 'hide': ['mat']},
	'lying-scissor-kick': {'view': (1, -0.05, 0.04), 'at': 0.95, 'hide': ['mat']},
	'front-plank-with-leg-lift': {'view': (1, -0.10, 0.05), 'at': 0.95},
	'front-plank-toe-tap': {'view': (1, -0.45, 1.0), 'at': {'frame': 32}},
	'shoulder-tap-push-up': {'view': (1, -0.25, 0.08), 'at': {'frame': 228}, 'ok': ['right leg']},
	'triceps-press': {'view': (1, -0.12, 0.04), 'at': 0.6, 'bar': 3.5, 'hide': ['rig_tie', 'rig_post', 'rig_foot']},
	'bench-dip-on-floor': {'view': (1, -0.12, 0.05), 'at': {'frame': 34}, 'bench_length': 0.45, 'ok': ['right leg']},
	'bodyweight-single-leg-deadlift': {'view': (1, 0, 0.03), 'at': {'frame': 73}},
	'suspended-row': {'view': (1, -0.12, 0.04), 'at': {'frame': 18}, 'hide': ['rig_'], 'grow': 0.008, 'fit': 'body', 'margin': 1.35, 'ok': ['right leg', 'right arm']},
	'sissy-squat': {'view': (1, -0.75, 0.04), 'at': {'frame': 58}, 'hide': ['post_foot']},
	'elbow-up-and-down-dynamic-plank': {'view': (1, -0.40, 0.05), 'at': {'frame': 86}},
	'calf-raise-machine': {'view': (1, 0.10, 0.04), 'at': 0.95, 'hide': ['stand_stack', 'stand_rod', 'stand_lifted', 'stand_tie', 'carriage_rod', 'carriage_link'], 'ok': ['right leg', 'right arm', 'piece of equipment']},
	'barbell-standing-calf-raise': {'view': (0, 1, 0.05), 'at': 1, **FRONT},
	'one-leg-floor-calf-raise': {'view': (1, 0.25, 0.04), 'at': 1, 'top': 0.95},
	'dumbbell-single-leg-calf-raise': {'view': (-1, 0.20, 0.04), 'at': 1, 'top': 1.02, 'dumbbell': 1.25, 'hide': ['post', 'post_foot'], 'ok': ['left arm']},
	'seated-calf-raise-barbell': {'view': (1, -0.35, 0.08), 'at': 1, **ANGLED, 'bench_length': 0.6, 'ok': ['right leg', 'right arm']},
	'dumbbell-stiff-leg-deadlift': {'view': (1, -0.03, 0.04), 'at': 1, 'ok': ['right leg', 'right arm']},
	'cross-body-hammer-curl': {'view': (0.15, -1, 0.06), 'at': 0.95, **DUMBBELLS, **TORSO},
	'incline-push-up': {'view': (1, -0.20, 0.06), 'at': 0.1, 'bench_length': 0.6, 'ok': ['right leg', 'right arm']},
	'decline-push-up': {'view': (1, -0.10, 0.06), 'at': 0.45, 'ok': ['right leg', 'right arm']},
	'elevated-push-up': {'view': (1, -0.35, 0.12), 'at': 0.55, 'ok': ['right leg']},
	'flutter-kicks': {'view': (1, -0.05, 0.04), 'at': {'frame': 1}, 'hide': ['mat'], 'ok': ['right arm']},
	'donkey-calf-raise': {'view': (1, 0.10, 0.05), 'at': 1, 'ok': ['right leg', 'right arm']},
	'push-up-on-forearms': {'view': (1, -0.12, 0.05), 'at': 1, 'ok': ['right leg', 'right arm']},
	'cobra-push-up': {'view': (1, -0.12, 0.05), 'at': 1, 'ok': ['right leg', 'right arm']},
	'pike-to-cobra-push-up': {'view': (1, -0.08, 0.04), 'at': {'frame': 125}, 'ok': ['right leg', 'right arm']},
	'kneeling-push-up-to-child-pose': {'view': (1, -0.10, 0.05), 'at': {'frame': 98}, 'ok': ['right leg', 'right arm']},
	'kneeling-rotational-push-up': {'view': (1, -0.50, 0.06), 'at': {'frame': 96}, 'ok': ['right leg']},
	'sliding-floor-bridge-curl-towel': {'view': (1, -0.10, 0.06), 'at': {'frame': 72}, 'hide': ['mat'], 'grow': 0.014, 'ok': ['right leg', 'right arm']},
	'walking-high-knees-lunge': {'view': (1, -0.25, 0.05), 'at': {'frame': 192}, 'hide': ['slope']},
	'squat-thrust': {'view': (1, 0, 0.04), 'at': {'frame': 97}, 'ok': ['right leg', 'right arm']},
	'dumbbell-burpee': {'view': (1, -0.45, 0.08), 'at': {'frame': 100}, 'dumbbell': 1.25, 'ok': ['right leg']},
	'dumbbell-jumping-squat': {'view': (0.35, -1, 0.05), 'at': {'frame': 3}, 'dumbbell': 1.35},
	'dumbbell-clean-and-press': {'view': (0.35, -1, 0.05), 'at': {'frame': 42}, 'dumbbell': 1.25},
	'cycling-indoor': {'view': (1, -0.10, 0.05), 'at': {'frame': 22}, 'hide': ['spin_bike_console', 'spin_bike_saddle'], 'ok': ['right arm']},
	'cycling-outdoor': {'view': (1, -0.08, 0.04), 'at': {'frame': 22}, 'hide': ['road_bike_spokes', 'road_bike_chain', 'road_bike_brake', 'road_bike_saddle', 'road_bike_tape', 'road_bike_hood', 'slope'], 'grow': 0.008, 'ok': ['right arm']},
	'assault-bike-run': {'view': (1, -0.30, 0.05), 'at': {'frame': 40}, 'hide': ['air_bike_rod', 'air_bike_console', 'air_bike_crank', 'air_bike_saddle']},
	'elliptical': {'view': (1, -0.12, 0.05), 'at': {'frame': 10}, 'hide': ['elliptical_handlebar', 'elliptical_console', 'elliptical_crank']},
	'wall-sit': {'view': (1, 0, 0.03), 'at': {'frame': 60}, 'ok': ['right leg', 'right arm']},
	'downward-facing-dog': {'view': (1, -0.10, 0.04), 'at': {'frame': 60}, 'ok': ['right leg', 'right arm']},
	# From the other side than the glute bridge, which looks the same.
	'bridge-pose-setu-bandhasana': {'view': (-1, -0.12, 0.05), 'at': {'frame': 60}, 'hide': ['mat'], 'ok': ['left leg', 'left arm']},
	'l-sit-on-floor': {'view': (1, -0.10, 0.05), 'at': {'frame': 60}, 'hide': ['mat'], 'ok': ['right leg', 'right arm']},
	'lying-leg-raise-and-hold': {'view': (1, -0.45, 0.10), 'at': {'frame': 60}, 'hide': ['mat']},
	'calf-stretch-rope': {'view': (1, -0.15, 0.06), 'at': {'frame': 60}, 'hide': ['mat'], 'ok': ['right leg', 'right arm']},
	'seated-straight-leg-calf-stretch': {'view': (1, -0.08, 0.05), 'at': {'frame': 60}, 'hide': ['mat'], 'ok': ['right leg', 'right arm']},
	'neck-side-stretch': {'view': (0, -1, 0.04), 'at': {'frame': 60}, 'cut': 0.75},
	'forward-flexion-neck-stretch': {'view': (1, 0, 0.03), 'at': {'frame': 60}, 'cut': 1.05},
	'front-and-back-neck-stretch': {'view': (1, 0, 0.03), 'at': {'frame': 1}, 'cut': 1.05},
	'rotating-neck-stretch': {'view': (0.60, -1, 0.04), 'at': {'frame': 48}, 'cut': 1.05},
	'side-wrist-pull-stretch': {'view': (-1, -0.25, 0.04), 'at': {'frame': 60}, 'cut': 0.93},
	'seated-shoulder-flexor-stretch': {'view': (-0.10, -1, 0.04), 'at': {'frame': 60}, 'hide': ['mat'], 'cut': 0.30},
	'calves-stretch': {'view': (-1, 0, 0.03), 'at': {'frame': 60}},
	'peroneals-stretch': {'view': (0.6, -1, 0.10), 'at': {'frame': 60}, 'hide': ['mat']},
	'supination-bar-suspension-stretch': {'view': (1, 0, 0.03), 'at': {'frame': 60}, 'bar': 2.6, 'hide': ['rig_stay', 'rig_brace', 'rig_tie'], 'ok': ['right leg', 'right arm']},
	'circles-arm': {'view': (0.25, -1, 0.04), 'at': {'frame': 46}, 'cut': 0.93},
	'circles-knee-stretch': {'view': (-1, -0.45, 0.05), 'at': {'frame': 30}},
	'front-toe-touching': {'view': (1, -0.10, 0.04), 'at': {'frame': 70}, 'ok': ['right leg', 'right arm']},
	'side-toe-touching': {'view': (0.10, -1, 0.04), 'at': {'frame': 48}},
	'standing-arms-flinging': {'view': (1, -0.10, 0.03), 'at': {'frame': 74}, 'ok': ['right leg', 'right arm']},
	'seated-flexion-extension-neck': {'view': (1, -0.15, 0.04), 'at': {'frame': 58}, 'hide': ['bench_frame', 'bench_leg', 'bench_foot'], 'ok': ['right leg', 'right arm']},
	'wrist-circles': {'view': (0.30, -1, 0.20), 'at': {'frame': 22}, 'top': 1.32, 'cut': 0.93},
	# A lone forearm: the only way to see at 56 px what a wrist does.
	'wrist-flexion-articulations': {'view': (1, -0.75, 0.12), 'at': 1, 'only': ['left arm'], 'top': 1.40, 'cut': 0.60, 'dumbbell': 1.1},
	'wrist-extension-articulations': {'view': (1, -0.35, 0.12), 'at': 1, 'only': ['left arm'], 'top': 1.40, 'cut': 0.60, 'dumbbell': 1.1},
	'forearm-supination-articulations': {'view': (1, -0.35, 0.10), 'at': 0.25, 'only': ['left arm'], 'top': 1.40, 'cut': 0.60, 'dumbbell': 1.1},
	'one-arm-wrist-curl': {'view': (1, -0.55, 0.12), 'at': 1, 'dumbbell': 1.2, 'cut': 0.30, 'hide': ['bench']},
	'one-arm-reverse-wrist-curl': {'view': (1, -0.55, 0.12), 'at': 0, 'dumbbell': 1.2, 'cut': 0.30, 'hide': ['bench']},
	'feet-ankles-stretch': {'view': (1, -0.45, 0.10), 'at': 1, 'only': ['left leg', 'right leg'], 'ahead': 0.60, 'hide': ['mat']},
	'feet-ankles-rotation-stretch': {'view': (1, -0.35, 0.06), 'at': {'frame': 25}, 'hide': ['mat']},
	'ankle-plantar-flexion-articulations': {'view': (1, 0.35, 0.06), 'at': 1, 'top': 0.62},
	'ankle-dorsal-flexion-articulations': {'view': (1, -0.25, 0.05), 'at': 1, 'top': 0.62},
	'triceps-dips-floor': {'view': (1, -0.12, 0.05), 'at': {'frame': 38}, 'ok': ['right leg', 'right arm']},
	'single-leg-deadlift-arm-extended': {'view': (-1, -0.25, 0.10), 'at': {'frame': 73}},
	'alternate-punching': {'view': (1, -0.40, 0.04), 'at': {'frame': 81}},
	'left-hook-boxing': {'view': (0.3, -1, 0.05), 'at': {'frame': 50}, 'cut': 0.85},
	'right-hook-boxing': {'view': (-0.3, -1, 0.05), 'at': {'frame': 34}, 'cut': 0.85},
	'right-cross-boxing': {'view': (-1, -0.12, 0.04), 'at': {'frame': 44}, 'ok': ['left arm']},
	'butt-kicks': {'view': (1, 0, 0.04), 'at': {'frame': 46}, 'ok': ['right arm', 'right leg']},
	'clap-push-up': {'view': (1, -0.45, 0.08), 'at': {'frame': 39}, 'ok': ['right leg']},
	'handstand-push-up': {'view': (1, 0.25, 0.04), 'at': {'frame': 42}, 'ok': ['right leg', 'right arm']},
	'superman-row-towel': {'view': (1, -0.25, 1.4), 'at': 0.5, 'grow': 0.010},
	'jump-split-dumbbell': {'view': (1, -0.10, 0.04), 'at': {'frame': 2}, 'ok': ['right arm', 'right leg'], 'dumbbell': 1.35},
	'jump-split': {'view': (1, -0.10, 0.04), 'at': {'frame': 2}, 'ok': ['right arm', 'right leg']},
	'jumping-pistol-squat': {'view': (-1, -0.15, 0.04), 'at': {'frame': 34}, 'ok': ['left arm', 'left leg']},
	'quick-feet': {'view': (0.6, -1, 0.04), 'at': {'frame': 3}},
}


def frame(slug: str) -> int:
	"""The frame of the loop to draw, counted from 1 like Blender's."""
	at = ICONS[slug].get('at', 1)
	if isinstance(at, dict):
		return at['frame']
	s = choreo.EXERCISES[slug].tempo
	return int(np.abs(s[:np.argmax(s) + 1] - at).argmin()) + 1


def tucked(slug: str, folder: Path) -> Path:
	"""The exercise with the knees bent: straight legs under a bar look like someone standing behind it."""
	dangle = rig.Body.dangle
	rig.Body.dangle = lambda self, side, **_: dangle(self, side, thigh=38, knee=100, spread=9, point=35)
	try:
		pipeline.run_author(folder, slug, specs.load(slug))
	finally:
		rig.Body.dangle = dangle
	return folder


def render(slug: str, loop: Path, blender: str, script: Path, body: Path, equipment: Path, folder: Path) -> dict:
	"""The passes of blender/icon.py as one scene: part, depth, body_depth."""
	job = {k: v for k, v in ICONS[slug].items() if k not in ('at', 'ok', 'join', 'tuck')}
	if ICONS[slug].get('tuck'):
		loop = tucked(slug, folder)
	if 'only' in job:
		job['only'] = [k for k, name in PARTS.items() if name in job['only']]
	job |= {'dir': str(loop), 'spec': str(specs.SPECS / f'{slug}.json'), 'body': str(body), 'equipment': str(equipment), 'out': str(folder / 'icon'), 'frame': frame(slug)}
	(folder / 'job.json').write_text(json.dumps(job))
	p = subprocess.run([blender, '-b', '--factory-startup', '-P', str(script), '--', str(folder / 'job.json')], capture_output=True, text=True)
	if not (folder / 'icon-hands-depth.png').exists():
		raise RuntimeError(f'{slug}: Blender could not render the icon\n{(p.stdout + p.stderr)[-2000:]}')
	rows = json.loads((folder / 'icon.json').read_text())
	plain, hands = (_read(folder / f'icon{tag}', *rows) for tag in ('', '-hands'))
	# Hands a step closer win against the bar, but must not look detached from their own arm.
	same = is_body(plain['part']) == is_body(hands['part'])
	hands['body_depth'] = np.where(same, plain['depth'], np.where(is_body(hands['part']), hands['depth'] + HANDS, hands['depth'])).astype(np.float32)
	return _square(hands)


def is_body(part: np.ndarray) -> np.ndarray:
	return (part > 0) & (part < BAR)


def _read(path: Path, top: float | None, cut: float | None, ahead: float | None = None, rightwards: bool = False) -> dict:
	part, depth = (cv2.imread(f'{path}-{k}.png', cv2.IMREAD_UNCHANGED) for k in ('part', 'depth'))
	there = part[..., 3] > 3e4
	if cut is not None:
		there[int(np.clip(cut, 0, 1) * len(there)):] = False
	if top is not None:
		there[:int(np.clip(top, 0, 1) * len(there))] = False
	if ahead is not None:
		x = int(np.clip(ahead, 0, 1) * len(there))
		there[:, slice(None, x) if rightwards else slice(x, None)] = False
	return {'part': np.where(there, np.round(part[..., 0] / 4096), 0).astype(int), 'depth': np.where(there, depth[..., 0] / 65535 * 6 + 3, 99).astype(np.float32)}


def _square(scene: dict, margin: float = 0.03) -> dict:
	"""Cropped to what is there, back at 1024 px."""
	y, x = np.nonzero(scene['part'])
	side = int(max(np.ptp(x), np.ptp(y)) * (1 + 2 * margin))
	top, left = ((v.min() + v.max()) // 2 + side - side // 2 for v in (y, x))
	out = {}
	for k, v in scene.items():
		v = np.pad(v, side, constant_values=0 if k == 'part' else 99)[top:top + side, left:left + side]
		out[k] = cv2.resize(v.astype(np.float32), (1024, 1024), interpolation=cv2.INTER_NEAREST)
	out['part'] = np.round(out['part']).astype(int)
	return out


def _disc(r: int) -> np.ndarray:
	return cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1,) * 2)


def _blur(m: np.ndarray, sigma: float) -> np.ndarray:
	return cv2.GaussianBlur(m.astype(np.float32), (0, 0), sigma)


def gaps(scene: dict, join: bool) -> np.ndarray:
	"""Where something further back ends short of what stands in front of it."""
	part, depth, own = scene['part'], scene['depth'], scene['body_depth']
	there, body = part > 0, is_body(part)
	gear = there & ~body
	gap = there & (own - cv2.erode(own, _disc(GAP)) > STANDS_CLEAR)
	if join:
		iron = np.isin(part, (BAR, PLATES))
		others = np.where(iron, 99, depth).astype(np.float32)
		gap &= ~(iron & ~(depth - cv2.erode(others, _disc(GAP)) > STANDS_CLEAR))
	for far, near in ((body, gear), (gear, body)):  # two colours never touch, however little lies between them
		gap |= far & (depth - cv2.erode(np.where(near, depth, 99).astype(np.float32), _disc(GAP)) > 0.002)
	return gap


def _round(m: np.ndarray, least: int = 1300) -> np.ndarray:
	"""Softened corners, and no specks or pinholes."""
	m = cv2.morphologyEx((_blur(m, 4) > 0.5).astype(np.uint8), cv2.MORPH_OPEN, _disc(7)) > 0
	for holes in (False, True):
		_, label, stats, _ = cv2.connectedComponentsWithStats((m ^ holes).astype(np.uint8), connectivity=4)
		m = m ^ np.isin(label, np.nonzero(stats[1:, 4] < least)[0] + 1)
	return m


def compose(scene: dict, join: bool) -> tuple[np.ndarray, np.ndarray]:
	"""(figure, equipment) as masks."""
	gap, body = gaps(scene, join), is_body(scene['part'])
	return _round(body & ~gap), _round((scene['part'] > 0) & ~body & ~gap)


def check(scene: dict, figure: np.ndarray, gear: np.ndarray) -> list[str]:
	"""What the render shows but the icon has lost. An icon can pass and still look wrong: look at it too."""
	lost = []
	part = scene['part']
	for k, name in PARTS.items():
		m, drawn = part == k, figure if k < BAR else gear
		if m.sum() < (5000 if k < BAR else 1500):
			continue
		share = (drawn & m).sum() / m.sum()
		if share < (0.5 if k < BAR else 0.45):
			lost.append(f'{name}: only {share:.0%} of it is drawn')
		if k in (BAR, 10):
			count, label, stats, _ = cv2.connectedComponentsWithStats(m.astype(np.uint8))
			for i in range(1, count):
				if stats[i, 4] > 1400 and (gear & (label == i)).sum() < 0.35 * stats[i, 4]:
					lost.append(f"piece of {'the bar' if k == BAR else 'equipment'} missing")
	if not figure.any():
		lost.append('no figure')
	return lost


def draw(slug: str, out: Path, loop: Path, **tools) -> list[str]:
	"""Write the sprite; returns what the checks found."""
	with tempfile.TemporaryDirectory(prefix='icon-') as tmp:
		scene = render(slug, loop, folder=Path(tmp), **tools)
	masks = compose(scene, ICONS[slug].get('join', False))
	small = [cv2.resize(_blur(m, 1.2), (SPRITE, SPRITE), interpolation=cv2.INTER_AREA) for m in masks]
	alpha = (np.hstack(small) * 255).round().astype(np.uint8)
	cv2.imwrite(str(out), np.dstack([np.zeros((*alpha.shape, 3), np.uint8), alpha]), [cv2.IMWRITE_WEBP_QUALITY, 101])
	return [x for x in check(scene, *masks) if not x.startswith(tuple(ICONS[slug].get('ok', ())) or ('\0',))]


TRACED = 512  # the square that the traced outlines are drawn in: whole numbers are fine enough there


def trace(sprite: Path) -> tuple[str, str]:
	"""The figure and its equipment as SVG path data, from the sprite of draw(). Outlines are sharp at any size and a fifth as big."""
	alpha = cv2.imread(str(sprite), cv2.IMREAD_UNCHANGED)[..., 3]
	found = []
	for half in (alpha[:, :SPRITE], alpha[:, SPRITE:]):
		big = cv2.resize(half, (2 * TRACED, 2 * TRACED), interpolation=cv2.INTER_CUBIC)
		# potrace reads black as ink and puts y upwards: handed over upside down, it comes out the right way round.
		ink = np.flipud(np.where(big > 127, 0, 255).astype(np.uint8))
		bitmap = f'P5 {2 * TRACED} {2 * TRACED} 255\n'.encode() + ink.tobytes()
		svg = subprocess.run(['potrace', '-s', '--flat', '-u', '0.5', '-t', '30', '-a', '1.15', '-O', '1.0', '-o', '-', '-'], input=bitmap, capture_output=True, check=True).stdout.decode()
		found.append(re.sub(r' ?([A-Za-z-]) ?', r'\1', ' '.join(' '.join(re.findall(r' d="([^"]*)"', svg)).split())))
	return found[0], found[1]


def sheet(sprites: dict[str, Path]) -> str:
	"""All icons in one SVG: a list of two hundred of them is one request. Each has two outlines, '<id>' and '<id>.gear', coloured by the page."""
	paths = []
	for slug, sprite in sorted(sprites.items()):
		for name, d in zip((slug, f'{slug}.gear'), trace(sprite)):
			if d:
				paths.append(f'<path id="{name}" d="{d}"/>')
	return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {TRACED} {TRACED}"><defs>\n' + '\n'.join(paths) + '\n</defs></svg>\n'
