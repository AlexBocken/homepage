"""Batched quaternion helpers. Convention: (x, y, z, w), scipy's and glTF's order.

Everything broadcasts over leading axes, so a (T, J, 4) clip is handled in one call.
"""

from __future__ import annotations

import numpy as np
from scipy.spatial.transform import Rotation

IDENTITY = np.array([0.0, 0.0, 0.0, 1.0])


def normalize(q: np.ndarray) -> np.ndarray:
	return q / np.linalg.norm(q, axis=-1, keepdims=True)


def mul(a: np.ndarray, b: np.ndarray) -> np.ndarray:
	"""Hamilton product a*b (apply b, then a)."""
	ax, ay, az, aw = np.moveaxis(a, -1, 0)
	bx, by, bz, bw = np.moveaxis(b, -1, 0)
	return np.stack(
		[
			aw * bx + ax * bw + ay * bz - az * by,
			aw * by - ax * bz + ay * bw + az * bx,
			aw * bz + ax * by - ay * bx + az * bw,
			aw * bw - ax * bx - ay * by - az * bz,
		],
		axis=-1,
	)


def inv(q: np.ndarray) -> np.ndarray:
	"""Inverse of a unit quaternion (its conjugate)."""
	return q * np.array([-1.0, -1.0, -1.0, 1.0])


def rotate(q: np.ndarray, v: np.ndarray) -> np.ndarray:
	"""Rotate vectors v (..., 3) by unit quaternions q (..., 4)."""
	u = q[..., :3]
	w = q[..., 3:4]
	t = 2.0 * np.cross(u, v)
	return v + w * t + np.cross(u, t)


def from_axis_angle(aa: np.ndarray) -> np.ndarray:
	shape = aa.shape[:-1]
	return Rotation.from_rotvec(aa.reshape(-1, 3)).as_quat().reshape(*shape, 4)


def to_axis_angle(q: np.ndarray) -> np.ndarray:
	shape = q.shape[:-1]
	return Rotation.from_quat(q.reshape(-1, 4)).as_rotvec().reshape(*shape, 3)


def axis_rotation(axis: str, degrees: float | np.ndarray) -> np.ndarray:
	"""Quaternion(s) for a rotation about a principal axis ('x', 'y' or 'z')."""
	rad = np.radians(np.asarray(degrees, dtype=float))
	half = rad / 2.0
	q = np.zeros(rad.shape + (4,))
	q[..., 'xyz'.index(axis)] = np.sin(half)
	q[..., 3] = np.cos(half)
	return q


def make_continuous(q: np.ndarray) -> np.ndarray:
	"""Flip signs along axis 0 so consecutive quaternions sit in the same hemisphere.

	q and -q are the same rotation, but filtering or interpolating across a sign
	flip swings through a bogus 360 degree path. Run before any smoothing.
	"""
	out = q.copy()
	for t in range(1, len(out)):
		dot = np.sum(out[t] * out[t - 1], axis=-1, keepdims=True)
		out[t] = np.where(dot < 0, -out[t], out[t])
	return out


def angle_between(a: np.ndarray, b: np.ndarray) -> np.ndarray:
	"""Rotation angle (degrees) taking a to b."""
	dot = np.abs(np.sum(normalize(a) * normalize(b), axis=-1))
	return np.degrees(2.0 * np.arccos(np.clip(dot, -1.0, 1.0)))


def slerp(a: np.ndarray, b: np.ndarray, t: np.ndarray | float) -> np.ndarray:
	"""Shortest-path spherical interpolation; t broadcasts against a[..., :1]."""
	a = normalize(a)
	b = normalize(b)
	t = np.asarray(t, dtype=float)
	if t.ndim and t.shape[-1] != 1:
		t = t[..., None]
	dot = np.sum(a * b, axis=-1, keepdims=True)
	b = np.where(dot < 0, -b, b)
	dot = np.abs(dot)
	theta = np.arccos(np.clip(dot, -1.0, 1.0))
	sin = np.sin(theta)
	near = sin < 1e-6
	safe = np.where(near, 1.0, sin)
	wa = np.where(near, 1.0 - t, np.sin((1.0 - t) * theta) / safe)
	wb = np.where(near, t, np.sin(t * theta) / safe)
	return normalize(wa * a + wb * b)


def from_to(u: np.ndarray, v: np.ndarray) -> np.ndarray:
	"""Smallest rotation taking direction u onto direction v."""
	u = u / np.linalg.norm(u, axis=-1, keepdims=True)
	v = v / np.linalg.norm(v, axis=-1, keepdims=True)
	c = np.cross(u, v)
	w = 1.0 + np.sum(u * v, axis=-1, keepdims=True)
	q = np.concatenate([c, w], axis=-1)
	# Antiparallel: any perpendicular axis, 180 degrees.
	anti = (w[..., 0] < 1e-8)
	if np.any(anti):
		perp = np.cross(u, np.array([1.0, 0.0, 0.0]))
		small = np.linalg.norm(perp, axis=-1) < 1e-6
		perp = np.where(small[..., None], np.cross(u, np.array([0.0, 1.0, 0.0])), perp)
		q = np.where(anti[..., None], np.concatenate([perp, np.zeros_like(w)], axis=-1), q)
	return normalize(q)
