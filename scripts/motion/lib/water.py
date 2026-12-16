"""Everything that is to be seen of the water in a loop, worked out once and kept beside its motion (water.npz) for blender/water.py.

Simulated: the waves that body, hull, limbs and blades make (lib/waves.py); foam, which is born where the water is broken, goes with the water and with the
whirls in it, is pulled into streaks and dies; drops, which fly by their own speed, fall, and become foam where they land; bubbles, which rise.
Made up: the small waves of a pool or a lake in use, with the speeds that such waves have; crests that are sharper than linear waves would be (their
water is moved sideways towards them, as in any trochoidal wave); how much foam and how many drops a blow of some speed gives; the lace in the foam.
All of it passes through the same state after every loop: waves and small waves by construction, foam because it is followed for several loops, drops and
bubbles because each of them is gone long before it would come again.
"""

from __future__ import annotations

from pathlib import Path

import numpy as np
from scipy import fft
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree

from . import waves

WIDE, LONG = waves.ACROSS * waves.CELL, waves.ALONG * waves.CELL
CREST = 1.15  # how far the water is drawn to the crests: 1 gives the sharpest that a single wave can be
FOAM_LIFE = 1.5  # seconds until most of it is gone
LACE = 1024  # pixels along and across the pattern in the foam
STEEP = 0.9  # the slope that the picture of slopes can hold


def _sources(points: dict[str, np.ndarray], boat: dict | None) -> list[dict]:
	"""What breaks the surface: the way of a spot (frames, 3), how wide it is, how much water it throws at 1 m/s, and which way that flies."""
	found = []
	if boat is None:
		for s in ('left', 'right'):
			along = points[f'{s}_wrist'] - points[f'{s}_elbow']
			along /= np.linalg.norm(along, axis=1, keepdims=True)
			toes = points[f'{s}_foot'] - points[f'{s}_ankle']
			toes /= np.linalg.norm(toes, axis=1, keepdims=True)
			found += [{'at': points[f'{s}_wrist'] + far * along, 'wide': wide, 'much': much, 'kind': 'hand'} for far, wide, much in ((0.17, 0.028, 0.28), (0.09, 0.038, 0.28), (0.0, 0.035, 0.18), (-0.13, 0.045, 0.14))]
			found.append({'at': points[f'{s}_elbow'], 'wide': 0.05, 'much': 0.10, 'kind': 'hand'})
			found += [{'at': points[f'{s}_foot'] + far * toes, 'wide': wide, 'much': much, 'kind': 'foot'} for far, wide, much in ((0.07, 0.045, 0.9), (0.0, 0.050, 1.0), (-0.10, 0.050, 1.0))]
			found.append({'at': (points[f'{s}_ankle'] + 0.35 * (points[f'{s}_knee'] - points[f'{s}_ankle'])), 'wide': 0.05, 'much': 0.6, 'kind': 'foot'})
	else:
		for q, along in boat['blades']:
			down = np.array([0.0, -0.03, 0.0])
			found += [{'at': q + far * along + down, 'wide': 0.055, 'much': 1.0, 'kind': 'blade', 'middle': q[:, 1]} for far in (-0.13, 0.0, 0.13)]
	return found


def _rate(x: np.ndarray, seconds: float) -> np.ndarray:
	return (np.roll(x, -1, 0) - np.roll(x, 1, 0)) / (2 * seconds / len(x))


