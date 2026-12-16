"""Drive the ecorche's skeleton from the rig's motion.

The rig poses a T-pose body; the model was sculpted in an A-pose and is skinned there.
Every bone gets the rotation that takes it from the sculpted pose to the animated one,
expressed like the standard skeleton (rest frames aligned with the world), so the
Blender stage animates both bodies with the same code.

It adds bones the rig doesn't have:
- twist helpers. A shoulder that turns about its own axis wrings the skin like a
  towel, so the turn is spread along the upper arm (_0 none, _half half, then the joint
  itself). The forearm is the same: _0 at the elbow, the joint half way, elbow_full all of it above the wrist.
  When the hand bends back (flat on the floor), only the hand does: the bend isn't a twist.
- bend helpers (elbow_half, knee_half), turned half as far as the forearm or shin: they keep the joint round.
- fingers, closed around whatever the hands hold.
"""

from __future__ import annotations

import numpy as np

from . import figure, quat, rig, skeleton
from .figure import A_POSE, SIDES
from .skeleton import J, NAMES, PARENTS


def _bones():
	"""Names, parents, heads and tails in model units, A-pose."""
	names, parents, head = list(NAMES), list(PARENTS), [p for p in A_POSE]
	tail = {}
	for n, c in skeleton.PRIMARY_CHILD.items():
		tail[n] = A_POSE[J[c]]
	tail['head'] = A_POSE[J['head']] + [0, 0.19, 0.0]
	for i, s in enumerate(SIDES):
		tail[f'{s}_foot'] = A_POSE[J[f'{s}_foot']] + [figure.SIGN[i] * 0.025, -0.012, 0.075]
		fingers = figure.finger_points(i)
		tail[f'{s}_wrist'] = fingers['middle'][0]
		for helper, joint in ((f'{s}_shoulder_0', 'shoulder'), (f'{s}_shoulder_half', 'shoulder'), (f'{s}_elbow_0', 'elbow'), (f'{s}_elbow_half', 'elbow'), (f'{s}_elbow_full', 'elbow'), (f'{s}_knee_half', 'knee')):
			names.append(helper)
			parents.append(PARENTS[J[f'{s}_{joint}']])
			head.append(A_POSE[J[f'{s}_{joint}']])
			tail[helper] = tail[f'{s}_{joint}']
		for f, pts in fingers.items():
			for k in range(3):
				names.append(f'{s}_{f}_{k + 1}')
				parents.append(J[f'{s}_wrist'] if k == 0 else len(names) - 2)
				head.append(pts[k])
				tail[names[-1]] = pts[k + 1]
	return names, parents, np.array(head), np.array([tail[n] for n in names])


BONE_NAMES, BONE_PARENTS, HEADS, TAILS = _bones()
B = {n: i for i, n in enumerate(BONE_NAMES)}
METRES = figure.HEIGHT / figure.MODEL_HEIGHT
HELPERS = [n for n in BONE_NAMES if n.endswith(('_0', '_half', '_full'))]


# An empty fist (grip above 1.3) has room for the thumb to wrap round the fingers: how much further each of its joints bends than round a bar.
FIST_THUMB = (1.5, 1.5, 1.3)


def _one(q):
	return np.asarray(q, float).reshape(-1, 4)


def _sculpted_arm(side: int) -> dict[str, np.ndarray]:
	"""World rotations taking the T-pose arm to the sculpted arm."""
	s, sx = SIDES[side], figure.SIGN[side]
	S, E, W = (A_POSE[J[f'{s}_{n}']] for n in ('shoulder', 'elbow', 'wrist'))
	out, rest_hinge = (sx, 0.0, 0.0), (0.0, -sx, 0.0)
	upper, fore = (E - S)[None], (W - E)[None]
	hinge = np.cross(upper, fore)
	f = figure.finger_points(side)
	thumb = (f['index'][0] - f['little'][0])[None]
	hand = rig.align(out, (0.0, 0.0, 1.0), fore, thumb)
	fore_0 = rig.align(out, rest_hinge, fore, hinge)
	return {'shoulder': rig.align(out, rest_hinge, upper, hinge), 'elbow_0': fore_0,
		'elbow': quat.slerp(fore_0, hand, 0.5), 'wrist': hand}


def _twist(q: np.ndarray, axis: np.ndarray) -> np.ndarray:
	"""Only q's turn about `axis` (both in the same frame)."""
	axis = rig.unit(axis)
	return quat.normalize(np.concatenate([np.sum(q[:, :3] * axis, -1, keepdims=True) * axis, q[:, 3:]], axis=-1))


def _untwist(q: np.ndarray, axis: np.ndarray) -> np.ndarray:
	"""q without its turn about `axis` (both in the parent's frame)."""
	return quat.mul(q, quat.inv(_twist(q, axis)))


