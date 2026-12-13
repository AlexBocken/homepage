"""Place equipment from the motion, by the anchor rules in a spec.

A prop either follows the body every frame (a barbell in the hands) or is fixed
for the whole clip (a pull-up bar, a bench), placed from the motion statistics.
The output is plain JSON (in the clip's +Y-up frame) that the Blender preview
reads, and that QA uses to measure contacts.

Kept free of scipy: Blender's bundled Python only has numpy.
"""

from __future__ import annotations

import numpy as np

from .skeleton import J

BARBELL_LENGTH = 2.2
# The bar sits in the palm, a little past the wrist joint along the forearm.
PALM_OFFSET = 0.05


def _unit(v):
	return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def _palm(j, side):
	w = j[:, J[f'{side}_wrist']]
	e = j[:, J[f'{side}_elbow']]
	return w + PALM_OFFSET * _unit(w - e)


def _torso_frame(j):
	lateral = _unit(j[:, J['left_shoulder']] - j[:, J['right_shoulder']])
	up = _unit(j[:, J['neck']] - j[:, J['pelvis']])
	forward = _unit(np.cross(lateral, up))
	return lateral, up, forward


def anchor_point(j: np.ndarray, anchor: str) -> tuple[np.ndarray, np.ndarray]:
	"""(T, 3) position and (T, 3) bar axis for a named anchor."""
	if anchor == 'palms':
		l, r = _palm(j, 'left'), _palm(j, 'right')
		return (l + r) / 2.0, _unit(l - r)
	if anchor == 'upper_back':
		# High-bar position: across the traps, just behind and below the neck joint.
		lateral, up, forward = _torso_frame(j)
		base = (j[:, J['neck']] + j[:, J['spine3']]) / 2.0
		return base - 0.09 * forward + 0.02 * up, lateral
	raise ValueError(f'unknown anchor {anchor!r}')


def place(prop: dict, j: np.ndarray) -> dict:
	kind = prop['type']
	name = prop.get('name', kind)
	if kind == 'barbell':
		pos, axis = anchor_point(j, prop['anchor'])
		return {'name': name, 'type': kind, 'follow': True, 'length': BARBELL_LENGTH,
			'pos': pos.tolist(), 'axis': axis.tolist()}
	if kind == 'bar':
		# A fixed bar (pull-up): where the palms are at their highest, axis left-right.
		pos, _ = anchor_point(j, 'palms')
		i = int(np.argmax(pos[:, 1]))
		center = pos[i] + np.array([0.0, 0.02, 0.0])
		return {'name': name, 'type': kind, 'follow': False, 'length': float(prop.get('length', 1.2)),
			'pos': center.tolist(), 'axis': [1.0, 0.0, 0.0]}
	if kind == 'bench':
		# Flat bench under the torso; the pad top sits below the lowest pelvis/spine3.
		pel = j[:, J['pelvis']]
		up3 = j[:, J['spine3']]
		top = float(min(pel[:, 1].min(), up3[:, 1].min()) - prop.get('pad_gap_m', 0.11))
		mid = ((pel + up3) / 2.0).mean(axis=0)
		d = (up3 - pel).mean(axis=0)
		d[1] = 0.0
		d = _unit(d)
		# Most of the bench extends towards the head.
		length = float(prop.get('length', 1.2))
		center = mid + d * 0.15
		return {'name': name, 'type': kind, 'follow': False, 'top_y': top, 'length': length,
			'width': float(prop.get('width', 0.3)), 'pos': [float(center[0]), top, float(center[2])],
			'dir': d.tolist()}
	if kind == 'cable':
		# One cable per side: a fixed pulley, a handle in the palm, the cable between.
		side = prop['side']
		palm = _palm(j, side)
		sign = 1.0 if side == 'left' else -1.0
		height = {'high': 2.2, 'mid': 1.2, 'low': 0.15}[prop.get('pulley', 'high')]
		pulley = np.array([sign * float(prop.get('spread_m', 1.3)), height, float(palm[:, 2].mean())])
		return {'name': name, 'type': kind, 'follow': True, 'side': side,
			'pulley': pulley.tolist(), 'pos': palm.tolist()}
	raise ValueError(f'unknown prop type {kind!r}')


def place_all(spec: dict, j: np.ndarray) -> list[dict]:
	return [place(p, j) for p in spec.get('props', [])]


def _dist_to_line(p, center, axis):
	d = p - center
	return np.linalg.norm(d - np.sum(d * axis, axis=-1, keepdims=True) * axis, axis=-1)


def contact_distance_cm(contact: dict, placed: list[dict], j: np.ndarray) -> np.ndarray:
	"""Per-frame distance (cm) from a joint to the prop it should touch."""
	prop = next((p for p in placed if p['name'] == contact['prop']), None)
	if prop is None:
		raise KeyError(f"contact names unknown prop {contact['prop']!r}")
	pt = j[:, J[contact['joint']]]
	if prop['type'] in ('barbell', 'bar'):
		center = np.asarray(prop['pos'], float)
		axis = _unit(np.asarray(prop['axis'], float))
		if center.ndim == 1:
			center = np.broadcast_to(center, pt.shape)
		if axis.ndim == 1:
			axis = np.broadcast_to(axis, pt.shape)
		return _dist_to_line(pt, center, axis) * 100.0
	if prop['type'] == 'bench':
		# Height above the pad (the joint is inside the body, so some gap is expected).
		return np.abs(pt[:, 1] - prop['top_y']) * 100.0
	if prop['type'] == 'cable':
		return np.linalg.norm(pt - np.asarray(prop['pos']), axis=-1) * 100.0
	raise ValueError(prop['type'])
