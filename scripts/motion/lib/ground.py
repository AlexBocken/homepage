"""Put the clip on the floor, facing +Z, centred, with planted feet.

GVHMR's world frame is gravity-aligned with +Y up, but the floor height, the
heading and the XZ origin are arbitrary. Its demo only re-centres the meshes it
renders; the parameters it stores stay raw, so it's done again here. We don't fit a
tilted floor: the foot joints of a planted stance are nearly collinear, which
can't constrain a plane, and gravity is the one thing GVHMR estimates directly.
"""

from __future__ import annotations

import numpy as np

from . import quat, skeleton
from .filters import smooth_positions
from .skeleton import J

# A foot joint (SMPL-X sits it at the ball of the foot) rests this far above the floor.
FOOT_CLEARANCE = 0.03


def heading_rotation(joints: np.ndarray) -> np.ndarray:
	"""Rotation about +Y that points the hip axis (right -> left) along +X.

	With +Y up, a hip axis along +X means the body faces +Z. The hips work as a
	heading even lying down (bench press) or face down (plank), where 'forward' from
	the pelvis would point at the ceiling or the floor.
	"""
	lateral = joints[:, J['left_hip']] - joints[:, J['right_hip']]
	lateral = lateral.mean(axis=0)
	lateral[1] = 0.0
	if np.linalg.norm(lateral) < 1e-6:
		return quat.IDENTITY.copy()
	return quat.from_to(lateral, np.array([1.0, 0.0, 0.0]))


def floor_height(joints: np.ndarray, mode: str = 'feet', clearance_m: float = 0.0) -> float:
	"""Height of the floor in the clip's frame.

	feet: the feet stand on it. A low percentile of the lower foot, not the minimum,
	so one bad frame doesn't sink the whole clip.
	lowest: the lowest point of the body over the clip sits clearance_m above it
	(a dead hang, where the feet never touch).
	"""
	feet_y = joints[:, list(skeleton.FOOT_JOINTS), 1].min(axis=1)
	if mode == 'feet':
		return float(np.percentile(feet_y, 5)) - FOOT_CLEARANCE
	if mode == 'lowest':
		return float(joints[..., 1].min()) - clearance_m
	raise ValueError(f'unknown ground mode {mode!r}')


def canonicalize(local_q, root_pos, rest_joints, ground: dict | None = None):
	"""Face +Z, floor at y=0, pelvis centred over the origin. Returns (local_q, root_pos)."""
	ground = ground or {}
	joints, _ = skeleton.fk(local_q, root_pos, rest_joints)
	rot = heading_rotation(joints)
	local_q, root_pos = skeleton.apply_global(local_q, root_pos, rot)
	joints, _ = skeleton.fk(local_q, root_pos, rest_joints)
	floor = floor_height(joints, ground.get('mode', 'feet'), ground.get('clearance_m', 0.0))
	center = np.median(root_pos[:, [0, 2]], axis=0)
	root_pos = root_pos - np.array([center[0], floor, center[1]])
	return local_q, root_pos


def _debounce(mask: np.ndarray, fill: int, min_len: int) -> np.ndarray:
	"""Close gaps shorter than `fill` frames, then drop runs shorter than `min_len`."""
	m = mask.copy()
	T = len(m)

	def runs(value):
		t = 0
		while t < T:
			if m[t] != value:
				t += 1
				continue
			s = t
			while t < T and m[t] == value:
				t += 1
			yield s, t

	for s, e in list(runs(False)):
		if 0 < s and e < T and e - s < fill:
			m[s:e] = True
	for s, e in list(runs(True)):
		if e - s < min_len:
			m[s:e] = False
	return m


def foot_contacts(joints: np.ndarray, fps: float, height_m: float = 0.07, speed_ms: float = 0.25,
		fill_s: float = 0.25, min_s: float = 0.2) -> np.ndarray:
	"""(T, 2) booleans: is the left / right foot planted on the floor (y=0).

	Raw per-frame tests flicker on estimation jitter, which would chop one planted
	stance into many short contacts, each with its own anchor. So short gaps are
	closed and short blips dropped.
	"""
	feet = joints[:, list(skeleton.FOOT_JOINTS)]
	vel = np.gradient(feet[..., [0, 2]], axis=0) * fps
	speed = np.linalg.norm(vel, axis=-1)
	raw = (feet[..., 1] < height_m) & (speed < speed_ms)
	fill, min_len = max(1, int(round(fill_s * fps))), max(1, int(round(min_s * fps)))
	return np.stack([_debounce(raw[:, k], fill, min_len) for k in range(2)], axis=1)


def lock_feet(root_pos: np.ndarray, joints: np.ndarray, contacts: np.ndarray, fps: float) -> np.ndarray:
	"""Shift the root horizontally so planted feet stop skating.

	Each contact segment of a foot gets an anchor (its median position over the
	segment); every frame moves the root by the mean drift of the planted feet from
	their anchors. Frames with no foot planted interpolate the correction, and the
	result is smoothed so it never pops. Moving the root moves the whole body, which
	is right for the drift monocular estimation produces (global, not per-limb).
	"""
	T = len(root_pos)
	feet = joints[:, list(skeleton.FOOT_JOINTS)][..., [0, 2]]
	drift_sum = np.zeros((T, 2))
	drift_n = np.zeros(T)
	for side in range(2):
		c = contacts[:, side]
		t = 0
		while t < T:
			if not c[t]:
				t += 1
				continue
			s = t
			while t < T and c[t]:
				t += 1
			seg = slice(s, t)
			anchor = np.median(feet[seg, side], axis=0)
			drift_sum[seg] += feet[seg, side] - anchor
			drift_n[seg] += 1
	have = drift_n > 0
	if not have.any():
		return root_pos
	corr = np.zeros((T, 2))
	corr[have] = -drift_sum[have] / drift_n[have, None]
	idx = np.arange(T)
	for k in range(2):
		corr[:, k] = np.interp(idx, idx[have], corr[have, k])
	corr = smooth_positions(corr, fps, seconds=0.3, polyorder=2)
	out = root_pos.copy()
	out[:, 0] += corr[:, 0]
	out[:, 2] += corr[:, 1]
	return out


def foot_slide_cm(joints: np.ndarray, contacts: np.ndarray) -> float:
	"""Worst horizontal excursion (cm) of a planted foot from its segment's anchor."""
	feet = joints[:, list(skeleton.FOOT_JOINTS)][..., [0, 2]]
	worst = 0.0
	for side in range(2):
		c = contacts[:, side]
		t, T = 0, len(c)
		while t < T:
			if not c[t]:
				t += 1
				continue
			s = t
			while t < T and c[t]:
				t += 1
			seg = feet[s:t, side]
			anchor = np.median(seg, axis=0)
			worst = max(worst, float(np.linalg.norm(seg - anchor, axis=-1).max()))
	return worst * 100.0
