"""Biomechanical measurements on world joint positions (T, J, 3), +Y up, degrees.

Flexion angles are 0 for a straight joint and grow as it bends, which is how a
coach talks about depth ("knees past 90").
"""

from __future__ import annotations

from typing import Callable

import numpy as np

from . import quat, skeleton
from .skeleton import J

UP = np.array([0.0, 1.0, 0.0])


def _unit(v: np.ndarray) -> np.ndarray:
	return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def _angle(u: np.ndarray, v: np.ndarray) -> np.ndarray:
	return np.degrees(np.arccos(np.clip(np.sum(_unit(u) * _unit(v), axis=-1), -1.0, 1.0)))


def _flexion(j: np.ndarray, a: str, b: str, c: str) -> np.ndarray:
	"""180 minus the angle at joint b between the segments to a and c."""
	return 180.0 - _angle(j[:, J[a]] - j[:, J[b]], j[:, J[c]] - j[:, J[b]])


def _side(fn: Callable[[np.ndarray, str], np.ndarray]):
	return {'l': lambda j: fn(j, 'left'), 'r': lambda j: fn(j, 'right')}


def _knee(j, s):
	return _flexion(j, f'{s}_hip', f'{s}_knee', f'{s}_ankle')


def _hip(j, s):
	# Angle between the trunk (hip up to neck) and the thigh, as flexion.
	return _flexion(j, 'neck', f'{s}_hip', f'{s}_knee')


def _elbow(j, s):
	return _flexion(j, f'{s}_shoulder', f'{s}_elbow', f'{s}_wrist')


def _shoulder(j, s):
	# Upper arm against the trunk's downward direction: 0 arm hanging, 180 overhead.
	down = j[:, J['pelvis']] - j[:, J['neck']]
	return _angle(j[:, J[f'{s}_elbow']] - j[:, J[f'{s}_shoulder']], down)


def _ankle(j, s):
	# Shin against the foot, 90 at rest.
	return _angle(j[:, J[f'{s}_knee']] - j[:, J[f'{s}_ankle']], j[:, J[f'{s}_foot']] - j[:, J[f'{s}_ankle']])


BILATERAL: dict[str, Callable[[np.ndarray, str], np.ndarray]] = {
	'knee_flexion': _knee,
	'hip_flexion': _hip,
	'elbow_flexion': _elbow,
	'shoulder_elevation': _shoulder,
	'ankle_angle': _ankle,
}


def _mid(j, a, b):
	return (j[:, J[a]] + j[:, J[b]]) / 2.0


def trunk_lean(j):
	"""Trunk (pelvis -> neck) away from vertical: 0 upright, 90 horizontal."""
	return _angle(j[:, J['neck']] - j[:, J['pelvis']], UP)


def spine_flexion(j):
	"""Bend between the lower (pelvis -> spine2) and upper (spine2 -> neck) trunk."""
	return _angle(j[:, J['spine2']] - j[:, J['pelvis']], j[:, J['neck']] - j[:, J['spine2']])


def body_line(j):
	"""Deviation from a straight shoulder-hip-ankle line (plank, push-up). 0 = straight."""
	sh = _mid(j, 'left_shoulder', 'right_shoulder')
	hp = _mid(j, 'left_hip', 'right_hip')
	an = _mid(j, 'left_ankle', 'right_ankle')
	return 180.0 - _angle(sh - hp, an - hp)


def hip_sag_cm(j):
	"""Signed distance (cm) of the hips below the shoulder-ankle line; negative = piked up."""
	sh = _mid(j, 'left_shoulder', 'right_shoulder')
	hp = _mid(j, 'left_hip', 'right_hip')
	an = _mid(j, 'left_ankle', 'right_ankle')
	t = np.clip(np.sum((hp - sh) * (an - sh), -1) / np.maximum(np.sum((an - sh) ** 2, -1), 1e-9), 0, 1)
	on_line = sh + t[:, None] * (an - sh)
	return (on_line[:, 1] - hp[:, 1]) * 100.0


def wrist_height(j):
	return _mid(j, 'left_wrist', 'right_wrist')[:, 1]


def pelvis_height(j):
	return j[:, J['pelvis'], 1]


def head_height(j):
	return j[:, J['head'], 1]


def wrist_spread(j):
	"""Horizontal distance between the wrists (m): open vs closed in a fly."""
	d = j[:, J['left_wrist']] - j[:, J['right_wrist']]
	return np.linalg.norm(d[:, [0, 2]], axis=-1)


def handle_travel(j):
	"""How far the hands are from the feet towards the hips (m), negative beyond the feet: the handle of a rowing machine."""
	feet = _mid(j, 'left_ankle', 'right_ankle')
	to = (j[:, J['pelvis']] - feet) * [1.0, 0.0, 1.0]
	return np.sum((_mid(j, 'left_wrist', 'right_wrist') - feet) * _unit(to), axis=-1)


def chest_turn(j):
	"""Shoulders turned against the hips, seen from above: 0 straight, positive to the body's left."""
	sh, hp = (j[:, J[f'left_{n}']] - j[:, J[f'right_{n}']] for n in ('shoulder', 'hip'))
	a = np.arctan2(hp[:, 2], hp[:, 0]) - np.arctan2(sh[:, 2], sh[:, 0])
	return np.degrees((a + np.pi) % (2 * np.pi) - np.pi)


