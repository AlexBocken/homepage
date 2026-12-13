"""Synthetic GVHMR-style estimates, for testing the pipeline without a GPU or a clip.

The motion is procedural and deliberately imperfect, like a real estimate:
jitter, a slow root drift, an arbitrary heading, an arbitrary floor height and a
non-30 fps rate. The cleanup stages must undo all of that.
"""

from __future__ import annotations

from pathlib import Path

import numpy as np

from . import quat, skeleton
from .skeleton import J


def _squat_profile(fps: float, reps: int = 3, rep_s: float = 2.8, pause_s: float = 0.4, hold_s: float = 1.0):
	"""Depth s(t) in [0, 1]: hold, then reps of a smooth down-up, then hold."""
	parts = [np.zeros(int(hold_s * fps))]
	for k in range(reps):
		n = int(rep_s * fps)
		x = np.linspace(0, 1, n, endpoint=False)
		parts.append((1 - np.cos(2 * np.pi * x)) / 2)  # 0 -> 1 -> 0
		if k < reps - 1:
			parts.append(np.zeros(int(pause_s * fps)))
	parts.append(np.zeros(int(hold_s * fps)))
	return np.concatenate(parts)


def squat_locals(depth: np.ndarray) -> np.ndarray:
	"""Local rotations (T, J, 4) for a barbell back squat at each depth in [0, 1]."""
	T = len(depth)
	q = np.tile(quat.IDENTITY, (T, skeleton.N_JOINTS, 1))
	thigh = 105.0 * depth  # thigh angle forward of vertical
	shin = 38.0 * depth    # shin angle forward of vertical
	trunk = 38.0 * depth   # trunk lean forward
	q[:, J['pelvis']] = quat.axis_rotation('x', trunk)
	for side in ('left', 'right'):
		q[:, J[f'{side}_hip']] = quat.axis_rotation('x', -(trunk + thigh))
		q[:, J[f'{side}_knee']] = quat.axis_rotation('x', thigh + shin)
		q[:, J[f'{side}_ankle']] = quat.axis_rotation('x', -shin)
	q[:, J['head']] = quat.axis_rotation('x', -0.5 * trunk)
	# Hands on a bar across the upper back: upper arm down and out, forearm up.
	q[:, J['left_shoulder']] = quat.axis_rotation('z', np.full(T, -60.0))
	q[:, J['left_elbow']] = quat.axis_rotation('z', np.full(T, 140.0))
	q[:, J['right_shoulder']] = quat.axis_rotation('z', np.full(T, 60.0))
	q[:, J['right_elbow']] = quat.axis_rotation('z', np.full(T, -140.0))
	return q


def squat(fps: float = 25.0, seed: int = 0, yaw_deg: float = 37.0, floor_y: float = 0.4) -> dict:
	rng = np.random.default_rng(seed)
	rest = skeleton.DEFAULT_REST.copy()
	depth = _squat_profile(fps)
	T = len(depth)
	q = squat_locals(depth)

	# Root so the ankles stay put (a perfect squat), then the estimator's flaws.
	joints, _ = skeleton.fk(q, np.broadcast_to(rest[0], (T, 3)), rest)
	ankles = (joints[:, J['left_ankle']] + joints[:, J['right_ankle']]) / 2
	rest_ankles = (rest[J['left_ankle']] + rest[J['right_ankle']]) / 2
	root = rest[0] + (rest_ankles - ankles)

	noise = quat.from_axis_angle(np.radians(rng.normal(0, 1.0, (T, skeleton.N_JOINTS, 3))))
	q = quat.mul(q, noise)
	root = root + rng.normal(0, 0.004, root.shape)
	root[:, 0] += np.linspace(0, 0.03, T)  # monocular drift

	yaw = quat.axis_rotation('y', yaw_deg)
	q, root = skeleton.apply_global(q, root, yaw, shift=np.array([0.8, floor_y, -1.5]))

	# Randomly flip quaternion signs: same rotations, the pipeline must cope.
	flip = rng.random((T, skeleton.N_JOINTS)) < 0.2
	q = np.where(flip[..., None], -q, q)

	aa = quat.to_axis_angle(q)
	return {
		'fps': np.float64(fps),
		'global_orient': aa[:, 0],
		'body_pose': aa[:, 1:].reshape(T, 63),
		'transl': root - rest[0],
		'betas': np.zeros(10),
		'rest_joints': rest,
	}


def write(path: Path, kind: str = 'squat', **kw) -> None:
	if kind != 'squat':
		raise ValueError(f'no synthetic generator for {kind!r} (only squat)')
	np.savez_compressed(path, **squat(**kw))
