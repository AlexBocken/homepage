"""The character: an ecorche (motion-assets/ecorche), its joints, and how it follows the rig.

The joint positions were measured on the model: bone landmarks in its texture (kneecap,
malleoli, olecranon, trochanter) and cross-sections of the limbs. They are in the
model's own units, in its A-pose, left side only; the right side is the mirror image.

The rig and the choreography work in "rig units", in which the legs are as long as
those of the body the key poses were first written for. UNIT converts to metres, so
HEIGHT can change without touching a single pose; equipment always keeps its real size.
"""

from __future__ import annotations

import numpy as np

from .skeleton import J, N_JOINTS, NAMES, PARENTS

HEIGHT = 1.85  # metres, barefoot
MODEL_HEIGHT = 1.9619
MODEL_FLOOR = -0.0044
RIG_PER_MODEL = 0.870
UNIT = HEIGHT / MODEL_HEIGHT / RIG_PER_MODEL  # metres per rig unit

_MID = {
	'pelvis': (1.100, 0.010), 'spine1': (1.220, 0.000), 'spine2': (1.365, -0.010),
	'spine3': (1.440, -0.005), 'neck': (1.625, -0.025), 'head': (1.765, 0.020),
}
_LEFT = {
	'hip': (0.100, 1.005, 0.000), 'knee': (0.148, 0.530, -0.012),
	'ankle': (0.188, 0.100, -0.062), 'foot': (0.228, 0.030, 0.060),
	'collar': (0.050, 1.545, 0.010), 'shoulder': (0.215, 1.585, -0.012),
	'elbow': (0.380, 1.287, -0.012), 'wrist': (0.510, 1.058, 0.057),
}
# Knuckle, middle joint, end joint, tip.
_FINGERS = {
	'thumb': ((0.506, 1.035, 0.085), (0.496, 1.016, 0.120), (0.488, 0.985, 0.135), (0.485, 0.958, 0.157)),
	'index': ((0.531, 0.972, 0.108), (0.539, 0.930, 0.127), (0.534, 0.902, 0.138), (0.529, 0.880, 0.145)),
	'middle': ((0.540, 0.968, 0.088), (0.543, 0.920, 0.099), (0.535, 0.885, 0.107), (0.524, 0.861, 0.112)),
	'ring': ((0.540, 0.965, 0.064), (0.539, 0.920, 0.070), (0.527, 0.888, 0.074), (0.516, 0.866, 0.077)),
	'little': ((0.536, 0.965, 0.041), (0.535, 0.927, 0.039), (0.522, 0.903, 0.041), (0.513, 0.887, 0.042)),
}
# Degrees each finger joint closes around a bar, from the model's relaxed hand.
_CURL = {
	'index': (62, 72, 38), 'middle': (62, 78, 40), 'ring': (62, 78, 40), 'little': (64, 76, 38),
	'thumb': (18, 28, 34),
}
# Where a gripped bar's centre sits, seen from the wrist: along the hand, and out of the palm (model units).
GRIP_ALONG, GRIP_OUT = 0.078, 0.036

# Distance from the pelvis (bench: or upper spine) joint down to a pad the body lies or sits on, in metres.
PAD_GAP = {'bench': 0.14, 'seat': 0.2}

SIDES = ('left', 'right')
SIGN = (1.0, -1.0)


def _a_pose() -> np.ndarray:
	"""(22, 3) joints of the model as sculpted, in its own units, floor at 0."""
	p = np.zeros((N_JOINTS, 3))
	for n, (y, z) in _MID.items():
		p[J[n]] = (0.0, y, z)
	for n, (x, y, z) in _LEFT.items():
		for s, sx in zip(SIDES, SIGN):
			p[J[f'{s}_{n}']] = (sx * x, y, z)
	p[:, 1] -= MODEL_FLOOR
	return p


def _t_pose(a: np.ndarray) -> np.ndarray:
	"""The same bones with straight arms out to the sides: the rig's identity pose."""
	t = a.copy()
	for s, sx in zip(SIDES, SIGN):
		sh, el, wr = (J[f'{s}_{n}'] for n in ('shoulder', 'elbow', 'wrist'))
		out = np.array([sx, 0.0, 0.0])
		t[el] = t[sh] + out * np.linalg.norm(a[el] - a[sh])
		t[wr] = t[el] + out * np.linalg.norm(a[wr] - a[el])
	return t


A_POSE = _a_pose()
RIG_REST = _t_pose(A_POSE) * RIG_PER_MODEL
REST = RIG_REST * UNIT  # metres


def finger_points(side: int) -> dict[str, np.ndarray]:
	"""Finger joints (4, 3) in model units, A-pose, floor at 0."""
	m = np.array([SIGN[side], 1.0, 1.0])
	return {k: np.array(p) * m - [0.0, MODEL_FLOOR, 0.0] for k, p in _FINGERS.items()}


def curl(finger: str) -> tuple[int, int, int]:
	return _CURL[finger]
