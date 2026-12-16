"""Two handstand push-ups with nothing to lean on, every joint with its own curve, left and right as recorded.

From the CMU Graphics Lab motion capture database (mocap.cs.cmu.edu, free to use; created with funding from NSF EIA-0196217), 88_02: an acrobat who
goes down twice while he walks on his hands. handstand.json holds what the motion needs; `uv run python -m lib.handstand` measures it again. His back
is arched and his knees are bent; what is done about that, about the pace and about the balance is in lib/choreo.py: handstand_push_up().
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter1d

from . import moves, strides

FILE = Path(__file__).with_name('handstand.json')
NAME, FPS, STEP = '88_02', 120, 4  # every how many frames a number is kept
# First and last frame with both hands still, and how many frames it takes from there to the next one's first: in those he shifts a hand, so they are bridged.
# The second time he goes down only two thirds as far; brought to the depth of the first, it takes longer by the last number.
REPS = ((2076, 2214, 36, 1.0), (1916, 1984, 28, 1.45))

WOBBLE = ('drop', 'turn', 'side', 'twist', 'tilt', 'face', 'across')


def stored() -> dict:
	return json.loads(FILE.read_text())


def _curves(first: int, last: int) -> dict[str, np.ndarray]:
	p, _ = moves._joints(NAME)
	p = {k: gaussian_filter1d(v, 2.0, axis=0) for k, v in p.items()}
	raw = moves._raw(NAME, first, last, moves.Move((), blur=2.0))
	c = {k: v[raw['from']:raw['to'] + 1] for k, v in raw['curves'].items()}
	s = slice(first, last + 1)
	across = ((p['left_shoulder'] - p['right_shoulder'])[s] * [1, 0, 1]).mean(0)
	across /= np.linalg.norm(across)
	ahead = np.cross(across, [0, 1, 0])
	mid = lambda n: (p[f'left_{n}'][s] + p[f'right_{n}'][s]) / 2
	reach = sum(np.linalg.norm(p[f'left_{a}'] - p[f'left_{b}'], axis=1).mean() for a, b in (('shoulder', 'elbow'), ('elbow', 'wrist')))
	hands = mid('wrist').mean(0)
	over = (mid('shoulder') - hands) / reach
	line = c['line']
	near = lambda x: x - 360 * np.round(x.mean() / 360)
	out = {'height': over[:, 1], 'ahead': over @ ahead, 'across': over @ across, 'line': line - 180, 'spine': c['pitch'] - c['lean'], 'head': c['head']}
	out |= {k: near(c[k]) for k in ('drop', 'turn', 'side', 'twist', 'tilt', 'face')}
	angle = lambda u, v: np.degrees(np.arccos(np.clip(np.sum(u * v, 1) / np.linalg.norm(u, axis=1) / np.linalg.norm(v, axis=1), -1, 1)))
	for n in moves.SIDES:
		hip, knee, ankle, ball = (p[f'{n}_{k}'][s] for k in ('hip', 'knee', 'ankle', 'foot'))
		d = knee - hip
		out |= {f'{n}_thigh': np.degrees(np.arctan2(d @ ahead, d[:, 1])) - (line - 180), f'{n}_knee': angle(knee - hip, ankle - knee), f'{n}_ankle': angle(ankle - knee, ball - ankle)}
		out |= {f'{n}_upper{k}': c[f'{n}_upper{k}'] for k in 'xyz'}
	return out


def measure() -> dict:
	reps = [_curves(a, b) for a, b, *_ in REPS]
	starts = np.cumsum([0] + [round((b - a) * slow) + bridge for a, b, bridge, slow in REPS])
	total = int(starts[-1])
	top, low = reps[0]['height'].max(), reps[0]['height'].min()
	depth = [(r['height'].max() - r['height']) / np.ptp(r['height']) for r in reps]
	by = np.argsort(depth[0][:93])
	reps[1]['ahead'] = np.interp(depth[1], depth[0][:93][by], reps[0]['ahead'][:93][by])  # his hands were one before the other there
	for r, d in zip(reps, depth):
		r['depth'] = d
		r.pop('height')
	for n in moves.SIDES:  # joints that bend with the depth go further, too
		x = reps[1][f'{n}_thigh']
		reps[1][f'{n}_thigh'] = x[0] + (x - x[0]) * 1.3
	for k in WOBBLE:  # what is uneven about him changes, but he isn't crooked
		for r in reps:
			r[k] = r[k] - r[k][16:].mean()
	curves = {}
	for k in reps[0]:
		t = np.concatenate([s + np.arange(len(r[k])) * slow for s, r, (*_, slow) in zip(starts, reps, REPS)])
		v = np.concatenate([r[k] for r in reps])
		if k in WOBBLE:  # the second time he is still turning as he starts to go down
			keep = (t < starts[1]) | (t > starts[1] + 16)
			t, v = t[keep], v[keep]
		if k in ('depth', 'ahead', *WOBBLE):  # up until the arms are straight and nothing is crooked, a moment before the next one
			home = 0.13 if k == 'ahead' else 0.0
			t, v = (np.concatenate([a, b]) for a, b in ((t, [e - early for e in (starts[1], total) for early in (18, 10)]), (v, [home] * 4)))
			order = np.argsort(t)
			t, v = t[order], v[order]
		around = PchipInterpolator(np.concatenate([t - total, t, t + total]), np.tile(v, 3))(np.arange(total))
		curves[k] = [round(float(x), 4) for x in gaussian_filter1d(around, 3.0, mode='wrap')[::STEP]]
	return {'from': [NAME, *(list(r[:2]) for r in REPS)], 'seconds': total / FPS, 'split': float(starts[1] / total), 'height': [round(float(low), 3), round(float(top), 3)], 'curves': curves}


def at(c: dict, u: np.ndarray):
	"""The curves by name, at these shares of the loop."""
	return lambda name: strides.at(np.asarray(c['curves'][name], float), u * c['seconds'], c['seconds'])


if __name__ == '__main__':
	found = measure()
	FILE.write_text(json.dumps(found) + '\n')
	print(f"  {found['seconds']:.2f} s")
	for k, v in found['curves'].items():
		print(f'    {k:14} {min(v):8.2f} {max(v):8.2f}', np.round(v[::5], 2).tolist())