class Surface:
	"""The moving water on a grid of square cells: height, and how far each spot is drawn sideways."""

	def __init__(self, moved: dict, flow: np.ndarray, seconds: float, cell: float, small: float):
		self.T, self.seconds, self.cell, self.moved = len(flow), seconds, cell, moved
		self.mean, self.extra = waves.passed(flow, seconds, self.T)
		self.nx, self.nz = round(WIDE / cell), round(LONG / cell)
		gx, gz = waves.axes(self.mean)
		self.x, self.z = gx[0] + np.arange(self.nx) * cell, gz[0] + np.arange(self.nz) * cell
		self.big = fft.rfft2(waves.solve(moved, flow, seconds).astype(np.float32), workers=-1) * (self.nx * self.nz / (waves.ACROSS * waves.ALONG))
		kx, kz = 2 * np.pi * np.fft.fftfreq(self.nx, cell), 2 * np.pi * np.fft.rfftfreq(self.nz, cell)
		self.kx, self.kz = kx[:, None], kz[None]
		self.k = np.hypot(self.kx, self.kz)
		self.k[0, 0] = 1.0
		# Small waves at random: long ones are higher, very short ones hardly there.
		rng = np.random.default_rng(11)
		length = 2 * np.pi / self.k
		size = small * length**1.35 * np.exp(-((length / 0.85) ** 4)) * np.exp(-((0.045 / length) ** 2)) * self.k**-0.5
		size = size * (0.35 + 0.65 * (self.kx / self.k) ** 2 + 0.5 * (self.kz / self.k) ** 2)
		self.sea = size * (rng.normal(size=size.shape) + 1j * rng.normal(size=size.shape)) * self.nx * self.nz / np.sqrt(WIDE * LONG)
		way = np.where(rng.uniform(size=size.shape) < 0.5, 1.0, -1.0)
		own = way * np.sqrt(waves.G * self.k + waves.TENSION * self.k**3)
		passing = own + self.mean * self.kz
		self.beats = np.round(passing * seconds / (2 * np.pi))  # whole waves in a loop

	def frame(self, t: int) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
		drift = np.exp(-1j * self.kz * self.extra[t])
		h = self.sea * np.exp(-2j * np.pi * self.beats * t / self.T) * drift
		b, half = self.big[t], waves.ACROSS // 2
		h[:half, :b.shape[1] - 1] += b[:half, :-1] * drift[:, :b.shape[1] - 1]
		h[-half + 1:, :b.shape[1] - 1] += b[-half + 1:, :-1] * drift[:, :b.shape[1] - 1]
		h[0, 0] = 0
		soft = np.exp(-((self.k * 0.018) ** 2))  # the shortest ones aren't drawn to their crests, they would fold
		back = lambda q: fft.irfft2(q, (self.nx, self.nz), workers=-1)
		high = back(h)
		dx, dz = (back(1j * q / self.k * h * soft) * CREST for q in (self.kx, self.kz))
		for where, size, radius, long, along in self.moved.get('local', ()):
			if abs(size[t]) < 2e-4:
				continue
			i, j = (np.abs(g - where[t, n]) < 0.7 for g, n in ((self.x, 0), (self.z, 2)))
			ox, oz = self.x[i][:, None] - where[t, 0], self.z[j][None] - where[t, 2]
			r = np.broadcast_to(radius, self.T)[t]
			if along is None:
				far = (ox**2 + oz**2) / r**2
			else:
				a = ox * along[t, 0] + oz * along[t, 2]
				far = (a / long) ** 2 + (ox**2 + oz**2 - a**2) / r**2
			high[np.ix_(i, j)] += size[t] * np.exp(-far / 2)
		return high, dx, dz


def _lace(size: int, wide: float, long: float, seed: int = 4) -> np.ndarray:
	"""The pattern in old foam, 1 on its threads and 0 in the middle of its holes; it repeats on all sides."""
	rng = np.random.default_rng(seed)
	u, v = np.meshgrid((np.arange(size) + 0.5) / size * wide, (np.arange(size) + 0.5) / size * long, indexing='ij')
	noise = gaussian_filter(rng.normal(size=(2, size, size)), (0, size * 0.03 / wide, size * 0.05 / long), mode='wrap')
	noise *= 0.022 / noise.std()
	fine = gaussian_filter(rng.normal(size=(2, size, size)), (0, size * 0.007 / wide, size * 0.009 / long), mode='wrap')
	fine *= 0.005 / fine.std()
	box = np.array([wide, long])
	found = np.zeros((size, size))
	for gap, weight in ((0.085, 1.0), (0.040, 0.80), (0.019, 0.55)):
		n = round(wide * long / gap**2 / 1.5)
		tree = cKDTree(rng.uniform(size=(n, 2)) * box, boxsize=box)
		p = np.stack([(u + noise[0] + fine[0]) % wide, (v + noise[1] + fine[1]) % long], -1) % box
		d, _ = tree.query(p, k=2, workers=-1)
		found = np.maximum(found, weight * np.exp(-(d[..., 1] - d[..., 0]) / (0.16 * gap)))
	blot = gaussian_filter(rng.normal(size=(size, size)), (size * 0.02 / wide, size * 0.05 / long), mode='wrap')
	found = np.clip(0.80 * found + 0.11 * blot / blot.std() + 0.08, 0, 1)
	rank = np.argsort(np.argsort(found.ravel())).reshape(found.shape) / found.size  # every grey as often as any other: the foam's share is what it covers
	return (255 * rank).astype(np.uint8)


