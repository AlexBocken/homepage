"""The bikes and the elliptical: where their cranks, pedals, levers and plates are at any moment.

blender/cardio_pack.py brings the models to these measures, lib/choreo.py puts the body on them and
blender/equipment.py turns the parts, so all three agree. Metres, clip coordinates (+Y up, facing +Z),
the crank axle at z = 0. A crank angle is 0 at the top and grows forward: 90 degrees is in front.

Kept free of scipy: Blender's bundled Python only has numpy.
"""

from __future__ import annotations

import numpy as np

SIDES = ('left', 'right')
SIGN = (1.0, -1.0)

# axle: height of the crank axle. crank: its length. pedal: from the midline to the middle of a pedal. deck: from the
# pedal's axle up to the sole. saddle: the middle of its top (height, depth). grip: where the hands hold (x, height, depth);
# on a lever it is seen from the joint, with the lever's lower arm hanging straight down.
# Levers: joint (height, depth), arm down to the rod, and the rod from there to the pedal or crank pin.
MACHINES: dict[str, dict] = {
	'spin_bike': {'axle': 0.3346, 'crank': 0.1725, 'pedal': 0.137, 'deck': 0.028, 'saddle': (1.002, -0.225), 'grip': (0.206, 1.105, 0.535)},
	'road_bike': {'axle': 0.2678, 'crank': 0.1725, 'pedal': 0.105, 'deck': 0.015, 'saddle': (0.925, -0.205), 'grip': (0.1875, 0.97, 0.560), 'wheels': ((0.3395, -0.431), (0.3395, 0.568))},
	'air_bike': {'axle': 0.3617, 'crank': 0.1725, 'pedal': 0.161, 'deck': 0.0175, 'saddle': (1.005, -0.250),
		'joint': (0.7503, 0.3718), 'arm': 0.4623, 'rod': 0.411, 'grip': (0.215, 0.520, -0.025)},
	'elliptical': {'axle': 0.2788, 'crank': 0.165, 'pedal': 0.161, 'joint': (0.8074, 0.8137), 'arm': 0.6127, 'rod': 0.7550,
		'plate': (0.435, 0.023), 'grip': (0.275, 0.62, -0.050)},
}
GEAR = 2.5  # turns of the road bike's wheels per turn of the cranks


def angle(frames: int, turns: int, start: float = 0.0) -> np.ndarray:
	"""The left crank's angle over the loop (radians)."""
	return 2 * np.pi * turns * np.arange(frames) / frames + np.radians(start)


def pin(machine: str, side: int, a: np.ndarray) -> np.ndarray:
	"""(T, 3) middle of a pedal's axle. a: the left crank's angle; the right one is opposite."""
	m = MACHINES[machine]
	a = np.asarray(a) + np.pi * side
	return np.stack([np.full(len(a), SIGN[side] * m['pedal']), m['axle'] + m['crank'] * np.cos(a), m['crank'] * np.sin(a)], axis=1)


def linkage(machine: str, side: int, a: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
	"""(lever, rod) turns about x, radians: the rod runs from the crank's pin to the foot of the lever.
	Lever: 0 with its lower arm straight down, positive when its top goes forward. Rod: 0 level, positive when its front end is lower."""
	m = MACHINES[machine]
	p = pin(machine, side, a)[:, 1:]
	j = np.array(m['joint'])
	d = j - p
	far = np.linalg.norm(d, axis=1)
	# From the pin towards the joint, then square to it: downwards and forwards.
	along = (m['rod'] ** 2 - m['arm'] ** 2 + far**2) / (2 * far)
	off = np.sqrt(m['rod'] ** 2 - along**2)
	u = d / far[:, None]
	foot = p + along[:, None] * u + off[:, None] * np.stack([-u[:, 1], u[:, 0]], axis=1)
	low, rod = foot - j, foot - p
	return np.arctan2(-low[:, 1], -low[:, 0]), np.arctan2(-rod[:, 0], rod[:, 1])


def turned(v, angle: np.ndarray) -> np.ndarray:
	"""(T, 3) a vector turned about x: up goes forward."""
	x, y, z = v
	c, s = np.cos(angle), np.sin(angle)
	return np.stack([np.full(len(c), float(x)), y * c - z * s, y * s + z * c], axis=1)


def lever_point(machine: str, side: int, a: np.ndarray, point) -> np.ndarray:
	"""(T, 3) a point on a lever: (x, height, depth) from its joint."""
	m = MACHINES[machine]
	x, y, z = point
	return np.array([0.0, *m['joint']]) + turned((SIGN[side] * x, y, z), linkage(machine, side, a)[0])


def plate_point(side: int, a: np.ndarray, along: float, above: float) -> np.ndarray:
	"""(T, 3) a point on a foot plate of the elliptical, seen from the crank's pin along the rod."""
	return pin('elliptical', side, a) + turned((0.0, above, along), linkage('elliptical', side, a)[1])


def tilt(machine: str, side: int, a: np.ndarray) -> np.ndarray:
	"""How far a foot points its toes down (degrees): the heel comes low in front and highest behind, on the way up.
	Every other turn is a little different."""
	a = np.asarray(a) + np.pi * side
	mean, swing = {'spin_bike': (12, 10), 'road_bike': (14, 11), 'air_bike': (9, 9)}[machine]
	return mean + swing * np.cos(a - np.radians(285)) + 1.5 * np.cos(2 * a - np.radians(200)) + 1.3 * np.cos(a / 2 - 0.6)


def sway(machine: str, a: np.ndarray) -> np.ndarray:
	"""The road bike leans a little away from the leg that pushes (degrees, to the left), with its rider."""
	return (-0.55 * np.sin(a - 0.35) + 0.12 * np.sin(a / 2 + 0.8)) * (machine == 'road_bike')


def tracks(machine: str, a: np.ndarray) -> dict[str, dict]:
	"""Every moving part: where its pivot is and how far it has turned about x, frame by frame."""
	m, out = MACHINES[machine], {}
	for side, s in enumerate(SIDES):
		p = pin(machine, side, a)
		out[f'crank_{s}'] = {'pos': np.tile([0.0, m['axle'], 0.0], (len(a), 1)), 'turn': a + np.pi * side}
		if 'deck' in m:
			out[f'pedal_{s}'] = {'pos': p * [0, 1, 1], 'turn': np.radians(tilt(machine, side, a))}
		if 'joint' in m:
			lever, rod = linkage(machine, side, a)
			out[f'lever_{s}'] = {'pos': np.tile([0.0, *m['joint']], (len(a), 1)), 'turn': lever}
			out[f'rod_{s}'] = {'pos': p * [0, 1, 1], 'turn': rod}
	for where, (r, z) in zip(('rear', 'front'), m.get('wheels', ())):
		out[f'wheel_{where}'] = {'pos': np.tile([0.0, r, z], (len(a), 1)), 'turn': GEAR * a}
	return {k: {n: np.asarray(x).tolist() for n, x in v.items()} for k, v in out.items()}
