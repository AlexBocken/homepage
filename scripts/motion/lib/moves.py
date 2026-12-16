"""Punches, kicks and jumps as a person really did them: one or more pieces of a recording, every joint with its own curve.

lib/strides.py does this for steps over ground; here the person stays in one place, and a piece may hold anything. The pieces are from the CMU Graphics
Lab motion capture database (mocap.cs.cmu.edu, free to use; created with funding from NSF EIA-0196217) or from our own tracked clips. moves.json holds
what the motion needs of them, scaled to our legs; time goes with the square root of that, so that falling stays falling. Reading it needs neither
recordings nor footage; `uv run python -m lib.moves [slug...]` measures them again.
"""

from __future__ import annotations

import json
import sys
from dataclasses import dataclass, replace
from pathlib import Path

import numpy as np
from scipy.interpolate import CubicSpline
from scipy.ndimage import gaussian_filter1d, minimum_filter1d
from scipy.spatial.transform import Rotation

from . import figure, mocap, quat, rig, skeleton

FILE = Path(__file__).with_name('moves.json')
ASSETS = Path(__file__).resolve().parents[3] / 'motion-assets'
LEG = (rig.THIGH + rig.SHIN) * figure.UNIT
SIDES = ('left', 'right')


@dataclass
class Move:
	"""parts: (recording, first frame, last frame), joined one after the other."""
	parts: tuple[tuple[str, int, int], ...]
	fps: float = 120.0
	rate: int = 60  # numbers per second and curve
	blur: float = 1.5  # frames
	pace: float = 1.0  # more is faster than recorded
	mirror: bool = False
	both: bool = False  # the part, and then the same again with left and right exchanged
	facing: float = 0.0  # degrees that the view of 'ahead' is turned from where the hips look on average
	still: float = 0.28  # m/s below which a foot stands
	ahead: bool = False  # the feet point ahead, and their pitch may pass 90 degrees: heels that come up behind
	flights: tuple[tuple[float, float], ...] = ()  # when both feet leave the ground and when one lands again, seen in the clip: in between the body falls freely
	stands_on: str | None = None  # the only foot that ever does
	doubled: bool = False  # two pictures stretched over three frames: the first of them is shown twice
	low: float = 0.0  # for steps too quick to tell by their speed: one foot is always down, and a foot stands below this share of its lift
	steps: dict | None = None  # he gets ahead, two steps to a loop, and the ground moves back below him at an even pace ('speed'). Per foot the frames in which
	# it lands, stands flat, lifts the heel and leaves. The parts are from one recording.
	bridges: tuple[int, ...] = ()  # with steps: the frames it takes from each part to the next and from the last to the first: what he stood still for is left out
	brakes: int = 0  # with bridges: so many frames before each one he already slows down; his way ahead is taken from before that
	sinks: float = 0.0  # with steps: metres by which the tracked body sinks over the recording's parts
	box: tuple[float, float] = (0.0, 0.0)  # height of a box he steps on and how far ahead of the place on the floor a foot comes down on it (metres)
	places: dict | None = None  # with a box: per foot when it stands on the floor (0) and on the box (1), seen in the clip
	spot: float = 0.0  # frames over which a tracked person wanders off or sinks: slower ways than that are taken out