def finger_axis(side: int, finger: str) -> np.ndarray:
	"""The axis a finger curls about, in the sculpted pose: positive closes the hand."""
	s, sx = SIDES[side], figure.SIGN[side]
	pts = figure.finger_points(side)
	across = pts['index'][0] - pts['little'][0]
	along = pts['middle'][0] - A_POSE[J[f'{s}_wrist']]
	palm = rig.unit(sx * np.cross(along, across))
	d = pts[finger][-1] - pts[finger][0]
	if finger == 'thumb':
		# The thumb folds across the palm, towards the fingers it closes over.
		palm = rig.unit(0.8 * palm - 0.6 * rig.unit(across))
	return rig.unit(np.cross(d, palm))


# A thumb that closes round a bar (thumb='wrap'): its joints bend the other way than the fingers do, out past the bar and on towards their tips.
WRAP = (-8.0, 18.0, 40.0)


def wrap_axis(side: int) -> np.ndarray:
	"""The axis for that, in the sculpted pose."""
	s, sx = SIDES[side], figure.SIGN[side]
	pts = figure.finger_points(side)
	across = rig.unit(pts['index'][0] - pts['little'][0])
	along = rig.unit(pts['middle'][0] - A_POSE[J[f'{s}_wrist']])
	d = rig.unit(pts['thumb'][-1] - pts['thumb'][0])
	return rig.unit(np.cross(d, along - 0.45 * across))


def pose(local_q: np.ndarray, root_pos: np.ndarray, grip: float | tuple[float, float] | np.ndarray = 1.0, thumb: float | str | None = None, fingers: dict[str, float] | None = None) -> dict:
	"""Rig motion (metres) -> the character's bones: local rotations, root, rest heads and tails in metres.

	grip: how far the fingers close, for both hands, (left, right) or (2, T) where it changes. thumb: the same for the thumb alone; below 0 it lies beside a flat hand, 'wrap' round a bar.
	fingers: what single fingers close more than the hand, by name: 'thumb' of both hands or 'right_thumb'.
	"""
	closed = np.broadcast_to(np.asarray(grip, float).T, (T := len(local_q), 2)).T
	_, w = skeleton.fk(local_q, root_pos, figure.REST)
	world = np.tile(quat.IDENTITY, (T, len(BONE_NAMES), 1))
	world[:, :len(NAMES)] = w
	for side, s in enumerate(SIDES):
		a = _sculpted_arm(side)
		S, E, W = (J[f'{s}_{n}'] for n in ('shoulder', 'elbow', 'wrist'))
		# Between the forearm's middle and the hand: the other half of the twist, and the bend of the wrist.
		along = quat.rotate(w[:, E], np.broadcast_to(figure.REST[W] - figure.REST[E], (T, 3)))
		half = _twist(quat.mul(w[:, W], quat.inv(w[:, E])), along)
		world[:, B[f'{s}_elbow_0']] = quat.mul(quat.mul(quat.inv(half), w[:, E]), quat.inv(a['elbow_0']))
		for i, n in ((S, 'shoulder'), (E, 'elbow'), (W, 'wrist')):
			world[:, i] = quat.mul(w[:, i], quat.inv(a[n]))
		world[:, B[f'{s}_elbow_full']] = quat.mul(quat.mul(half, w[:, E]), quat.inv(a['wrist']))
		world[:, B[f'{s}_elbow_half']] = quat.slerp(world[:, S], world[:, B[f'{s}_elbow_0']], 0.5)
		world[:, B[f'{s}_knee_half']] = quat.slerp(world[:, J[f'{s}_hip']], world[:, J[f'{s}_knee']], 0.5)
		collar = world[:, J[f'{s}_collar']]
		full = quat.mul(quat.inv(collar), world[:, S])
		none = _untwist(full, TAILS[S] - HEADS[S])
		world[:, B[f'{s}_shoulder_0']] = quat.mul(collar, none)
		world[:, B[f'{s}_shoulder_half']] = quat.mul(collar, quat.slerp(none, full, 0.5))
	q = np.zeros_like(world)
	for i, p in enumerate(BONE_PARENTS):
		q[:, i] = world[:, i] if p < 0 else quat.mul(quat.inv(world[:, p]), world[:, i])
	for side, s in enumerate(SIDES):
		for f in figure.finger_points(side):
			axis = finger_axis(side, f)
			if f == 'thumb' and thumb == 'wrap' and closed[side].max() >= 0.6:
				for k, deg in enumerate(WRAP):
					q[:, B[f'{s}_thumb_{k + 1}']] = quat.from_axis_angle(np.radians(deg * np.clip(closed[side], 0, 1))[:, None] * wrap_axis(side))
				continue
			tight = FIST_THUMB if f == 'thumb' and closed[side].max() > 1.3 else (1, 1, 1)
			for k, deg in enumerate(figure.curl(f)):
				q[:, B[f'{s}_{f}_{k + 1}']] = quat.from_axis_angle(np.radians(deg * ((closed[side] if f != 'thumb' or thumb in (None, 'wrap') else np.full(T, thumb)) + (fingers or {}).get(f, (fingers or {}).get(f'{s}_{f}', 0.0))) * tight[k])[:, None] * axis)
	return {'names': np.array(BONE_NAMES), 'parents': np.array(BONE_PARENTS), 'rest_joints': HEADS * METRES,
		'tails': TAILS * METRES, 'local_q': quat.make_continuous(q), 'root_pos': root_pos}
