"""A small control rig for hand-authored motion: a few body controls in, joint rotations out.

The choreography (lib/choreo.py) says where the pelvis, trunk, palms and feet are.
This module turns that into local rotations on the standard skeleton, with exact
two-bone IK for the arms and legs. So a palm given a bar stays on the bar, and a
planted foot doesn't move, by construction rather than by cleanup.

Sides are indexed 0 = left (+X), 1 = right (-X). Every control is an array over time.
"""

from __future__ import annotations

import numpy as np
from scipy.spatial.transform import Rotation

from . import figure, quat, skeleton
from .skeleton import J

REST = figure.RIG_REST

# High-bar: on top of this body's traps, just under C7 (metres).
BACK_OFFSET, BACK_LIFT = 0.099, 0.081

SIDES = ('left', 'right')
SIGN = (1.0, -1.0)


def _length(a: str, b: str) -> float:
	return float(np.linalg.norm(REST[J[b]] - REST[J[a]]))


UPPER_ARM = _length('left_shoulder', 'left_elbow')
LOWER_ARM = _length('left_elbow', 'left_wrist')
# A gripped bar sits past the wrist and in front of the palm.
GRIP_ALONG, GRIP_OUT = (g * figure.RIG_PER_MODEL for g in (figure.GRIP_ALONG, figure.GRIP_OUT))
FOREARM = float(np.hypot(LOWER_ARM + GRIP_ALONG, GRIP_OUT))  # elbow to a gripped bar
THIGH = _length('left_hip', 'left_knee')
SHIN = _length('left_knee', 'left_ankle')
ARM_REACH = float(np.hypot(UPPER_ARM + LOWER_ARM + GRIP_ALONG, GRIP_OUT))
# At identity the feet already point outwards by this much.
_TOE = REST[J['left_foot']] - REST[J['left_ankle']]
TOE_OUT = float(np.degrees(np.arctan2(_TOE[0], _TOE[2])))


def unit(v: np.ndarray) -> np.ndarray:
	return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def vec(x, y, z, T: int) -> np.ndarray:
	return np.stack([np.broadcast_to(np.asarray(c, float), (T,)) for c in (x, y, z)], axis=-1)


def frame(direction: np.ndarray, side_axis: np.ndarray) -> np.ndarray:
	"""Rotation matrices whose columns are the direction, the side axis made square to it, and their cross."""
	d = unit(direction)
	h = unit(side_axis - np.sum(side_axis * d, -1, keepdims=True) * d)
	return np.stack([d, h, np.cross(d, h)], axis=-1)


def align(rest_dir, rest_axis, world_dir, world_axis) -> np.ndarray:
	"""World rotation (T, 4) taking a bone's rest direction and side axis onto the given ones."""
	r0 = frame(np.asarray(rest_dir, float), np.asarray(rest_axis, float))
	return Rotation.from_matrix(frame(world_dir, world_axis) @ r0.T).as_quat()


def _arc(a: np.ndarray, b: np.ndarray) -> np.ndarray:
	"""The shortest rotation (T, 4) from one unit direction to another."""
	return quat.normalize(np.concatenate([np.cross(a, b), 1 + np.sum(a * b, -1, keepdims=True)], axis=-1))


FOREARM_TURN = np.radians(70)


def two_bone(root: np.ndarray, target: np.ndarray, pole: np.ndarray, a: float, b: float):
	"""Middle joint and hinge axis of a two-bone chain, plus how far the target is out of reach (m)."""
	line = target - root
	dist = np.linalg.norm(line, axis=-1)
	d = np.clip(dist, abs(a - b) + 1e-4, (a + b) * 0.9999)
	u = line / np.maximum(dist, 1e-9)[:, None]
	p = unit(pole - np.sum(pole * u, -1, keepdims=True) * u)
	along = (a * a - b * b + d * d) / (2 * d)
	off = np.sqrt(np.maximum(a * a - along * along, 0.0))
	mid = root + along[:, None] * u + off[:, None] * p
	end = root + d[:, None] * u
	return mid, end, np.cross(p, u), float(np.max(np.abs(dist - d)))