MOVES: dict[str, Move] = {
	'alternate-punching': Move((('143_23', 108, 463),), pace=0.8, blur=3.5),
	'right-hook-boxing': Move((('14_03', 2995, 3118), ('14_03', 4005, 4156)), pace=0.75, blur=2.5),
	# He boxes with the right foot in front here: his right hook, mirrored, is the left one of somebody with the left foot in front.
	'left-hook-boxing': Move((('14_02', 2168, 2308), ('14_02', 4400, 4530)), pace=0.75, mirror=True, blur=2.5, still=0.5),
	'right-cross-boxing': Move((('14_03', 5133, 5262), ('14_01', 4612, 4738)), pace=0.75, blur=2.5),
	# One squat and jump on the right leg, from the bottom to the bottom.
	'jumping-pistol-squat': Move((('yt-jumping-pistol-squat-1', 74, 158),), fps=25, blur=0.95, ahead=True, stands_on='right', doubled=True, flights=((96.3, 105.3),)),
	# Five quick steps of each foot, half as quick again as filmed.
	'quick-feet': Move((('yt-quick-feet-1', 30, 69),), fps=25, blur=0.5, spot=16, ahead=True, low=0.3, pace=1.5),
	# The same without weights, hands on the hips and the trunk upright.
	'jump-split': Move((('yt-jumping-lunge-2', 22, 89),), fps=29.97, blur=1.1, spot=62, ahead=True, flights=((31.7, 43.0), (67.7, 78.3))),
	# Two jumping lunges, from the bottom of one to the bottom of the next but one: the legs change places in the air.
	'jump-split-dumbbell': Move((('yt-jumping-lunge-1', 70, 154),), fps=29.97, blur=1.1, spot=62, ahead=True, flights=((84.5, 94.3), (126.8, 136.3))),
	# A step with the right leg and one with the left. He stops in between with his feet together; here the rear leg swings right through.
	'walking-lunge': Move((('yt-walking-lunge-1', 10, 64), ('yt-walking-lunge-1', 97, 158)), fps=30, blur=1.6, ahead=True, bridges=(8, 8), brakes=6, sinks=0.08, steps={
		'right': (17, 22, 107, 150), 'left': (106, 111, 16, 57), 'same': {'left': ((10, 14), (112, 150))}}),
	# Two long steps, the knee up to hip height in between; he holds it there for half a second, here only for a moment.
	'walking-high-knees-lunge': Move((('yt-knee-lunge-1', 17, 47), ('yt-knee-lunge-1', 66, 140), ('yt-knee-lunge-1', 157, 185)), fps=30, blur=1.6, pace=1.15, ahead=True, bridges=(6, 5, 3), sinks=0.03, steps={
		'right': (88, 93, 170, 28), 'left': (173, 178, 85, 118), 'same': {'left': ((17, 60), (180, 188))}}),
	# Up with the left leg and down, and the same with the right one. In the other rep of the clip the foot behind leaves the floor before the
	# body is near enough to the box to get there by itself.
	'step-up-on-chair': Move((('yt-step-up-1', 142, 265),), fps=30, blur=2.0, rate=30, pace=1.15, ahead=True, both=True, box=(0.50, 0.48), places={
		'left': ((161.4, 246.5, 1), (260.9, 295.9, 0)), 'right': ((195.2, 212.1, 1), (236.5, 270.3, 0))}),
	# Six kicks. Its 25 frames a second were tracked one by one.
	'butt-kicks': Move((('yt-butt-kicks-1', 32, 86),), fps=25, blur=1.15, spot=18, still=0.6, ahead=True),
}


def stored(slug: str) -> dict:
	return {k: ({n: np.array(c) for n, c in v.items()} if k == 'curves' else v) for k, v in json.loads(FILE.read_text())[slug].items()}


def at(values: np.ndarray, t: np.ndarray, seconds: float) -> np.ndarray:
	"""A stored curve at the times t; it closes on itself."""
	n = len(values)
	k = np.arange(-n, 2 * n + 1)
	return CubicSpline(k * seconds / n, values[k % n])(t % seconds)


def _joints(name: str) -> tuple[dict, dict]:
	"""Places and turns of a recording's joints under our own names."""
	if name.startswith('yt-'):
		from . import pipeline  # it needs lib/choreo.py, which needs this file

		est = pipeline.load_estimate(ASSETS / name / 'gvhmr.npz')
		j, q = skeleton.fk(est['local_q'], est['root_pos'], est['rest_joints'])
		return {n: j[:, i] for n, i in skeleton.J.items()}, {n: q[:, i] for n, i in skeleton.J.items()}
	folder = ASSETS / 'mocap' / 'cmu'
	m = mocap.read(folder / f'{name[:name.index("_")]}.asf', folder / f'{name}.amc')
	p = {'neck': (m['lclavicle'] + m['rclavicle']) / 2}
	q = {'pelvis': m['root.q'], 'spine3': m['thorax.q'], 'head': m['head.q']}
	for s, side in zip('lr', SIDES):
		p |= {f'{side}_{ours}': m[f'{s}{theirs}'] for ours, theirs in (('hip', 'hipjoint'), ('knee', 'femur'), ('ankle', 'tibia'), ('foot', 'foot'), ('shoulder', 'clavicle'), ('elbow', 'humerus'), ('wrist', 'radius'))}
		q[f'{side}_hip'] = m[f'{s}femur.q']
	return p, q


