"""Walking and running as people really do it: two whole strides (four steps) from motion capture, every joint with its own curve, left and
right as recorded.

The recordings are from the CMU Graphics Lab motion capture database (mocap.cs.cmu.edu, free to use; created with funding from NSF EIA-0196217).
strides.json holds what the motion needs of them, scaled to our body: longer legs take longer steps, and time goes with the square root of that,
so that falling stays falling. Reading it needs no recordings; `uv run python -m lib.strides` measures them again.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

import numpy as np
from scipy.interpolate import CubicSpline, PchipInterpolator
from scipy.ndimage import gaussian_filter1d
from scipy.spatial.transform import Rotation

from . import figure, mocap, rig, soles

FILE = Path(__file__).with_name('strides.json')
LEG = (rig.THIGH + rig.SHIN) * figure.UNIT
SIDES = ('left', 'right')


@dataclass
class Take:
	"""parts: (recording, how many strides of it, the first one); several are joined where the same foot lands."""
	parts: tuple[tuple[str, int, int], ...]
	sole: soles.Sole = soles.BARE
	fps: float = 120.0
	rate: int = 30  # numbers per second and curve
	blur: float = 2.0  # frames
	near: float = 2.2  # how closely a foot has to move like one on the ground to count as standing
	start: str = 'left'  # the foot whose landing begins the loop
	pace: float = 1.0  # more is faster than recorded
	only: tuple[tuple[int, int], ...] = ()  # the frames of each part where he walks steadily
	even: bool = False  # he speeds up or slows down over the recording: the time is stretched until he gets ahead evenly, or on the spot he would wander


TAKES = {
	'walking': Take((('08_03', 2, 0),)),
	'walking-on-treadmill': Take((('07_06', 2, 0),)),
	# Up a slope of 7 degrees.
	'walking-on-incline-treadmill': Take((('74_14', 1, 0), ('74_15', 1, 0)), fps=60, blur=1.0, near=3.0, only=((150, 305), (140, 295)), even=True),
	'hiking': Take((('74_14', 1, 0), ('74_15', 1, 0)), sole=soles.BOOT, fps=60, blur=1.0, near=3.0, only=((150, 305), (140, 295)), even=True),
	'running': Take((('35_25', 1, 0), ('35_21', 1, 0)), sole=soles.RUNNER, near=3.5, rate=60, blur=1.5),
	'run-on-treadmill': Take((('16_36', 1, 0), ('16_35', 1, 0)), sole=soles.RUNNER, near=3.5, rate=60, blur=1.5, start='right'),
}


def stored(slug: str) -> dict:
	return {k: ({n: np.array(c) for n, c in v.items()} if k == 'curves' else v) for k, v in json.loads(FILE.read_text())[slug].items()}


def at(values: np.ndarray, t: np.ndarray, seconds: float) -> np.ndarray:
	"""A stored curve at the times t; it closes on itself."""
	n = len(values)
	k = np.arange(-n, 2 * n + 1)
	return CubicSpline(k * seconds / n, values[k % n])(t % seconds)


def in_step(slug: str, other: str, t: np.ndarray) -> np.ndarray:
	"""The time in another recording at which that person is as far through his steps as this one is at t."""
	here, there = (stored(n) for n in (slug, other))
	a, b = (np.array([s[1] for s in c['steps']]) for c in (here, there))
	if here['steps'][0][0] != there['steps'][0][0] or len(a) != len(b):
		raise ValueError(f'{slug} and {other} begin with different feet')
	wide = lambda x, T: np.concatenate([x - T, x, x + T])
	return PchipInterpolator(wide(a, here['seconds']), wide(b, there['seconds']))(t) % there['seconds']


def _crossings(x: np.ndarray, level: float, up: bool) -> np.ndarray:
	a, b = (x[:-1], x[1:]) if up else (-x[:-1], -x[1:])
	level = level if up else -level
	k = np.flatnonzero((a < level) & (b >= level))
	return k + (level - a[k]) / (b[k] - a[k])


def _raw(folder: Path, name: str, take: Take, only: tuple[int, int] | None = None) -> dict:
	"""One recording: facing +z, its curves per frame and when each foot lands and leaves."""
	m = mocap.read(folder / f'{name[:name.index("_")]}.asf', folder / f'{name}.amc')
	if only:
		m = {k: v[slice(*only)] for k, v in m.items()}
	T, fps = len(m['root']), take.fps
	way = gaussian_filter1d(m['root'], 12, axis=0)
	way = way[-1] - way[0]
	face = Rotation.from_euler('y', -np.arctan2(way[0], way[2]))
	p = {k: gaussian_filter1d(face.apply(v), take.blur, axis=0) for k, v in m.items() if not k.endswith('.q')}
	size = LEG / np.mean([np.linalg.norm(p[f'{s}femur'] - p[f'{s}hipjoint'], axis=1).mean() + np.linalg.norm(p[f'{s}tibia'] - p[f'{s}femur'], axis=1).mean() for s in 'lr'])
	p = {k: v * size for k, v in p.items()}
	angles = lambda bone: gaussian_filter1d(np.unwrap((face * Rotation.from_quat(m[f'{bone}.q'])).as_euler('ZXY'), axis=0), take.blur, axis=0) * 180 / np.pi
	pelvis, chest, head = (angles(b) for b in ('root', 'thorax', 'head'))
	frames = np.arange(T)
	straight = lambda x: x - np.polyval(np.polyfit(frames, x, 1), frames)
	hips = (p['lhipjoint'] + p['rhipjoint']) / 2
	speed = np.polyfit(frames, hips[:, 2], 1)[0] * fps
	c = {'x': straight(hips[:, 0]), 'lean': pelvis[:, 1], 'turn': straight(pelvis[:, 2]), 'drop': -pelvis[:, 0], 'pitch': chest[:, 1], 'twist': straight(chest[:, 2]), 'side': -chest[:, 0],
		'head': head[:, 1], 'face': straight(head[:, 2]), 'tilt': -head[:, 0]}
	steps, floors = [], []
	for s, side in zip('lr', SIDES):
		ankle, ball, toe = p[f'{s}tibia'], p[f'{s}foot'], p[f'{s}toes']
		v = ball - ankle
		pitch = np.degrees(np.unwrap(np.arctan2(-v[:, 1], v[:, 2])))
		on = lambda q: np.linalg.norm(np.gradient(q, axis=0)[:, [0, 2]], axis=1) * fps / speed  # against the ground, as a share of the walking speed
		lands, leaves = _crossings(on(ankle), 0.55, False), _crossings(on(ball + 0.5 * (toe - ball)), 0.55, True)
		flat = on(ankle) < 0.12 if speed < 2.2 else on(ankle) < on(ankle)[(on(ankle) < 0.6)].min() + 0.12
		level = np.median(pitch[flat])
		pitch = pitch - level
		ground = np.polyfit(frames[flat], ball[flat, 1], 1)
		floors.append(ground)
		c |= {f'{side}_pitch': pitch, f'{side}_ball_up': ball[:, 1] - np.polyval(ground, frames) + take.sole.ball, f'{side}_ball_x': ball[:, 0] - np.polyval(np.polyfit(frames, hips[:, 0], 1), frames), f'{side}_ball_z': ball[:, 2]}
		ahead = take.sole.roll(pitch)[0]
		for a in lands:
			z = leaves[leaves > a]
			if not len(z) and T - a < 8:  # too late to tell where it stands
				continue
			still = np.arange(int(np.ceil(a)), int(z[0]) if len(z) else T)
			rest = still[np.abs(pitch[still]) < 6] if np.any(np.abs(pitch[still]) < 6) else still
			at, off = float(np.mean(ball[rest, 2] - ahead[rest])), float(z[0]) if len(z) else None
			# It is on the ground as long as the filmed ball moves like that of a sole that rolls there, in place and in speed.
			miss = np.stack([ball[:, 2] - ahead - at, c[f'{side}_ball_up'] - take.sole.roll(pitch)[1]])
			cost = np.linalg.norm(miss, axis=0) / 0.02 + np.linalg.norm(np.gradient(miss, axis=1), axis=0) * fps / 0.5
			fits = np.flatnonzero(cost < take.near)
			first = fits[fits > a - 0.05 * fps]
			a = float(first[0]) if len(first) and first[0] < a + 0.06 * fps else a
			last = fits[fits < off + 0.02 * fps] if off else fits
			off = None if off is None else float(last[-1]) if last[-1] > off - 0.12 * fps else off
			steps.append((a, off, side, at, float(np.mean(c[f'{side}_ball_x'][rest]))))
		out = 1 if side == 'left' else -1
		for part, a, b in (('upper', f'{s}clavicle', f'{s}humerus'), ('fore', f'{s}humerus', f'{s}radius')):
			d = p[b] - p[a]
			d /= np.linalg.norm(d, axis=1, keepdims=True)
			c |= {f'{side}_{part}': np.degrees(np.unwrap(np.arctan2(d[:, 2], -d[:, 1]))), f'{side}_{part}_out': np.degrees(np.arcsin(out * d[:, 0]))}
	c['y'] = hips[:, 1] - np.mean([np.polyval(g, frames) for g in floors], axis=0)
	c['z'] = hips[:, 2]
	return {'curves': c, 'steps': sorted(steps), 'speed': speed, 'size': size}


def measure(folder: Path, slug: str) -> dict:
	take = TAKES[slug]
	pieces, marks, start, along = [], [], 0.0, 0.0
	for i, (name, strides, first) in enumerate(take.parts):
		r = _raw(folder, name, take, take.only[i] if take.only else None)
		left = [k for k, x in enumerate(r['steps']) if x[2] == take.start]
		a, b = r['steps'][left[first]], None
		if first + strides < len(left):
			b = r['steps'][left[first + strides]]
		if b is None:
			raise ValueError(f'{name} is too short: {[(round(x[0]), x[2]) for x in r["steps"]]}')
		scale = np.sqrt(r['size']) / take.fps / take.pace
		pieces.append((r, a[0], b[0], scale, start, along, a[3], b[3]))
		for x in r['steps']:
			if a[0] - 0.5 <= x[0] < b[0] - 0.5:
				off = x[1]
				if off is None:
					raise ValueError(f'{name}: the foot that lands at {x[0]:.0f} never leaves')
				marks.append([x[2], (x[0] - a[0]) * scale + start, (off - a[0]) * scale + start, x[3] - a[3] + along, x[4]])
		start += (b[0] - a[0]) * scale
		along += b[3] - a[3]
	seconds, speed = start, along / start
	n = int(round(seconds * take.rate))
	fine = 8
	t = np.arange(n * fine) * seconds / (n * fine)
	out = {}
	for k in pieces[0][0]['curves']:
		x, ends = np.zeros(len(t)), []
		for r, a, b, scale, s0, d0, za, zb in pieces:
			q = r['curves'][k]
			if k.endswith('z'):  # from the place that the even pace has reached
				q = q - za + d0 - speed * ((np.arange(len(q)) - a) * scale + s0)
			curve = CubicSpline(np.arange(len(q)), q)
			s1 = s0 + (b - a) * scale
			on = (t >= s0 - 1e-9) & (t < s1 - 1e-9)
			x[on] = curve(a + (t[on] - s0) / scale)
			ends.append((s0, s1, float(curve(a)), float(curve(min(b, len(q) - 1)))))
		# Where the end of one piece doesn't meet the start of the next, both give way: over a whole piece, so nobody sees it.
		for i, (s0, s1, _, last) in enumerate(ends):
			first = ends[(i + 1) % len(ends)][2]
			gap = first - last
			on = (t >= s0 - 1e-9) & (t < s1 - 1e-9)
			w = (t[on] - s0) / (s1 - s0)
			x[on] += gap / 2 * w**2 * (3 - 2 * w)
			j = (i + 1) % len(ends)
			on = (t >= ends[j][0] - 1e-9) & (t < ends[j][1] - 1e-9)
			w = 1 - (t[on] - ends[j][0]) / (ends[j][1] - ends[j][0])
			x[on] -= gap / 2 * w**2 * (3 - 2 * w)
		out[k] = gaussian_filter1d(x, 0.012 / (t[1] - t[0]), mode='wrap')
	if take.even:
		slow = np.fft.rfft(out['z'])
		slow[4:] = 0  # slower than his steps
		slow[0] = 0
		ahead = np.fft.irfft(slow, len(t))
		# When he would have been there at an even pace; the loop still begins as a foot lands.
		wide = lambda x, T: np.concatenate([x - T, x, x + T])
		when = t + (ahead - ahead[0]) / speed
		then = PchipInterpolator(wide(when, seconds), wide(t, seconds))(t)
		for k, x in out.items():
			out[k] = CubicSpline(wide(t, seconds), np.tile(x, 3))(then) + (speed * (then - t) if k.endswith('z') else 0)
		rise = np.fft.rfft(out['y'])
		out['y'] = out['y'] - np.fft.irfft(np.where(np.arange(len(rise)) == 1, rise, 0), len(t))
		new = PchipInterpolator(wide(t, seconds), wide(when, seconds))
		marks = [[m[0], float(new(m[1])), float(new(m[2])) if m[2] < 2 * seconds else m[2], *m[3:]] for m in marks]
		# Where the two recordings meet, the hips shot ahead and back again: a jolt in every loop. They sway alike with each step, so the steps in the middle
		# of the field say how; up and down keeps a part of its own.
		lands = np.array(sorted(m[1] for m in marks))
		count = len(lands)
		step = PchipInterpolator(wide(lands, seconds), np.arange(-count, 2 * count))(t)
		share = np.arange(200) / 200
		where = PchipInterpolator(np.arange(-count, 2 * count), wide(lands, seconds))
		for k, ours in (('z', 1.0), ('y', 0.6)):
			whole = CubicSpline(wide(t, seconds), np.tile(out[k], 3))
			each = np.sort([whole(where(i + share)) for i in range(count)], axis=0)[1:-1].mean(0)
			each = gaussian_filter1d(each, 9, mode='wrap')
			even = CubicSpline(np.arange(-200, 401) / 200, np.r_[each, each, each, each[0]])(step % 1)
			out[k] = ours * even + (1 - ours) * gaussian_filter1d(out[k], 0.03 / (t[1] - t[0]), mode='wrap')
		# The same splices in everything else but the foot that lands there: smoother for a tenth of a second on both sides.
		for s0 in (p[4] for p in pieces):
			s0 = float(new(s0))
			near = np.exp(-((((t - s0 + seconds / 2) % seconds - seconds / 2) / 0.10) ** 2))
			for k in out:
				if not k.startswith(take.start):
					out[k] = (1 - near) * out[k] + near * gaussian_filter1d(out[k], 0.05 / (t[1] - t[0]), mode='wrap')
	for k, x in out.items():
		out[k] = [round(float(v), 4 if k in 'xyz' or '_ball' in k else 2) for v in x[::fine]]
	return {'from': [p[0] for p in take.parts], 'seconds': round(seconds, 4), 'speed': round(speed, 4), 'steps': [[s, *(round(float(v), 4) for v in m)] for s, *m in sorted(marks, key=lambda m: m[1])], 'curves': out}


if __name__ == '__main__':
	assets = Path(__file__).resolve().parents[3] / 'motion-assets' / 'mocap' / 'cmu'
	found = {slug: measure(assets, slug) for slug in TAKES}
	FILE.write_text('{\n' + ',\n'.join(f'{json.dumps(k)}: {json.dumps(v)}' for k, v in found.items()) + '\n}\n')
	for slug, x in found.items():
		stance = [(m[2] - m[1]) for m in x['steps']]
		print(f"  {slug:24} {x['seconds']:.2f} s, {60 * len(x['steps']) / x['seconds']:.0f} steps a minute, {x['speed'] * 3.6:.1f} km/h, on the ground {np.mean(stance) / x['seconds'] * len(x['steps']) / 2:.0%}", 'from', ', '.join(x['from']))
