"""Temporal cleanup: resampling to a fixed rate and jitter removal."""

from __future__ import annotations

import numpy as np
from scipy.signal import savgol_filter

from . import quat


def _odd_window(seconds: float, fps: float, length: int, polyorder: int) -> int:
	w = max(polyorder + 2, int(round(seconds * fps)))
	if w % 2 == 0:
		w += 1
	# savgol needs window <= length.
	max_w = length if length % 2 == 1 else length - 1
	return min(w, max_w)


def smooth_rotations(q: np.ndarray, fps: float, seconds: float = 0.25, polyorder: int = 3) -> np.ndarray:
	"""Savitzky-Golay over quaternion components, after making the series continuous.

	For the small per-frame steps of a 30 fps clip, filtering the components of a
	sign-consistent series and renormalising is indistinguishable from filtering on
	the rotation manifold, and it keeps peak depth far better than a moving average
	(a squat's bottom position must not get shallower). q: (T, ..., 4).
	"""
	q = quat.make_continuous(q)
	w = _odd_window(seconds, fps, len(q), polyorder)
	if w <= polyorder:
		return q
	return quat.normalize(savgol_filter(q, w, polyorder, axis=0, mode='interp'))


def smooth_positions(p: np.ndarray, fps: float, seconds: float = 0.25, polyorder: int = 3) -> np.ndarray:
	w = _odd_window(seconds, fps, len(p), polyorder)
	if w <= polyorder:
		return p
	return savgol_filter(p, w, polyorder, axis=0, mode='interp')


def resample(q: np.ndarray, pos: np.ndarray, fps_in: float, fps_out: float) -> tuple[np.ndarray, np.ndarray]:
	"""Resample rotations (slerp) and positions (linear) to a new frame rate."""
	if abs(fps_in - fps_out) < 1e-6:
		return q, pos
	n_in = len(q)
	duration = (n_in - 1) / fps_in
	n_out = int(np.floor(duration * fps_out)) + 1
	t = np.arange(n_out) * fps_in / fps_out
	i0 = np.clip(np.floor(t).astype(int), 0, n_in - 1)
	i1 = np.clip(i0 + 1, 0, n_in - 1)
	frac = (t - i0)
	q = quat.make_continuous(q)
	fq = frac.reshape(-1, *([1] * (q.ndim - 1)))
	q_out = quat.slerp(q[i0], q[i1], fq)
	fp = frac.reshape(-1, *([1] * (pos.ndim - 1)))
	pos_out = pos[i0] * (1 - fp) + pos[i1] * fp
	return q_out, pos_out
