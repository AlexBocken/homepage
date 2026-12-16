"""The surface of the water around a swimmer or a boat, as their movement makes it: linear gravity waves on deep water.

Two things push the water: a body or a hull lies in it and presses it down, and hands, feet and blades throw it aside where they go in and out. Swimmer and
boat stay in place and the water runs past, so that the waves trail behind them. The equations are linear and what pushes repeats after every loop: they are
solved frequency by frequency, for waves across the plane and over time at once. That gives the state that a simulation would settle in after
endless strokes, and it closes exactly. lib/water.py puts ripples, crests, foam and spray on top.
"""

from __future__ import annotations

import numpy as np

# The water is shown slower than it is: at its real pace it draws the eye away from the body. It passes at this share of the real speed, and waves, drops and
# foam move in the same slow motion, which for waves is the same as less gravity. Swimmer, rower and oars keep their own pace.
SLOW = 0.70
G, TENSION = 9.81 * SLOW**2, 7.3e-5 * SLOW**2  # m/s^2; surface tension by density, m^3/s^2
CALM, THICK = 0.75 * SLOW, 0.0035 * SLOW  # how fast waves die away: all of them (1/s), and short ones more (m^2/s)
CELL, ACROSS, ALONG = 0.03, 240, 360  # the plane repeats after so many cells; the waves are gone by then
# Of a swimmer, what presses the water down, and over what radius: (point, metres of water, radius). And what throws it aside: (point, volume in litres).
HULL = (('head', 0.012, 0.12), ('neck', 0.012, 0.15), ('spine2', 0.020, 0.18), ('pelvis', 0.018, 0.17), ('left_knee', 0.008, 0.11), ('right_knee', 0.008, 0.11))
LIMBS = (('left_wrist', 3.6), ('right_wrist', 3.6), ('left_elbow', 2.8), ('right_elbow', 2.8), ('left_foot', 4.2), ('right_foot', 4.2))
MOST = 0.045  # metres: higher waves are rounded off, linear ones know no limit


def _rate(x: np.ndarray, seconds: float) -> np.ndarray:
	return (np.roll(x, -1, 0) - np.roll(x, 1, 0)) / (2 * seconds / len(x))


def swimmer(points: dict[str, np.ndarray], level: float, seconds: float) -> dict:
	"""What moves the water: 'press' (places (frames, 3), metres of water per frame, radius), 'throw' (places, m^3/s per frame, radius)."""
	under = lambda q: 1 / (1 + np.exp((q[:, 1] - level) / 0.025))
	return {
		'press': [(points[n], head * np.exp(-np.clip(level - points[n][:, 1], 0, None) / 0.25), radius) for n, head, radius in HULL],
		'throw': [(points[n], _rate(under(points[n]), seconds) * litres / 1000, 0.065) for n, litres in LIMBS],
	}


def passed(flow: float | np.ndarray, seconds: float, frames: int) -> tuple[float, np.ndarray]:
	"""(mean speed, how far the water is ahead of that in every frame) for water whose speed may change in the course of a loop."""
	flow = np.broadcast_to(np.asarray(flow, float), frames)
	extra = np.cumsum(flow - flow.mean()) * seconds / frames
	return float(flow.mean()), extra - extra.mean()