def _angles(turn: Rotation) -> np.ndarray:
	"""Drop, lean and turn as Body.trunk() takes them; the lean may pass 90 degrees, upside down is 180."""
	a = turn.as_euler('ZXY', degrees=True)
	over = np.cos(np.radians(a[:, 0])) < 0
	a[over] = np.stack([a[over, 0] + 180, 180 - a[over, 1], a[over, 2] + 180], 1)
	return np.degrees(np.unwrap(np.radians(a), axis=0))


def _on_the_spot(p: dict, frames: float) -> dict:
	"""One camera can't tell how far away somebody is: the tracked body sinks and wanders slowly. Here the hips stay over one place, and the lowest
	that the feet come within some frames is the floor."""
	slow = lambda x: gaussian_filter1d(x, frames / 2, mode='nearest')
	hips = (p['left_hip'] + p['right_hip']) / 2
	low = np.minimum(p['left_foot'][:, 1], p['right_foot'][:, 1])
	floor = slow(minimum_filter1d(low, int(round(frames)), mode='nearest'))
	away = np.stack([slow(hips[:, 0]), floor, slow(hips[:, 2])], 1)
	return {n: v - away for n, v in p.items()}


def _falling(p: dict, move: Move) -> dict:
	"""The tracked height is worth little when somebody jumps. Here the lower foot is on the floor outside the flights, and in them the centre of mass
	goes up and down as gravity has it."""
	mid = lambda n: (p[f'left_{n}'][:, 1] + p[f'right_{n}'][:, 1]) / 2
	com = 0.08 * p['head'][:, 1] + 0.50 * (0.55 * p['neck'][:, 1] + 0.45 * mid('hip')) + 0.06 * (mid('shoulder') + mid('elbow')) / 2 + 0.04 * (mid('elbow') + mid('wrist')) / 2 \
		+ 0.20 * (0.57 * mid('hip') + 0.43 * mid('knee')) + 0.09 * (0.57 * mid('knee') + 0.43 * mid('ankle')) + 0.03 * mid('foot')
	low = p[f'{move.stands_on}_foot'][:, 1] if move.stands_on else np.minimum(p['left_foot'][:, 1], p['right_foot'][:, 1])
	frames, height = np.arange(len(com)), com - low
	for a, b in move.flights:
		ya, yb, T = np.interp(a, frames, height), np.interp(b, frames, height), (b - a) / move.fps
		on = (frames > a) & (frames < b)
		u = (frames[on] - a) / (b - a)
		height[on] = ya + (yb - ya) * u + 0.5 * 9.81 * T**2 * u * (1 - u)
	up = gaussian_filter1d(height - com, 0.8)
	return {n: v + up[:, None] * [0, 1, 0] for n, v in p.items()}