def stand_y(x: float, z: float, pelvis_z: float, flex: float = 5.0, lean: float = 0.0, turn: float = 0.0) -> float:
	"""Pelvis height that leaves the knees bent by `flex` degrees over feet planted with Body.plant(x, z, turn)."""
	foot = REST[J['left_foot']] - REST[J['left_ankle']]
	ankle = np.array([x, REST[J['left_foot'], 1], z]) - quat.rotate(quat.axis_rotation('y', turn), foot)
	hip = quat.rotate(quat.axis_rotation('x', lean), REST[J['left_hip']] - REST[J['pelvis']])
	leg2 = THIGH**2 + SHIN**2 + 2 * THIGH * SHIN * np.cos(np.radians(flex))
	flat = (hip[0] - ankle[0]) ** 2 + (pelvis_z + hip[2] - ankle[2]) ** 2
	return float(ankle[1] + np.sqrt(leg2 - flat) - hip[1])


GIVE = np.sin(np.radians(38.0))  # how far a wrist gives to lie square on a handle


def _square(along: np.ndarray, handle: np.ndarray, slant: np.ndarray) -> np.ndarray:
	"""A hand turned square to a handle, or as near as the wrist gives. slant: how much of the hand's way goes along the handle now."""
	left = np.sign(slant) * 0.06 * np.logaddexp(0, (np.abs(slant) - GIVE) / 0.06)  # eases into the limit
	return unit(along - slant * handle + left * handle)


