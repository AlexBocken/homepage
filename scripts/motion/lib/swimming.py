"""Front crawl as a swimmer does it: two whole strokes traced from a film, every joint with its own curve, left and right as filmed.

The film (swimming-effortless, tracked as yt-swimming-2) shows an even, easy swimmer under water, exactly from the side. The two-dimensional joint
points on it are good to a few pixels, better than the estimated body: from them come the pull and the long glide of both arms, the kick and the pitch
of the trunk. The third dimension follows from the lengths of the arms. The estimated body gives the roll. When the face turns was read off the frames.
What is over the water can't be seen from below: an arm's way back through the air is from the CMU Graphics Lab motion capture database
(mocap.cs.cmu.edu, free to use; created with funding from NSF EIA-0196217), 126_11, set between the frames in which the hand leaves the water and
comes back in. The film is mirrored, so that the arm and the breath on our side are the ones that the camera saw best.
swimming.json holds what the motion needs; `uv run python -m lib.swimming` measures it again.
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
from scipy.interpolate import CubicSpline, PchipInterpolator
from scipy.ndimage import gaussian_filter1d, median_filter, minimum_filter1d

from . import mocap, moves

FILE = Path(__file__).with_name('swimming.json')
CLIP, AIR = 'yt-swimming-2', '126_11'
FPS, RATE = 30, 60  # of the film, and numbers per second and curve
BLUR = 1.1  # frames
FIRST, LENGTH = range(124, 168), range(137, 144)  # where two strokes may start, and how long they may be, in frames
LIFT = 0.24  # lengths of the arm: on his stool he lets the hand hang long after the hip, in water it is out there
UPPER = 0.53  # share of the upper arm in an arm
# Frames in which a hand is in the air: from the last in which it is seen to leave to the first in which it is seen back in front. In the film's left and right.
AIRBORNE = {'right': ((67, 90), (140, 160), (209, 230), (280, 301)), 'left': ((103, 124), (173, 197), (243, 268), (315, 339))}
# The last sight of a hand comes right after frames in which the tracker took it for the other one. These are good, as the frames show.
GOOD = {'right': (140, 209, 280), 'left': ()}
# In the capture, at 120 frames a second: where the hand is farthest behind. A swing lasts until it is nearly as far in front as it gets.
SWINGS, FAR = {'left': (1246, 1501), 'right': (1111, 1384)}, 0.74
# How far the face has turned to the side to breathe, read off the frames.
BREATHS = ((130, 0.0), (133, 0.30), (137, 0.92), (141, 1.0), (151, 1.0), (155, 0.88), (158, 0.50), (162, 0.10), (166, 0.0), (199, 0.0), (202, 0.12), (205, 0.60), (208, 0.95), (212, 1.0), (222, 1.0), (226, 0.85), (230, 0.35),
	(234, 0.04), (237, 0.0), (270, 0.0), (273, 0.20), (277, 0.85), (281, 1.0), (292, 1.0), (296, 0.86), (300, 0.40), (304, 0.06), (308, 0.0))
COCO = {'left': (5, 7, 9, 11, 13, 15), 'right': (6, 8, 10, 12, 14, 16)}  # shoulder, elbow, wrist, hip, knee, ankle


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


def _seen(x: np.ndarray, sure: np.ndarray, good: tuple[int, ...] = ()) -> np.ndarray:
	"""A curve without the frames in which the tracker wasn't sure or jumped to the other side."""
	ok = sure.copy()
	for t in np.flatnonzero(sure):
		near = np.arange(max(t - 2, 0), min(t + 3, len(x)))
		ok[t] = abs(x[t] - np.median(x[near][sure[near]])) < 0.30
	ok[list(good)] = True
	return PchipInterpolator(np.flatnonzero(ok), x[ok], extrapolate=True)(np.arange(len(x)))


