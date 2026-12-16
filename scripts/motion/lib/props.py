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
PLATE_RADIUS = 0.225
# The bar sits in the palm, a little past the wrist joint along the forearm.
PALM_OFFSET = 0.05
# How far a bar on the upper back sits behind the spine joints.
BACK_OFFSET = 0.09
# And how far above the middle between neck and upper spine joint.
BACK_LIFT = 0.02


def _unit(v):
	return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def _palm(j, side, palms=None):
	if palms is not None:
		return palms[0 if side == 'left' else 1]
	w = j[:, J[f'{side}_wrist']]
	e = j[:, J[f'{side}_elbow']]
	return w + PALM_OFFSET * _unit(w - e)


def _torso_frame(j):
	lateral = _unit(j[:, J['left_shoulder']] - j[:, J['right_shoulder']])
	up = _unit(j[:, J['neck']] - j[:, J['pelvis']])
	forward = _unit(np.cross(lateral, up))
	return lateral, up, forward


def anchor_point(j: np.ndarray, anchor: str, back: float = BACK_OFFSET, palms=None, lift: float = BACK_LIFT) -> tuple[np.ndarray, np.ndarray]:
	"""(T, 3) position and (T, 3) bar axis for a named anchor."""
	if anchor == 'palms':
		l, r = _palm(j, 'left', palms), _palm(j, 'right', palms)
		return (l + r) / 2.0, _unit(l - r)
	if anchor == 'upper_back':
		# High-bar position: across the traps, just behind and below the neck joint.
		lateral, up, forward = _torso_frame(j)
		base = (j[:, J['neck']] + j[:, J['spine3']]) / 2.0
		return base - back * forward + lift * up, lateral
	raise ValueError(f'unknown anchor {anchor!r}')