class Body:
	"""Solve a pose track. Trunk first, then the limbs hang off it."""

	# What the hands hold, for the exercise at hand (choreo.BARS): the way the handle runs, seen from the left side, and how much thicker than a
	# barbell it is (metres). Then the hand lies square on it as far as the wrist gives, instead of only following the forearm.
	bar: tuple | None = None  # (way, thicker, the side that holds it if only one does)

	def __init__(self, T: int, breath: float = 1.0):
		self.T = T
		self.breath = breath
		self.world = np.tile(quat.IDENTITY, (T, skeleton.N_JOINTS, 1))
		self.pos = np.zeros((T, skeleton.N_JOINTS, 3))
		self.miss: dict[str, float] = {}
		self.palm: dict[int, np.ndarray] = {}  # where each hand really holds
		self.thumb: dict[int, np.ndarray] = {}  # and which way its thumb points: along a held handle
		self.closed: dict[int, np.ndarray] = {}  # how far its fingers close, where that changes over the loop (T,); otherwise Exercise.grip

	def _rot(self, axis: str, deg) -> np.ndarray:
		return quat.axis_rotation(axis, np.broadcast_to(np.asarray(deg, float), (self.T,)))

	def _attach(self, joint: str) -> None:
		i = J[joint]
		p = skeleton.PARENTS[i]
		off = np.broadcast_to(REST[i] - REST[p], (self.T, 3))
		self.pos[:, i] = self.pos[:, p] + quat.rotate(self.world[:, p], off)

	def trunk(self, y, z, lean, spine=0.0, head=0.0, shrug=0.0, protract=0.0, x=0.0, side=0.0, twist=0.0, tilt=0.0, turn=0.0, drop=0.0, face=0.0):
		"""Pelvis position and trunk angles, in degrees; positive pitches forward.

		lean: pelvis pitch. spine: extra forward bend spread over the three spine joints.
		head: world pitch of the head. shrug / protract: shoulder girdle up / forward.
		side: the chest leans towards the left (+x) over a level pelvis. twist: the chest turns to the left; the head a little less.
		tilt: the head leans towards the left shoulder.
		face: the head alone turns to the left.
		turn: the pelvis turns to the left. drop: its left side hangs lower. The spine evens both out up to the chest.
		"""
		lean, spine, head = (np.broadcast_to(np.asarray(a, float), (self.T,)) for a in (lean, spine, head))
		# One breath per loop, and a head that follows the trunk by a moment: nobody is ever quite still.
		breath = self.breath * np.sin(2 * np.pi * np.arange(self.T) / self.T)
		spine, shrug, head = spine - 0.7 * breath, np.asarray(shrug, float) + 0.9 * breath, np.roll(head, 2)
		turn, drop = (np.asarray(a, float) for a in (turn, drop))
		self.pos[:, 0] = vec(x, y, z, self.T)
		self.world[:, 0] = self._rot('x', lean)
		if turn.any() or drop.any():
			self.world[:, 0] = quat.mul(quat.mul(self._rot('z', -drop), self.world[:, 0]), self._rot('y', turn))
		for k, n in enumerate(('spine1', 'spine2', 'spine3')):
			self._attach(n)
			rest = 1 - (k + 1) / 3  # what is left of the pelvis' own angles
			self.world[:, J[n]] = quat.mul(quat.mul(self._rot('z', -np.asarray(side, float) * (k + 1) / 3 - drop * rest), self._rot('x', lean + spine * (k + 1) / 3)), self._rot('y', np.asarray(twist, float) * ((k + 1) / 3) + turn * rest))
		self._attach('neck')
		over = lambda share: self._rot('z', -np.asarray(tilt, float) * share)
		self.world[:, J['neck']] = quat.mul(quat.mul(over(0.5), self._rot('x', (lean + spine + head) / 2)), self._rot('y', np.asarray(twist, float) * 0.9 + 0.5 * np.asarray(face, float)))
		self._attach('head')
		self.world[:, J['head']] = quat.mul(quat.mul(over(1.0), self._rot('x', head)), self._rot('y', np.asarray(twist, float) * 0.75 + face))
		for s, sx in zip(SIDES, SIGN):
			self._attach(f'{s}_collar')
			girdle = quat.mul(self._rot('y', -sx * np.asarray(protract, float)), self._rot('z', sx * np.asarray(shrug, float)))
			self.world[:, J[f'{s}_collar']] = quat.mul(self.world[:, J['spine3']], girdle)
			self._attach(f'{s}_shoulder')
			self._attach(f'{s}_hip')
		return self

	def joint(self, name: str) -> np.ndarray:
		return self.pos[:, J[name]]

	def arm(self, side: int, palm: np.ndarray, pole: np.ndarray, thumb: np.ndarray, hand: np.ndarray | None = None):
		"""Palm position, the direction the elbow points, and the direction of the thumb.

		hand: where the hand points when the wrist is bent; by default it continues the forearm.
		"""
		s, sx = SIDES[side], SIGN[side]
		S, E, W = (J[f'{s}_{n}'] for n in ('shoulder', 'elbow', 'wrist'))
		root = self.pos[:, S]
		out, handle = GRIP_OUT, None
		if self.bar is not None and side in self.bar[2:] + ((side,) if len(self.bar) == 2 else ()):
			handle = unit(np.asarray(self.bar[0], float) * [sx, 1, 1])
			handle = handle * np.where(np.sum(thumb * handle, -1, keepdims=True) < 0, -1.0, 1.0)
			out = GRIP_OUT + self.bar[1] / figure.UNIT
		# The bar's offset from the wrist turns with the hand, which follows the forearm: settle it by iteration.
		wrist = palm
		for _ in range(40):
			mid, end, hinge, miss = two_bone(root, wrist, pole, UPPER_ARM, LOWER_ARM)
			fore = unit(end - mid)
			along = fore if hand is None else unit(hand)
			if handle is not None:
				slant = np.sum(along * handle, -1, keepdims=True)
				along = _square(along, handle, slant)
			across = thumb if handle is None else handle
			across = unit(across - np.sum(across * along, -1, keepdims=True) * along)
			grip = GRIP_ALONG * along + out * sx * np.cross(along, across)
			wrist = palm - grip
		self.miss[f'{s}_palm'] = miss
		self.palm[side] = end + grip
		self.thumb[side] = across
		rest_hinge = (0.0, -sx, 0.0)
		self.world[:, S] = align(REST[E] - REST[S], rest_hinge, mid - root, hinge)
		fore = align(REST[W] - REST[E], rest_hinge, end - mid, hinge)
		turned = align(REST[W] - REST[E], (0.0, 0.0, 1.0), along, across)
		# The forearm turns as far as the hand does when the bend of the wrist is taken back, and the
		# forearm itself gets half of it.
		straight = turned if hand is None and handle is None else quat.mul(_arc(along, unit(end - mid)), turned)
		if hand is not None:
			# A forearm only turns so far. With the hand fixed on the floor, the upper arm rolls in for the rest.
			bone, d = unit(mid - root), unit(end - mid)
			turn = quat.mul(straight, quat.inv(fore))
			angle = 2 * np.arctan2(np.sum(turn[:, :3] * d, -1), turn[:, 3])
			angle = (angle + np.pi) % (2 * np.pi) - np.pi
			rest = np.sign(angle) * np.maximum(np.abs(angle) - FOREARM_TURN, 0.0)
			fore = quat.mul(quat.from_axis_angle(rest[:, None] * d), fore)
			self.world[:, S] = quat.mul(quat.from_axis_angle(0.6 * rest[:, None] * bone), self.world[:, S])
		self.world[:, E] = quat.slerp(fore, straight, 0.5)
		self.world[:, W] = turned
		self._attach(f'{s}_elbow')
		self._attach(f'{s}_wrist')

	def leg(self, side: int, ankle: np.ndarray, pole: np.ndarray, foot_q: np.ndarray, toes_q: np.ndarray | None = None):
		"""foot_q: world rotation of the foot; toes_q: of the toes, when they bend."""
		s = SIDES[side]
		H, K, A = (J[f'{s}_{n}'] for n in ('hip', 'knee', 'ankle'))
		root = self.pos[:, H]
		mid, end, hinge, miss = two_bone(root, ankle, pole, THIGH, SHIN)
		self.miss[f'{s}_ankle'] = miss
		self.world[:, H] = align(REST[K] - REST[H], (1.0, 0.0, 0.0), mid - root, hinge)
		self.world[:, K] = align(REST[A] - REST[K], (1.0, 0.0, 0.0), end - mid, hinge)
		self.world[:, A] = foot_q
		self.world[:, J[f'{s}_foot']] = foot_q if toes_q is None else toes_q
		for n in ('knee', 'ankle', 'foot'):
			self._attach(f'{s}_{n}')

	def plant(self, side: int, x, z, y=0.0, turn=0.0, heel=0.0, knee_out=0.0, lying=False):
		"""Foot by the ball of the foot: x is the distance from the midline, y the height off the floor.

		turn: toes further out (deg). heel: heel lift (deg). knee_out: knees wider than the toes (deg).
		lying: on the back, where a knee bends up instead of forward.
		"""
		s, sx = SIDES[side], SIGN[side]
		flat = self._rot('y', sx * np.asarray(turn, float))
		q = quat.mul(flat, self._rot('x', heel))
		ball = vec(sx * np.asarray(x, float), np.asarray(y, float) + REST[J['left_foot'], 1], z, self.T)
		to_ball = np.broadcast_to(REST[J[f'{s}_foot']] - REST[J[f'{s}_ankle']], (self.T, 3))
		yaw = np.radians(TOE_OUT + np.asarray(turn, float) + np.asarray(knee_out, float))
		# Forward and a little up, so the knee still has a side to bend to with a horizontal shin or thigh.
		pole = vec(sx * np.sin(yaw), 1.0, 0.0, self.T) if lying else vec(sx * np.sin(yaw), 0.15, np.cos(yaw), self.T)
		# The toes stay flat on the floor when the heel comes up.
		self.leg(side, ball - quat.rotate(q, to_ball), pole, q, flat)

	def dangle(self, side: int, thigh, knee, spread=3.0, point=20.0):
		"""A leg in the air. thigh: forward of vertical; knee: flexion; point: toes down (deg)."""
		sx = SIGN[side]
		thigh, knee = (np.radians(np.broadcast_to(np.asarray(a, float), (self.T,))) for a in (thigh, knee))
		out = np.radians(spread)
		up = vec(sx * np.sin(out), -np.cos(thigh), np.sin(thigh), self.T)
		lo = vec(0.0, -np.cos(thigh - knee), np.sin(thigh - knee), self.T)
		ankle = self.joint(f'{SIDES[side]}_hip') + THIGH * unit(up) + SHIN * unit(lo)
		fwd = vec(0.0, np.sin(thigh), np.cos(thigh), self.T)
		self.leg(side, ankle, fwd, self._rot('x', np.degrees(knee - thigh) + point))

	def solve(self) -> tuple[np.ndarray, np.ndarray]:
		"""(local_q, root_pos) in the pipeline's format."""
		q = self.world.copy()
		for i in range(1, skeleton.N_JOINTS):
			q[:, i] = quat.mul(quat.inv(self.world[:, skeleton.PARENTS[i]]), self.world[:, i])
		return quat.make_continuous(quat.normalize(q)), self.pos[:, 0].copy()


def mirror(local_q: np.ndarray, root_pos: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
	"""Swap left and right."""
	order = [J[n.replace('left', '#').replace('right', 'left').replace('#', 'right')] for n in skeleton.NAMES]
	return local_q[:, order] * np.array([1.0, -1.0, -1.0, 1.0]), root_pos * np.array([-1.0, 1.0, 1.0])
