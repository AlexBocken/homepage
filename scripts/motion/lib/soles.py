"""What a foot stands on: a bare sole and that of the hiking boots (blender/boots.py), their measures in metres and how they roll
over the ground. Walking and running in lib/choreo.py place the feet with it."""

from __future__ import annotations

import numpy as np

TURN = 15.0  # degrees a foot points outwards in the body's rest pose


class Sole:
	"""outline: the sole from the side, from the edge of the heel to the tip of the toes, as points ahead of the joint at the ball of the
	foot and above it. bend: degrees it gives at the ball at most; after that the whole foot tips over its toes."""

	def __init__(self, outline, bend: float):
		self.outline, self.bend = np.array(outline), bend
		self.ball = float(-self.outline[:, 1].min())  # height of that joint when the foot stands flat
		self._deg, self._at = self._rolling()

	def _rolling(self):
		"""Where the joint is while the sole rolls without slipping, per degree of pitch: (ahead, height)."""
		deg = np.arange(-60, 91, 0.25)
		a = np.radians(deg)[:, None]
		x, y = self.outline.T
		ahead, high = x * np.cos(a) + y * np.sin(a), y * np.cos(a) - x * np.sin(a)
		low = high.argmin(axis=1)
		along = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(self.outline, axis=0), axis=1))])
		rows = np.arange(len(deg))
		at = np.stack([along[low] - ahead[rows, low], -high[rows, low]], axis=1)
		at[:, 0] -= np.interp(0, deg, at[:, 0])
		# The outline has corners, a sole has none.
		k = np.exp(-0.5 * (np.arange(-16, 17) / 3) ** 2)
		return deg, np.stack([np.convolve(np.pad(c, 16, mode='reflect', reflect_type='odd'), k / k.sum(), mode='valid') for c in at.T], axis=1)

	def toes(self, pitch) -> np.ndarray:
		"""Pitch of the toes when the foot has this one (deg, positive with the heel up): they stay down at first, then come along."""
		pitch = np.asarray(pitch, float)
		return np.where(pitch > 0, pitch - self.bend * np.tanh(pitch / self.bend), pitch)

	def roll(self, pitch) -> tuple[np.ndarray, np.ndarray]:
		"""Joint at the ball of a foot that stands at 0 when flat: how far it has moved ahead, and its height, in metres.

		A foot that lands on its heel and leaves over its toes: the sole rolls, so what touches the ground never slides on it."""
		at = self.toes(pitch)
		return np.interp(at, self._deg, self._at[:, 0]), np.interp(at, self._deg, self._at[:, 1])


# Both measured from the meshes; the boots are checked in tests/test_soles.py.
BARE = Sole([(-0.1820, -0.0051), (-0.1806, -0.0130), (-0.1780, -0.0188), (-0.1713, -0.0252), (-0.1643, -0.0285), (-0.1559, -0.0309), (-0.1473, -0.0319), (0.0, -0.0324),
	(0.0600, -0.0324), (0.0762, -0.0320), (0.0847, -0.0307), (0.0909, -0.0274), (0.0939, -0.0241), (0.0956, -0.0192)], bend=48.0)
BOOT = Sole([(-0.1962, -0.0285), (-0.1945, -0.0485), (-0.1936, -0.0548), (-0.1905, -0.0585), (-0.1856, -0.0603), (-0.1784, -0.0626), (-0.1683, -0.0649),
	(-0.1581, -0.0663), (-0.1487, -0.0670), (-0.1184, -0.0680), (-0.0931, -0.0682), (-0.0114, -0.0684), (0.0084, -0.0682), (0.0208, -0.0672), (0.0345, -0.0656),
	(0.0443, -0.0640), (0.0531, -0.0621), (0.0636, -0.0590), (0.0714, -0.0563), (0.0794, -0.0533), (0.0875, -0.0496), (0.1029, -0.0417), (0.1063, -0.0393),
	(0.1147, -0.0333), (0.1164, -0.0274)], bend=27.0)
BOOT_SOLE = 0.036  # from the ground to the skin of the foot
RUNNER = Sole(BARE.outline, bend=30.0)  # a foot that pushes off fast: its toes give less, as the runners' in their shoes did