def place(prop: dict, j: np.ndarray, back: float = BACK_OFFSET, palms: np.ndarray | None = None, thumbs: np.ndarray | None = None,
		lift: float = BACK_LIFT) -> dict:
	kind = prop['type']
	name = prop.get('name', kind)
	if kind == 'barbell':
		pos, axis = anchor_point(j, prop['anchor'], back, palms, lift)
		return {'name': name, 'type': kind, 'follow': True, 'length': BARBELL_LENGTH, 'plate_radius': float(prop.get('plate_radius_m', PLATE_RADIUS)),
			'pos': pos.tolist(), 'axis': axis.tolist()}
	if kind == 'bar':
		# A fixed bar (pull-up): where the palms are at their highest, axis left-right.
		pos, _ = anchor_point(j, 'palms', palms=palms)
		i = int(np.argmax(pos[:, 1]))
		center = pos[i] + np.array([0.0, 0.02 if palms is None else 0.0, 0.0])
		return {'name': name, 'type': kind, 'follow': False, 'length': float(prop.get('length', 1.2)),
			'pos': center.tolist(), 'axis': [1.0, 0.0, 0.0], 'posts': prop.get('posts', 'front')}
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
	if kind == 'sloped_bench':
		# A pad rising towards +z, under the back (feet up) or the chest (head up). With rollers, the legs hook in:
		# one behind the knees, one over the ankles.
		a = np.radians(prop['slope_deg'])
		along, normal = np.array([0.0, np.sin(a), np.cos(a)]), np.array([0.0, np.cos(a), -np.sin(a)])
		pel = j[:, J['pelvis']].mean(axis=0) * [0, 1, 1]
		pos = pel - prop['pad_gap_m'] * normal
		out = {'name': name, 'type': kind, 'follow': False, 'pos': pos.tolist(), 'along': along.tolist(), 'normal': normal.tolist(),
			'ends': [float(x) for x in prop['ends_m']], 'width': float(prop.get('width', 0.3)), 'rollers': []}
		if prop.get('seat_m'):  # a level seat in front of the backrest, under the pelvis
			out['seat'] = float(pel[1] - 0.168), [float(pel[2] + x) for x in prop['seat_m']]
		if prop.get('rollers'):
			knee, ankle = (((j[:, J[f'left_{n}']] + j[:, J[f'right_{n}']]) / 2).mean(axis=0) * [0, 1, 1] for n in ('knee', 'ankle'))
			shin = _unit(ankle - knee)
			front = np.array([0.0, shin[2], -shin[1]]) * np.sign(shin[2])
			out['rollers'] = [(knee + 0.10 * shin - 0.115 * front).tolist(), (ankle - 0.06 * shin + 0.10 * front).tolist()]
		return out
	if kind == 'foot_bench':
		# A flat bench standing across, behind the body, with one instep on it.
		ankle = j[:, J[f"{prop['side']}_ankle"]].mean(axis=0)
		# The front edge is just behind the ankle, or the shin would pass through it at the bottom.
		top, middle = float(ankle[1] - prop['pad_gap_m']), float(ankle[2] - 0.185)
		return {'name': name, 'type': 'bench', 'follow': False, 'top_y': top, 'length': float(prop.get('length', 1.2)), 'width': 0.3,
			'pos': [float(ankle[0]), top, middle], 'dir': [1.0, 0.0, 0.0]}
	if kind == 'knee_bench':
		# A flat bench along the body, under one knee and the hand on the same side.
		side = prop['side']
		palm, ankle = _palm(j, side, palms).mean(axis=0), j[:, J[f'{side}_ankle']].mean(axis=0)
		# It ends just behind the ankle, so the foot can hang over.
		end, front = float(ankle[2] - 0.035), float(palm[2] + 0.17)
		return {'name': name, 'type': 'bench', 'follow': False, 'top_y': float(prop['height_m']), 'length': front - end, 'width': 0.3,
			'pos': [float((palm[0] + ankle[0]) / 2), float(prop['height_m']), (front + end) / 2], 'dir': [0.0, 0.0, 1.0]}
	if kind == 'back_bench':
		# A flat bench standing across, under the shoulder blades.
		back = j[:, J['spine3']].mean(axis=0)
		top = float(j[:, J['spine3'], 1].min() - prop['pad_gap_m'])
		return {'name': name, 'type': 'bench', 'follow': False, 'top_y': top, 'length': float(prop.get('length', 1.2)), 'width': 0.3,
			'pos': [0.0, top, float(back[2] + prop.get('shift_m', 0.0))], 'dir': [1.0, 0.0, 0.0]}
	if kind == 'sit_bench':
		# A flat bench standing across, under somebody who sits on it.
		pel = j[:, J['pelvis']].mean(axis=0)
		top = float(pel[1] - prop['pad_gap_m'])
		return {'name': name, 'type': 'bench', 'follow': False, 'top_y': top, 'length': float(prop.get('length', 1.2)), 'width': 0.3,
			'pos': [0.0, top, float(pel[2] + prop.get('shift_m', 0.0))], 'dir': [1.0, 0.0, 0.0]}
	if kind == 'preacher':
		# A seat, and a sloping pad under both upper arms.
		pel = j[:, J['pelvis']].mean(axis=0)
		shoulder, elbow = ((j[:, J[f'left_{n}']] + j[:, J[f'right_{n}']]).mean(axis=0) / 2 for n in ('shoulder', 'elbow'))
		return {'name': name, 'type': kind, 'follow': False, 'seat': [0.0, float(pel[1] - prop['pad_gap_m']), float(pel[2])],
			'shoulder': shoulder.tolist(), 'elbow': elbow.tolist(), 'gap': float(prop['gap_m'])}
	if kind == 'hyper_bench':
		# A sloping back extension bench: a pad under the thighs, rollers behind the ankles, a plate for the feet.
		hip, ankle = ((j[:, J[f'left_{n}']] + j[:, J[f'right_{n}']]).mean(axis=0) / 2 for n in ('hip', 'ankle'))
		return {'name': name, 'type': kind, 'follow': False, 'hip': hip.tolist(), 'ankle': ankle.tolist(), 'gap': float(prop['pad_gap_m'])}
	if kind == 'landmine':
		# A barbell with one end in a pivot on the floor behind, a close handle over it in the hands.
		middle = (_palm(j, 'left', palms) + _palm(j, 'right', palms)) / 2
		y, reach = 0.05, float(prop['reach_m'])
		pivot = np.array([0.0, y, float(np.mean(middle[:, 2] - np.sqrt(reach**2 - (middle[:, 1] - y) ** 2)))])
		return {'name': name, 'type': kind, 'follow': True, 'pivot': pivot.tolist(), 'reach': reach, 'pos': middle.tolist(), 'palms': np.asarray(palms).tolist()}
	if kind == 'kettlebell':
		# In both hands, along the arms but a moment behind them; behind the legs it swings on further than they do.
		middle = (_palm(j, 'left', palms) + _palm(j, 'right', palms)) / 2
		arm = middle - (j[:, J['left_shoulder']] + j[:, J['right_shoulder']]) / 2
		a = np.roll(np.arctan2(arm[:, 2], -arm[:, 1]), 1)
		a -= 0.8 * 0.1 * np.logaddexp(0, -a / 0.1)
		return {'name': name, 'type': kind, 'follow': True, 'pos': middle.tolist(), 'down': np.stack([0 * a, -np.cos(a), np.sin(a)], axis=1).tolist()}
	if kind == 'machine':
		# A machine built around the body (blender/equipment.py): it gets the tracks of the joints it touches.
		tracks = {n: ((j[:, J[f'left_{n}']] + j[:, J[f'right_{n}']]) / 2).tolist() for n in ('hip', 'ankle', 'foot', 'shoulder')}
		return {'name': name, 'type': kind, 'follow': True, 'mode': prop['mode'], 'gap': float(prop['pad_gap_m']), 'pelvis': j[:, J['pelvis']].tolist(), 'chest': j[:, J['spine3']].tolist(),
			'knees': [j[:, J[f'{s}_knee']].tolist() for s in ('left', 'right')], 'ankles': [j[:, J[f'{s}_ankle']].tolist() for s in ('left', 'right')],
			'hips': [j[:, J[f'{s}_hip']].tolist() for s in ('left', 'right')], 'palms': np.asarray(palms).tolist(), **tracks, 'pos': j[:, J['pelvis']].tolist()}
	if kind == 'wall':
		# Upright, where the palms are (or, with at_m, at a fixed depth).
		z = float(prop['at_m']) if 'at_m' in prop else float(max(_palm(j, s, palms)[:, 2].max() for s in ('left', 'right'))) + 0.012
		return {'name': name, 'type': kind, 'follow': False, 'pos': [0.0, 0.0, z], 'facing': -1 if z > 0 else 1, 'width': float(prop.get('width', 1.0)), 'height': float(prop.get('height_m', 1.9))}
	if kind == 'post':
		# An upright in one hand, for balance.
		palm = _palm(j, prop['side'], palms).mean(axis=0)
		return {'name': name, 'type': kind, 'follow': False, 'pos': palm.tolist(), 'height': float(prop.get('height_m', 1.75))}
	if kind == 'step':
		# A block whose edge is under the balls of the feet, the heels behind it in the air.
		ball = (j[:, J['left_foot']] + j[:, J['right_foot']]).mean(axis=0) / 2
		return {'name': name, 'type': kind, 'follow': False, 'top_y': float(prop['height_m']), 'pos': [0.0, 0.0, float(ball[2])], 'width': float(prop.get('width', 0.6))}
	if kind == 'mat':
		pel = j[:, J['pelvis']].mean(axis=0)
		return {'name': name, 'type': kind, 'follow': False, 'pos': [0.0, 0.0, float(pel[2])], 'ends': [float(x) for x in prop['ends_m']], 'width': float(prop.get('width', 0.62))}
	if kind == 'cable':
		# One cable per side: a fixed pulley, a handle in the palm, the cable between.
		side = prop['side']
		palm = _palm(j, side, palms)
		sign = 1.0 if side == 'left' else -1.0
		height = {'high': 2.2, 'mid': 1.2, 'low': 0.15}[prop.get('pulley', 'high')]
		pulley = np.array([sign * float(prop.get('spread_m', 1.3)), height, float(palm[:, 2].mean())])
		return {'name': name, 'type': kind, 'follow': True, 'side': side,
			'pulley': pulley.tolist(), 'pos': palm.tolist()}
	if kind == 'dumbbell' and prop.get('upright'):
		# One dumbbell in both hands, hanging upright from its upper end.
		l, r = _palm(j, 'left', palms), _palm(j, 'right', palms)
		up = _unit(j[:, J['neck']] - j[:, J['pelvis']]) + np.array([0.0, 1.5, 0.0])
		up = _unit(up)
		return {'name': name, 'type': kind, 'follow': True, 'side': 'left', 'pos': ((l + r) / 2 - 0.075 * up).tolist(), 'axis': up.tolist()}
	if kind == 'dumbbell':
		# In one hand, the handle along the thumb; fore-aft (neutral grip) when the hand's turn isn't known.
		palm = _palm(j, prop['side'], palms)
		axis = np.broadcast_to([0.0, 0.0, 1.0], palm.shape)
		if thumbs is not None:
			axis = thumbs[0 if prop['side'] == 'left' else 1]
			# A handle has no front end: take the direction that stays away from -x, where its rotation is undefined.
			axis = axis if axis[:, 0].min() >= (-axis[:, 0]).min() else -axis
		return {'name': name, 'type': kind, 'follow': True, 'side': prop['side'],
			'pos': palm.tolist(), 'axis': axis.tolist()}
	if kind == 'parallel_bars':
		# Fixed dip bars under the hands' average position, running fore-aft.
		l, r = _palm(j, 'left', palms).mean(axis=0), _palm(j, 'right', palms).mean(axis=0)
		half = float((l[0] - r[0]) / 2.0)
		return {'name': name, 'type': kind, 'follow': False, 'length': float(prop.get('length', 0.6)),
			'half_width': half, 'pos': ((l + r) / 2.0).tolist(), 'axis': [0.0, 0.0, 1.0]}
	if kind == 'lat_bar':
		# A bar in the palms on one cable, under a pulley above its average position.
		pos, axis = anchor_point(j, 'palms', palms=palms)
		pulley = [0.0, float(pos[:, 1].max()) + 0.35, float(pos[:, 2].mean())]
		return {'name': name, 'type': kind, 'follow': True, 'length': float(prop.get('length', 1.1)),
			'pulley': pulley, 'pos': pos.tolist(), 'axis': axis.tolist()}
	if kind == 'cable_bar':
		# A grip in the palms on a cable from a tower in front: a straight bar, a rope or a row handle.
		pos, axis = anchor_point(j, 'palms', palms=palms)
		height, ahead = prop.get('pulley_m', (0.14, 0.95))
		out = {'name': name, 'type': kind, 'follow': True, 'length': float(prop.get('length', 0.9)), 'grip': prop.get('grip', 'bar'),
			'pulley': [0.0, float(height), float(ahead)], 'pos': pos.tolist(), 'axis': axis.tolist()}
		if out['grip'] != 'bar':
			out['palms'] = [_palm(j, s, palms).tolist() for s in ('left', 'right')]
			if thumbs is not None:
				out['thumbs'] = np.asarray(thumbs).tolist()
		return out
	if kind == 'leg_machine':
		# Leg extension or curl: an arm that turns with the shins about the knees, its roller on the ankles.
		knee, ankle = ((j[:, J[f'left_{n}']] + j[:, J[f'right_{n}']]) / 2 for n in ('knee', 'ankle'))
		knee = knee.mean(axis=0)
		shin = _unit(ankle - knee)
		# The side the leg pushes against: the front of the shin in an extension, the back of the leg in a curl.
		push = np.stack([np.zeros(len(j)), -shin[:, 2], shin[:, 1]], axis=1)  # behind the leg
		push *= -1 if prop['mode'] == 'extension' else 1
		reach = float(np.linalg.norm(ankle - knee, axis=1).mean()) - 0.075
		roller = knee + reach * shin + float(prop.get('gap_m', 0.10)) * push
		pel, up = j[:, J['pelvis']].mean(axis=0), j[:, J['spine3']].mean(axis=0)
		return {'name': name, 'type': kind, 'follow': True, 'mode': prop['mode'], 'knee': knee.tolist(), 'roller': roller.tolist(), 'pelvis': pel.tolist(),
			'chest': up.tolist(), 'pad_gap': float(prop['pad_gap_m']), 'palms': [_palm(j, s, palms).mean(axis=0).tolist() for s in ('left', 'right')]}
	if kind == 'leg_press':
		# A sled on rails, moving with the feet; its seat is under the pelvis.
		ball, ankle = ((j[:, J[f'left_{n}']] + j[:, J[f'right_{n}']]) / 2 for n in ('foot', 'ankle'))
		a = np.radians(prop['slope_deg'])
		d = np.array([0.0, np.sin(a), np.cos(a)])
		pel, up = j[:, J['pelvis']].mean(axis=0), j[:, J['spine3']].mean(axis=0)
		return {'name': name, 'type': kind, 'follow': True, 'along': d.tolist(), 'sole': ((ball + ankle) / 2 + float(prop['gap_m']) * d).tolist(), 'pelvis': pel.tolist(),
			'chest': up.tolist(), 'palms': [_palm(j, s, palms).mean(axis=0).tolist() for s in ('left', 'right')]}
	if kind == 'row_bench':
		# A flat seat under the pelvis, with plates for the soles in front.
		pel = j[:, J['pelvis']].mean(axis=0)
		a = np.radians(prop['slope_deg'])  # how far the toes are up
		soles = []
		for s in ('left', 'right'):
			ankle, ball = (j[:, J[f'{s}_{n}']].mean(axis=0) for n in ('ankle', 'foot'))
			normal = np.array([0.0, np.cos(a), -np.sin(a)])
			soles.append(((ankle + ball) / 2 - 0.062 * normal).tolist())
		return {'name': name, 'type': kind, 'follow': False, 'top_y': float(pel[1] - prop['pad_gap_m']), 'pos': pel.tolist(),
			'ends': [float(x) for x in prop['ends_m']], 'soles': soles, 'slope': float(a)}
	if kind == 'seat':
		# A machine seat under the pelvis, with a roller holding the thighs down.
		pel = j[:, J['pelvis']].mean(axis=0)
		thigh = (j[:, J['left_knee']] + j[:, J['right_knee']]).mean(axis=0) / 2.0
		return {'name': name, 'type': kind, 'follow': False, 'top_y': float(pel[1] - prop.get('pad_gap_m', 0.11)),
			'pos': pel.tolist(), 'roller': (thigh + np.array([0.0, 0.115, -0.07])).tolist()}
	raise ValueError(f'unknown prop type {kind!r}')


