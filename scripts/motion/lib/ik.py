"""Two-bone leg IK: pin planted feet to their anchors.

A root shift (ground.lock_feet) removes drift common to the whole body, but
monocular estimates also jitter each leg on its own, which reads as the feet
shuffling on the floor. Here each planted foot gets a fixed anchor per contact
segment, and the hip and knee are re-solved every frame so the ankle reaches it:
the knee bend from the law of cosines, then a hip swing onto the target. The
foot's world orientation is kept, so the sole stays where the estimate put it.
The pull is eased in and out at the ends of a segment, so nothing pops.
"""

from __future__ import annotations

import numpy as np

from . import quat, skeleton
from .skeleton import J

EASE_S = 0.15


def _segments(mask: np.ndarray):
	t, T = 0, len(mask)
	while t < T:
		if not mask[t]:
			t += 1
			continue
		s = t
		while t < T and mask[t]:
			t += 1
		yield s, t


def _weights(mask: np.ndarray, fps: float) -> np.ndarray:
	"""1 inside contact, easing to 0 over EASE_S outside it (and at the clip ends, 1)."""
	T = len(mask)
	n = max(1, int(round(EASE_S * fps)))
	w = mask.astype(float)
	if not mask.any():
		return w
	idx = np.arange(T)
	on = idx[mask]
	# Distance (frames) to the nearest contact frame.
	dist = np.min(np.abs(idx[:, None] - on[None, :]), axis=1)
	ramp = np.clip(1 - dist / (n + 1), 0, 1)
	ramp = ramp * ramp * (3 - 2 * ramp)
	return np.maximum(w, ramp)


def foot_targets(joints: np.ndarray, contacts: np.ndarray, side: int, fps: float) -> tuple[np.ndarray, np.ndarray]:
	"""Per-frame ankle targets and blend weights for one foot."""
	foot = joints[:, skeleton.FOOT_JOINTS[side]]
	shift = np.zeros_like(foot)
	mask = contacts[:, side]
	for s, e in _segments(mask):
		anchor = np.median(foot[s:e], axis=0)
		shift[s:e] = anchor - foot[s:e]
	# Hold the edge shift through the ease-out so the pull fades rather than snaps.
	if mask.any():
		idx = np.arange(len(mask))
		on = idx[mask]
		nearest = on[np.argmin(np.abs(idx[:, None] - on[None, :]), axis=1)]
		shift = shift[nearest]
	w = _weights(mask, fps)
	ankle = joints[:, J['left_ankle' if side == 0 else 'right_ankle']]
	return ankle + w[:, None] * shift, w


def solve_leg(local_q, root_pos, rest, side: int, target: np.ndarray, weight: np.ndarray) -> np.ndarray:
	"""Return local_q with the hip/knee/ankle of one leg re-solved to reach target (T, 3)."""
	s = 'left' if side == 0 else 'right'
	hi, ki, ai = J[f'{s}_hip'], J[f'{s}_knee'], J[f'{s}_ankle']
	pos, rot = skeleton.fk(local_q, root_pos, rest)
	H, K, A = pos[:, hi], pos[:, ki], pos[:, ai]
	a = np.linalg.norm(rest[ki] - rest[hi])
	b = np.linalg.norm(rest[ai] - rest[ki])

	u = K - H
	w = A - K
	d = np.clip(np.linalg.norm(target - H, axis=-1), abs(a - b) + 1e-4, a + b - 1e-4)
	cos_now = np.sum(-u * w, -1) / (a * b)
	theta_now = np.arccos(np.clip(cos_now, -1, 1))  # interior knee angle
	theta_new = np.arccos(np.clip((a * a + b * b - d * d) / (2 * a * b), -1, 1))
	# Bend axis: the plane of the leg, or the knee's hinge (+X) when the leg is straight.
	n = np.cross(u, w)
	nn = np.linalg.norm(n, axis=-1, keepdims=True)
	hinge = quat.rotate(rot[:, ki], np.broadcast_to([1.0, 0.0, 0.0], u.shape))
	n = np.where(nn > 1e-6, n / np.maximum(nn, 1e-12), hinge)
	half = (theta_now - theta_new) / 2.0  # rotating the shin by +x about n bends it by x
	r_knee = np.concatenate([n * np.sin(half)[:, None], np.cos(half)[:, None]], axis=-1)

	A1 = K + quat.rotate(r_knee, w)
	r_hip = quat.from_to(A1 - H, target - H)

	ident = np.broadcast_to(quat.IDENTITY, r_hip.shape)
	r_knee = quat.slerp(ident, r_knee, weight[:, None])
	r_hip = quat.slerp(ident, r_hip, weight[:, None])

	hip_w = quat.mul(r_hip, rot[:, hi])
	knee_w = quat.mul(r_hip, quat.mul(r_knee, rot[:, ki]))
	ankle_w = rot[:, ai]  # keep the foot's orientation
	out = local_q.copy()
	out[:, hi] = quat.mul(quat.inv(rot[:, 0]), hip_w)
	out[:, ki] = quat.mul(quat.inv(hip_w), knee_w)
	out[:, ai] = quat.mul(quat.inv(knee_w), ankle_w)
	return out


def pin_feet(local_q, root_pos, rest, contacts: np.ndarray, fps: float) -> np.ndarray:
	joints, _ = skeleton.fk(local_q, root_pos, rest)
	q = local_q
	for side in range(2):
		if not contacts[:, side].any():
			continue
		target, w = foot_targets(joints, contacts, side, fps)
		q = solve_leg(q, root_pos, rest, side, target, w)
	return q
