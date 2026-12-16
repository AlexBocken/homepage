"""Rowing a single scull: the measures of the boat, and two filmed strokes with each joint's own curve.

The strokes are those of the rowing machine's clip (yt-rowing-1), the second and third of four. Legs, trunk, chest, head and arms
each keep the curve they were filmed with; the way back is slowed down more than the drive. `uv run python -m lib.sculling` measures them
again -> sculling.json, reading it needs no footage. What the oars do is ours: the clip shows a machine.

Metres, clip coordinates (+Y up, the rower faces +Z, towards the stern), as seen from the boat. An oar's angle is 0 square to the boat
and positive with the hands forward. Kept free of scipy at the top: Blender's bundled Python only has numpy.
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np

from . import waves

FILE = Path(__file__).with_name('sculling.json')
RATE = 20  # numbers per second and curve

WATER = 0.255  # height of its surface: the seat is 17 cm above it
PIN = (0.80, 0.574, 0.30)  # where an oar turns: from the midline, height, depth
APART = 0.015  # the left oarlock is higher by this and the right one lower, so that the left hand passes over the right one
INBOARD = 0.77  # from the pin to the middle of the hand
# Real sculls are 2 m outboard. In a square picture that makes the rower tiny, so these are shorter; the angles are the real ones.
OUTBOARD = 1.08  # from the pin to the middle of the blade
BLADE = (0.38, 0.18)  # length and height
ANKLE = 0.4986  # depth of the ankles, which the stretcher holds
SURGE = 0.13  # how much of the rower's way on the slide the boat makes against him, seen from the bank. In reality it is most of it.
DEEP, CLEAR = -0.085, 0.080  # the blade's middle against the water, in the drive and on the way back

PACE, DRAG, BOAT, ROWER = 1.9, 3.5, 17.0, 85.0  # an easy paddle, m/s; newtons at 1 m/s; kilograms, the boat with its oars

# In frames of the clip: the hands farthest forward, farthest back, and so on.
TURNS = (74, 102, 140, 168, 209)
SLOWER = (1.10, 1.50)  # the drive, and the way back


def stored() -> dict:
	return json.loads(FILE.read_text())


def _soft(x):
	x = np.clip(x, 0, 1)
	return x * x * x * (x * (6 * x - 15) + 10)


def _since(t, at: float, seconds: float):
	"""Time since a moment that comes once per loop, between -seconds / 2 and seconds / 2."""
	return (t - at + seconds / 2) % seconds - seconds / 2


def phases(frames: int) -> tuple[np.ndarray, np.ndarray]:
	"""(wet, feather) over the loop: 1 with the blade in the water, and 1 with the blade flat.

	It drops in as the hands turn around, comes out square at the end of the drive and only then turns flat, and is square again
	well before the next catch. The second stroke is a little different."""
	s = stored()
	T = s['seconds']
	t = np.arange(frames) * T / frames
	wet, flat = np.zeros(frames), np.zeros(frames)
	for k, (catch, finish) in enumerate(s['strokes']):
		late = 0.015 * k
		middle = (catch + finish) / 2
		since = _since(t, middle, T)
		a, b = catch - middle, finish - middle
		wet += _soft((since - a + 0.10) / 0.17) * (1 - _soft((since - b + 0.07) / 0.17))
		following = s['strokes'][(k + 1) % len(s['strokes'])][0] + (T if k + 1 == len(s['strokes']) else 0)
		rest = (finish + following) / 2
		since = _since(t, rest, T)
		a, b = finish - rest, following - rest
		flat += _soft((since - a - 0.05) / (0.27 + late)) * (1 - _soft((since - b + 0.56 + late) / 0.40))
	return wet, flat


def turns(wet: np.ndarray, side: int, angle: np.ndarray) -> np.ndarray:
	"""Height of the middle of a blade, side 0 = left. Where the hands cross, the left blade is a little lower and its handle higher."""
	crossing = np.exp(-((np.degrees(angle) / 24) ** 2))
	return WATER + CLEAR + (DEEP - CLEAR) * wet - (1, -1)[side] * 0.012 * crossing


def pin(side: int) -> np.ndarray:
	s = (1, -1)[side]
	return np.array([s * PIN[0], PIN[1] + s * APART, PIN[2]])


def handle(side: int, angle: np.ndarray, blade: np.ndarray) -> np.ndarray:
	"""(T, 3) where the hand holds the oar, for its angle (rad) and the height of its blade."""
	p = pin(side)
	up = (p[1] - blade) / OUTBOARD
	level = np.sqrt(1 - up**2)
	return p + INBOARD * np.stack([-(1, -1)[side] * level * np.cos(angle), up, level * np.sin(angle)], axis=1)


def hull_speed(joints: dict[str, np.ndarray], surge: np.ndarray) -> np.ndarray:
	"""How fast the water passes (frames), m/s: by the momentum of boat and rower, from the filmed movement of the rower himself.

	He is five times as heavy as the boat. While the legs drive him to the bow he pushes the boat back under himself, and as he rolls to the stern it runs
	ahead below him: so it is slowest just after the catch and fastest on the way back, although the blades push in the drive. Their push and the drag of the
	water (as its speed squared) change the speed of both together. This is how it is measured in real single sculls too."""
	s = stored()
	T, frames = s['seconds'], len(surge)
	mid = lambda n: (joints[f'left_{n}'][:, 2] + joints[f'right_{n}'][:, 2]) / 2
	centre = 0.08 * joints['head'][:, 2] + 0.50 * (0.55 * joints['neck'][:, 2] + 0.45 * mid('hip')) + 0.06 * (mid('shoulder') + mid('elbow')) / 2 + 0.04 * (mid('elbow') + mid('wrist')) / 2 \
		+ 0.20 * (0.57 * mid('hip') + 0.43 * mid('knee')) + 0.12 * (0.57 * mid('knee') + 0.43 * mid('ankle'))
	change = lambda x: (np.roll(x, -1) - np.roll(x, 1)) / (2 * T / frames)
	slides = -change(centre - surge)  # towards the bow, seen from the boat
	wet, _ = phases(frames)
	both, power = np.zeros(frames), 1.0
	for _ in range(60):  # until it repeats, and the mean is as wanted
		v = both[-1] or PACE
		for k in range(frames):
			v += T / frames * (power * wet[k] - DRAG * v * v) / (BOAT + ROWER)
			both[k] = v
		power *= (PACE / both.mean()) ** 2
	speed = both - ROWER / (BOAT + ROWER) * (slides - slides.mean())
	return waves.SLOW * speed + change(surge)  # past the picture, in which the boat itself surges a little


def measure(clips: Path) -> dict:
	from scipy.interpolate import CubicSpline, PchipInterpolator
	from scipy.ndimage import gaussian_filter1d

	from . import filters, ground, metrics, pipeline, skeleton
	from .skeleton import J

	est = pipeline.load_estimate(clips / 'yt-rowing-1' / 'gvhmr.npz')
	q, pos = filters.resample(est['local_q'], est['root_pos'], est['fps'], 30.0)
	q, pos = ground.canonicalize(filters.smooth_rotations(q, 30.0), filters.smooth_positions(pos, 30.0), est['rest_joints'], {'mode': 'lowest', 'clearance_m': 0.02})
	j, _ = skeleton.fk(q, pos, est['rest_joints'])
	mid = lambda n: (j[:, J[f'left_{n}']] + j[:, J[f'right_{n}']]) / 2
	pitch = lambda a, b: np.degrees(np.unwrap(np.arctan2((b - a)[:, 2], (b - a)[:, 1])))
	low, chest, neck, head = (j[:, J[n]] for n in ('pelvis', 'spine3', 'neck', 'head'))
	raw = {'legs': np.linalg.norm(mid('hip') - mid('ankle'), axis=1), 'trunk': -pitch(low, chest), 'chest': -pitch(chest, neck), 'head': -pitch(neck, head), 'arms': metrics.series(j, 'elbow_flexion')}
	own = [0.0]
	for k, (a, b) in enumerate(zip(TURNS[:-1], TURNS[1:])):
		own.append(own[-1] + (b - a) / 30 * SLOWER[k % 2])
	seconds = own[-1]
	n = round(seconds * RATE)
	# The change from quick to slow is spread over the moments around each turn.
	ends = np.array(own)
	wide = np.r_[ends[:-1] - seconds, ends, ends[1:] + seconds]
	span = TURNS[-1] - TURNS[0]
	frames = np.r_[np.array(TURNS[:-1]) - span, TURNS, np.array(TURNS[1:]) + span]
	u = np.arange(n) / RATE * (seconds / (n / RATE))
	at = PchipInterpolator(wide, frames)(u)
	curves = {}
	for k, v in raw.items():
		c = CubicSpline(np.arange(len(v)), gaussian_filter1d(v, 1.0))
		x = c(at) - (c(TURNS[-1]) - c(TURNS[0])) * (np.arange(n) / n - 0.5)
		lo, hi = np.percentile(x, 8 if k == 'arms' else 1), np.percentile(x, 99.5)
		curves[k] = [round(float(z), 3) for z in gaussian_filter1d((x - lo) / (hi - lo), 0.8, mode='wrap')]
	return {'clip': 'yt-rowing-1', 'seconds': round(seconds, 4), 'strokes': [[round(own[0], 4), round(own[1], 4)], [round(own[2], 4), round(own[3], 4)]], 'curves': curves}


if __name__ == '__main__':
	found = measure(Path(__file__).resolve().parents[3] / 'motion-assets')
	FILE.write_text(json.dumps(found) + '\n')
	print(f"  {found['seconds']:.2f} s, {120 / found['seconds']:.0f} strokes a minute; catch and finish at {found['strokes']}")