def place_all(spec: dict, j: np.ndarray, back: float = BACK_OFFSET, palms: np.ndarray | None = None, thumbs: np.ndarray | None = None,
		lift: float = BACK_LIFT) -> list[dict]:
	"""palms: (2, T, 3) exact grip points, when they are known; otherwise they're guessed from the forearms."""
	return [place(p, j, back, palms, thumbs, lift) for p in spec.get('props', [])]


def _dist_to_line(p, center, axis):
	d = p - center
	return np.linalg.norm(d - np.sum(d * axis, axis=-1, keepdims=True) * axis, axis=-1)


def contact_distance_cm(contact: dict, placed: list[dict], j: np.ndarray) -> np.ndarray:
	"""Per-frame distance (cm) from a joint to the prop it should touch."""
	prop = next((p for p in placed if p['name'] == contact['prop']), None)
	if prop is None:
		raise KeyError(f"contact names unknown prop {contact['prop']!r}")
	pt = j[:, J[contact['joint']]]
	if prop['type'] in ('barbell', 'bar', 'lat_bar', 'cable_bar', 'dumbbell', 'parallel_bars'):
		center = np.asarray(prop['pos'], float)
		axis = _unit(np.asarray(prop['axis'], float))
		if prop['type'] == 'parallel_bars':
			center = center + np.array([prop['half_width'] * (1.0 if contact['joint'].startswith('left') else -1.0), 0.0, 0.0])
		if center.ndim == 1:
			center = np.broadcast_to(center, pt.shape)
		if axis.ndim == 1:
			axis = np.broadcast_to(axis, pt.shape)
		return _dist_to_line(pt, center, axis) * 100.0
	if prop['type'] in ('bench', 'seat', 'step'):
		# Height above the pad (the joint is inside the body, so some gap is expected).
		return np.abs(pt[:, 1] - prop['top_y']) * 100.0
	if prop['type'] == 'sloped_bench':
		return np.abs((pt - np.asarray(prop['pos'])) @ np.asarray(prop['normal'])) * 100.0
	if prop['type'] == 'cable':
		return np.linalg.norm(pt - np.asarray(prop['pos']), axis=-1) * 100.0
	raise ValueError(prop['type'])