def boat(surge: np.ndarray, blades: list[tuple[np.ndarray, np.ndarray]], level: float, flow: np.ndarray, seconds: float) -> dict:
	"""The same for a slim hull that surges along z, and its blades: the middle of each and the way along it, outwards (frames, 3).

	A blade in the water goes astern faster than the water does: it piles it up in front of its driving face and leaves a hollow behind. As it comes out, that
	becomes a puddle: two whirls, one at each end of the blade, that stay in the water, go astern with it and die away. 'local' holds these shapes."""
	still, T = np.zeros(len(surge)), len(surge)
	hull = [(np.stack([still, still + level, d + surge], 1), still + head, 0.14) for d, head in zip(np.linspace(-2.4, 2.4, 13), 0.012 * np.r_[1.6, np.ones(11), 1.3])]
	mean, extra = passed(flow, seconds, T)
	now = np.arange(T) * seconds / T
	throw, local, foam = [], [], []
	for q, along in blades:
		wet = 1 / (1 + np.exp((q[:, 1] - level - 0.02) / 0.02))
		push = wet * np.clip(_rate(q[:, 2], seconds) - flow, 0, 2.0)  # through the water
		throw.append((q, _rate(wet, seconds) * 0.0045, 0.08))
		level_along = along * [1, 0, 1]
		level_along /= np.linalg.norm(level_along, axis=1, keepdims=True)
		face = np.stack([-level_along[:, 2], still, level_along[:, 0]], 1)
		face *= np.where(face[:, 2] < 0, -1.0, 1.0)[:, None]  # the driving face looks astern
		for out in (-0.12, 0.0, 0.12):
			at = q + out * level_along
			throw += [(at + side * 0.10 * face, side * push * 0.0022, 0.07) for side in (1, -1)]
		for side, high, wide in ((1, 0.042, 0.090), (-1, -0.048, 0.100)):
			local.append((q + side * 0.115 * face, high * np.minimum(push / 1.2, 1.3), wide, 0.17, level_along))
		for f in np.flatnonzero((wet >= 0.5) & (np.roll(wet, -1) < 0.5)):
			age = (now - now[f]) % seconds
			gone = mean * age + extra - extra[f]
			fade = np.minimum(age / 0.10, 1) * np.exp(-((age / 1.25) ** 2))
			for end, turn in ((-0.15, 1.0), (0.15, -1.0)):
				start = q[f] + end * level_along[f]
				centre = np.stack([start[0] + still, still + level, start[2] + gone], 1)
				local.append((centre, -0.075 * fade, 0.060 + 0.030 * age, None, None))
				local.append((centre, 0.034 * fade, 0.120 + 0.060 * age, None, None))
				foam.append((centre, age, turn))
	return {'press': hull, 'throw': throw, 'local': local, 'whirls': foam}


def solve(moved: dict, flow: np.ndarray, seconds: float) -> np.ndarray:
	"""Height of the water (frames, ACROSS, ALONG) as moved by what swimmer() or boat() gives, in a frame in which the water passes at its mean speed.

	flow: m/s of the water towards +z in every frame. Water that runs unevenly is solved in a frame that runs unevenly with it; only the places are moved there."""
	T = len(flow)
	mean, extra = passed(flow, seconds, T)
	gx, gz = axes(mean)
	press, throw = np.zeros((T, ACROSS, ALONG)), np.zeros((T, ACROSS, ALONG))

	def add(field, where, size, radius):
		where = where - extra[:, None] * [0, 0, 1]
		a, b = (np.exp(-((g[None] - where[:, k, None]) ** 2) / (2 * radius**2)) for g, k in ((gx, 0), (gz, 2)))
		field += size[:, None, None] * a[:, :, None] * b[:, None, :]

	for where, head, radius in moved['press']:
		add(press, where, G * head, radius)
	for where, volume, radius in moved['throw']:
		add(throw, where, volume / (2 * np.pi * radius**2), radius)

	kx, kz = 2 * np.pi * np.fft.fftfreq(ACROSS, CELL), 2 * np.pi * np.fft.rfftfreq(ALONG, CELL)
	k = np.hypot(kx[:, None], kz[None])
	omega = 2 * np.pi * np.fft.fftfreq(T, seconds / T)
	rate = 1j * (omega[:, None, None] + mean * kz[None, None]) + CALM + THICK * k[None] ** 2
	P, Q = np.fft.rfftn(press), np.fft.rfftn(throw)
	high = np.fft.irfftn((rate * Q - k * P) / (rate**2 + k * (G + TENSION * k**2)), press.shape, axes=(0, 1, 2))
	return MOST * np.tanh((high - high.mean()) / MOST)


def axes(flow: float) -> tuple[np.ndarray, np.ndarray]:
	"""Where the cells of that plane are; there is more room behind than ahead."""
	return np.arange(ACROSS) * CELL - ACROSS * CELL / 2, np.arange(ALONG) * CELL - ALONG * CELL / 2 + np.sign(flow) * 2.16