def _raw(assets: Path) -> dict[str, np.ndarray]:
	k = np.load(assets / CLIP / 'gvhmr.npz')['kp2d'].astype(float)
	sure, at = k[..., 2] > 0.55, k[..., :2] * [1, -1]  # he swims to the right, which is our ahead; now up is up
	frames, n = np.arange(len(k)), {s: dict(zip(('shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle'), i)) for s, i in COCO.items()}
	middle = lambda a, b: (at[:, a] + at[:, b]) / 2
	trunk = middle(5, 6) - middle(11, 12)
	size = np.median(np.linalg.norm(trunk[100:], axis=1))
	pitch = np.degrees(np.arctan2(trunk[:, 1], trunk[:, 0]))
	pitch = gaussian_filter1d(median_filter(pitch, 5), 2.0)
	level = pitch[130:270].mean()  # the camera isn't quite level either

	p, _ = moves._joints(CLIP)
	ahead = ((p['left_shoulder'] + p['right_shoulder'] - p['left_hip'] - p['right_hip'])).mean(0) * [1, 0, 1]
	out = np.cross([0, 1, 0], ahead / np.linalg.norm(ahead))
	roll = lambda part: gaussian_filter1d(np.degrees(np.arctan2((d := p[f'left_{part}'] - p[f'right_{part}'])[:, 1], d @ out)), 1.6)
	turn = dict(zip(*map(list, zip(*BREATHS))))
	c = {'chest': -roll('shoulder'), 'hips': -roll('hip'), 'pitch': pitch - level, 'breath': PchipInterpolator(list(turn), list(turn.values()), extrapolate=False)(frames)}
	c['breath'] = np.nan_to_num(c['breath'])

	swings = _swings(assets / 'mocap' / 'cmu-swim')
	for side, i in n.items():
		ours = 'left' if side == 'right' else 'right'
		wet = np.ones(len(k), bool)
		for a, b in AIRBORNE[side]:
			wet[a + 1:b] = False
		v = {}
		for part in ('elbow', 'wrist'):
			for axis, name in ((0, 'z'), (1, 'y')):
				v[part + name] = _seen((at[:, i[part], axis] - at[:, i['shoulder'], axis]) / size, wet & sure[:, i[part]] & sure[:, i['shoulder']], GOOD[side] if part == 'wrist' else ())
		arm = np.percentile(gaussian_filter1d(np.hypot(v['wristz'], v['wristy']), 3.0)[100:300][wet[100:300]], 95) / 0.985
		# In the glide the arm lies nearly still, and half hidden: what flickers there is the tracker.
		glides = gaussian_filter1d(minimum_filter1d(np.clip((v['wristz'] / arm - 0.60) / 0.12, 0, 1), 9), 1.5)
		v = {name: gaussian_filter1d(x / arm, BLUR) * (1 - glides) + gaussian_filter1d(x / arm, 5.0) * glides for name, x in v.items()}
		# What the picture lacks of the upper arm's length goes to the outside, what it lacks of the forearm's comes back in.
		lacks = lambda whole, y, z: gaussian_filter1d(np.sqrt(np.clip(whole**2 - y**2 - z**2, 0, None)), 1.5)
		v['elbowx'] = lacks(UPPER, v['elbowy'], v['elbowz'])
		v['wristx'] = v['elbowx'] - np.minimum(lacks(1 - UPPER, v['wristy'] - v['elbowy'], v['wristz'] - v['elbowz']), 0.30)
		both = np.stack([np.stack([v[part + x] for x in 'xyz'], 1) for part in ('elbow', 'wrist')], 1)
		for j, (a, b) in enumerate(AIRBORNE[side]):
			u = (np.arange(a, b + 1) - a) / (b - a)
			way = swings[ours][j % 2](u)
			off = [both[a] - way[0], both[b] - way[-1]]
			ease = u * u * (3 - 2 * u)
			way[:, 1, 1] += LIFT * np.minimum(u / 0.12, 1) * np.exp(-(((u - 0.24) / 0.17) ** 2))
			both[a:b + 1] = way + (1 - ease)[:, None, None] * off[0] + ease[:, None, None] * off[1]
		both = gaussian_filter1d(both, 0.8, axis=0)
		c |= {f'{ours}_{part}_{x}': both[:, q, r] for q, part in enumerate(('elbow', 'wrist')) for r, x in enumerate('xyz')}
		for part, (a, b) in {'thigh': ('hip', 'knee'), 'shin': ('knee', 'ankle')}.items():
			d = at[:, i[b]] - at[:, i[a]]
			x = np.degrees(np.arctan2(d[:, 1], -d[:, 0])) / 100  # 0 straight back, positive up
			c[f'{ours}_{part}'] = 100 * gaussian_filter1d(_seen(x, sure[:, i[a]] & sure[:, i[b]]), BLUR) + level
	return c


def measure(assets: Path) -> dict:
	c = _raw(assets)
	size = {k: np.ptp(v[130:290]) for k, v in c.items()}
	# The two strokes after which he is most nearly back where he began.
	apart = lambda a, n: sum(((v[a + n] - v[a]) / size[k]) ** 2 + (3 * ((v[a + n + 1] - v[a + n - 1]) - (v[a + 1] - v[a - 1])) / size[k]) ** 2 for k, v in c.items())
	_, a, n = min((apart(a, n), a, n) for a in FIRST for n in LENGTH)
	count = round(n / FPS * RATE)
	u, out = np.arange(count) / count, {}
	for k, v in c.items():
		x = CubicSpline(np.arange(len(v)), v)
		# What is left between the end and the beginning is made up around the seam, half a second on both sides.
		gap, near = x(a + n) - x(a), 15 / n
		y = x(a + u * n) + gap / 2 * np.clip(1 - u / near, 0, 1) ** 2 * (1 + 2 * np.clip(u / near, 0, 1)) - gap / 2 * np.clip(1 - (1 - u) / near, 0, 1) ** 2 * (1 + 2 * np.clip((1 - u) / near, 0, 1))
		out[k] = [round(float(q), 4 if 'elbow' in k or 'wrist' in k or k == 'breath' else 2) for q in y]
	return {'from': [CLIP, AIR], 'first': a, 'seconds': round(n / FPS, 4), 'curves': out}


if __name__ == '__main__':
	found = measure(moves.ASSETS)
	FILE.write_text(json.dumps(found) + '\n')
	print(f"  {found['seconds']:.2f} s for two strokes, from frame {found['first']} of {found['from'][0]}")
	for k, v in found['curves'].items():
		print(f'    {k:14} {min(v):8.2f} {max(v):8.2f}')