def _throw(sources: list[dict], surface: Surface, level: float, seconds: float) -> tuple[list[dict], list[tuple], list[tuple]]:
	"""Drops: (blows, as {'first', 'at' (frames, n, 3), 'way', 'size', 'solid', 'light'}), where they land and where foam comes up at once, as (frame, x, z, how much, wide)."""
	rng = np.random.default_rng(8)
	T, dt, slow = surface.T, seconds / surface.T, waves.SLOW
	flow = surface.mean + np.roll(_rate(surface.extra, seconds), 0)
	born, lands, broken = [], [], []
	for s in sources:
		q, v = s['at'], _rate(s['at'], seconds)
		h = q[:, 1] - level
		for t in range(T):
			near = np.exp(-((h[t] / (1.3 * s['wide'])) ** 2)) / (1 + np.exp(h[t] / 0.008))  # in the water, but not deep
			past = v[t] - [0, 0, flow[t] / slow]  # through the water, which in truth passes faster
			speed = np.linalg.norm(past * [0.55, 1.0, 0.55 if s['kind'] != 'blade' else 0.35])
			force = near * max(speed - 0.45, 0) ** 1.6 * s['much']
			if s['kind'] == 'hand' and v[t, 1] > 0:
				force *= 0.35  # on the way out it only drips
			if force < 0.02 or ('middle' in s and s['middle'][t] > level + 0.02):  # on its way back the blade is in the air, flat and not far above the water
				continue
			broken.append((t, q[t, 0], q[t, 2], 9.0 * force, s['wide'] * 1.2))
			for kind, count in (('veil', 34), ('thread', 80), ('drop', 190), ('mist', 330)):
				n = rng.poisson(count * force * 60 * dt)
				if not n:
					continue
				a = rng.uniform(0, 2 * np.pi, n)
				ring = np.stack([np.cos(a), 0 * a, np.sin(a)], 1)
				lift = min(speed, 3.2) * {'hand': 0.70, 'foot': 0.36, 'blade': 0.70}[s['kind']]
				up = lift * {'veil': 0.30, 'thread': 0.55, 'drop': 0.62, 'mist': 0.66}[kind] * rng.gamma(2.6, 1 / 2.6, n)
				most = lift * (0.6 if kind == 'veil' else 1.25) * rng.uniform(0.6, 1.1, n)
				up = most * (1 - np.exp(-up / most))  # no drop flies much higher than the rest
				out = lift * 0.26 * rng.gamma(3, 0.33, n)
				way = ring * out[:, None] + np.stack([0 * a, up, 0 * a], 1)
				way += [0.30 * v[t, 0], 0, 0.30 * v[t, 2] + 0.5 * flow[t] / slow]
				way += rng.normal(0, 0.10, (n, 3))
				at = np.array([q[t, 0], level + 0.004, q[t, 2]]) + ring * s['wide'] * rng.uniform(0.4, 1.3, n)[:, None] + rng.normal(0, 0.006, (n, 3)) * [1, 0, 1]
				size = {'veil': rng.uniform(0.008, 0.020, n), 'thread': rng.uniform(0.0012, 0.0024, n), 'drop': np.clip(rng.lognormal(np.log(0.0015), 0.45, n), 0.0008, 0.0055), 'mist': rng.uniform(0.0007, 0.0014, n)}[kind]
				born.append((np.full(n, t) + rng.uniform(0, 1, n), at, way * slow, size, np.full(n, {'veil': 0, 'thread': 1, 'drop': 2, 'mist': 3}[kind])))
	if not born:
		return [], [], broken
	start, at, way, size, kind = (np.concatenate(x) for x in zip(*born))
	# They slow down in the air, the small ones sooner.
	drag = np.array([2.2, 0.8, 0.5, 2.6])[kind] * slow
	fall = np.maximum(2 * way[:, 1] / waves.G, 0.05) / (1 + 0.25 * drag * way[:, 1] / waves.G)
	life = np.where(kind == 0, np.minimum(fall, rng.uniform(0.16, 0.34, len(kind)) / slow), fall)
	blows = []
	order = np.argsort(start)
	for part in np.array_split(order, max(1, len(order) // 900)):
		first = int(np.floor(start[part].min()))
		last = int(np.ceil((start[part] + life[part] / dt).max())) + 1
		age = np.arange(first, last + 1)[:, None] * dt - start[part][None] * dt
		on = (age >= 0) & (age <= life[part])
		a = np.clip(age, 0, None)[..., None]
		k = drag[part][None, :, None]
		gone = (1 - np.exp(-k * a)) / k
		where = at[part][None] + way[part][None] * gone
		where[..., 1] -= (waves.G * (a / k - gone / k))[..., 0]
		speed = way[part][None] * np.exp(-k * a)
		speed[..., 1] -= waves.G * gone[..., 0]
		u = np.clip(age / life[part], 0, 1)
		veil = kind[part] == 0
		big = size[part] * np.where(veil, 0.7 + 1.6 * u, 1.0) * on
		solid = np.array([0.20, 0.75, 0.90, 0.42])[kind[part]] * np.where(veil, np.minimum(u / 0.15, 1) * (1 - u) ** 1.2, np.minimum((1 - u) * 6, 1)) * on
		blows.append({'first': first, 'at': where.astype(np.float32), 'way': speed.astype(np.float32), 'size': big.astype(np.float32), 'solid': solid.astype(np.float32),
			'light': rng.beta(2.4, 1.2, len(part)).astype(np.float32)})
	end = life
	k = drag[:, None]
	gone = (1 - np.exp(-k * end[:, None])) / k
	down = at + way * gone
	weight = np.array([0.0, 0.35, 0.5, 0.06])[kind] * (size / 0.0015) ** 1.5
	frame = np.floor(start + end / dt).astype(int)
	keep = weight > 0
	lands = list(zip(frame[keep] % T, down[keep, 0], down[keep, 2], 0.16 * weight[keep], np.full(keep.sum(), 0.014)))
	return blows, lands, broken


def _bubbles(points: dict[str, np.ndarray], flow: np.ndarray, level: float, seconds: float) -> list[dict]:
	"""Air that hands and feet take down with them."""
	rng = np.random.default_rng(21)
	T, dt, slow = len(flow), seconds / len(flow), waves.SLOW
	born = []
	for s in ('left', 'right'):
		along = points[f'{s}_wrist'] - points[f'{s}_elbow']
		hand = points[f'{s}_wrist'] + 0.10 * along / np.linalg.norm(along, axis=1, keepdims=True)
		# A foot draws air down from just under the surface, a hand brings it along from above.
		for q, much, deepest, draws in ((hand, 180, 0.30, 0.01), (points[f'{s}_wrist'], 90, 0.26, 0.01), (points[f'{s}_foot'], 420, 0.30, 0.105), (points[f'{s}_ankle'], 260, 0.26, 0.125)):
			v, h = _rate(q, seconds), q[:, 1] - level
			air = 0.0
			for n in range(2 * T):
				t = n % T
				if h[t] > -draws:
					air = min(air + 0.5, 1.0)  # out in the air, or so near to it that it draws some down
				force = air * np.clip(np.linalg.norm(v[t]) - 0.25, 0, 2.5) * (-deepest < h[t] < -0.01)
				air *= np.exp(-(0.035 if h[t] < -draws else 0) * 60 * dt)
				if n >= T and force:  # the first round only fills the air
					born.append((t, q[t], v[t], rng.poisson(much * force * 60 * dt * 0.5)))
	born = [b for b in born if b[3]]
	start, at, way, size, life = [], [], [], [], []
	for t, q, v, n in born:
		start.append(t + rng.uniform(0, 1, n))
		at.append(q + rng.normal(0, 0.030, (n, 3)))
		way.append(slow * (0.35 * v * rng.uniform(0.2, 1.2, (n, 1)) + rng.normal(0, 0.10, (n, 3))))
		size.append(np.clip(rng.lognormal(np.log(0.0021), 0.5, n), 0.001, 0.008))
		life.append(rng.uniform(0.5, 1.7, n))
	if not start:
		return []
	start, at, way, size, life = (np.concatenate(x) for x in (start, at, way, size, life))
	far = np.cumsum(flow) * dt
	whole = far[-1]
	blows = []
	order = np.argsort(start)
	for part in np.array_split(order, max(1, len(order) // 900)):
		first = int(np.floor(start[part].min()))
		last = int(np.ceil((start[part] + life[part] / dt).max())) + 1
		n = np.arange(first, last + 1)
		age = n[:, None] * dt - start[part][None] * dt
		a = np.clip(age, 0, None)
		u = np.clip(age / life[part], 0, 1)
		k = 5.0
		where = at[part][None] + way[part][None] * ((1 - np.exp(-k * a)) / k)[..., None]
		where[..., 1] += (0.10 + 14 * size[part]) * slow * a
		passed = lambda f: far[np.floor(f).astype(int) % T] + whole * np.floor(np.floor(f) / T)
		where[..., 2] += passed(n)[:, None] - passed(start[part])[None]
		on = (age >= 0) & (u < 1) & (where[..., 1] < level - 0.006)
		blows.append({'first': first, 'at': where.astype(np.float32), 'way': 0 * where.astype(np.float32), 'size': (size[part] * on).astype(np.float32),
			'solid': (0.95 * np.minimum(u / 0.05, 1) * (1 - u) ** 0.6 * on).astype(np.float32), 'light': rng.uniform(0.55, 1.0, len(part)).astype(np.float32)})
	return blows


def simulate(prop: dict, boat: dict | None, cell: float) -> dict:
	"""prop: the water as lib/props.py places it; boat: the scull, if there is one."""
	level, mover = prop['pos'][1], boat or prop
	seconds, w = mover['seconds'], prop['width'] / 2
	if boat:
		speed = np.array(boat['speed'])
		blades = [(np.array(o['lock']) + boat['outboard'] * np.array(o['along']), np.array(o['along'])) for o in boat['oars']]
		points, boat = {}, boat | {'blades': blades}
	else:
		points = {n: np.array(q) for n, q in prop['tracks'].items()}
		speed = np.full(len(next(iter(points.values()))), prop['speed'])
	T = len(speed)
	# A whole number of cells passes in a loop, so that foam needs no resampling at the seam.
	whole = speed.mean() * seconds
	speed = speed * (round(whole / cell) * cell / whole)
	whole = speed.mean() * seconds
	moved = waves.boat(np.array(boat['surge']), blades, level, speed, seconds) if boat else waves.swimmer(points, level, seconds)
	surface = Surface(moved, speed, seconds, cell, 0.0056 if boat else 0.0048)
	(near, far), front = prop['ends'], prop.get('front', w)
	i0, i1 = round((-w - surface.x[0]) / cell), round((front - surface.x[0]) / cell) + 1
	j0, j1 = round((near - surface.z[0]) / cell), round((far - surface.z[0]) / cell) + 1
	i1, j1 = i1 - (i1 - i0 + 1) % 2, j1 - (j1 - j0 + 1) % 2
	i0, j0 = max(i0, 0), max(j0, 0)
	x, z = surface.x[i0:i1], surface.z[j0:j1]
	high, dx, dz, tilt = (np.empty((T, len(x), len(z)), np.float32) for _ in range(4))
	across, along, folded = (np.empty((T, len(x), len(z)), np.float32) for _ in range(3))
	for t in range(T):
		h, a, b = surface.frame(t)
		h, a, b = h[i0:i1, j0:j1], a[i0:i1, j0:j1], b[i0:i1, j0:j1]
		ax, az = np.gradient(a, cell)
		bx, bz = np.gradient(b, cell)
		hx, hz = np.gradient(h, cell)
		folded[t] = (1 + ax) * (1 + bz) - az * bx
		across[t], along[t] = hx / np.maximum(1 + ax, 0.35), hz / np.maximum(1 + bz, 0.35)
		high[t], dx[t], dz[t] = h, a, b

	blows, lands, broken = _throw(_sources(points, boat), surface, level, seconds)
	foam = _foam(surface, speed, x, z, folded, lands, broken, level, seconds, points, boat, moved)

	# One picture a frame, side by side: foam, the two slopes, and how fresh the foam is.
	columns = int(np.ceil(np.sqrt(T * len(x) / len(z))))
	rows = -(-T // columns)
	sheet = np.zeros((rows * len(x), columns * len(z), 4), np.uint8)
	byte = lambda q: np.clip(255 * q + 0.5, 0, 255).astype(np.uint8)
	for t in range(T):
		r, c = divmod(t, columns)
		sheet[r * len(x):(r + 1) * len(x), c * len(z):(c + 1) * len(z)] = np.stack([byte(foam[t]), byte(0.5 + across[t] / (2 * STEEP)), byte(0.5 + along[t] / (2 * STEEP)), np.full(foam[t].shape, 255, np.uint8)], -1)
	repeats = max(1, round(abs(whole) / 1.5))
	out = {'x': x[::2], 'z': z[::2], 'high': high[:, ::2, ::2], 'dx': dx[:, ::2, ::2], 'dz': dz[:, ::2, ::2], 'sheet': sheet, 'grid': np.array([rows, columns]), 'steep': np.array(STEEP), 'cell': np.array(cell),
		'passed': np.cumsum(speed) * seconds / T, 'lace': _lace(LACE, 1.2, abs(whole) / repeats), 'tile': np.array([1.2, abs(whole) / repeats]), 'foam_edge': foam[:, -1, ::2]}
	for name, found in (('spray', blows), ('bubbles', _bubbles(points, speed, level, seconds) if not boat else [])):
		out[name] = np.array(len(found))
		for n, b in enumerate(found):
			out |= {f'{name}_{n}_{k}': np.asarray(v) for k, v in b.items()}
	return out


def _foam(surface, speed, x, z, folded, lands, broken, level, seconds, points, boat, moved) -> np.ndarray:
	"""Share of the surface that foam covers (frames, x, z).

	It is followed in cells that go with the water, so that nothing is blurred by the passing; the window moves on by whole cells and the rest is put right when
	it is drawn."""
	T, cell, dt = surface.T, surface.cell, seconds / surface.T
	far = np.cumsum(speed) * dt
	whole = far[-1]
	place = lambda n: far[n % T] + whole * (n // T)
	by_frame = [[] for _ in range(T)]
	for t, *rest in lands + broken:
		by_frame[t].append(rest)
	# Slow eddies that stay in the water: they pull foam into streaks.
	rng = np.random.default_rng(17)
	tile = round(abs(whole) / cell)
	eddy = gaussian_filter(rng.normal(size=(len(x), tile)), (0.07 / cell, 0.10 / cell), mode=('nearest', 'wrap')) + 0.5 * gaussian_filter(rng.normal(size=(len(x), tile)), (0.03 / cell, 0.045 / cell), mode=('nearest', 'wrap')) * 0.5
	patchy = gaussian_filter(rng.normal(size=(len(x), tile)), (0.02 / cell, 0.05 / cell), mode=('nearest', 'wrap'))
	patchy = np.clip(0.75 + 0.6 * patchy / patchy.std(), 0, 2)
	ux, uz = np.gradient(eddy, cell, axis=1), -np.gradient(eddy, cell, axis=0)
	push = 0.085 * waves.SLOW / np.sqrt((ux**2 + uz**2).mean())
	ux, uz = ux * push, uz * push
	foam = np.zeros((len(x), len(z)))
	out = np.empty((T, len(x), len(z)), np.float32)
	done, every, loops = 0, 4, 3
	X, Z = np.meshgrid(x, z, indexing='ij')
	for n in range(loops * T):
		t = n % T
		step = int(np.round(place(n) / cell)) - done
		done += step
		if step:
			foam = np.roll(foam, step, axis=1)
			if step > 0:
				foam[:, :step] = 0
			else:
				foam[:, step:] = 0
		here = (np.arange(len(z)) - done) % tile  # which piece of water is under each column
		late = place(n) - done * cell
		if n % every == 0:
			vx, vz = ux[:, here].copy(), uz[:, here].copy()
			for centre, age, turn in moved.get('whirls', ()):
				if age[t] > 2.2:
					continue
				ox, oz = X - centre[t, 0], Z - centre[t, 2]
				r2, core = ox**2 + oz**2, 0.045 + 0.03 * age[t]
				spin = turn * 0.075 * np.exp(-age[t] / 1.6) * (1 - np.exp(-r2 / core**2)) / np.maximum(r2, 1e-4) * waves.SLOW
				vx, vz = vx - spin * oz, vz + spin * ox
			i, j = np.meshgrid(np.arange(len(x)), np.arange(len(z)), indexing='ij')
			foam = np.clip(map_coordinates(foam, [i - vx * dt * every / cell, j - vz * dt * every / cell], order=3, mode='constant'), 0, 1)
		# Thick foam lasts, thin foam goes.
		foam *= np.exp(-dt * waves.SLOW ** 0.5 / (FOAM_LIFE * (0.45 + 0.8 * foam)))
		add = 5.0 * np.clip(0.42 - folded[t], 0, 0.6)  # where crests fold over
		for a, b, much, wide in by_frame[t]:
			p, q = int(round((a - x[0]) / cell)), int(round((b - z[0] - late) / cell))
			m = max(1, int(np.ceil(2.5 * wide / cell)))
			i0, i1, j0, j1 = max(p - m, 0), min(p + m + 1, len(x)), max(q - m, 0), min(q + m + 1, len(z))
			if i0 < i1 and j0 < j1:
				add[i0:i1, j0:j1] += much / dt * 0.1 * np.exp(-((x[i0:i1, None] - a) ** 2 + (z[None, j0:j1] - b) ** 2) / (2 * wide**2))
		if boat is None:
			for name, wide, much in (('left_shoulder', 0.08, 1.3), ('right_shoulder', 0.08, 1.3), ('head', 0.07, 1.6), ('spine2', 0.12, 0.7), ('pelvis', 0.12, 0.9), ('left_foot', 0.07, 3.2), ('right_foot', 0.07, 3.2), ('left_ankle', 0.06, 1.6), ('right_ankle', 0.06, 1.6)):
				q = points[name][t]
				near = np.exp(-(((q[1] - level) / (0.10 if 'spine' not in name and 'pelvis' not in name else 0.16)) ** 2))
				add += much * near * np.exp(-((X - q[0]) ** 2 + (Z - q[2]) ** 2) / (2 * wide**2))
		else:
			rim = 0.180 * (1 - (np.abs(z - 0.05) / 4.2) ** 2)
			add += (2.0 * np.exp(-(((np.abs(X) - rim[None] - 0.012) / 0.020) ** 2))) * speed[t] / speed.mean()
			for q, along in boat['blades']:
				wet = 1 / (1 + np.exp((q[t, 1] - level - 0.02) / 0.02))
				slip = wet * np.clip((q[(t + 1) % T, 2] - q[t - 1, 2]) / (2 * dt) - speed[t], 0, 2.5)
				a = (X - q[t, 0]) * along[t, 0] + (Z - q[t, 2]) * along[t, 2]
				off = np.hypot(X - q[t, 0], Z - q[t, 2]) ** 2 - a**2
				add += 3.4 * slip * np.exp(-((a / 0.19) ** 2) - off / 0.055**2)
		foam = 1 - (1 - foam) * np.exp(-add * patchy[:, here] * dt)
		if n >= (loops - 1) * T:
			share = late / cell
			moved_on = np.roll(foam, 1, axis=1) if share > 0 else np.roll(foam, -1, axis=1)
			out[t] = (1 - abs(share)) * foam + abs(share) * moved_on
	return out


def keep(prop: dict, boat: dict | None, file: Path) -> None:
	np.savez(file, **simulate(prop, boat, 0.02 if boat else 0.015))