def _raw(name: str, first: int, last: int, move: Move) -> dict:
	p, q = _joints(name)
	if move.mirror:
		swap = lambda n: n.replace('left', '#').replace('right', 'left').replace('#', 'right')
		p = {swap(n): v * [-1, 1, 1] for n, v in p.items()}
		q = {swap(n): v * [1, -1, -1, 1] for n, v in q.items()}
	if move.doubled:
		n = len(p['neck'])
		shown = np.array([k for k in range(n) if k % 3 != 1])
		when = np.where(shown % 3 == 2, shown - 0.5, shown)
		p = {k: CubicSpline(when, v[shown])(np.arange(n)) for k, v in p.items()}
		q = {k: CubicSpline(when, quat.make_continuous(v)[shown])(np.arange(n)) for k, v in q.items()}
	lo, hi = max(0, first - 20), min(len(p['neck']), last + 21)
	if move.spot:
		p = _on_the_spot(p, move.spot)
	if move.flights or move.low:
		p = _falling(p, move)
	p, q = ({n: v[lo:hi] for n, v in d.items()} for d in (p, q))
	a, b = first - lo, last - lo
	flat = lambda v: v / np.linalg.norm(v)
	across = sum(flat(((p[f'left_{n}'] - p[f'right_{n}'])[a:b + 1]).mean(0) * [1, 0, 1]) for n in ('hip', 'shoulder'))
	face = Rotation.from_euler('y', np.arctan2(across[2], across[0]) + np.radians(move.facing))
	p = {n: gaussian_filter1d(face.apply(v), move.blur, axis=0) for n, v in p.items()}
	size = LEG / np.mean([np.linalg.norm(p[f'{s}_knee'] - p[f'{s}_hip'], axis=1).mean() + np.linalg.norm(p[f'{s}_ankle'] - p[f'{s}_knee'], axis=1).mean() for s in SIDES])
	p = {n: v * size for n, v in p.items()}
	turned = {n: face * Rotation.from_quat(v) for n, v in q.items()}
	smooth = lambda x: gaussian_filter1d(x, move.blur, axis=0)
	pelvis, chest, head = (smooth(_angles(turned[n])) for n in ('pelvis', 'spine3', 'head'))
	hips = (p['left_hip'] + p['right_hip']) / 2
	up = p['neck'] - hips
	c = {'x': hips[:, 0], 'y': hips[:, 1], 'z': hips[:, 2], 'drop': -pelvis[:, 0], 'lean': pelvis[:, 1], 'turn': pelvis[:, 2], 'side': -chest[:, 0], 'pitch': chest[:, 1], 'twist': chest[:, 2],
		'tilt': -head[:, 0], 'head': head[:, 1], 'face': head[:, 2], 'line': np.degrees(np.unwrap(np.arctan2(up[:, 2], up[:, 1])))}
	low = np.percentile(np.concatenate([p[f'{s}_foot'][a:b + 1, 1] for s in SIDES if move.stands_on in (None, s)]), 8)
	unit = lambda v: v / np.linalg.norm(v, axis=1, keepdims=True)
	for s in SIDES:
		sole, ball = p[f'{s}_foot'] - p[f'{s}_ankle'], p[f'{s}_foot'] - [0, low, 0]
		c |= {f'{s}_{k}{x}': v[:, i] for k, v in (('upper', unit(p[f'{s}_elbow'] - p[f'{s}_shoulder'])), ('fore', unit(p[f'{s}_wrist'] - p[f'{s}_elbow'])), ('knee', smooth(turned[f'{s}_hip'].apply([0, 0, 1]))), ('ball', ball)) for i, x in enumerate('xyz')}
		c |= {f'{s}_pitch': np.degrees(np.arctan2(-sole[:, 1], np.hypot(sole[:, 0], sole[:, 2]))), f'{s}_yaw': np.degrees(np.unwrap(np.arctan2(sole[:, 0], sole[:, 2])))}
		if move.ahead:
			turn = np.radians(pelvis[:, 2])
			way = np.stack([np.sin(turn), 0 * turn, np.cos(turn)], 1)
			along = np.sum(sole * way, 1)
			c[f'{s}_pitch'] = np.degrees(np.unwrap(np.arctan2(-sole[:, 1], along)))
			c[f'{s}_yaw'] = pelvis[:, 2] + np.degrees(np.arctan2(np.sum(sole * np.stack([way[:, 2], 0 * way[:, 0], -way[:, 0]], 1), 1), np.hypot(along, sole[:, 1])))
	c['y'] = c['y'] - low
	return {'curves': c, 'from': a, 'to': b, 'size': size}


def _stands(ball: np.ndarray, speed: np.ndarray, move: Move, fps: float) -> list[tuple[int, int]]:
	"""From which frame to which a foot is on the ground and in one place."""
	on = ball[:, 1] < ball[:, 1].min() + move.low * np.ptp(ball[:, 1]) if move.low else (speed < move.still) & (ball[:, 1] < ball[:, 1].min() + 0.05)
	ends = np.flatnonzero(np.diff(np.r_[0, on.astype(int), 0]))
	return [(a, b - 1) for a, b in zip(ends[::2], ends[1::2]) if b - a > 0.05 * fps]


