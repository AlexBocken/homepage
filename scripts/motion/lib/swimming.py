"""Front crawl as Katie Ledecky swims it: two whole strokes traced from a film, every joint with its own curve, left and right as filmed.

The film (swim-ledecky, her 800 m world record in Rio, 2016) was taken under water from beside her. First her left side is near (tracked as
yt-swimming-ledecky-1), then her right one (-2); in between it was slowed down, so that it shows about 120 moments of every real second. From it come pull,
glide and timing of both arms, the roll, the pitch of the trunk, when the face turns, and the kick of her left leg, one hard one in a stroke, as the left
hand takes hold of the water. She breathes to the right in every stroke, as that arm ends its pull.
Not filmed is the kick of the right leg: hers hardly moves, which looks as if it had been forgotten. Ours is made from her left one, somewhat smaller and
set to the moments in which the right hand takes hold of the water: the even kick of two beats to a stroke that most distance swimmers have.
The left leg and the roll are tracked points, the leg from the half that has it near. The tracker mixed up the arms, so these were traced by hand, every
eight to ten frames; the last bit of the right hand's push, which foam and the hip hide, is guessed. Each arm is once the near and once the far one: these are two different strokes, and the loop has both.
The camera looks up at her a little, and the picture leans; both are taken out by the lane ropes and by comparing the halves.
What is over the water can't be seen from below: an arm's way back through the air is from the CMU Graphics Lab motion capture database
(mocap.cs.cmu.edu, free to use; created with funding from NSF EIA-0196217), 126_11, set between leaving the water and coming back in as she does.
swimming.json holds what the motion needs; `uv run python -m lib.swimming` measures it again.
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
from scipy.interpolate import CubicSpline, PchipInterpolator
from scipy.ndimage import gaussian_filter1d

from . import mocap, moves

FILE = Path(__file__).with_name('swimming.json')
CLIP, AIR = 'yt-swimming-ledecky', '126_11'
RATE = 60  # numbers per second and curve
STROKE = 43.4 / 29.97  # seconds that a stroke of both arms took her, from the part of the film at real speed
SPEED = 0.8  # she races; shown at this share of her pace
LIFT = 0.12  # lengths of the arm: on his stool the man of the capture lets the hand hang long after the hip, in water it is out there
UPPER = 0.53  # share of the upper arm in an arm
UP = np.radians(15)  # how far up the camera looks
# Frames in which her left leg is bent most, before the hard kick: there a stroke begins. And how much the picture leans, by the lane ropes.
BEATS, LEAN = {1: (218, 392, 566), 2: (214, 371)}, {1: 7.0, 2: 8.0}
# Arms, as frame: shoulder, elbow, wrist in pixels. The first of each side was near the camera, the second far from it.
ARMS = {
	'left': ((1, {325: (480, 305, 388, 283, 293, 267), 333: (470, 325, 380, 297, 267, 278), 341: (487, 309, 351, 315, 241, 296), 349: (472, 312, 348, 323, 240, 303), 357: (478, 319, 359, 329, 245, 315),
		365: (480, 338, 350, 340, 235, 326), 379: (508, 343, 392, 332, 287, 334), 387: (495, 349, 377, 333, 278, 360), 395: (525, 343, 392, 346, 302, 400), 403: (530, 348, 400, 343, 320, 420), 411: (532, 342, 415, 352, 362, 448),
		419: (545, 338, 480, 378, 455, 455), 427: (540, 318, 555, 372, 508, 455), 435: (542, 307, 634, 325, 608, 440), 443: (545, 313, 652, 322, 705, 418)}),
		(2, {312: (782, 323, 897, 313, 1000, 288), 322: (793, 340, 910, 325, 1022, 295), 332: (790, 347, 925, 333, 1065, 312), 342: (817, 360, 942, 357, 1068, 338), 352: (830, 382, 955, 382, 1070, 380), 362: (840, 392, 960, 408, 1060, 420),
		372: (845, 395, 937, 437, 1002, 475), 379: (822, 412, 890, 474, 950, 532), 389: (800, 417, 815, 492, 852, 555), 399: (745, 418, 722, 487, 745, 535), 409: (772, 388, 675, 425, 640, 500), 419: (757, 368, 665, 403, 572, 455)})),
	'right': ((2, {222: (758, 325, 870, 285, 1005, 252), 232: (741, 338, 862, 297, 1017, 268), 242: (740, 342, 900, 309, 1037, 278), 252: (774, 320, 905, 310, 1037, 282), 262: (752, 310, 888, 316, 1022, 298), 272: (745, 325, 897, 310, 1025, 326),
		282: (740, 325, 885, 308, 990, 360), 292: (765, 320, 873, 335, 927, 400), 302: (760, 310, 790, 375, 825, 450), 312: (738, 285, 672, 315, 700, 430), 322: (722, 285, 617, 298, 597, 405), 328: (724, 286, 612, 292, 556, 350)}),
		(1, {229: (523, 348, 400, 338, 300, 328), 237: (525, 340, 405, 345, 300, 332), 245: (500, 352, 395, 355, 297, 338), 253: (500, 353, 380, 358, 280, 336), 261: (492, 370, 378, 370, 280, 347), 269: (492, 385, 380, 386, 280, 367),
		277: (490, 392, 372, 394, 268, 378), 285: (482, 392, 375, 403, 272, 393), 293: (478, 397, 372, 419, 272, 425), 301: (480, 397, 390, 430, 300, 450), 309: (487, 390, 415, 440, 337, 482), 317: (490, 395, 457, 469, 408, 532),
		325: (502, 390, 505, 470, 458, 532), 333: (535, 385, 560, 445, 538, 500), 341: (540, 355, 620, 425, 632, 505), 349: (540, 352, 648, 420, 680, 478)})),
}
# In the capture, at 120 frames a second: where the hand is farthest behind. A swing lasts until it is nearly as far in front as it gets.
SWINGS, FAR = {'left': (1246, 1501), 'right': (1111, 1384)}, 0.74
# How far the face has turned to the right to breathe, by share of a stroke, read off the frames.
BREATH = ((0.46, 0.0), (0.51, 0.12), (0.57, 0.62), (0.62, 0.95), (0.67, 1.0), (0.74, 1.0), (0.79, 0.85), (0.85, 0.40), (0.90, 0.10), (0.95, 0.0))
LEG = (11, 13, 15)  # hip, knee and ankle of the left leg among the tracked points
RIGHT_KICK, HOLD = 0.85, -0.30  # how big the right kick is against the left one; a hand so far below its shoulder, in lengths of the arm, has hold of the water


def stored() -> dict:
	return json.loads(FILE.read_text())


def _swings(folder: Path) -> dict[str, list]:
	"""The ways back through the air: elbow and wrist from the shoulder, in lengths of the arm, over a time from 0 to 1; x to the outside."""
	m = mocap.read(folder / f'{AIR[:3]}.asf', folder / f'{AIR}.amc')
	p = {k: gaussian_filter1d(v, 2.5, axis=0) for k, v in m.items() if not k.endswith('.q')}
	found = {}
	for s, side in (('l', 'left'), ('r', 'right')):
		shoulder, elbow, wrist = (p[f'{s}{n}'] for n in ('clavicle', 'humerus', 'radius'))
		arm = (np.linalg.norm(elbow - shoulder, axis=1) + np.linalg.norm(wrist - elbow, axis=1)).mean()
		both = np.stack([elbow - shoulder, wrist - shoulder], 1) * [1 if s == 'l' else -1, 1, 1] / arm
		found[side] = [CubicSpline(np.linspace(0, 1, b - a + 1), both[a:b + 1]) for a in SWINGS[side] for b in [a + int(np.argmax(both[a:, 1, 2] > FAR))]]
	return found


def _beat(clip: int, frame) -> np.ndarray:
	"""Share of a stroke, 0 where the left leg is bent most; counted on over the strokes before and after."""
	a = np.array(BEATS[clip], float)
	a = np.concatenate([[a[0] - (a[1] - a[0])], a, [a[-1] + (a[-1] - a[-2])]])
	return np.interp(frame, a, np.arange(len(a)) - 1.0)


def _level(clip: int, d: np.ndarray) -> np.ndarray:
	"""(ahead, up) from pixels (right, down), without the lean of the picture."""
	d = d * [(-1, 1)[clip - 1], -1]
	c, s = np.cos(np.radians(LEAN[clip])), np.sin(np.radians(LEAN[clip]))
	return np.stack([d[..., 0] * c + d[..., 1] * s, d[..., 1] * c - d[..., 0] * s], -1)


def _pull(clip: int, side: str, found: dict) -> tuple[np.ndarray, np.ndarray]:
	"""(shares of the stroke, (n, 2, 3) elbow and wrist from the shoulder in lengths of the arm, x to the outside) of a hand in the water."""
	when = _beat(clip, np.array(list(found), float))
	p = np.array(list(found.values()), float).reshape(-1, 3, 2)
	elbow, wrist = (_level(clip, p[:, n] - p[:, 0]) for n in (1, 2))
	whole = np.hypot(*wrist.T).max() / 0.985
	elbow, wrist = elbow / whole, wrist / whole
	nearer = 1 if (side == 'left') == (clip == 1) else -1  # looked at from below, what is nearer to the camera is higher in the picture
	lacks = lambda long, y, z: np.sqrt(np.clip(long**2 - y**2 - z**2, 0, None))
	ex = wx = np.zeros(len(p))
	for _ in range(12):  # height and depth depend on each other
		ey, wy = (q[:, 1] / np.cos(UP) - nearer * x * np.tan(UP) for q, x in ((elbow, ex), (wrist, wx)))
		ex = 0.5 * ex + 0.5 * lacks(UPPER, ey, elbow[:, 0])
		wx = 0.5 * wx + 0.5 * (ex - np.minimum(lacks(1 - UPPER, wy - ey, wrist[:, 0] - elbow[:, 0]), 0.30))
	return when, np.stack([np.stack([ex, ey, elbow[:, 0]], 1), np.stack([wx, wy, wrist[:, 0]], 1)], 1)


def _raw(assets: Path) -> dict[str, np.ndarray]:
	"""The curves over two strokes, as many numbers as a loop has."""
	count = round(2 * STROKE / SPEED * RATE)
	u = 2 * np.arange(count) / count
	ring = lambda x, frames: gaussian_filter1d(x, frames, axis=0, mode='wrap')
	tracked = {n: np.load(assets / f'{CLIP}-{n}' / 'gvhmr.npz')['kp2d'].astype(float) for n in (1, 2)}

	def seen(clip: int, value, sure) -> list[np.ndarray]:
		"""A value of every frame as a curve over one stroke, for each slow stroke of a half of the film."""
		when, out = _beat(clip, np.arange(len(value))), []
		good = sure & (np.arange(len(value)) > (150 if clip == 1 else 85))  # before that the film is fast
		smooth = value.copy()
		smooth[~good] = np.interp(np.flatnonzero(~good), np.flatnonzero(good), value[good])
		smooth = gaussian_filter1d(smooth, 3.0)
		at = np.arange(200) / 200
		for first in range(len(BEATS[clip])):
			m = good & (when >= first - 0.03) & (when < first + 1.03)
			if m.sum() < 60:
				continue
			x = np.interp(at + first, when[m], smooth[m], left=np.nan, right=np.nan)
			gaps = np.interp(at + first, when[good], np.gradient(when[good])) > 0.03
			x[gaps] = np.nan
			out.append(x)
		out = np.array(out)
		mean = np.nanmean(out, axis=0)
		return [np.where(np.isnan(x), mean, x) for x in out]

	def over(strokes: list[np.ndarray], soft: float) -> np.ndarray:
		"""Two strokes one after the other; the seams between them are made good over a twelfth of a stroke on either side."""
		a, b = strokes[0], strokes[1 % len(strokes)]
		both, n, w = np.concatenate([a, b]), len(a), len(a) // 12
		ease = 0.5 * (1 - np.arange(w) / w) ** 2 * (1 + 2 * np.arange(w) / w)
		for seam in (n, 0):
			gap = both[seam] - both[seam - 1]
			both[seam + np.arange(w)] -= gap * ease
			both[seam - 1 - np.arange(w)] += gap * ease
		return ring(np.interp(u * n, np.arange(2 * n + 1), np.append(both, both[0])), soft)

	apart, pitch = {'shoulder': [], 'hip': []}, []
	for clip, k in tracked.items():
		p, sure = k[..., :2], k[..., 2] > 0.5
		trunk = _level(clip, p[:, 5] + p[:, 6] - p[:, 11] - p[:, 12]) / 2
		size = np.median(np.hypot(*trunk.T))
		for part, (a, b), wide in (('shoulder', (5, 6), 0.69), ('hip', (11, 12), 0.50)):
			up = _level(clip, p[:, a] - p[:, b])[:, 1] / size / wide / np.cos(UP)
			apart[part].append(np.mean(seen(clip, up, sure[:, a] & sure[:, b]), axis=0))
		pitch.append(np.mean(seen(clip, np.degrees(np.arctan2(trunk[:, 1], trunk[:, 0])), sure[:, 5] & sure[:, 11]), axis=0))
	# One half shows the left side higher than it is, the other one the right side: their mean is the roll.
	roll = {part: np.degrees(np.arcsin(np.clip((a + b) / 2, -0.9, 0.9))) for part, (a, b) in apart.items()}
	pitch = (pitch[0] - pitch[0].mean() + pitch[1] - pitch[1].mean()) / 2
	c = {'chest': over([roll['shoulder']], 3.0), 'hips': over([roll['hip']], 3.0), 'pitch': over([pitch], 4.0)}
	c['breath'] = ring(np.interp(u % 1, *zip(*BREATH)), 1.5)

	k = tracked[1]
	hip, knee, ankle = (k[:, i] for i in LEG)
	for part, a, b in (('thigh', hip, knee), ('shin', knee, ankle)):
		d = _level(1, b[:, :2] - a[:, :2])
		c[f'left_{part}'] = over(seen(1, np.degrees(np.arctan2(d[:, 1], -d[:, 0])), (a[:, 2] > 0.5) & (b[:, 2] > 0.5)), 1.5)

	swings = _swings(assets / 'mocap' / 'cmu-swim')
	for side, pulls in ARMS.items():
		wet = []
		for n, (clip, found) in enumerate(pulls):
			when, at = _pull(clip, side, found)
			wet.append((when - np.floor(when[-1]) + n, at))
		curve = np.full((count, 2, 3), np.nan)
		for n, (when, at) in enumerate(wet):
			after, then = (wet[1][0], wet[1][1]) if n == 0 else (wet[0][0] + 2, wet[0][1])
			fine = np.arange(when[0], after[0], 2 / count / 4)
			through = PchipInterpolator(when, at)(np.minimum(fine, when[-1]))
			v = (fine - when[-1]) / (after[0] - when[-1])
			way = swings[side][n](np.clip(v, 0, 1))
			way[:, 1, 1] += LIFT * np.minimum(np.clip(v, 0, 1) / 0.12, 1) * np.exp(-(((v - 0.24) / 0.17) ** 2))
			ease = (np.clip(v, 0, 1) ** 2 * (3 - 2 * np.clip(v, 0, 1)))[:, None, None]
			air = way + (1 - ease) * (at[-1] - swings[side][n](0)) + ease * (then[0] - swings[side][n](1))
			path = np.where((v > 0)[:, None, None], air, through)
			for j, q in enumerate(u):
				for turn in (-2, 0, 2):
					if when[0] <= q + turn < after[0]:
						curve[j] = path[int((q + turn - when[0]) / (fine[1] - fine[0]))] if len(fine) > 1 else path[0]
		assert not np.isnan(curve).any()
		curve = ring(curve, 2.2)
		c |= {f'{side}_{part}_{x}': curve[:, q, r] for q, part in enumerate(('elbow', 'wrist')) for r, x in enumerate('xyz')}
	return c | _right_kick(c)


def _right_kick(c: dict[str, np.ndarray]) -> dict[str, np.ndarray]:
	"""The left leg's curves once more, a little smaller, moved in each stroke by as much as the right hand takes hold of the water after the left one."""
	count = len(c['chest'])

	def holds(side: str) -> np.ndarray:
		y, ahead = c[f'{side}_wrist_y'], c[f'{side}_wrist_z'] > 0.2
		t = np.flatnonzero((y <= HOLD) & (np.roll(y, 1) > HOLD) & ahead)
		assert len(t) == 2
		before = np.roll(y, 1)[t]
		return t - 1 + (before - HOLD) / (before - y[t])

	left, right = holds('left'), holds('right')
	turns = np.concatenate([np.stack([right + n * count, left + n * count], 1) for n in (-1, 0, 1)])  # when the right leg is where the left one was
	when = np.interp(np.arange(count), *turns.T)
	again = lambda x: np.interp(when, np.arange(-count, 2 * count), np.tile(x, 3))
	thigh, bend = again(c['left_thigh']), again(c['left_shin'] - c['left_thigh'])
	thigh = thigh.mean() + RIGHT_KICK * (thigh - thigh.mean())
	bend = bend.min() + RIGHT_KICK * (bend - bend.min())
	return {'right_thigh': thigh, 'right_shin': thigh + bend}


def measure(assets: Path) -> dict:
	c = _raw(assets)
	digits = lambda k: 4 if 'elbow' in k or 'wrist' in k or k == 'breath' else 2
	return {'from': [f'{CLIP}-1', f'{CLIP}-2', AIR], 'seconds': round(len(c['chest']) / RATE, 4), 'speed': SPEED, 'curves': {k: [round(float(q), digits(k)) for q in v] for k, v in c.items()}}


if __name__ == '__main__':
	found = measure(moves.ASSETS)
	FILE.write_text(json.dumps(found) + '\n')
	print(f"  {found['seconds']:.2f} s for two strokes")
	for k, v in found['curves'].items():
		print(f'    {k:14} {min(v):8.2f} {max(v):8.2f}')