SINGLE: dict[str, Callable[[np.ndarray], np.ndarray]] = {
	'trunk_lean': trunk_lean,
	'spine_flexion': spine_flexion,
	'body_line': body_line,
	'hip_sag_cm': hip_sag_cm,
	'wrist_height': wrist_height,
	'pelvis_height': pelvis_height,
	'head_height': head_height,
	'wrist_spread': wrist_spread,
	'handle_travel': handle_travel,
	'chest_turn': chest_turn,
}


def series(j: np.ndarray, name: str) -> np.ndarray:
	"""A per-frame metric by name: 'knee_flexion' (mean of sides), 'knee_flexion_l', or a single."""
	if name in SINGLE:
		return SINGLE[name](j)
	for base, fn in BILATERAL.items():
		if name == base:
			return (fn(j, 'left') + fn(j, 'right')) / 2.0
		if name == f'{base}_l':
			return fn(j, 'left')
		if name == f'{base}_r':
			return fn(j, 'right')
	raise KeyError(f'unknown metric {name!r}')


def lr_asymmetry(j: np.ndarray) -> np.ndarray:
	"""Per frame, the largest left/right difference over all bilateral angles."""
	diffs = [np.abs(fn(j, 'left') - fn(j, 'right')) for fn in BILATERAL.values()]
	return np.max(np.stack(diffs), axis=0)


def jerk(j: np.ndarray, fps: float) -> float:
	"""Mean magnitude of the third derivative of joint positions (m/s^3)."""
	if len(j) < 4:
		return 0.0
	d3 = np.diff(j, n=3, axis=0) * fps**3
	return float(np.linalg.norm(d3, axis=-1).mean())


def loop_seam(local_q: np.ndarray, root_pos: np.ndarray) -> dict:
	"""How far the wrap-around step (last -> first frame) is from an ordinary step.

	Returns the worst joint rotation across the seam (deg), the 95th percentile of
	ordinary per-frame steps, and the root jump (cm).
	"""
	steps = quat.angle_between(local_q[1:], local_q[:-1]).max(axis=1)
	wrap = float(quat.angle_between(local_q[0], local_q[-1]).max())
	root_jump = float(np.linalg.norm(root_pos[0] - root_pos[-1]) * 100.0)
	root_steps = np.linalg.norm(np.diff(root_pos, axis=0), axis=-1) * 100.0
	return {
		'seam_deg': wrap,
		'step_p95_deg': float(np.percentile(steps, 95)) if len(steps) else 0.0,
		'seam_root_cm': root_jump,
		'root_step_p95_cm': float(np.percentile(root_steps, 95)) if len(root_steps) else 0.0,
	}


def seam_jump_mm(joints: np.ndarray, seams: list[int]) -> float:
	"""How far any joint jumps where reps are put together (seams: the first frame of each), beyond what its own movement explains.

	The step into a frame against the mean of the steps on either side: a jump in place counts in full, one in speed by half. A few frames away
	the same number says how hard the joint speeds up or brakes there anyway, and that much is let off.

	loop_seam() can't see this: it holds the worst turn against the fastest frames of the whole loop, looks at places for the pelvis alone, and
	never at a mirrored second rep. Knees that jump by 5 degrees and feet that change places by 7 mm passed."""
	n = len(joints)
	step = joints - np.roll(joints, 1, axis=0)  # into each frame
	off = np.linalg.norm(step - (np.roll(step, 1, axis=0) + np.roll(step, -1, axis=0)) / 2, axis=-1) * 1000
	around = lambda f: off[(f + np.array([-5, -4, -3, 3, 4, 5])) % n].max(axis=0)
	return max(float((off[f % n] - around(f)).max()) for f in seams)


def summarize(x: np.ndarray) -> dict:
	return {
		'min': float(np.min(x)),
		'max': float(np.max(x)),
		'mean': float(np.mean(x)),
		'range': float(np.ptp(x)),
		'p5': float(np.percentile(x, 5)),
		'p95': float(np.percentile(x, 95)),
	}


def all_series(j: np.ndarray) -> dict[str, np.ndarray]:
	out = {}
	for base in BILATERAL:
		for suffix in ('', '_l', '_r'):
			out[base + suffix] = series(j, base + suffix)
	for name in SINGLE:
		out[name] = series(j, name)
	out['lr_asymmetry'] = lr_asymmetry(j)
	return out


def forearm_turn(local_q: np.ndarray, root_pos: np.ndarray, rest: np.ndarray, side: str) -> np.ndarray:
	"""How far the forearm is turned against the upper arm (deg), over time: 0 with the thumb on the side of the biceps, below 0 palm up, above 0 palm down.
	An arm reaches about 80 either way; near that, or where it changes fast, it looks wrung."""
	j, w = skeleton.fk(local_q, root_pos, rest)
	upper, fore = (_unit(j[:, J[f'{side}_{p}']] - j[:, J[f'{side}_{q}']]) for p, q in (('elbow', 'shoulder'), ('wrist', 'elbow')))
	front = np.tile([0.0, 0.0, 1.0], (len(j), 1))
	inside, thumb = (quat.rotate(w[:, J[f'{side}_{n}']], front) for n in ('shoulder', 'wrist'))
	pit = np.cross(np.cross(upper, inside), fore)  # the side of the biceps, carried round the elbow with the forearm
	thumb = thumb - np.sum(thumb * fore, -1, keepdims=True) * fore
	return np.degrees(np.unwrap(np.arctan2(np.sum(np.cross(pit, thumb) * fore, -1), np.sum(pit * thumb, -1)))) * (1 if side == 'left' else -1)