def _walked(move: Move) -> dict:
	"""A walk of two steps: over the pauses that are left out, and from the last frame to the first, every curve goes on as it came."""
	name, first = move.parts[0][:2]
	last = move.parts[-1][2]
	r = _raw(name, first, last, move)
	o, c = first - r['from'], dict(r['curves'])
	c['y'] = c['y'] + move.sinks * (np.arange(len(c['y'])) + o - first) / (last - first)
	frames, when, going, start = [], [], [], 0.0
	for (_, a, b), gap in zip(move.parts, move.bridges):
		frames += range(a, b + 1)
		when += [start + k for k in range(b - a + 1)]
		going += [k <= b - a - move.brakes for k in range(b - a + 1)]
		start += b - a + gap
	frames, when, going, period = np.array(frames) - o, np.array(when, float), np.array(going), start
	# How far he gets: from one place of a foot to its next.
	far = np.mean([np.median(c[f'{s}_ballz'][np.arange(*late) - o]) - np.median(c[f'{s}_ballz'][np.arange(*early) - o]) for s, (early, late) in move.steps['same'].items()])
	scale = np.sqrt(r['size']) / move.fps / move.pace
	n = int(round(period * scale * move.rate))
	t = np.arange(n) * period / n
	out = {}
	for k, q in c.items():
		ways = k.endswith('z') and ('ball' in k or k == 'z')
		on = going if ways else going | True
		q, at, along = q[frames[on]], when[on], far / period if ways else 0.0
		if not k[-1] in 'xyz':
			q = np.degrees(np.unwrap(np.radians(q)))
		out[k] = gaussian_filter1d(CubicSpline(np.r_[at, period], np.r_[q - along * at, q[0] - along * at[0]], bc_type='periodic')(t), 1.5, mode='wrap')
	middle = {k: out[k].mean() for k in 'xz'}
	for k in 'xz':
		for q in (k, f'left_ball{k}', f'right_ball{k}'):
			out[q] = out[q] - middle[k]
	stands = {}
	for s in SIDES:
		# In order, whichever frames they were read off: the next lands after the one before.
		at = [float(np.interp(f, frames + o, when)) for f in move.steps[s]]
		for i in range(1, 4):
			while at[i] < at[i - 1]:
				at[i] += period
		flat = np.linspace(at[1], at[2], 50)
		place = np.median(np.interp(flat % period, t, out[f'{s}_ballz'], period=period) + far / period * flat)
		stands[s] = [[round(float(at[0] * scale), 4), round(float(at[3] * scale), 4), 0.0, round(float(place), 4), round(float(at[1] * scale), 4), round(float(at[2] * scale), 4)]]
	digits = lambda k: 4 if k[-1] in 'xyz' else 2
	return {'from': [f'{name} {a} to {b}' for name, a, b in move.parts], 'seconds': round(period * scale, 4), 'speed': round(far / period / scale, 4), 'stands': stands, 'curves': {k: [round(float(v), digits(k)) for v in x] for k, x in out.items()}}


