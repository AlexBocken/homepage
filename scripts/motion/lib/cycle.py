"""Cut one clean, seamlessly looping rep out of a multi-rep recording."""

from __future__ import annotations

from dataclasses import dataclass, field

import numpy as np
from scipy.signal import find_peaks

from . import metrics, quat
from .filters import smooth_positions


@dataclass
class Rep:
	start: int
	end: int  # inclusive; the pose here equals the pose at start of the next rep
	score: float = 0.0


@dataclass
class CycleResult:
	start: int
	end: int  # inclusive frame matched to `start`; the loop plays start .. end-1
	reps: list[Rep] = field(default_factory=list)
	kind: str = 'rep'


def detect_reps(signal: np.ndarray, fps: float, start: str = 'min', min_range: float = 10.0) -> list[Rep]:
	"""Split a driver signal into reps.

	start: which extreme of the driver a rep begins and ends at. 'min' for a squat
	on knee flexion (standing), 'min' for a pull-up on elbow flexion (dead hang),
	'max' for a fly on wrist spread (arms open).
	The turnaround extremes (the opposite of start) are found as prominent peaks,
	which are always interior. Between two turnarounds the rep boundary is the most
	extreme start-side frame. Before the first and after the last turnaround, it is
	the start-side frame closest to the turnaround that is still within 10% of the
	range of the start level - i.e. the instant the lifter leaves or reaches the
	hold, not the middle of it.
	"""
	s = smooth_positions(signal.astype(float), fps, seconds=0.2, polyorder=2)
	lo, hi = np.percentile(s, 5), np.percentile(s, 95)
	r = hi - lo
	if r < min_range:
		return []
	# Turnaround = opposite extreme of the start pose.
	sign = 1.0 if start == 'min' else -1.0
	turn = sign * s  # turnarounds are maxima of `turn`
	peaks, _ = find_peaks(turn, prominence=0.4 * r, distance=max(1, int(0.5 * fps)))
	if len(peaks) == 0:
		return []
	tol = np.min(turn) + 0.1 * r  # within 10% of the range of the start level

	bounds = []
	# Before the first turnaround.
	pre = np.nonzero(turn[: peaks[0]] <= tol)[0]
	bounds.append(int(pre[-1]) if len(pre) else None)
	for a, b in zip(peaks[:-1], peaks[1:]):
		bounds.append(int(a + np.argmin(turn[a:b + 1])))
	post = np.nonzero(turn[peaks[-1]:] <= tol)[0]
	bounds.append(int(peaks[-1] + post[0]) if len(post) else None)

	reps = []
	for i in range(len(peaks)):
		a, b = bounds[i], bounds[i + 1]
		if a is None or b is None or b - a < int(0.4 * fps):
			continue
		reps.append(Rep(a, b))
	return reps


def choose_rep(reps: list[Rep], signal: np.ndarray, joints: np.ndarray, fps: float) -> Rep:
	"""The rep most like the typical rep, preferring smooth ones.

	Each rep's driver curve is time-normalised; the score is its mean distance from
	the median curve (relative to the signal's range), plus relative jerk and
	relative duration deviation. The median is robust to one botched rep.
	"""
	if len(reps) == 1:
		return reps[0]
	n = 64
	curves = np.stack([
		np.interp(np.linspace(0, 1, n), np.linspace(0, 1, r.end - r.start + 1), signal[r.start:r.end + 1])
		for r in reps
	])
	med = np.median(curves, axis=0)
	rng = max(np.ptp(signal), 1e-6)
	jerks = np.array([metrics.jerk(joints[r.start:r.end + 1], fps) for r in reps])
	lens = np.array([r.end - r.start for r in reps], dtype=float)
	for k, rep in enumerate(reps):
		shape = np.mean(np.abs(curves[k] - med)) / rng
		jj = jerks[k] / max(np.median(jerks), 1e-9) - 1.0
		dur = abs(lens[k] - np.median(lens)) / np.median(lens)
		rep.score = float(shape + 0.15 * max(jj, 0.0) + 0.5 * dur)
	return min(reps, key=lambda r: r.score)


def find_hold(joints: np.ndarray, fps: float, seconds: float) -> tuple[int, int]:
	"""The stillest window of the given length (for static holds like a plank)."""
	L = int(round(seconds * fps))
	T = len(joints)
	if T <= L + 1:
		return 0, T - 1
	speed = np.linalg.norm(np.diff(joints, axis=0), axis=-1).sum(axis=1)  # (T-1,)
	csum = np.concatenate([[0.0], np.cumsum(speed)])
	cost = csum[L:] - csum[:-L]  # window [i, i+L)
	# Stay clear of the first/last half second: getting into / out of position.
	margin = int(0.5 * fps)
	lo, hi = margin, max(margin + 1, len(cost) - margin)
	i = lo + int(np.argmin(cost[lo:hi])) if hi > lo else int(np.argmin(cost))
	return i, i + L


def smoothstep(x: np.ndarray) -> np.ndarray:
	x = np.clip(x, 0.0, 1.0)
	return x * x * (3 - 2 * x)


def make_loop(local_q: np.ndarray, root_pos: np.ndarray, start: int, end: int, fps: float, blend_s: float = 0.4):
	"""Frames start .. end-1, with the tail eased so frame end-1 flows into start.

	The pose at `end` should equal the pose at `start`; it never does exactly. The
	residual (per joint: q_start * q_end^-1; root: p_start - p_end) is faded in over
	the last blend window, so the loop's final step lands on the first frame with no
	pop, while the rest of the rep stays untouched.
	"""
	n = end - start
	q = quat.make_continuous(local_q[start:end + 1].copy())
	p = root_pos[start:end + 1].copy()
	delta_q = quat.mul(q[0], quat.inv(q[-1]))  # (J, 4)
	delta_p = p[0] - p[-1]
	m = max(2, min(int(round(blend_s * fps)), n // 2))
	t = np.arange(n + 1)
	w = smoothstep((t - (n - m)) / m)  # 0 before the window, 1 at frame `end`
	ident = np.broadcast_to(quat.IDENTITY, delta_q.shape)
	corr = quat.slerp(np.broadcast_to(ident, (n + 1,) + delta_q.shape), np.broadcast_to(delta_q, (n + 1,) + delta_q.shape), w[:, None, None])
	q = quat.mul(corr, q)
	p = p + w[:, None] * delta_p
	return quat.make_continuous(q[:n]), p[:n]


def cut(local_q, root_pos, joints, fps: float, spec_cycle: dict) -> CycleResult:
	kind = spec_cycle.get('type', 'rep')
	if kind == 'hold':
		a, b = find_hold(joints, fps, float(spec_cycle.get('seconds', 4.0)))
		return CycleResult(a, b, [], 'hold')
	driver = metrics.series(joints, spec_cycle['driver'])
	reps = detect_reps(driver, fps, spec_cycle.get('start', 'min'), float(spec_cycle.get('min_range', 10.0)))
	if not reps:
		raise RuntimeError(
			f"no reps found in driver {spec_cycle['driver']!r} "
			f'(range {np.ptp(driver):.1f}); check the clip or the spec\'s cycle.driver/start'
		)
	best = choose_rep(reps, driver, joints, fps)
	return CycleResult(best.start, best.end, reps, 'rep')
