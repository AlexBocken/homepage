"""The standard skeleton: the 22 body joints of SMPL-X.

Coordinates are SMPL's and glTF's: metres, +Y up, the body faces +Z, and the
body's left is +X. Every joint's rest frame is world-aligned, so a local rotation
means "rotate this joint's subtree, expressed in the parent's frame".
"""

from __future__ import annotations

import numpy as np

from . import quat

NAMES = [
	'pelvis', 'left_hip', 'right_hip', 'spine1', 'left_knee', 'right_knee',
	'spine2', 'left_ankle', 'right_ankle', 'spine3', 'left_foot', 'right_foot',
	'neck', 'left_collar', 'right_collar', 'head', 'left_shoulder', 'right_shoulder',
	'left_elbow', 'right_elbow', 'left_wrist', 'right_wrist',
]
PARENTS = [-1, 0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 9, 9, 12, 13, 14, 16, 17, 18, 19]
J = {name: i for i, name in enumerate(NAMES)}
N_JOINTS = len(NAMES)

# The child a joint's bone points at (for drawing and for Blender bone tails).
# Leaves (head, feet, wrists) have none.
PRIMARY_CHILD = {
	'pelvis': 'spine1', 'spine1': 'spine2', 'spine2': 'spine3', 'spine3': 'neck',
	'neck': 'head', 'left_hip': 'left_knee', 'right_hip': 'right_knee',
	'left_knee': 'left_ankle', 'right_knee': 'right_ankle',
	'left_ankle': 'left_foot', 'right_ankle': 'right_foot',
	'left_collar': 'left_shoulder', 'right_collar': 'right_shoulder',
	'left_shoulder': 'left_elbow', 'right_shoulder': 'right_elbow',
	'left_elbow': 'left_wrist', 'right_elbow': 'right_wrist',
}

FOOT_JOINTS = (J['left_foot'], J['right_foot'])

# A rough average adult in the SMPL-X rest (T) pose. Only for synthetic test
# clips; real clips bring their own rest joints from the subject's body shape.
DEFAULT_REST = np.array([
	[0.00, 0.93, 0.00],    # pelvis
	[0.08, 0.84, -0.01],   # left_hip
	[-0.08, 0.84, -0.01],  # right_hip
	[0.00, 1.04, -0.02],   # spine1
	[0.09, 0.47, 0.00],    # left_knee
	[-0.09, 0.47, 0.00],   # right_knee
	[0.00, 1.17, 0.00],    # spine2
	[0.09, 0.07, -0.02],   # left_ankle
	[-0.09, 0.07, -0.02],  # right_ankle
	[0.00, 1.23, 0.01],    # spine3
	[0.11, 0.02, 0.09],    # left_foot
	[-0.11, 0.02, 0.09],   # right_foot
	[0.00, 1.45, -0.01],   # neck
	[0.07, 1.36, 0.00],    # left_collar
	[-0.07, 1.36, 0.00],   # right_collar
	[0.00, 1.53, 0.04],    # head
	[0.17, 1.39, -0.01],   # left_shoulder
	[-0.17, 1.39, -0.01],  # right_shoulder
	[0.43, 1.39, -0.03],   # left_elbow
	[-0.43, 1.39, -0.03],  # right_elbow
	[0.68, 1.39, -0.03],   # left_wrist
	[-0.68, 1.39, -0.03],  # right_wrist
])


def offsets(rest_joints: np.ndarray) -> np.ndarray:
	"""Each joint's rest offset from its parent (the root's is its own position)."""
	off = rest_joints.copy()
	for i, p in enumerate(PARENTS):
		if p >= 0:
			off[i] = rest_joints[i] - rest_joints[p]
	return off


def fk(local_q: np.ndarray, root_pos: np.ndarray, rest_joints: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
	"""Forward kinematics.

	local_q: (T, J, 4) local rotations; local_q[:, 0] is the global orientation.
	root_pos: (T, 3) world position of the pelvis joint.
	Returns world joint positions (T, J, 3) and world rotations (T, J, 4).
	"""
	off = offsets(rest_joints)
	T = local_q.shape[0]
	pos = np.zeros((T, N_JOINTS, 3))
	rot = np.zeros((T, N_JOINTS, 4))
	pos[:, 0] = root_pos
	rot[:, 0] = local_q[:, 0]
	for i in range(1, N_JOINTS):
		p = PARENTS[i]
		rot[:, i] = quat.mul(rot[:, p], local_q[:, i])
		pos[:, i] = pos[:, p] + quat.rotate(rot[:, p], np.broadcast_to(off[i], (T, 3)))
	return pos, rot


def from_smplx_params(
	global_orient: np.ndarray,
	body_pose: np.ndarray,
	transl: np.ndarray,
	rest_joints: np.ndarray,
) -> tuple[np.ndarray, np.ndarray]:
	"""SMPL-X axis-angle parameters -> (local_q (T, J, 4), root_pos (T, 3)).

	SMPL-X rotates the body about the rest pelvis and then adds transl, so the
	pelvis lands at rest_pelvis + transl.
	"""
	T = global_orient.shape[0]
	aa = np.concatenate([global_orient.reshape(T, 1, 3), body_pose.reshape(T, 21, 3)], axis=1)
	return quat.from_axis_angle(aa), transl + rest_joints[0]


def apply_global(local_q: np.ndarray, root_pos: np.ndarray, rot: np.ndarray, shift: np.ndarray | None = None):
	"""Rotate the whole clip by rot (about the origin), then shift it."""
	q = local_q.copy()
	q[:, 0] = quat.mul(np.broadcast_to(rot, q[:, 0].shape), q[:, 0])
	pos = quat.rotate(np.broadcast_to(rot, root_pos.shape[:-1] + (4,)), root_pos)
	if shift is not None:
		pos = pos + shift
	return q, pos