def measure(slug: str) -> dict:
	move = MOVES[slug]
	if move.steps:
		return _walked(move)
	pieces = [(_raw(*part, move)) for part in move.parts]
	if move.both:
		pieces += [_raw(*part, replace(move, mirror=not move.mirror)) for part in move.parts]
	scales = [np.sqrt(r['size']) / move.fps / move.pace for r in pieces]
	starts = np.r_[0, np.cumsum([(r['to'] - r['from']) * s for r, s in zip(pieces, scales)])]
	seconds = float(starts[-1])
	n = int(round(seconds * move.rate))
	fine = 8
	t = np.arange(n * fine) * seconds / (n * fine)
	# The pieces stand in the same place: where the hips are on average.
	for r in pieces:
		for k in 'xz':
			middle = r['curves'][k][r['from']:r['to'] + 1].mean()
			for name in (k, f'left_ball{k}', f'right_ball{k}'):
				r['curves'][name] = r['curves'][name] - middle
	out = {}
	for k in pieces[0]['curves']:
		x, ends = np.zeros(len(t)), []
		for r, scale, s0, s1 in zip(pieces, scales, starts, starts[1:]):
			q = r['curves'][k]
			if not k[-1] in 'xyz':
				q = q - 360 * np.round((q[r['from']] - pieces[0]['curves'][k][pieces[0]['from']]) / 360)
			on = (t >= s0 - 1e-9) & (t < s1 - 1e-9)
			x[on] = CubicSpline(np.arange(len(q)), q)(r['from'] + (t[on] - s0) / scale)
			ends.append((s0, s1, q[r['from']], q[r['to']]))
		# Where the end of one piece doesn't meet the start of the next, both give way: over a whole piece, so nobody sees it.
		for i, (s0, s1, _, last) in enumerate(ends):
			j = (i + 1) % len(ends)
			gap = ends[j][2] - last
			for (a, b), back, sign in (((s0, s1), False, 1), (ends[j][:2], True, -1)):
				on = (t >= a - 1e-9) & (t < b - 1e-9)
				w = (t[on] - a) / (b - a)
				w = 1 - w if back else w
				x[on] += sign * gap / 2 * w**2 * (3 - 2 * w)
		out[k] = gaussian_filter1d(x, 0.008 / (t[1] - t[0]), mode='wrap')
	stands = {}
	if move.flights:
		clock = []
		for (_, first, last), scale, s0 in zip(move.parts, scales, starts):
			clock += [(s0 + (a - first) * scale, s0 + (b - first) * scale) for a, b in move.flights if first <= a and b <= last]
		ground = [(b, clock[(i + 1) % len(clock)][0] + (seconds if i + 1 == len(clock) else 0)) for i, (_, b) in enumerate(clock)]
	for s in SIDES if move.flights else ():
		if move.stands_on not in (None, s):
			stands[s] = []
			continue
		at_ = lambda q: np.median([np.interp(np.arange(*q, 0.01) % seconds, t, out[f'{s}_ball{k}'], period=seconds) for k in 'xz'], axis=1)
		stands[s] = [[round(float(a), 4), round(float(b), 4), *(round(float(v), 4) for v in at_((a, b)))] for a, b in ground]
	if move.places:
		_, first, _ = move.parts[0]
		when = lambda f: round(float((f - first) * scales[0]), 4)
		places = lambda k: [(when(a), when(b), up) for a, b, up in move.places[SIDES[k]]] + ([(when(a) + seconds / 2, when(b) + seconds / 2, up) for a, b, up in move.places[SIDES[1 - k]]] if move.both else [])
		stands = {s: [[round(a, 4), round(b, 4), 0.10 * sx, move.box[1] * up, move.box[0] * up] for a, b, up in sorted((a % seconds, a % seconds + b - a, up) for a, b, up in places(k))]
			for k, (s, sx) in enumerate(zip(SIDES, (1, -1)))}
	for s in () if move.flights or move.places else SIDES:
		ball = np.stack([out[f'{s}_ball{k}'] for k in 'xyz'], 1)
		# Over three loops, so that a foot that stands at the seam does so in one piece.
		wide = np.tile(ball, (3, 1))
		found = [(a, b) for a, b in _stands(wide, np.linalg.norm(np.gradient(wide, t[1], axis=0)[:, [0, 2]], axis=1) * move.pace, move, 1 / t[1]) if len(t) <= a < 2 * len(t) or (a < len(t) and b > 2 * len(t))]
		stands[s] = [[round(float((a - len(t)) * t[1]), 4), round(float((b - len(t)) * t[1]), 4), *(round(float(v), 4) for v in np.median(wide[a:b + 1][:, [0, 2]], axis=0))] for a, b in found]
	digits = lambda k: 4 if k[-1] in 'xyz' else 2
	return {'from': [f'{name} {a} to {b}' for name, a, b in move.parts], 'seconds': round(seconds, 4), 'stands': stands, 'curves': {k: [round(float(v), digits(k)) for v in x[::fine]] for k, x in out.items()}}


if __name__ == '__main__':
	found = json.loads(FILE.read_text()) if FILE.exists() else {}
	for slug in sys.argv[1:] or MOVES:
		found[slug] = measure(slug)
		print(f"  {slug:24} {found[slug]['seconds']:.2f} s from {', '.join(found[slug]['from'])}; feet {found[slug]['stands']}")
	FILE.write_text('{\n' + ',\n'.join(f'{json.dumps(k)}: {json.dumps(v)}' for k, v in found.items()) + '\n}\n')
