"""Hand-authored exercises: key poses measured from the reference clips, cleaned up by hand.

Each exercise is a function of s, how far into the rep the body is (0 = start pose,
1 = turnaround), plus a tempo that maps time to s. Depth, lean, grip and tempo come
from the GVHMR estimates of the clips named in REFERENCES. What a single camera gets
wrong (hidden arms, uneven sides, a body that doesn't rise) is replaced by the rig's
contacts: palms on the bar, feet on the floor.
"""

from __future__ import annotations

import json
from dataclasses import dataclass, replace
from functools import partial
from pathlib import Path
from typing import Callable

import numpy as np
from scipy.integrate import cumulative_trapezoid
from scipy.ndimage import gaussian_filter1d
from scipy.interpolate import BPoly, CubicHermiteSpline, CubicSpline, PchipInterpolator, make_interp_spline

from . import cardio, drills, figure, handstand, moves, props, quat, reps, rig, sculling, soles, strides, swimming
from .rig import ARM_REACH, FOREARM, SIGN, UPPER_ARM, Body, stand_y, unit, vec

FPS = 30.0


def ease(x: np.ndarray) -> np.ndarray:
	"""Minimum-jerk 0 -> 1: starts and stops without a jolt."""
	return x * x * x * (x * (6 * x - 15) + 10)


def tempo(*segments: tuple[float, float]) -> np.ndarray:
	"""s over one loop, from (seconds, s at the end) segments. Starts at the last segment's end."""
	prev = segments[-1][1]
	out = []
	for seconds, to in segments:
		n = int(round(seconds * FPS))
		out.append(prev + (to - prev) * ease(np.arange(n) / n))
		prev = to
	return np.concatenate(out)


def effort(out: float, hold: float, back: float, rest: float, snap=0.72, give=0.035, brake=0.38, stick=0.0) -> np.ndarray:
	"""s for a rep that starts with the effort: off quickly, slower and slower towards the end, a squeeze that gives a little,
	then a long even way back that is braked before the weights touch.

	snap: below 1 the fastest moment comes earlier. give: how much the squeeze loses. brake: the part of the way back
	that slows down. stick: for presses, see _drive()."""
	n_out, n_hold, n_back, n_rest = (int(round(x * FPS)) for x in (out, hold, back, rest))
	u = np.arange(n_out) / n_out
	go = _drive(n_out, stick) if stick else ease(u ** snap)
	squeeze = 1 - give * ease(np.arange(n_hold) / n_hold)
	v = np.arange(n_back) / n_back
	speed = np.clip(v / 0.22, 0, 1) * np.clip((1 - v) / brake, 0, 1) ** 0.8
	home = (1 - give) * (1 - np.cumsum(speed) / speed.sum())
	return _round_off(np.concatenate([go, squeeze, home, np.zeros(n_rest)]))


def lowering(down: float, turn: float, up: float, rest: float, stick=0.3, brake=0.35) -> np.ndarray:
	"""s for a rep that starts by giving way: down at an even speed and braked, a short soft turnaround, then the drive up."""
	n_down, n_turn, n_up, n_rest = (int(round(x * FPS)) for x in (down, turn, up, rest))
	v = np.arange(n_down) / n_down
	speed = np.clip(v / 0.25, 0, 1) * np.clip((1 - v) / brake, 0, 1) ** 0.8
	return _round_off(np.concatenate([np.cumsum(speed) / speed.sum(), np.ones(n_turn), 1 - _drive(n_up, stick), np.zeros(n_rest)]))


def _drive(n: int, stick: float) -> np.ndarray:
	"""0 -> 1 against a weight: off at once, `stick` slower at the sticking point just before the middle, faster again and easing into lockout."""
	u = np.arange(n) / n
	speed = np.clip(u / 0.22, 0, 1) * np.clip((1 - u) / 0.42, 0, 1) ** 1.3 * (1 - stick * np.exp(-(((u - 0.42) / 0.13) ** 2)))
	return np.cumsum(speed) / speed.sum()


def _round_off(s: np.ndarray) -> np.ndarray:
	"""The corners between the parts of a rep, the loop's seam included."""
	k = np.exp(-0.5 * (np.arange(-4, 5) / 1.5) ** 2)
	s = np.convolve(np.pad(s, 4, mode='wrap'), k / k.sum(), mode='valid')
	return (s - s.min()) / np.ptp(s)


def keys(s: np.ndarray, *values: float, at: tuple[float, ...] | None = None) -> np.ndarray:
	"""A control through key values, evenly spaced in s unless `at` says where. Never overshoots."""
	at = at or tuple(np.linspace(0, 1, len(values)))
	return PchipInterpolator(at, values)(s)


def grip(b: Body, x, y, z, pole, thumb) -> None:
	"""Both palms at (+-x, y, z). pole and thumb are given for the left side and mirrored."""
	for side, sx in enumerate(SIGN):
		m = np.array([sx, 1.0, 1.0])
		b.arm(side, vec(x, y, z, b.T) * m, vec(*pole, b.T) * m, vec(*thumb, b.T) * m)


def hang_y(b: Body, x, z, reach=0.995) -> np.ndarray:
	"""Height of a bar hanging from straight arms, at grip half-width x and depth z."""
	sh = b.joint('left_shoulder')
	r = reach * ARM_REACH
	return sh[:, 1] - np.sqrt(np.maximum(r * r - (x - sh[:, 0]) ** 2 - (z - sh[:, 2]) ** 2, 1e-6))


OVERHAND = (-1.0, 0.0, 0.0)
UNDERHAND = (1.0, 0.0, 0.0)
NEUTRAL = (0.0, 0.0, 1.0)


def stand(b: Body, x=0.16, z=0.10, **kw) -> None:
	for side in (0, 1):
		b.plant(side, x, z, **kw)


# ── exercises ──────────────────────────────────────────────────────────────


def _filmed(slug: str, t) -> dict[str, np.ndarray]:
	"""The curves of two filmed reps (lib/reps.py) at the times t, and how much the body is standing (0 to 1)."""
	c = {k: reps.at(v, t) for k, v in reps.curves(slug).items()}
	return c | {'up': 1 - between(c['knee'], 8, 45)}


def _squat_down(b: Body, c: dict, x: float, turn: float, lean: float, spine: float, head: float, opens: float, tuck=0.12, shrug=0.0, protract=0.0, load=0.0, sway=0.4, z=0.10, fold=1.0) -> None:
	"""Trunk and legs of a squat as filmed, over planted feet. Every joint has its own curve: the hips go back before the knees bend, the
	pelvis tucks at the bottom, and the trunk is still folding when the hips already rise.

	x, turn: the feet. lean, spine, head: standing. opens: knees wider than the toes at the bottom. tuck: share of the filmed bend of the spine.
	load: how far a weight pulls the shoulders down where the body turns around (deg). sway: share of the filmed shift from foot to foot.
	fold: share of the filmed lean."""
	top = c['knee'] < c['knee'].min() + 2
	since = lambda k: c[k] - c[k][top].mean()
	bent = spine + tuck * since('bend') - 1.2 * c['up']  # upright, breathing in
	knee = np.radians(c['knee'])
	reach = np.sqrt(rig.THIGH**2 + rig.SHIN**2 + 2 * rig.THIGH * rig.SHIN * np.cos(knee))
	rise = -reach * np.cos(np.radians(c['hips']))
	pull = load * _smooth(np.gradient(np.gradient(rise)) * FPS**2, 2.0, repeat=True)
	body = dict(lean=lean + fold * since('trunk') - 0.55 * (bent - spine), spine=bent, head=head + 0.8 * since('head'), shrug=shrug + 1.2 * c['up'] + pull, protract=protract, x=sway * since('sway'))
	b.trunk(y=0.0, z=0.0, **body)
	hip, ankle = b.joint('left_hip') - [0.5, 0, 0] * (b.joint('left_hip') + b.joint('right_hip')), foot_at(b, 0, x, z, 0.0, 0.0, turn)
	up = np.sqrt(reach**2 - (ankle[:, 0] - hip[:, 0]) ** 2)
	a = np.radians(c['hips'])
	b.trunk(y=ankle[:, 1] + up * np.cos(a) - hip[:, 1], z=ankle[:, 2] + up * np.sin(a) - hip[:, 2], **body)
	stand(b, x=x, z=z, turn=turn, knee_out=opens * (c['apart'] - c['apart'].min()) / np.ptp(c['apart']))


def _one_leg_down(b: Body, c: dict, foot: tuple[float, float, float], lean: float, spine: float, head: float, tuck: float, fold: float, x: float, wander=1.0, **body) -> None:
	"""The trunk over the left leg of a filmed squat on one leg, as _squat_down() does it for two. foot: x, z and turn of the left foot.
	wander: how much of their way forward and back the shoulders keep; the trunk leans so that weights hanging from them go up and down."""
	top = c['knee'] < c['knee'].min() + 2
	since = lambda k: c[k] - c[k][top].mean()
	bent = spine + tuck * since('bend') - 1.0 * c['up']
	knee, back = np.radians(c['knee']), np.radians(c['hips'])
	reach = np.sqrt(rig.THIGH**2 + rig.SHIN**2 + 2 * rig.THIGH * rig.SHIN * np.cos(knee))
	body |= dict(lean=lean + fold * since('trunk') - 0.55 * (bent - spine), spine=bent, head=head + 0.8 * since('head'), x=x + 0.15 * since('sway'), side=0.2 * since('side'))
	aim = None
	for _ in range(5 if wander < 1 else 1):
		b.trunk(y=0.0, z=0.0, **body)
		hip, ankle = b.joint('left_hip'), foot_at(b, 0, foot[0], foot[1], 0.0, 0.0, foot[2])
		up = np.sqrt(reach**2 - (ankle[:, 0] - hip[:, 0]) ** 2)
		b.trunk(y=ankle[:, 1] + up * np.cos(back) - hip[:, 1], z=ankle[:, 2] + up * np.sin(back) - hip[:, 2], **body)
		if wander < 1:
			sh = b.joint('left_shoulder')
			aim = sh[top, 2].mean() + wander * (sh[:, 2] - sh[top, 2].mean()) if aim is None else aim
			body['lean'] = body['lean'] + np.degrees((aim - sh[:, 2]) / (sh[:, 1] - b.joint('pelvis')[:, 1]))


def squat(t):
	b = Body(len(t), breath=0)
	c = _filmed('squat-barbell', t)
	# Hips and knees as filmed, but the trunk leans just so far that the bar goes straight up and down over the middle
	# of the foot: the clip's own lean let it wander by 9 cm.
	lean = np.full(b.T, 7.0)
	for _ in range(5):
		_squat_down(b, c, x=0.21, turn=8, lean=lean, spine=0, head=3, opens=6, tuck=0.11, shrug=4, protract=-12, sway=0)
		centre, _ = props.anchor_point(b.pos, 'upper_back', rig.BACK_OFFSET / figure.UNIT, lift=rig.BACK_LIFT / figure.UNIT)
		drop = (centre[:, 1].max() - centre[:, 1]) / np.ptp(centre[:, 1])
		lean = lean + np.degrees((0.02 + 0.012 * drop - centre[:, 2]) / np.maximum(centre[:, 1] - b.joint('pelvis')[:, 1], 0.2))
	deep = between(c['knee'], 5, 119)
	# Elbows behind the bar, turning with the trunk. Straight under it, the shoulder would have to twist
	# past what a real one can (about 90 degrees).
	grip(b, 0.42, centre[:, 1], centre[:, 2], pole=(0.15, keys(deep, -0.95, -0.75, -0.58), keys(deep, -0.6, -0.9, -1.0)), thumb=OVERHAND)
	return b


def bench(s, close=False):
	b = Body(len(s))
	b.trunk(y=0.56, z=-0.36, lean=-86, spine=-10, head=-92, shrug=-4, protract=keys(s, -8, -14))
	stand(b, x=0.25, z=0.08, turn=8)
	x = 0.20 if close else 0.32  # about 1.5 shoulder widths
	# Lockout over the shoulders, down to the lower chest: the bar travels in a shallow arc.
	lock = hang_top(b, x, 0.03, 0.988)
	grip(b, x, y=keys(s, lock, 0.724 if close else 0.718), z=b.joint('left_shoulder')[:, 2] + keys(s, 0.03, 0.10, 0.17 if close else 0.18),
		pole=(0.30, -0.75, 0.75) if close else (0.5, -0.75, keys(s, 0.5, 0.42)), thumb=OVERHAND)
	return b


def bench_dumbbell(s):
	b = Body(len(s))
	b.trunk(y=0.56, z=-0.36, lean=-86, spine=-10, head=-92, shrug=-4, protract=keys(s, -6, -16))
	stand(b, x=0.25, z=0.08, turn=8)
	# Together over the chest, out and down beside it: a little deeper than a bar allows.
	lock = hang_top(b, 0.22, 0.03)
	grip(b, keys(s, 0.22, 0.38, 0.43), y=keys(s, lock, 0.695), z=b.joint('left_shoulder')[:, 2] + keys(s, 0.03, 0.09, 0.13),
		pole=(0.75, -0.75, keys(s, 0.5, 0.35)), thumb=OVERHAND)
	return b


def hang_top(b: Body, x, dz, reach=0.985) -> float:
	"""Height of a bar locked out above the shoulders."""
	sh = b.joint('left_shoulder')[0]
	r = reach * ARM_REACH
	return float(sh[1] + np.sqrt(r * r - (x - sh[0]) ** 2 - dz * dz))


def deadlift(s):
	"""s = 0 with the plates on the floor, 1 = standing."""
	def pose(dy):
		b = Body(len(s), breath=0)
		b.trunk(y=keys(s, 0.70 + dy, 0.80 + dy / 2, stand_y(0.15, 0.10, 0.045), at=(0, 0.42, 1)), z=keys(s, -0.185, -0.18, 0.045, at=(0, 0.42, 1)),
			lean=keys(s, 66, 57, 0, at=(0, 0.42, 1)), spine=keys(s, 6, 5, 0), head=keys(s, 32, 28, 0), shrug=-3)
		bar_z = keys(s, 0.085, 0.10, 0.165, at=(0, 0.45, 1))
		return b, bar_z, hang_y(b, 0.25, bar_z)
	# The plates set the bar height at the bottom: find the pelvis height that puts it there.
	lo, hi = -0.2, 0.2
	for _ in range(40):
		mid = (lo + hi) / 2
		lo, hi = (mid, hi) if pose(mid)[2].min() < props.PLATE_RADIUS / figure.UNIT else (lo, mid)
	b, z, y = pose(hi)
	stand(b, x=0.15, knee_out=keys(s, -4, 0))
	grip(b, 0.25, y, z, pole=(0.4, 0.0, -1.0), thumb=OVERHAND)
	return b


def rdl(s, dumbbells=False):
	b = Body(len(s))
	b.trunk(y=keys(s, stand_y(0.15, 0.10, 0.045), 0.93, 0.83), z=keys(s, 0.045, -0.06, -0.165), lean=keys(s, 0, 38, 74),
		spine=keys(s, 0, 2, 4), head=keys(s, 0, 24, 50), shrug=-3)
	stand(b, x=0.15)
	x, z = 0.25, keys(s, 0.162, 0.130, 0.078)
	if dumbbells:
		x, z = 0.205, z + 0.05  # the heads are thicker than a bar
	grip(b, x, hang_y(b, x, z), z, pole=(0.4, 0.0, -1.0), thumb=OVERHAND)
	return b


def shrug(s, dumbbells=False):
	"""Only the shoulder girdle moves; the arms hang from it."""
	b = Body(len(s))
	b.trunk(y=stand_y(0.15, 0.10, 0.045), z=0.045, lean=keys(s, 1, 0), spine=0, head=keys(s, 2, 0),
		shrug=keys(s, -5, 25), protract=keys(s, 2, -3))
	stand(b, x=0.15)
	x, z = (0.27, 0.035) if dumbbells else (0.25, 0.182)
	grip(b, x, hang_y(b, x, z), z, pole=(0.4, 0.0, -1.0), thumb=NEUTRAL if dumbbells else OVERHAND)
	return b


def row(s):
	b = Body(len(s))
	b.trunk(y=0.855, z=-0.145, lean=keys(s, 56, 54), spine=keys(s, 5, 1), head=34, shrug=0, protract=keys(s, 6, -16))
	stand(b, x=0.17)
	hang = float(hang_y(b, 0.26, 0.16)[np.argmin(s)])
	# Up the thighs and into the navel: the trunk's front surface is about 13 cm from the spine joints.
	grip(b, 0.26, y=keys(s, hang, 0.872), z=keys(s, 0.16, 0.155, 0.135), pole=(0.22, keys(s, 0.1, 0.35), -1.0), thumb=OVERHAND)
	return b


def overhead_press(s):
	b = Body(len(s))
	b.trunk(y=stand_y(0.16, 0.10, 0.05, 6, -5), z=0.05, lean=keys(s, -5, -5, 0), spine=keys(s, -3, -4, 0),
		head=keys(s, -6, -10, 0, 2, at=(0, 0.3, 0.7, 1)), shrug=keys(s, 0, 6, 22), protract=0)
	stand(b, x=0.16)
	top = hang_top_at(b, int(np.argmax(s)), 0.27, 0.01)
	# Straight up past the face, then back over the crown.
	grip(b, 0.27, y=keys(s, 1.405, top), z=keys(s, 0.165, 0.175, 0.09, 0.01, at=(0, 0.3, 0.7, 1)),
		pole=(keys(s, 0.35, 1.0), keys(s, -1.0, -0.4, -0.2), keys(s, 0.15, 0.3, -0.25)), thumb=OVERHAND)
	return b


def overhead_press_dumbbell(s):
	b = Body(len(s))
	b.trunk(y=stand_y(0.16, 0.10, 0.05, 6, -3), z=0.05, lean=keys(s, -3, 0), spine=keys(s, -2, 0), head=keys(s, 0, 2),
		shrug=keys(s, 0, 6, 22))
	stand(b, x=0.16)
	top = hang_top_at(b, int(np.argmax(s)), 0.22, 0.01)
	# From beside the shoulders, forearms upright, up and together.
	grip(b, keys(s, 0.38, 0.35, 0.22), y=keys(s, 1.47, top), z=keys(s, 0.05, 0.03, 0.01),
		pole=(keys(s, 0.8, 1.0), keys(s, -1.0, -0.4, -0.2), keys(s, -0.1, -0.2, -0.25)), thumb=OVERHAND)
	return b


def hang_top_at(b: Body, i: int, x, z, reach=0.99) -> float:
	sh = b.joint('left_shoulder')[i]
	r = reach * ARM_REACH
	return float(sh[1] + np.sqrt(r * r - (x - sh[0]) ** 2 - (z - sh[2]) ** 2))


def curl(s, x=0.235, start=7, hammer=False, lean=0):
	"""x: half the grip width. start: upper arms forward at the bottom (deg)."""
	b = Body(len(s))
	b.trunk(y=stand_y(0.15, 0.10, 0.045, 6), z=0.045, lean=keys(s, 1, -1) + lean, spine=0, head=keys(s, 2, 0), shrug=-2, protract=-4)
	stand(b, x=0.15)
	sh = b.joint('left_shoulder')
	fwd, flex = np.radians(keys(s, start, start + 1, 16)), np.radians(keys(s, 14, 137))
	# Elbows stay at the ribs; the hands swing around them on a fixed-width bar.
	reach_out = np.arcsin(0.035 / UPPER_ARM)
	elbow = sh + UPPER_ARM * vec(np.sin(reach_out), -np.cos(fwd) * np.cos(reach_out), np.sin(fwd) * np.cos(reach_out), len(s))
	rr = np.sqrt(FOREARM**2 - (x - elbow[:, 0]) ** 2)
	a = fwd + flex
	palm = elbow + rr[:, None] * vec(0, -np.cos(a), np.sin(a), len(s))
	pole = elbow - sh - 0.5 * (palm - sh)
	for side, sx in enumerate(SIGN):
		m = np.array([sx, 1.0, 1.0])
		p = palm.copy()
		p[:, 0] = x
		# Hammer grip: the thumb stays on top, square to the forearm as it swings up.
		thumb = vec(0.0, np.sin(a), np.cos(a), len(s)) if hammer else vec(*UNDERHAND, len(s))
		b.arm(side, p * m, pole * m, thumb * m)
	return b


def track(t: np.ndarray, period: float, *knots: tuple[float, float], swap: bool = False, soft: float = 0.06) -> np.ndarray:
	"""A control through (time, value) knots that repeats every period, without a seam. swap: its sign
	flips from one period to the next, like a shift of weight from leg to leg. soft: blur in seconds."""
	at, v = np.array(knots, float).T
	sign = -1 if swap else 1
	curve = PchipInterpolator(np.concatenate([at - period, at, at + period]), np.concatenate([sign * v, v, sign * v]))
	if not soft:
		return curve(t)
	d = np.linspace(-2.5, 2.5, 21)
	w = np.exp(-0.5 * d * d)
	return curve(t[:, None] + soft * d) @ (w / w.sum())


SEATED = -1.0
LAG = 2  # frames that hanging dumbbells trail the shoulders
LUNGE = 2.8  # seconds per side


def lunge(t, dumbbells=True):
	"""Right leg steps back; build() appends the mirrored rep. A function of time, not of s.

	With one clock for the whole body, everything would start and stop on the same frame. As in the
	clips, the weight moves over the standing leg first, then the foot leaves; most of the drop comes
	once it is nearly down, there is no pause at the bottom, and between reps the weight is already on
	its way to the other leg.
	"""
	b = Body(len(t))
	go = partial(track, t, LUNGE)
	top = stand_y(0.12, 0.10, 0.045) - 0.004
	b.trunk(
		x=go((0, 0), (0.38, 0.040), (0.95, 0.030), (1.40, 0.012), (1.90, 0.028), (2.35, 0.038), swap=True),
		y=go((0.12, top), (0.60, 0.90), (0.98, 0.715), (1.18, 0.605), (1.42, 0.533), (1.66, 0.60), (1.88, 0.71), (2.20, 0.885), (2.58, top), soft=0.08),
		z=go((0.02, 0.052), (0.55, -0.035), (1.00, -0.130), (1.42, -0.175), (1.85, -0.125), (2.25, -0.015), (2.65, 0.050)),
		lean=go((0.02, 0), (0.60, 5), (1.30, 10), (1.75, 9), (2.30, 3), (2.75, 0)),
		side=go((0.05, 0), (0.50, 2.5), (1.40, -1.0), (2.05, 2.0), (2.60, 0.5), swap=True),
		head=go((0.10, 0), (1.40, 4), (2.70, 0)), shrug=-3)
	b.plant(0, 0.12, 0.10, knee_out=-12)
	step = ease(np.clip((t - 0.26) / 0.80, 0, 1)) - ease(np.clip((t - 1.80) / 0.76, 0, 1))
	b.plant(1, 0.12, z=0.10 - 0.74 * step, y=0.05 * (4 * step * (1 - step)) ** 2,
		heel=go((0.10, 0), (0.50, 22), (1.02, 40), (1.40, 62), (1.80, 44), (2.25, 20), (2.60, 0), soft=0.04), knee_out=-12 - 2 * step, turn=-8 * step)
	# The dumbbells hang, so they trail the shoulders a little. A shoulder's path repeats on the other side in the next rep.
	if not dumbbells:
		hands_on_waist(b)
		return b
	lag = LAG
	for side, sx in enumerate(SIGN):
		here, other = (b.joint(f'{n}_shoulder') * m for n, m in ((rig.SIDES[side], 1), (rig.SIDES[1 - side], (-1, 1, 1))))
		late = np.concatenate([other[-lag:], here[:-lag]])
		x, z = late[:, 0] + sx * 0.072, late[:, 2] + 0.03
		drop = np.sqrt((0.99 * ARM_REACH) ** 2 - (x - here[:, 0]) ** 2 - (z - here[:, 2]) ** 2)
		b.arm(side, np.stack([x, here[:, 1] - drop, z], 1), vec(sx * 0.3, 0.0, -1.0, b.T), vec(*NEUTRAL, b.T))
	return b


def hang(b: Body, out=0.072, forward=0.03) -> None:
	"""Dumbbells at straight arms. They trail the shoulders a little."""
	for side, sx in enumerate(SIGN):
		here = b.joint(f'{rig.SIDES[side]}_shoulder')
		late = np.roll(here, LAG, axis=0)
		x, z = late[:, 0] + sx * out, late[:, 2] + forward
		drop = np.sqrt((0.99 * ARM_REACH) ** 2 - (x - here[:, 0]) ** 2 - (z - here[:, 2]) ** 2)
		b.arm(side, np.stack([x, here[:, 1] - drop, z], 1), vec(sx * 0.3, 0.0, -1.0, b.T), vec(*NEUTRAL, b.T))


def split_squat(t):
	"""Left foot in front, the right instep on a bench behind."""
	b = Body(len(t), breath=0)
	_one_leg_down(b, _filmed('bulgarian-split-squat-dumbbell', t), (0.09, 0.14, 0), lean=3, spine=1, head=3, tuck=0.12, fold=0.82, x=0.035, wander=0.15, shrug=-3)
	b.plant(0, 0.09, 0.14, knee_out=-6)
	sole_up = b._rot('x', 152)
	b.leg(1, vec(-0.10, 0.485, -0.55, b.T), vec(-0.10, -1.0, 0.7, b.T), sole_up)
	hang(b, out=0.10)  # clear of the front knee  # clear of the front knee
	return b


def hands_at_head(b: Body) -> None:
	"""Fingertips behind the ears, elbows wide: the hands don't pull."""
	head, turn = b.joint('head'), b.world[:, rig.J['head']]
	chest = b.world[:, rig.J['spine3']]
	for side, sx in enumerate(SIGN):
		at = lambda q, v: quat.rotate(q, np.broadcast_to(np.array(v, float), (b.T, 3)))
		b.arm(side, head + at(turn, (sx * 0.085, 0.085, -0.045)), at(chest, (sx * 1.0, 0.25, 0.25)), at(turn, (sx * 0.25, -1.0, 0.0)))


def decline_crunch(s):
	"""On a 22 degree decline, ankles under the roller. Only the upper back leaves the pad."""
	b = Body(len(s))
	b.trunk(y=0.66, z=0.0, lean=keys(s, -110, -107), spine=keys(s, -11, 44), head=keys(s, -106, -30), shrug=keys(s, 2, 4), protract=keys(s, 0, 8))
	for side in (0, 1):
		b.dangle(side, thigh=118, knee=62, spread=4, point=8)
	hands_at_head(b)
	return b


def incline_row(s):
	"""Chest on a bench at 38 degrees, dumbbells from hanging to the sides of the waist."""
	b = Body(len(s))
	b.trunk(y=0.755, z=-0.10, lean=50, spine=keys(s, 8, 2), head=keys(s, 46, 42), shrug=keys(s, -2, -5), protract=keys(s, 10, -14))
	for side in (0, 1):
		b.plant(side, 0.20, -0.60, heel=34)
	for side, sx in enumerate(SIGN):
		sh = b.joint(f'{rig.SIDES[side]}_shoulder')
		upper = unit(vec(sx * keys(s, 0.10, 0.55, 0.50), keys(s, -1.0, -0.45, 0.22), keys(s, -0.03, -0.62, -0.80), b.T))
		fore = unit(vec(sx * keys(s, 0.03, -0.12, -0.10), -1.0, keys(s, 0.10, 0.32, 0.14), b.T))
		elbow = sh + UPPER_ARM * upper
		palm = elbow + 0.995 * FOREARM * fore
		b.arm(side, palm, elbow - sh - 0.5 * (palm - sh), vec(sx * -0.25, 0.1, 1.0, b.T))
	return b


def incline_bench(s):
	"""On a 33 degree incline, the bar down to the upper chest."""
	b = Body(len(s))
	b.trunk(y=0.56, z=-0.36, lean=-55, spine=-5, head=-50, shrug=-4, protract=keys(s, -8, -14))
	stand(b, x=0.25, z=0.10, turn=8)
	x = 0.32
	sh = b.joint('left_shoulder')
	grip(b, x, y=keys(s, hang_top(b, x, 0.03, 0.988), float(sh[0, 1]) + 0.117), z=sh[:, 2] + keys(s, 0.03, 0.09, 0.145), pole=(0.6, -0.75, keys(s, 0.3, 0.1)), thumb=OVERHAND)
	return b


def fold_arms(b: Body, upper, fore, x_elbow, x_palm, thumb, pole=None) -> None:
	"""Both arms from angles in the side plane, as pitches from straight up towards +z (degrees).

	pole: where the elbows point, seen from the left side. Measured from the hand, as without it, a nearly straight arm rolls about itself."""
	up, fo = np.radians(upper), np.radians(fore)
	for side, sx in enumerate(SIGN):
		sh = b.joint(f'{rig.SIDES[side]}_shoulder')
		out = np.clip((x_elbow - np.abs(sh[:, 0])) / UPPER_ARM, -0.9, 0.9)
		elbow = sh + UPPER_ARM * vec(sx * out, np.sqrt(1 - out**2) * np.cos(up), np.sqrt(1 - out**2) * np.sin(up), b.T)
		inn = (x_palm - x_elbow) / FOREARM
		palm = elbow + 0.998 * FOREARM * vec(sx * inn, np.sqrt(1 - inn**2) * np.cos(fo), np.sqrt(1 - inn**2) * np.sin(fo), b.T)
		b.arm(side, palm, elbow - sh - 0.5 * (palm - sh) if pole is None else vec(sx * pole[0], pole[1], pole[2], b.T), thumb(sx, fo))


def skullcrusher(s):
	"""Upper arms stay upright; the dumbbells come down beside the forehead, not behind the head."""
	b = Body(len(s))
	b.trunk(y=0.56, z=-0.36, lean=-86, spine=-10, head=-92, shrug=-4, protract=-10)
	stand(b, x=0.25, z=0.08, turn=8)
	fold_arms(b, keys(s, 9, 6), keys(s, -4, -108), 0.205, 0.190, lambda sx, a: vec(0.0, np.sin(a), -np.cos(a), b.T), pole=(0.12, 0.45, 1.0))
	return b


STEP = 0.14 / figure.UNIT  # height of the step


def calf_raise(s):
	"""The balls of the feet on the edge of a step: heels from below it to as high as they go."""
	b = Body(len(s))
	heel = keys(s, -13, 36)
	up = figure.RIG_REST[rig.J['left_ankle']] - figure.RIG_REST[rig.J['left_foot']]
	turned = quat.rotate(quat.axis_rotation('x', heel), np.broadcast_to(up, (b.T, 3)))
	ball = 0.10
	b.trunk(y=stand_y(0.11, ball, 0.045, 4) + STEP + turned[:, 1] - up[1], z=keys(s, 0.035, 0.085), lean=keys(s, 2, 0), head=keys(s, 2, 0), shrug=-3)
	for side in (0, 1):
		b.plant(side, 0.11, ball, y=STEP, heel=heel)
	# One dumbbell hangs in front of the body; the other hand keeps the balance on an upright and stays there.
	sh = b.joint('left_shoulder')
	x, z = 0.055, b.joint('pelvis')[:, 2] + 0.205
	drop = np.sqrt((0.985 * ARM_REACH) ** 2 - (x - sh[:, 0]) ** 2 - (z - sh[:, 2]) ** 2)
	b.arm(0, vec(x, sh[:, 1] - drop, z, b.T), vec(0.8, 0.0, -0.6, b.T), vec(*OVERHAND, b.T))
	b.arm(1, vec(-0.27, 1.27, 0.47, b.T), vec(-0.35, -1.0, -0.2, b.T), vec(0.0, 1.0, 0.15, b.T))
	return b


def relaxed(b: Body, out=0.075, forward=0.02) -> None:
	"""Empty hands beside the thighs, elbows soft."""
	for side, sx in enumerate(SIGN):
		sh = b.joint(f'{rig.SIDES[side]}_shoulder')
		b.arm(side, sh + vec(sx * out, -0.965 * ARM_REACH, forward, b.T), vec(sx * 0.3, 0.0, -1.0, b.T), vec(0.0, 0.0, 1.0, b.T))


def leg_raise(s):
	"""On the floor: straight legs from just above it to vertical, the trunk still, palms flat beside the hips."""
	b = Body(len(s))
	b.trunk(y=keys(s, 0.128, 0.132), z=0.0, lean=keys(s, -88, -93), spine=keys(s, -2, 3), head=-91, shrug=-3)
	for side in (0, 1):
		b.dangle(side, thigh=keys(s, 98, 176), knee=keys(s, 5, 10), spread=2, point=28)
	for side, sx in enumerate(SIGN):
		sh = b.joint(f'{rig.SIDES[side]}_shoulder').mean(axis=0)
		b.arm(side, vec(sx * 0.315, 0.022, sh[2] + 0.565, b.T), vec(sx * 1.0, -0.2, 0.0, b.T), vec(-sx * 1.0, 0.0, 0.1, b.T), hand=vec(sx * 0.08, 0.0, 1.0, b.T))
	return b


def raise_arms(s, front=False):
	"""Nearly straight arms up to shoulder height, to the sides or to the front."""
	b = Body(len(s))
	b.trunk(y=stand_y(0.15, 0.10, 0.045, 7), z=keys(s, 0.045, 0.035), lean=keys(s, 1, -2), spine=0, head=keys(s, 1, 0), shrug=keys(s, -3, 4), protract=keys(s, 0, 8 if front else 0))
	stand(b, x=0.15)
	a = np.radians(keys(s, 23, 88) if front else keys(s, 9, 87))
	r = keys(s, 0.985, 0.975) * ARM_REACH
	for side, sx in enumerate(SIGN):
		sh = b.joint(f'{rig.SIDES[side]}_shoulder')
		if front:
			palm = sh + vec(sx * keys(s, 0.0, -0.03), -np.cos(a) * r, np.sin(a) * r, b.T)
			b.arm(side, palm, vec(sx * 1.0, -0.35, -0.2, b.T), vec(-sx * 1.0, 0.0, 0.0, b.T))
		else:  # a little in front of the body, where the shoulder is comfortable
			palm = sh + vec(sx * np.sin(a) * r * np.cos(0.22), -np.cos(a) * r, np.sin(a) * r * np.sin(0.22) + 0.01, b.T)
			b.arm(side, palm, vec(sx * 0.2, -0.3, -1.0, b.T), vec(0.0, 0.12, 1.0, b.T))
	return b


UPRIGHT_ROW, RUSSIAN_TWIST = 5.7, 5.7  # seconds for two reps, as lib/reps.py makes them


def upright_row(t):
	"""The bar close to the body up to the upper chest, elbows leading: two reps as filmed. The shoulder blades and the elbows go first and the
	trunk gives a little against the weight. Ours: the grip, and that the bar clears the thighs."""
	c = {k: reps.at(v, t) for k, v in reps.curves('upright-row-barbell').items()}
	b = Body(len(t), breath=0)
	b.trunk(y=stand_y(0.15, 0.10, 0.045, 7), z=0.045, lean=1.5 + 0.9 * (c['trunk'] - c['trunk'].max()), spine=1.5 * c['bar'], head=2 - 0.5 * (c['trunk'] - c['trunk'].max()), shrug=-4 + 12 * c['blades'], protract=4 - 4 * c['blades'])
	stand(b, x=0.15)
	x, sh = 0.235, b.joint('left_shoulder')
	z = sh[:, 2] + 0.152 + 0.55 * (c['ahead'] - c['ahead'].min())
	low = float(hang_y(b, x, z, 0.99)[np.argmin(c['bar'])])
	lift = np.clip(c['elbows'], 0, 1.05)
	grip(b, x, low + (1.385 - low) * c['bar'], z, pole=(1.0, -0.1 + 0.80 * lift, -0.5 + 0.45 * lift), thumb=OVERHAND)
	return b


def goblet_squat(t):
	"""A dumbbell held upright against the chest keeps the trunk more upright than a bar does."""
	b = Body(len(t), breath=0)
	_squat_down(b, _filmed('goblet-squat-dumbbell', t), x=0.20, turn=12, lean=2, spine=1, head=3, opens=8, tuck=0.14, shrug=1, protract=12, load=-0.35)
	turn = b.world[:, rig.J['spine3']]
	hold = b.joint('spine3') + quat.rotate(turn, np.broadcast_to([0.0, 0.125, 0.265], (b.T, 3)))
	for side, sx in enumerate(SIGN):
		b.arm(side, hold + [sx * 0.045, 0, 0], vec(sx * 0.45, -1.0, 0.25, b.T), vec(0.0, 0.25, -1.0, b.T))
	return b


def hip_thrust(s):
	"""The shoulder blades stay on the edge of a bench, the hips swing up until trunk and thighs are level."""
	def trunk(y, z):
		b = Body(len(s))
		b.trunk(y=y, z=z, lean=keys(s, -44, -88), spine=keys(s, 4, -6), head=keys(s, -38, -62), shrug=-3)
		return b
	pivot = np.array([0.505, -0.40])  # height and depth of the upper back
	at = trunk(0.0, 0.0).joint('spine3')
	b = trunk(pivot[0] - at[:, 1], pivot[1] - at[:, 2])
	for side in (0, 1):
		b.plant(side, 0.17, 0.46, turn=6, knee_out=4)
	pelvis = b.joint('pelvis')
	fold = quat.rotate(b.world[:, 0], np.broadcast_to([0.0, -0.035, 0.150], (b.T, 3)))  # the crease of the hip
	bar = pelvis + fold
	grip(b, 0.33, bar[:, 1], bar[:, 2], pole=(0.9, -0.2, -0.5), thumb=OVERHAND)
	return b


def dip(s):
	b = Body(len(s))
	bar_y, x = 1.15, 0.27
	b.trunk(y=keys(s, 1.332, 1.04), z=keys(s, -0.075, -0.185), lean=keys(s, 10, 30), spine=keys(s, 3, 6),
		head=keys(s, 8, 24), shrug=keys(s, -6, 4), protract=keys(s, 0, 4))
	for side in (0, 1):
		b.dangle(side, thigh=keys(s, 8, 14), knee=keys(s, 88, 96), point=30)
	grip(b, x, bar_y, 0.0, pole=(0.28, 0.15, -1.0), thumb=NEUTRAL)
	return b


def tricep_dip(s):
	"""Upright, elbows straight back: the arms do the work, not the chest."""
	b = Body(len(s))
	b.trunk(y=keys(s, 1.327, 1.005), z=keys(s, -0.035, -0.065), lean=keys(s, 4, 11), spine=keys(s, 2, 3),
		head=keys(s, 4, 8), shrug=keys(s, -6, 4), protract=0)
	for side in (0, 1):
		b.dangle(side, thigh=keys(s, 6, 10), knee=keys(s, 88, 94), point=30)
	grip(b, 0.27, 1.15, 0.0, pole=(0.10, 0.15, -1.0), thumb=NEUTRAL)
	return b


def pull_up(s):
	b = Body(len(s))
	bar_y, x = 2.45, 0.31
	b.trunk(y=keys(s, 1.398, 1.755, 1.95, at=(0, 0.7, 1)), z=keys(s, -0.01, -0.07, -0.085), lean=keys(s, 0, -10, -12), spine=keys(s, 0, -4, -6),
		head=keys(s, -8, -16, -10), shrug=keys(s, 24, 8, -6), protract=keys(s, 0, -10))
	for side in (0, 1):
		b.dangle(side, thigh=keys(s, 3, 8), knee=keys(s, 14, 24), point=25)
	grip(b, x, bar_y, 0.0, pole=(keys(s, 1.0, 0.6), keys(s, -0.2, -1.0), keys(s, -0.2, 0.05)), thumb=OVERHAND)
	return b


def chin_up(s):
	b = Body(len(s))
	b.trunk(y=keys(s, 1.385, 1.75, 1.95, at=(0, 0.7, 1)), z=keys(s, -0.02, -0.09, -0.115), lean=keys(s, 0, -8, -9), spine=keys(s, 0, -3, -4),
		head=keys(s, -8, -14, -8), shrug=keys(s, 24, 8, -6), protract=keys(s, 2, -4))
	for side in (0, 1):
		b.dangle(side, thigh=keys(s, 3, 8), knee=keys(s, 14, 24), point=25)
	# Underhand at shoulder width: the elbows come down in front of the body, not out to the sides.
	grip(b, 0.20, 2.45, 0.0, pole=(keys(s, 0.95, 0.5, 0.25), keys(s, -0.1, -1.0), keys(s, 0.25, 0.8, 0.45)), thumb=UNDERHAND)
	return b


def pulldown(s):
	b = Body(len(s))
	b.trunk(y=0.56, z=-0.28, lean=keys(s, -3, -17), spine=keys(s, 0, -5), head=keys(s, -10, -8), shrug=keys(s, 22, -6), protract=keys(s, 2, -12))
	stand(b, x=0.19, z=0.16)
	i = int(np.argmin(s))
	z0 = -0.16
	top = hang_top_at(b, i, 0.36, z0)
	grip(b, 0.36, y=keys(s, top, 1.045), z=keys(s, z0, -0.18, -0.25), pole=(keys(s, 0.95, 0.5), keys(s, -0.3, -1.0), keys(s, -0.15, -0.15)), thumb=OVERHAND)
	return b


def crossover(s):
	b = Body(len(s))
	b.trunk(y=0.962, z=0.055, lean=keys(s, 11, 14), spine=keys(s, 0, 4), head=keys(s, 8, 14), shrug=keys(s, 2, -4), protract=keys(s, -16, 14))
	b.plant(0, 0.12, 0.17)
	b.plant(1, 0.12, 0.05)
	# A hug: the palms ride an arc at a fixed distance from the shoulder, so the elbow bend never changes.
	d = np.sqrt(UPPER_ARM**2 + FOREARM**2 + 2 * UPPER_ARM * FOREARM * np.cos(np.radians(26)))
	sh = b.joint('left_shoulder')
	i, k = int(np.argmin(s)), int(np.argmax(s))
	start = unit(np.array([0.93, 0.02, -0.12]))
	out = np.array([0.035, 0.0, 0.0]) - sh[k]
	fwd = 0.36
	end = np.array([out[0], -np.sqrt(d * d - out[0] ** 2 - fwd**2), fwd]) / d
	via = unit(0.5 * (start + end) + np.array([0.12, 0.0, 0.22]))
	dirs = unit(np.stack([keys(s, start[c], via[c], end[c]) for c in range(3)], axis=-1))
	palm = sh + d * dirs
	for side, sx in enumerate(SIGN):
		m = np.array([sx, 1.0, 1.0])
		b.arm(side, palm * m, vec(keys(s, 0.1, 1.0), keys(s, -0.35, 0.25), keys(s, -1.0, -0.5), len(s)) * m,
			vec(keys(s, 0.0, 0.0), keys(s, 0.3, 0.8), 1.0, len(s)) * m)
	return b


def plank(s):
	"""A hold: s is the breath."""
	b = Body(len(s), breath=0)
	lean = 82.5
	up, along = np.cos(np.radians(lean)), np.sin(np.radians(lean))
	z0 = -0.02
	b.trunk(y=0.274 + 0.003 * s, z=z0, lean=lean, spine=-2 + 1.2 * s, head=80, protract=8, shrug=-4)
	for side, sx in enumerate(SIGN):
		hip = b.joint(f'{rig.SIDES[side]}_hip')
		heel = 72.0
		q = quat.axis_rotation('x', np.full(len(s), heel))
		ankle = vec(sx * 0.085, 0.160, float(hip[:, 2].mean()) - 0.783, len(s))
		b.leg(side, ankle, vec(sx * 0.15, -1.0, 0.0, len(s)), q, np.tile(quat.IDENTITY, (len(s), 1)))
		sh = b.joint(f'{rig.SIDES[side]}_shoulder').mean(axis=0)
		palm = vec(sx * 0.13, 0.058, sh[2] + FOREARM - 0.01, len(s))
		b.arm(side, palm, vec(sx * 0.12, -1.0, -0.9, len(s)), vec(0.0, 1.0, 0.0, len(s)))
	return b


def push_up(s, width=0.265, top=71.1, elbows=(0.8, 0.35, -0.9), turned=0.05, ahead=0.07, roll=0.0):
	"""One straight line from head to heels, turning about the balls of the feet, over flat hands.

	top: the body's angle with straight arms: the wider the hands, the lower the shoulders. elbows: where they point.
	turned: fingers outward (or inward, if negative). roll: the hands turned down onto their outer edge.
	"""
	b = Body(len(s))
	lean = keys(s, top, (top + 2 * 89.0) / 3 - 4.7, 89.0)
	body = dict(lean=lean, spine=keys(s, -1, 1), head=keys(s, 70, 80), protract=keys(s, 7, -6), shrug=-4)
	# The ankles are the pivot: they stay put above the planted toes, and the hips are one leg away from them.
	heel_y, heel_z, leg = 0.160, -0.80, 0.795
	b.trunk(y=0.0, z=0.0, **body)
	hip = (b.joint('left_hip') + b.joint('right_hip')) / 2
	r = np.radians(lean)
	b.trunk(y=heel_y + leg * np.cos(r) - hip[:, 1], z=heel_z + leg * np.sin(r) - hip[:, 2], **body)
	q = quat.axis_rotation('x', np.full(b.T, 74.0))
	for side, sx in enumerate(SIGN):
		b.leg(side, vec(sx * 0.085, heel_y, heel_z, b.T), vec(sx * 0.15, -1.0, 0.0, b.T), q, np.tile(quat.IDENTITY, (b.T, 1)))
		over = b.joint(f'{rig.SIDES[side]}_shoulder')[np.argmin(s)]
		b.arm(side, vec(sx * width, 0.020, over[2] + ahead, b.T), vec(sx * elbows[0], elbows[1], elbows[2], b.T), vec(-sx * 1.0, roll, 0.0, b.T), hand=vec(sx * turned, 0.0, 1.0, b.T))
	return b


def front_squat(t, up=(-13, 0.6), out=4.0, flex=137.0, roll=(50, 0.35), off=0.044):
	"""The bar on the front of the shoulders, close to the throat, in the clean grip of the filmed man: elbows straight ahead, the forearms steep
	beside the shoulders, the wrists ahead of the bar and above it, the hands sloping down to it with the fingers under it.

	The arm is set by its own angles, as the chest sees it, and the hand reaches for the bar from there. The other way round, the elbows end up
	above the bar or across the chest. up, out: the upper arm above level and away from the midline (deg); flex: the bend of the elbow; roll: how
	far the forearm falls outwards. Two numbers: with the chest upright, and more per degree it leans, so that the elbows stay up. off: the bar's middle from the line of the hand (metres)."""
	b = Body(len(t), breath=0)
	c = _filmed('front-squat-barbell', t)
	tall = 1 - between(c['knee'], 4, 125)  # over the whole way up: in the last few degrees the bar would stutter
	c['hips'] = c['hips'] - 3.0 * tall  # he stands with the hips pushed forward, which would lean this trunk back
	# As in squat(): hips and knees as filmed, the trunk balances the bar over the foot.
	lean = np.full(b.T, 2.0)
	for _ in range(5):
		_squat_down(b, c, x=0.19, turn=10, lean=lean, spine=0, head=-10, opens=8, tuck=0.08, shrug=6, protract=13, load=-0.25, sway=0)
		bar, _ = props.anchor_point(b.pos * figure.UNIT, 'front_rack')
		bar = bar / figure.UNIT
		lean = lean + np.degrees((0.07 + 0.015 * tall - bar[:, 2]) / np.maximum(bar[:, 1] - b.joint('pelvis')[:, 1], 0.2))
	chest = b.world[:, rig.J['spine3']]
	ahead = lambda *v: quat.rotate(chest, np.stack([np.broadcast_to(np.asarray(x, float), (b.T,)) for x in v], axis=-1))
	leans = np.degrees(np.arcsin(-ahead(0.0, 0.0, 1.0)[:, 1]))
	blend = lambda v: np.radians(v[0] + v[1] * leans)
	e, o, r, bent = blend(up), np.radians(out), blend(roll), np.radians(flex)
	lateral = ahead(1.0, 0.0, 0.0)
	for side, sx in enumerate(SIGN):
		upper = unit(ahead(sx * np.sin(o) * np.cos(e), np.sin(e), np.cos(o) * np.cos(e)))
		outwards = unit(ahead(sx * np.cos(o), 0.0, -np.sin(o)))
		over = unit(ahead(-sx * np.sin(o) * np.sin(e), np.cos(e), -np.cos(o) * np.sin(e)))
		towards = np.cos(r)[:, None] * over + np.sin(r)[:, None] * outwards
		wrist = b.joint(f'{rig.SIDES[side]}_shoulder') + UPPER_ARM * upper + rig.LOWER_ARM * (np.cos(bent) * upper + np.sin(bent) * towards)
		to = bar - wrist
		to = to - np.sum(to * lateral, -1, keepdims=True) * lateral + sx * 0.012 * lateral  # straight back to the bar, a touch outwards
		palm = unit(sx * np.cross(to, -sx * lateral))
		tilt = np.arcsin(np.clip(off / figure.UNIT / np.linalg.norm(to, axis=-1, keepdims=True), 0, 0.9))
		hand = unit(np.cos(tilt) * unit(to) - np.sin(tilt) * palm)
		across = unit(-sx * lateral + np.sum(sx * lateral * hand, -1, keepdims=True) * hand)
		b.arm(side, wrist + rig.GRIP_ALONG * hand + rig.GRIP_OUT * sx * np.cross(hand, across), upper, -sx * lateral, hand=hand)
	return b


BENCH_TOP = 0.45 / figure.UNIT


def dumbbell_row(s):
	"""Right knee and hand on a bench, the trunk flat and still; the left arm rows to the hip."""
	b = Body(len(s))
	b.trunk(y=0.845, z=-0.02, x=0.0, lean=72, spine=keys(s, 5, 3), head=68, shrug=keys(s, -1, -4), protract=keys(s, 8, -6))
	b.plant(0, 0.22, 0.00, turn=4)
	hip = b.joint('right_hip').mean(axis=0)
	# Knee, shin and ankle rest on the pad; the foot hangs over its end.
	knee = np.array([-0.17, BENCH_TOP + 0.046, 0.0])
	knee[2] = hip[2] + np.sqrt(rig.THIGH**2 - (knee[0] - hip[0]) ** 2 - (knee[1] - hip[1]) ** 2)
	b.leg(1, vec(knee[0], BENCH_TOP + 0.034, knee[2] - 0.999 * rig.SHIN, b.T), vec(*(knee - hip), b.T), b._rot('x', 128))
	sh = b.joint('right_shoulder').mean(axis=0)
	b.arm(1, vec(-0.19, BENCH_TOP + 0.020, sh[2] + 0.10, b.T), vec(-0.6, 0.1, -1.0, b.T), vec(1.0, 0.0, 0.0, b.T), hand=vec(-0.05, 0.0, 1.0, b.T))
	sh = b.joint('left_shoulder')
	upper = unit(vec(keys(s, 0.08, 0.31, 0.30), keys(s, -1.0, -0.35, 0.22), keys(s, -0.06, -0.80, -1.0), b.T))
	fore = unit(vec(keys(s, 0.05, -0.04, -0.02), -1.0, keys(s, 0.16, 0.24, 0.10), b.T))
	elbow = sh + UPPER_ARM * upper
	palm = elbow + 0.995 * FOREARM * fore
	b.arm(0, palm, elbow - sh - 0.5 * (palm - sh), vec(-0.15, 0.05, 1.0, b.T))
	return b


def reverse_fly(s):
	"""Bent over with a flat back, the arms from hanging out to the sides, elbows soft."""
	b = Body(len(s))
	b.trunk(y=0.866, z=-0.15, lean=keys(s, 70, 68), spine=keys(s, 5, 2), head=58, shrug=keys(s, -1, -3), protract=keys(s, 10, -14))
	stand(b, x=0.15)
	a = np.radians(keys(s, 4, 86))
	for side, sx in enumerate(SIGN):
		sh = b.joint(f'{rig.SIDES[side]}_shoulder')
		palm = sh + 0.955 * ARM_REACH * unit(vec(sx * np.sin(a), -np.cos(a), keys(s, 0.02, 0.16), b.T))
		b.arm(side, palm, vec(sx * np.cos(a), keys(s, 0.1, 1.0), -0.35, b.T), vec(0.0, keys(s, 0.0, -0.15), 1.0, b.T))
	return b


def hanging_leg_raise(s):
	"""Hanging still, the straight legs up to a little above level, the pelvis curling under at the end."""
	bar_y, x = 2.45, 0.27
	b = Body(len(s))
	body = dict(lean=keys(s, 1, -4, -20), spine=keys(s, 0, 6, 22), head=keys(s, -4, 2, 8), shrug=22)
	b.trunk(y=0.0, z=0.0, **body)
	sh = (b.joint('left_shoulder') + b.joint('right_shoulder')) / 2
	z = keys(s, -0.01, -0.07)  # the raised legs pull the trunk back
	out = x - b.joint('left_shoulder')[:, 0]
	y = bar_y - np.sqrt((0.99 * ARM_REACH) ** 2 - out**2 - z**2)
	b.trunk(y=y - sh[:, 1], z=z - sh[:, 2], **body)
	for side in (0, 1):
		b.dangle(side, thigh=keys(s, 4, 99), knee=keys(s, 5, 9), spread=1.5, point=24)
	grip(b, x, bar_y, 0.0, pole=(1.0, -0.2, -0.2), thumb=OVERHAND)
	return b


def russian_twist(t):
	"""Sitting, leaning back with the feet off the floor, from side to side: two rounds as filmed. The chest slows down before each end and the trunk comes
	up a little there, the clasped hands go on a moment longer and pass in front of the chest in a low arc."""
	c = {k: reps.at(v, t) for k, v in reps.curves('russian-twist').items()}
	b = Body(len(t), breath=0)
	since = lambda k: c[k] - c[k].mean()
	turn = 0.98 * since('twist')
	b.trunk(y=0.154, z=0.0, lean=-39 + 0.8 * since('trunk'), spine=14, head=-10, shrug=-2, protract=12, twist=turn, face=-0.15 * turn)
	for side, sx in enumerate(SIGN):
		b.dangle(side, thigh=127 - 0.35 * since('thigh') + 0.04 * sx * turn, knee=54, spread=1.5, point=12)
	chest = b.world[:, rig.J['spine3']]
	at = lambda *v: quat.rotate(chest, np.stack(np.broadcast_arrays(*v, np.zeros(b.T))[:3], axis=-1))
	hold = b.joint('spine3') + at(0.9 * since('hands_x'), -0.12 + 0.35 * since('hands_y'), 0.35 + 0.4 * since('hands_z'))
	for side, sx in enumerate(SIGN):
		b.arm(side, hold + at(sx * 0.035, 0.0, 0.0), at(sx * 0.9, -0.8, -0.2), at(0.0, 1.0, 0.25))
	return b


def pushdown(s):
	"""Facing a high pulley: the elbows stay at the ribs, the rope ends come apart beside the thighs."""
	b = Body(len(s))
	b.trunk(y=stand_y(0.15, 0.10, 0.03, 8, 9), z=0.03, lean=9, spine=2, head=keys(s, 6, 10), shrug=-5, protract=keys(s, 2, -2))
	stand(b, x=0.15)
	# Neutral grip: the thumb is up while the forearm is level, and in front at the bottom.
	fold_arms(b, keys(s, 170, 178), keys(s, 62, 170), 0.225, keys(s, 0.06, 0.10, 0.185), thumb=lambda sx, fo: vec(0.0, np.sin(fo), -np.cos(fo), b.T))
	return b


def face_pull(s):
	"""A rope from straight arms to beside the ears, elbows high and wide, the hands turning back at the end."""
	b = Body(len(s))
	b.trunk(y=stand_y(0.15, 0.10, 0.04, 8, -2), z=keys(s, 0.045, 0.03), lean=keys(s, 0, -4), spine=keys(s, 0, -2), head=0, shrug=keys(s, 0, 2), protract=keys(s, 12, -16))
	stand(b, x=0.15)
	for side, sx in enumerate(SIGN):
		sh = b.joint(f'{rig.SIDES[side]}_shoulder')
		start = sh[np.argmin(s)]
		palm = vec(sx * keys(s, 0.055, 0.12, 0.235), start[1] + keys(s, 0.03, 0.10, 0.155), start[2] + keys(s, 0.955 * ARM_REACH, 0.34, 0.085), b.T)
		b.arm(side, palm, vec(sx * 1.0, keys(s, -0.15, 0.0, -0.10), keys(s, -0.2, -0.35), b.T), vec(sx * keys(s, 0.0, 0.25), keys(s, 1.0, 0.9, 0.45), keys(s, -0.1, -0.5, -1.0), b.T))
	return b


def seated_row(s):
	"""The trunk nearly still, the handle from straight arms to the belly, the shoulder blades together."""
	b = Body(len(s))
	b.trunk(y=0.62, z=-0.10, lean=keys(s, 13, -4), spine=keys(s, 6, -2), head=keys(s, 8, 0), shrug=keys(s, 0, -5), protract=keys(s, 12, -16))
	for side in (0, 1):
		b.dangle(side, thigh=104, knee=44, spread=5, point=10)
		# The trunk rocks the hips a little; the soles stay exactly where they are on their plates.
		ankle = b.joint(f'{rig.SIDES[side]}_ankle')[np.argmin(s)]
		b.leg(side, np.tile(ankle, (b.T, 1)), vec(0.0, 1.0, 0.3, b.T), b._rot('x', 44 - 104 + 10))
	sh = b.joint('left_shoulder')
	i = int(np.argmin(s))
	x, y = 0.045, 0.90
	far = float(sh[i, 2] + np.sqrt((0.985 * ARM_REACH) ** 2 - (sh[i, 1] - y) ** 2 - (sh[i, 0] - x) ** 2))
	grip(b, x, keys(s, y, 0.86), keys(s, far, 0.125), pole=(keys(s, 0.6, 0.35), keys(s, -0.8, -0.3), keys(s, -0.2, -1.0)), thumb=(0.0, 1.0, 0.12))
	return b


def hold_on(b: Body, x, y, z) -> None:
	"""Both hands on the grips beside a seat or bench."""
	for side, sx in enumerate(SIGN):
		b.arm(side, vec(sx * x, y, z, b.T), vec(sx * 0.7, 0.1, -1.0, b.T), vec(0.0, 0.0, 1.0, b.T),
			hand=vec(-sx * 0.25, -1.0, 0.0, b.T))  # the wrist bends, or a slanting forearm would turn the fist off the grip


def leg_extension(s):
	"""Sitting against the backrest, the shins swing up from below the knees to straight."""
	b = Body(len(s))
	b.trunk(y=0.66, z=-0.10, lean=-16, spine=keys(s, 3, 2), head=-4, shrug=-4)
	for side in (0, 1):
		b.dangle(side, thigh=91, knee=keys(s, 98, 5), spread=4, point=keys(s, 8, -6))
	hold_on(b, 0.265, 0.545, -0.10)
	return b


def leg_curl(s):
	"""Lying face down, the heels swing up towards the glutes; the hips stay on the pad."""
	b = Body(len(s))
	b.trunk(y=0.66, z=0.0, lean=88, spine=keys(s, -4, -6), head=72, shrug=2, protract=6)
	for side in (0, 1):
		b.dangle(side, thigh=-86, knee=keys(s, 7, 108), spread=4, point=keys(s, 2, -14))
	sh = b.joint('left_shoulder').mean(axis=0)
	for side, sx in enumerate(SIGN):
		b.arm(side, vec(sx * 0.27, 0.43, sh[2] + 0.10, b.T), vec(sx * 1.0, -0.3, 0.25, b.T), vec(0.0, 0.0, 1.0, b.T))
	return b


def leg_press(s):
	"""Reclined, the sled comes down at 45 degrees until the knees are at a right angle, and goes back up."""
	b = Body(len(s))
	b.trunk(y=0.36, z=0.0, lean=-52, spine=8, head=-22, shrug=-4)
	d = np.array([0.0, np.sin(np.pi / 4), np.cos(np.pi / 4)])
	far = keys(s, 0.985, 0.64) * (rig.THIGH + rig.SHIN)
	sole = b._rot('x', -135)
	for side, sx in enumerate(SIGN):
		hip = b.joint(f'{rig.SIDES[side]}_hip')
		# The feet are a little higher on the plate than the hips.
		drop = 0.055
		b.leg(side, hip * [0, 1, 1] + [sx * 0.135, 0, 0] + far[:, None] * d + [0, drop, -drop], vec(sx * 0.30, 0.75, -0.66, b.T), sole)
	hold_on(b, 0.30, 0.29, 0.03)
	return b


def hands_on_waist(b: Body) -> None:
	"""Hands on the hip bones, thumbs forward, the fingers down and back over the side of the pelvis."""
	turn = b.world[:, 0]
	for side, sx in enumerate(SIGN):
		at = lambda *v: quat.rotate(turn, np.broadcast_to(np.array(v, float), (b.T, 3)))
		b.arm(side, b.joint('pelvis') + at(sx * 0.152, 0.085, -0.005), at(sx * 1.0, 0.0, -0.45), at(0.0, -0.5, 0.85), hand=at(-sx * 0.10, -0.85, -0.55))


def flat_hands(b: Body, x=0.315, ahead=0.565) -> None:
	"""Lying on the back: palms on the floor beside the hips."""
	for side, sx in enumerate(SIGN):
		sh = b.joint(f'{rig.SIDES[side]}_shoulder').mean(axis=0)
		b.arm(side, vec(sx * x, 0.022, sh[2] + ahead, b.T), vec(sx * 1.0, -0.2, 0.0, b.T), vec(-sx * 1.0, 0.0, 0.1, b.T), hand=vec(sx * 0.08, 0.0, 1.0, b.T))


CRUNCH = 5.8


def crunch(t):
	"""On the back, knees bent: only the shoulder blades leave the floor, the lower back stays down.

	Two reps as filmed (lib/reps.py): head and chest have their own curves, so they don't all start and stop on the same frame."""
	c = {k: reps.at(v, t) for k, v in reps.curves('crunch').items()}
	chest, head = c['chest'], c['head']
	b = Body(len(t))
	b.trunk(y=0.105, z=0.0, lean=-84.5 - 5.5 * chest, spine=-5 + 50 * chest, head=-93 + 71 * head, shrug=1 + 3 * chest, protract=8 * chest)
	for side in (0, 1):
		b.plant(side, 0.105, 0.44, turn=-9, knee_out=-6, lying=True)  # knees upright over the feet
	hands_at_head(b)
	return b


def glute_bridge(s):
	"""The shoulders stay on the floor; the hips rise until knees, hips and shoulders are in line."""
	def trunk(y, z):
		b = Body(len(s))
		b.trunk(y=y, z=z, lean=keys(s, -80.5, -129), spine=keys(s, -7, 14), head=keys(s, -92, -86), shrug=-3)
		return b
	at = trunk(0.0, 0.0).joint('spine3')
	b = trunk(0.126 - at[:, 1], -0.33 - at[:, 2])
	for side in (0, 1):
		b.plant(side, 0.115, 0.42, turn=-9, knee_out=-6, lying=True)
	flat_hands(b)
	return b


def chest_fly(s):
	"""Soft elbows that stay as they are: the dumbbells travel in a wide arc, from over the chest to beside it."""
	b = Body(len(s))
	b.trunk(y=0.56, z=-0.36, lean=-86, spine=-10, head=-92, shrug=-4, protract=keys(s, -4, -18))
	stand(b, x=0.25, z=0.08, turn=8)
	a = np.radians(keys(s, -7, 88))
	for side, sx in enumerate(SIGN):
		sh = b.joint(f'{rig.SIDES[side]}_shoulder')
		palm = sh + 0.945 * ARM_REACH * unit(vec(sx * np.sin(a), np.cos(a), keys(s, 0.05, 0.16), b.T))
		b.arm(side, palm, vec(sx * np.cos(a), -np.sin(a), keys(s, -0.1, -0.2), b.T), vec(0.0, keys(s, 0.0, 0.1), -1.0, b.T))
	return b


def overhead_extension(s):
	"""One dumbbell in both hands: the upper arms stay beside the head, the forearms fold behind it."""
	b = Body(len(s))
	# The shoulder blades turn up a long way with the arms, and the elbows stay a little in front of the ears.
	b.trunk(y=stand_y(0.15, 0.10, 0.045, 6, -3), z=0.045, lean=-3, spine=-2, head=5, shrug=keys(s, 31, 27), protract=keys(s, 4, 6))
	stand(b, x=0.15)
	fold_arms(b, keys(s, 8, 20), keys(s, 7, -118), keys(s, 0.125, 0.215), 0.045, lambda sx, a: vec(-sx * 1.0, 0.35 * np.sin(a), 0.0, b.T), pole=(0.55, 0.4, 1.0))
	return b


KICKBACK = 6.3  # seconds for two reps, as lib/reps.py makes them


def kickback(t):
	"""Bent over, the upper arms stay level beside the trunk; only the forearms swing back, and come down slowly.

	Two filmed reps, each elbow with its own curve. He bends his elbows far past a right angle, rocks with the trunk and lifts the upper arms at the
	end: of that only a little is left, and the way down is slower."""
	b = Body(len(t))
	c = {k: reps.at(v, t) for k, v in reps.curves('kickback-dumbbell').items()}
	since = lambda k: c[k] - np.median(c[k])
	both = (c['elbow_left'] + c['elbow_right']) / 2
	b.trunk(y=0.875, z=-0.14, lean=62 + 0.3 * since('trunk'), spine=3, head=46 + 2 * both, shrug=-3 - 1.5 * both, protract=-10 - 3 * both)
	stand(b, x=0.15)
	upper = 93 + 0.12 * since('upper')  # degrees from straight up, backwards
	for side, sx in enumerate(SIGN):
		bend = 5 + 88 * (1 - no_longer(c[f'elbow_{rig.SIDES[side]}'], 1.02, 0.03))
		up, fore = np.radians(upper), np.radians(upper + bend)
		way = lambda a, out: vec(sx * np.sin(out), np.cos(a) * np.cos(out), -np.sin(a) * np.cos(out), b.T)
		elbow = b.joint(f'{rig.SIDES[side]}_shoulder') + UPPER_ARM * way(up, 0.10)
		# The elbow points up and back all the way. Measured from the hand instead, a nearly straight arm would roll about itself.
		b.arm(side, elbow + FOREARM * way(fore, 0.07), vec(sx * 0.12, 1.0, -0.35, b.T), vec(0.0, -np.sin(fore), -np.cos(fore), b.T))
	return b


def air_squat(t):
	"""A bodyweight squat: the arms swing up in front as a counterweight, and back past the hips on the way up."""
	b = Body(len(t), breath=0)
	c = _filmed('squat', t)
	_squat_down(b, c, x=0.19, turn=10, lean=1, spine=0, head=2, opens=7, tuck=0.12, shrug=-2, protract=8 * np.clip(c['upper'] / 75, 0, 1))
	upper, fore = np.radians(c['upper']), np.radians(c['fore'])
	out = np.radians(9 - 5 * np.clip(c['upper'] / 75, 0, 1))
	level = np.clip(c['fore'] / 90, 0, 1)
	for side, sx in enumerate(SIGN):
		sh = b.joint(f'{rig.SIDES[side]}_shoulder')
		elbow = sh + UPPER_ARM * vec(sx * np.sin(out), -np.cos(upper) * np.cos(out), np.sin(upper) * np.cos(out), b.T)
		across = 0.10 - 0.17 * level
		palm = elbow + 0.995 * FOREARM * unit(vec(sx * across, -np.cos(fore), np.sin(fore), b.T))
		b.arm(side, palm, elbow - sh - 0.5 * (palm - sh), vec(-sx * (0.2 + 0.3 * level), np.sin(fore), np.cos(fore), b.T))
	return b


# ── stretches ──────────────────────────────────────────────────────────────
# Holds: s is the breath. Breathing out (s = 1) lets the body sink a little further into the stretch.

BREATH = ((2.0, 1), (2.4, 0))
SIT = 0.118  # height of the pelvis when sitting on the floor


def flat_palm(b: Body, side: int, palm, pole, fingers, down=True) -> None:
	"""A hand flat on the floor (down) or on a wall in front, the fingers in the given direction."""
	sx = SIGN[side]
	normal = np.array([0.0, -1.0, 0.0]) if down else np.array([0.0, 0.0, 1.0])
	along = np.array(fingers, float) * [sx, 1, 1]
	# The palm faces `normal`: that settles where the thumb is.
	thumb = np.cross(normal, along) * sx
	b.arm(side, vec(*palm, b.T) * [sx, 1, 1], vec(*pole, b.T) * [sx, 1, 1], vec(*thumb, b.T), hand=vec(*along, b.T))


def hands_behind(b: Body) -> None:
	"""One hand in the other behind the back, out of the way."""
	back = b.joint('pelvis') + [0.0, 0.055, -0.165]
	for side, sx in enumerate(SIGN):
		b.arm(side, back + [sx * 0.025, -sx * 0.012, 0.0], vec(sx * 1.0, 0.0, -0.35, b.T), vec(0.0, 1.0, 0.0, b.T))


def side_push_neck(s):
	"""The right hand over the head draws it to the right shoulder; the left side of the neck is stretched."""
	b = Body(len(s), breath=0.6)
	b.trunk(y=stand_y(0.14, 0.10, 0.045, 5), z=0.045, lean=0, head=2, shrug=-3, tilt=keys(s, -31, -38))
	stand(b, x=0.14)
	turn = b.world[:, rig.J['head']]
	at = lambda *v: quat.rotate(turn, np.broadcast_to(np.array(v, float), (b.T, 3)))
	b.arm(1, b.joint('head') + at(0.055, 0.145, 0.005), vec(-1.0, 0.75, 0.1, b.T), at(0.0, 0.3, -1.0), hand=at(0.75, -0.75, 0.0))
	sh = b.joint('left_shoulder')
	b.arm(0, sh + vec(0.085, -0.955 * ARM_REACH, 0.02, b.T), vec(0.3, 0.0, -1.0, b.T), vec(0.0, 0.0, 1.0, b.T))
	return b


def neck_circle(s):
	"""A slow circle of the head: s is how far round it is. Less far back than forward."""
	b = Body(len(s), breath=0.6)
	a = 2 * np.pi * s
	b.trunk(y=stand_y(0.14, 0.10, 0.045, 5), z=0.045, lean=0, head=10 + 26 * np.cos(a), shrug=-3, tilt=30 * np.sin(a))
	stand(b, x=0.14)
	hands_behind(b)
	return b


def side_lunge_hold(s):
	"""The weight on the bent left leg, the right one straight out to the side."""
	b = Body(len(s), breath=0.6)
	b.trunk(x=0.215, y=keys(s, 0.535, 0.505), z=keys(s, -0.10, -0.11), lean=keys(s, 26, 29), spine=2, head=8, shrug=-2, protract=8)
	b.plant(0, 0.40, 0.12, turn=14, knee_out=6)
	b.plant(1, 0.587, 0.04, turn=-8, knee_out=0)
	chest = b.world[:, rig.J['spine3']]
	at = lambda *v: quat.rotate(chest, np.broadcast_to(np.array(v, float), (b.T, 3)))
	for side, sx in enumerate(SIGN):
		b.arm(side, b.joint('spine3') + at(sx * 0.035, 0.0, 0.255), at(sx * 1.0, -0.8, -0.1), at(0.0, 1.0, 0.1))
	return b


def behind_back(s):
	"""The right hand over the shoulder and the left one from below meet between the shoulder blades."""
	b = Body(len(s), breath=0.6)
	b.trunk(y=stand_y(0.14, 0.10, 0.045, 5, -1), z=0.045, lean=-1, spine=-2, head=6, shrug=0, protract=-6)
	stand(b, x=0.14)
	# Flat hands, the fingers stretched: the back of the left one lies on the spine, the fingers of the right one slide over its palm.
	blades = b.joint('spine3') + [0.0, 0.035, -0.150]
	b.arm(1, blades + vec(-0.012, keys(s, 0.062, 0.046), -0.020, b.T), vec(-0.35, 1.0, 0.10, b.T), vec(-1.0, 0.0, 0.0, b.T), hand=vec(0.10, -1.0, 0.06, b.T))
	b.arm(0, blades + vec(0.012, keys(s, -0.098, -0.084), 0.014, b.T), vec(0.9, -0.8, 0.0, b.T), vec(1.0, 0.0, 0.0, b.T), hand=vec(-0.16, 1.0, -0.02, b.T))
	return b


def clasped_behind(s):
	"""Fingers laced behind the back, straight arms lifted, the chest out."""
	b = Body(len(s), breath=0.6)
	b.trunk(y=stand_y(0.14, 0.10, 0.055, 5, 3), z=0.055, lean=keys(s, 2, 3), spine=keys(s, -5, -8), head=keys(s, -6, -9), shrug=-3, protract=keys(s, -13, -17))
	stand(b, x=0.14)
	a = np.radians(keys(s, 40, 47))
	for side, sx in enumerate(SIGN):
		sh = b.joint(f'{rig.SIDES[side]}_shoulder')
		out = np.abs(sh[:, 0]) - 0.022
		r = np.sqrt((0.975 * ARM_REACH) ** 2 - out**2)
		b.arm(side, np.stack([np.full(b.T, sx * 0.022), sh[:, 1] - np.cos(a) * r, sh[:, 2] - np.sin(a) * r], 1), vec(sx * 1.0, -0.2, 0.3, b.T), vec(0.0, -np.sin(a), np.cos(a), b.T))
	return b


def knees_to_chest(s):
	"""On the back, both knees drawn in by the hands below them."""
	b = Body(len(s), breath=0.6)
	b.trunk(y=keys(s, 0.092, 0.095), z=0.0, lean=keys(s, -82, -85), spine=keys(s, -4, -1), head=-91, shrug=-2, protract=6)
	for side, sx in enumerate(SIGN):
		b.dangle(side, thigh=keys(s, 212, 218), knee=keys(s, 128, 131), spread=5, point=22)
		knee, ankle = (b.joint(f'{rig.SIDES[side]}_{n}') for n in ('knee', 'ankle'))
		shin = unit(ankle - knee)
		front = np.stack([np.zeros(b.T), shin[:, 2], -shin[:, 1]], 1)
		b.arm(side, knee + 0.085 * shin + 0.068 * front, vec(sx * 1.0, -0.35, -0.1, b.T), np.stack([np.full(b.T, -sx * 0.2), shin[:, 1], shin[:, 2]], 1) * -1)
	return b


def kneel(b: Body, side: int, knee, foot=148, ankle=0.036) -> None:
	"""One knee on the floor at (x, z), the shin flat behind it, the front of the ankle and the toes down too."""
	sx = SIGN[side]
	hip = b.joint(f'{rig.SIDES[side]}_hip')
	at = np.array([sx * knee[0], 0.052, knee[1]])
	b.leg(side, vec(sx * knee[0], ankle, knee[1] - 0.998 * rig.SHIN, b.T), at - hip, b._rot('x', foot))


def kneeling_hamstring(s):
	"""The right knee on the floor, the left leg straight in front on its heel; a straight back leans over it."""
	b = Body(len(s), breath=0.6)
	b.trunk(y=0.578, z=-0.06, lean=keys(s, 47, 53), spine=2, head=keys(s, 34, 38), shrug=-2, protract=10)
	hip = b.joint('left_hip')
	z = float(hip[0, 2] + np.sqrt((0.992 * (rig.THIGH + rig.SHIN)) ** 2 - (hip[0, 1] - 0.085) ** 2))
	ankle = np.array([0.10, 0.085, z])
	b.leg(0, np.tile(ankle, (b.T, 1)), vec(0.1, 1.0, 0.4, b.T), b._rot('x', -38))
	right = b.joint('right_hip').mean(axis=0)
	kneel(b, 1, (0.10, float(right[2]) + 0.03))
	# The hands rest on the straight leg, below the knee.
	knee = b.joint('left_knee')
	shin = unit(ankle - knee)
	up = np.stack([np.zeros(b.T), shin[:, 2], -shin[:, 1]], 1)
	for side, sx in enumerate(SIGN):
		b.arm(side, knee + shin * (0.04 if side else 0.145) + 0.043 * up, vec(sx * 1.0, 0.1, -0.3, b.T), vec(-sx * 1.0, 0.0, 0.0, b.T), hand=np.stack([np.full(b.T, -sx * 0.25), shin[:, 1], shin[:, 2]], 1))
	return b


def elbows_back(s):
	"""Hands on the lower back, the elbows drawn together behind it, the chest open."""
	b = Body(len(s), breath=0.6)
	b.trunk(y=stand_y(0.14, 0.10, 0.055, 5, 1), z=0.055, lean=1, spine=keys(s, -7, -11), head=keys(s, -8, -13), shrug=-4, protract=keys(s, -15, -20))
	stand(b, x=0.14)
	back = b.joint('pelvis') + [0.0, 0.145, -0.118]
	for side, sx in enumerate(SIGN):
		b.arm(side, back + [sx * 0.075, 0, 0], vec(sx * keys(s, 0.75, 0.55), 0.1, -1.0, b.T), vec(sx * 1.0, 0.2, 0.0, b.T), hand=vec(-sx * 0.35, -1.0, 0.1, b.T))
	return b


def calf_wall(s):
	"""Hands on the wall at shoulder height, the straight left leg far back with its heel down."""
	b = Body(len(s), breath=0.6)
	b.trunk(y=keys(s, 0.852, 0.846), z=keys(s, 0.03, 0.05), lean=keys(s, 15, 17), spine=1, head=10, shrug=-2, protract=8)
	b.plant(0, 0.11, -0.290, turn=-10)
	b.plant(1, 0.11, 0.20, turn=-8)
	sh = b.joint('left_shoulder').mean(axis=0)
	for side in (0, 1):
		flat_palm(b, side, (0.20, float(sh[1]) - 0.01, float(sh[2]) + 0.46), (0.7, -1.0, 0.0), (0.08, 1.0, 0.0), down=False)
	return b


def elbow_flexor(s):
	"""The left arm straight in front, palm up; the right hand draws its fingers down and back."""
	b = Body(len(s), breath=0.6)
	b.trunk(y=stand_y(0.14, 0.10, 0.045, 5), z=0.045, lean=0, head=10, shrug=-2, protract=10, twist=16)
	stand(b, x=0.14)
	sh = b.joint('left_shoulder')
	# Straight from the shoulder towards the middle, where the other hand reaches it.
	across, drop = 0.015 - sh[:, 0], -0.06
	ahead = np.sqrt((0.986 * (UPPER_ARM + rig.LOWER_ARM)) ** 2 - across**2 - drop**2)
	palm = sh + np.stack([across, np.full(b.T, drop - rig.GRIP_ALONG), ahead + rig.GRIP_OUT + rig.GRIP_ALONG * keys(s, 0.22, 0.10)], 1)
	b.arm(0, palm, vec(0.25, -1.0, 0.0, b.T), vec(1.0, 0.0, 0.0, b.T), hand=vec(0.0, -1.0, keys(s, 0.22, 0.10), b.T))
	b.arm(1, palm + vec(-0.005, -0.062, keys(s, 0.070, 0.060), b.T), vec(-0.7, -0.9, 0.1, b.T), vec(0.0, 1.0, 0.0, b.T), hand=vec(0.8, 0.0, 0.6, b.T))
	return b


def cat_cow(s):
	"""On all fours: s = 0 the belly sinks and the head comes up, 1 the back rounds and the chin tucks in."""
	b = Body(len(s), breath=0)
	hip = np.array([0.0, 0.052 + 0.998 * rig.THIGH, 0.0])
	spine, head = keys(s, -46, -4, 52), keys(s, 34, 86, 132)
	high = 0.565  # the shoulders stay over straight arms
	lo, hi = np.full(b.T, 40.0), np.full(b.T, 130.0)
	for _ in range(30):
		lean = (lo + hi) / 2
		b.trunk(y=0.0, z=0.0, lean=lean, spine=spine, head=head, protract=keys(s, -8, 12))
		at = (b.joint('left_hip') + b.joint('right_hip')) / 2
		tall = hip[1] - at[:, 1] + b.joint('left_shoulder')[:, 1] > high
		lo, hi = np.where(tall, lean, lo), np.where(tall, hi, lean)
	b.trunk(y=hip[1] - at[:, 1], z=hip[2] - at[:, 2], lean=lean, spine=spine, head=head, protract=keys(s, -8, 12))
	z = float(b.joint('left_shoulder')[:, 2].mean())
	for side in (0, 1):
		kneel(b, side, (0.095, 0.0), ankle=0.045)
		flat_palm(b, side, (0.19, 0.020, z + 0.055), (0.6, 0.1, -1.0), (0.03, 0.0, 1.0))
	return b


def butterfly(s):
	"""Sitting tall, the soles together, the knees sinking out to the sides."""
	b = Body(len(s), breath=0.6)
	b.trunk(y=SIT + 0.040, z=0.0, lean=keys(s, 6, 9), spine=4, head=keys(s, 10, 13), shrug=-2, protract=8)
	for side, sx in enumerate(SIGN):
		roll = b._rot('z', -sx * 80.0)
		b.leg(side, vec(sx * 0.066, 0.108, 0.275, b.T), vec(sx * 1.0, keys(s, 0.36, 0.26), 0.25, b.T), quat.mul(b._rot('y', sx * 8.0), roll))
		b.arm(side, vec(sx * 0.052, 0.138, 0.375, b.T), vec(sx * 1.0, 0.0, -0.25, b.T), vec(0.0, 0.5, 1.0, b.T) * [1, 1, -1], hand=vec(-sx * 0.35, -0.75, 0.6, b.T))
	return b


def seated_hamstring(s):
	"""Sitting, the left leg straight, the right sole at its thigh; straight fingers reach over the toes."""
	b = Body(len(s), breath=0.6)
	b.trunk(y=SIT + 0.039, z=0.0, lean=keys(s, 25, 28), spine=keys(s, 27, 30), head=keys(s, 40, 44), shrug=3, protract=18, twist=8)
	# The trunk rocks the hips a little; the heel stays where it is.
	hip = b.joint('left_hip')[np.argmax(s)]
	z = float(hip[2]) + 0.996 * (rig.THIGH + rig.SHIN)
	b.leg(0, vec(0.12, 0.069, z, b.T), vec(0.1, 1.0, 0.0, b.T), b._rot('x', -84))
	b.leg(1, vec(-0.010, 0.105, 0.36, b.T), vec(-1.0, 0.10, 0.1, b.T), quat.mul(b._rot('y', 25.0), b._rot('z', 84.0)))
	toes = b.joint('left_foot')[0] + [0.0, 0.075, 0.0]
	for side, sx in enumerate(SIGN):
		b.arm(side, vec(toes[0] + sx * 0.040, toes[1] + 0.030, toes[2] - 0.050 + keys(s, 0.0, 0.015), b.T), vec(sx * 1.0, -0.7, -0.2, b.T), vec(-sx * 1.0, 0.0, 0.0, b.T),
			hand=vec(-sx * 0.10, -0.22, 1.0, b.T))
	return b


def seated_shoulder(s):
	"""Sitting with bent knees, straight arms far behind, fingers pointing away: the hips slide forward."""
	b = Body(len(s), breath=0.6)
	b.trunk(y=SIT + 0.022, z=keys(s, 0.0, 0.02), lean=keys(s, -33, -36), spine=-3, head=-14, shrug=0, protract=keys(s, -10, -14))
	for side in (0, 1):
		b.plant(side, 0.12, 0.56, turn=-6, knee_out=-4, lying=True)
		sh = b.joint('left_shoulder')[0]
		flat_palm(b, side, (0.235, 0.020, float(sh[2]) - 0.406), (0.5, 0.2, -1.0), (0.10, 0.0, -1.0))
	return b


def in_the_arm(b: Body, side: int, way: np.ndarray, roll: np.ndarray, turn: np.ndarray):
	"""Where the inside of the elbow and the thumb of a nearly straight arm point, from the turns a shoulder and a forearm really make.

	way: the arm's direction. roll: the upper arm about its own length, against the chest (deg): 0 as in a T with the insides of the elbows to the front, below 0 rolled
	outward. turn: the forearm against the upper arm (deg): 0 in the middle, with the thumb on the side of the biceps, -80 all the way palm up, 80 palm down.
	"""
	s, sx = rig.SIDES[side], SIGN[side]
	rest = unit(rig.REST[rig.J[f'{s}_elbow']] - rig.REST[rig.J[f'{s}_shoulder']])
	chest = b.world[:, rig.J['spine3']]
	swing = quat.from_to(np.broadcast_to(rest, (b.T, 3)), quat.rotate(quat.inv(chest), way))
	about = lambda axis, deg: quat.from_axis_angle(np.radians(sx * deg)[:, None] * axis)
	pit = quat.rotate(quat.mul(quat.mul(chest, swing), about(np.broadcast_to(rest, (b.T, 3)), roll)), vec(0.0, 0.0, 1.0, b.T))
	return pit, quat.rotate(about(way, turn), pit)


def thoracic_bridge(s):
	"""From sitting, the hips rise over the left hand and the feet; the chest turns to the left and the right arm reaches over the head."""
	def trunk(y, z):
		b = Body(len(s), breath=0)
		b.trunk(y=y, z=z, lean=keys(s, -38, -55, -70), spine=keys(s, 2, -2, -13), head=keys(s, -12, -48, -92), twist=keys(s, 0, 8, 30),
			shrug=-2, protract=keys(s, -8, -10))
		return b
	palm = np.array([0.25, 0.028, -0.50])
	out = np.array([0.45, 0.0, -1.0])
	wrist = palm - rig.GRIP_ALONG * unit(out) + [0.0, rig.GRIP_OUT, 0.0]
	free = trunk(0.0, 0.0).joint('left_shoulder')
	# The left arm stays straight and tips over its hand, from slanted to upright.
	reach = np.sqrt((0.992 * (UPPER_ARM + rig.LOWER_ARM)) ** 2 - (free[:, 0] - wrist[0]) ** 2)
	start = np.degrees(np.arccos(np.clip((SIT + 0.030 + free[np.argmin(s), 1] - wrist[1]) / reach[np.argmin(s)], -1, 1)))
	a = np.radians(keys(s, start, 2))
	b = trunk(wrist[1] + reach * np.cos(a) - free[:, 1], wrist[2] + reach * np.sin(a) - free[:, 2])
	for side in (0, 1):
		b.plant(side, 0.13, 0.46, turn=-4, knee_out=-2, lying=True)
	# The elbows point back and a little in: pointing out, the forearms would be turned out to their end stop under the flat hands.
	elbow = np.array([-0.35, 0.2, -1.0])
	flat_palm(b, 0, palm, tuple(elbow), out)
	sh = b.joint('right_shoulder')
	first = palm * [-1, 1, 1] - sh[np.argmin(s)]
	# In one wide arc with a nearly straight arm: out to the side, up and over the head, and the same way back.
	at = (0, 0.15, 0.36, 0.58, 0.80, 1)
	way = unit(np.stack([keys(s, *c, at=at) for c in zip(first / np.linalg.norm(first), (-0.72, -0.62, -0.32), (-0.97, 0.05, -0.05), (-0.66, 0.74, 0.08), (0.05, 0.97, -0.22), (0.42, 0.42, -0.85))], 1))
	far = keys(s, np.linalg.norm(first), 0.97 * ARM_REACH, 0.985 * ARM_REACH, 0.985 * ARM_REACH, 0.98 * ARM_REACH, 0.97 * ARM_REACH, at=at)
	# Up there the upper arm rolls out evenly over the whole way and the forearm turns back to its middle: no part of the arm twists on its own.
	pit, thumb = in_the_arm(b, 1, way, roll=keys(s, 58, 8, -38, at=(0, 0.5, 1)), turn=keys(s, -45, -22, -12, at=(0, 0.4, 1)))
	flat = keys(s, 1, 0, 0, at=(0, 0.30, 1))[:, None]
	mirrored = lambda v: np.asarray(v, float) * [-1, 1, 1]
	floor = np.array([-1.0, 0.0, 0.45])
	b.arm(1, sh + way * far[:, None], mirrored(elbow) / np.linalg.norm(elbow) * flat - pit * (1 - flat), unit(floor) * flat + thumb * (1 - flat), hand=unit(mirrored(out) * flat + way * (1 - flat)))
	return b


# ── holds: strength and the rest of the stretches ──────────────────────────


def tremble(T: int, *beats: int) -> np.ndarray:
	"""A muscle at work in a hold: a few slow waves on top of each other, whole numbers of them per loop, within -1..1."""
	t = 2 * np.pi * np.arange(T) / T
	beats = beats or (3, 7, 11)
	return sum(np.sin(k * t + 1.7 * k) * w for k, w in zip(beats, (0.45, 0.33, 0.22)))


def rotated(b: Body, joint: str):
	"""A function that turns a direction in the rest pose along with a joint."""
	turn = b.world[:, rig.J[joint]]
	return lambda *v: quat.rotate(turn, np.broadcast_to(np.array(v, float), (b.T, 3)))


def wall_sit(s):
	"""The back flat on the wall, thighs level, knees over the ankles; the arms straight in front."""
	b = Body(len(s), breath=0.5)
	shake = tremble(b.T)
	b.trunk(y=0.552 + 0.0012 * shake, z=0.0, lean=0, spine=0, head=2, shrug=-2, protract=3)
	for side, sx in enumerate(SIGN):
		b.plant(side, 0.165, 0.505, turn=-10, knee_out=-4 + 0.5 * tremble(b.T, 4, 9, 13))
		sh = b.joint(f'{rig.SIDES[side]}_shoulder')
		a = np.radians(86 + 0.5 * shake + keys(s, 0, -1.2))
		palm = sh + 0.975 * ARM_REACH * unit(vec(-sx * 0.03, -np.cos(a), np.sin(a), b.T))
		b.arm(side, palm, vec(sx * 0.8, -0.8, 0.0, b.T), vec(-sx * 1.0, 0.1, 0.0, b.T))
	return b


def down_dog(s):
	"""An inverted V: straight arms and a flat back in one line, straight legs, the heels sinking towards the floor."""
	b = Body(len(s), breath=0.4)
	ball = -0.50
	ankle = foot_at(b, 0, 0.105, ball, 0.0, keys(s, 13, 8), turn=-12)
	wrist = np.array([0.20, 0.018 + rig.GRIP_OUT, 0.0])
	angles = dict(lean=keys(s, 137, 139.5), spine=keys(s, -4, -6), head=keys(s, 146, 149), shrug=14, protract=2)
	fixed_hips(b, 0.0, 0.0, **angles)
	sh, hip = b.joint('left_shoulder').copy(), b.joint('left_hip')
	# The hips are where straight legs and straight arms meet, over feet and hands that don't move.
	leg, arm = (np.sqrt((0.996 * (x + y)) ** 2 - dx**2) for x, y, dx in ((rig.THIGH, rig.SHIN, hip[0, 0] - ankle[0, 0]), (UPPER_ARM, rig.LOWER_ARM, sh[0, 0] - wrist[0])))
	a = np.radians(30)  # how far the legs lean forward
	high, far = ankle[0, 1] + leg * np.cos(a) + sh[0, 1] - wrist[1], ankle[0, 2] + leg * np.sin(a) + sh[0, 2]
	wrist[2] = far + np.sqrt(arm**2 - high**2)
	feet, hands = ankle[:, 1:], wrist[1:] - sh[:, 1:]
	gap = np.linalg.norm(hands - feet, axis=1, keepdims=True)
	way = (hands - feet) / gap
	along = (leg**2 - arm**2 + gap**2) / (2 * gap)
	at = feet + along * way + np.sqrt(leg**2 - along**2) * np.stack([way[:, 1], -way[:, 0]], 1)
	fixed_hips(b, at[:, 0], at[:, 1], **angles)
	for side in (0, 1):
		b.plant(side, 0.105, ball, heel=keys(s, 13, 8), turn=-12)
		flat_palm(b, side, (0.20, 0.018, wrist[2] + rig.GRIP_ALONG), (0.75, 0.35, -0.8), (0.06, -0.05, 1.0))
	return b


def bridge_pose(s):
	"""Shoulders, arms and feet press down, the hips and the chest are high; they rise a little more with each breath out."""
	def trunk(y, z):
		b = Body(len(s), breath=0.5)
		b.trunk(y=y, z=z, lean=keys(s, -127, -131), spine=keys(s, 11, 13), head=-87, shrug=-4, protract=-6)
		return b
	at = trunk(0.0, 0.0).joint('spine3')
	b = trunk(0.146 - at[:, 1], -0.33 - at[:, 2])
	for side in (0, 1):
		b.plant(side, 0.105, 0.455, turn=-12, knee_out=-2, lying=True)
	flat_hands(b, x=0.29, ahead=0.56)
	return b


def l_sit(s):
	"""On the hands beside the hips, the seat clear of the floor, straight legs level in front."""
	b = Body(len(s), breath=0.4)
	shake = tremble(b.T)
	angles = dict(lean=8 + 0.3 * shake, spine=0, head=6, shrug=-17, protract=6)
	b.trunk(y=0.0, z=0.0, **angles)
	at = b.joint('left_shoulder')
	b.trunk(y=0.578 + 0.001 * shake - at[:, 1], z=0.03 - at[:, 2], **angles)  # the shoulders stay over the hands
	for side, sx in enumerate(SIGN):
		b.dangle(side, thigh=96 + keys(s, 0.6, -0.6) + 0.6 * tremble(b.T, 4, 9, 13), knee=3, spread=0, point=38)
		# The whole palm carries him. As sculpted its outer edge is higher than the ball of the thumb: the hand is turned down on that side.
		b.arm(side, vec(sx * 0.225, 0.015, 0.075, b.T), vec(sx * 0.35, 0.1, -1.0, b.T), vec(-sx * 1.0, 0.13, 0.30, b.T), hand=vec(sx * 0.30, -0.02, 1.0, b.T))
	return b


def leg_raise_hold(s):
	"""On the back, straight legs held at a right angle to the trunk, palms flat beside the hips."""
	b = Body(len(s), breath=0.6)
	b.trunk(y=0.117, z=0.0, lean=-92, spine=7, head=-106, shrug=0)
	for side in (0, 1):
		b.dangle(side, thigh=176 + keys(s, 0.8, -0.8) + 0.5 * tremble(b.T), knee=5, spread=1, point=28)
	flat_hands(b)
	return b


def pulled_foot(b: Body, side: int, x, pull, turn=-10.0, stretch=0.996) -> np.ndarray:
	"""A straight leg on the floor, its toes drawn back (pull: degrees past upright) about a heel that stays put.
	stretch: how straight the knee is at its straightest. Returns the foot's rotation."""
	sx = SIGN[side]
	q = quat.mul(b._rot('x', -90 - np.asarray(pull, float)), b._rot('y', sx * turn))
	heel = np.broadcast_to([0.0, -0.075, -0.045], (b.T, 3))
	first = quat.rotate(q, heel)
	hip = b.joint(f'{rig.SIDES[side]}_hip')
	at = np.array([sx * x, 0.063, 0.0]) + first[0] - first
	far = np.sqrt((stretch * (rig.THIGH + rig.SHIN)) ** 2 - (at[:, 0] - hip[:, 0]) ** 2 - (at[:, 1] - hip[:, 1]) ** 2)
	at[:, 2] += (hip[:, 2] + far - at[:, 2]).min()
	b.leg(side, at, vec(sx * 0.1, 1.0, 0.0, b.T), q)
	return q


STRAP = 0.055 / figure.UNIT  # from the middle of the foot to the strap on either side of it


def calf_strap(s):
	"""Sitting tall, a strap round the ball of the left foot: both hands draw the toes back, the knee stays straight."""
	b = Body(len(s), breath=0.6)
	b.trunk(y=SIT + 0.040, z=0.0, lean=-3, spine=keys(s, 4, 1), head=8, shrug=-3, protract=keys(s, 4, -2))
	pulled_foot(b, 0, 0.105, keys(s, 8, 12), stretch=0.998)
	b.plant(1, 0.115, 0.43, turn=-8, knee_out=-4, lying=True)
	ball = b.joint('left_foot') + [0.010 / figure.UNIT, 0.0, 0.0]  # the middle of the foot is a little further out
	for side, sx in enumerate(SIGN):
		# The strap keeps its length: the hands come back as far as the toes do.
		edge = ball + [sx * STRAP, 0.0, 0.0]
		towards = np.array([0.105 + sx * 0.085, 0.40, 0.235]) - edge.mean(axis=0)
		palm = edge + 0.565 * unit(towards)
		b.arm(side, palm, vec(sx * 0.45, -0.8, -0.6, b.T), vec(-sx * 0.15, 1.0, 0.1, b.T))
	return b


def toes_to_shins(s):
	"""Sitting, both legs straight, the hands over the toes draw them back."""
	b = Body(len(s), breath=0.5)
	b.trunk(y=SIT + 0.039, z=0.0, lean=keys(s, 27, 29), spine=keys(s, 30, 33), head=keys(s, 44, 48), shrug=3, protract=18)
	for side, sx in enumerate(SIGN):
		q = pulled_foot(b, side, 0.095, keys(s, 5, 10), turn=-14)
		toes = b.joint(f'{rig.SIDES[side]}_foot') + quat.rotate(q, np.broadcast_to([0.0, 0.0, 0.072], (b.T, 3)))
		b.arm(side, toes + vec(sx * 0.004, 0.022, 0.026, b.T), vec(sx * 1.0, -0.5, -0.2, b.T), vec(-sx * 1.0, 0.0, 0.0, b.T), hand=vec(0.0, -0.45, 1.0, b.T))  # the palms over the tips of the toes, long fingers down the soles
	return b


def neck_side(s):
	"""The head sinks towards the right shoulder by its own weight, both shoulders stay down."""
	b = Body(len(s), breath=0.6)
	b.trunk(y=stand_y(0.14, 0.10, 0.045, 5), z=0.045, lean=0, head=2, shrug=-4, tilt=keys(s, -32, -39))
	stand(b, x=0.14)
	hands_behind(b)
	return b


def chin_to_chest(s):
	"""Only the head bends forward, the chin towards the chest; back and shoulders stay still."""
	b = Body(len(s), breath=0.6)
	b.trunk(y=stand_y(0.14, 0.10, 0.045, 5), z=0.045, lean=0, spine=0, head=keys(s, 42, 50), shrug=-4)
	stand(b, x=0.14)
	relaxed(b)
	return b


def front_and_back_neck(s):
	"""The head back until the eyes meet the ceiling (s = 0), then the chin to the chest (1)."""
	b = Body(len(s), breath=0.4)
	b.trunk(y=stand_y(0.14, 0.10, 0.045, 5), z=0.045, lean=0, spine=keys(s, -2, 1), head=keys(s, -46, 48), shrug=-4)
	stand(b, x=0.14)
	relaxed(b)
	return b


NECK_TURNS = 11.6  # seconds


def rotating_neck(t):
	"""The head turns to the right and to the left, then leans to the right and to the left, with a stop at each end."""
	part = NECK_TURNS / 4
	stop = lambda k: sum(PchipInterpolator((0, 1.05, 1.85, 2.9), (0, 0.97, 1, 0))(np.clip(t - k * part + c * NECK_TURNS, 0, 2.9)) for c in (-1, 0, 1))
	k = np.exp(-0.5 * (np.arange(-9, 10) / 3.5) ** 2)
	soft = lambda x: np.convolve(np.pad(x, 9, mode='wrap'), k / k.sum(), mode='valid')
	right, left, over_right, over_left = (soft(stop(i)) for i in range(4))
	b = Body(len(t), breath=0)
	b.trunk(y=stand_y(0.14, 0.10, 0.045, 5), z=0.045, lean=0, head=2, shrug=-4, face=60 * (left - right), tilt=35 * (over_left - over_right))
	stand(b, x=0.14)
	hands_behind(b)
	return b


def wrist_pull(s):
	"""The right arm straight in front, palm down; the left hand draws its fingers down and back to the body."""
	b = Body(len(s), breath=0.6)
	b.trunk(y=stand_y(0.14, 0.10, 0.045, 5), z=0.045, lean=0, head=12, shrug=-2, protract=10, twist=-16)
	stand(b, x=0.14)
	sh = b.joint('right_shoulder')
	across, drop = -0.015 - sh[:, 0], -0.05
	ahead = np.sqrt((0.993 * (UPPER_ARM + rig.LOWER_ARM)) ** 2 - across**2 - drop**2)
	bent = keys(s, 0.10, -0.10)
	hand = unit(vec(0.0, -1.0, bent, b.T))
	wrist = sh + np.stack([across, np.full(b.T, drop), ahead], 1)
	# The back of the hand faces forward, the palm the body.
	palm = wrist + rig.GRIP_ALONG * hand - rig.GRIP_OUT * np.cross(hand, np.array([1.0, 0.0, 0.0]))
	b.arm(1, palm, vec(-0.6, -0.8, 0.0, b.T), vec(1.0, 0.0, 0.0, b.T), hand=hand)
	b.arm(0, palm + 0.055 * hand + vec(0.012, 0.0, 0.066, b.T), vec(0.8, -0.8, 0.1, b.T), vec(0.0, 1.0, 0.0, b.T), hand=vec(-1.0, 0.0, -0.12, b.T))
	return b


def across_the_chest(s):
	"""Sitting, the straight right arm across the chest at shoulder height, drawn in by the left hand above its elbow."""
	b = Body(len(s), breath=0.6)
	b.trunk(y=SIT + 0.040, z=0.0, lean=-3, spine=3, head=4, shrug=-4, protract=8)
	for side in (0, 1):
		pulled_foot(b, side, 0.10, -8, stretch=0.990)
	# The right shoulder blade goes round the chest with the arm: otherwise the shoulder would be squeezed flat and the arm go through the chest.
	i = rig.J['right_collar']
	b.world[:, i] = quat.mul(b._rot('y', keys(s, 20, 25)), b.world[:, i])
	b._attach('right_shoulder')
	sh = b.joint('right_shoulder')
	way = unit(vec(1.0, 0.05, keys(s, 0.92, 0.80), b.T))
	b.arm(1, sh + 0.993 * ARM_REACH * way, vec(0.3, -0.9, 0.6, b.T), vec(0.0, 1.0, 0.0, b.T))
	elbow = sh + UPPER_ARM * way
	front = unit(np.cross(way, np.array([0.0, 1.0, 0.0])))
	front = front * np.sign(front[:, 2:])
	b.arm(0, elbow + 0.108 * front, vec(0.7, -1.0, 0.1, b.T), vec(0.2, 1.0, 0.0, b.T), hand=vec(-0.80, 0.50, 0.15, b.T))
	return b


def calf_staggered(s):
	"""A staggered stance without support, hands on the hips: the right leg straight behind with its heel down, the left knee bends."""
	b = Body(len(s), breath=0.6)
	b.trunk(y=keys(s, 0.850, 0.844), z=keys(s, 0.038, 0.048), lean=keys(s, 5, 6), spine=-1, head=4, shrug=-3, protract=-4)
	b.plant(1, 0.10, -0.275, turn=-16)
	b.plant(0, 0.10, 0.30, turn=-16)
	hands_on_waist(b)
	return b


def peroneals(s):
	"""Sitting, the left ankle on the right knee; the hands draw the toes of that foot towards the knee."""
	b = Body(len(s), breath=0.6)
	b.trunk(y=SIT + 0.034, z=0.0, lean=keys(s, 6, 8), spine=14, head=28, shrug=-1, protract=12, drop=6)
	pulled_foot(b, 1, 0.10, -8)
	knee = b.joint('right_knee').mean(axis=0)
	ankle = np.tile(knee + [-0.035, 0.112, -0.055], (b.T, 1))
	out = vec(1.0, 0.25, 0.1, b.T)
	b.leg(0, ankle, out, b._rot('x', 0))
	# From square to the shin, the toes come up and the sole turns in.
	q = quat.mul(b.world[:, rig.J['left_knee']].copy(), quat.mul(b._rot('z', keys(s, -14, -24)), b._rot('x', keys(s, 8, 2))))
	b.leg(0, ankle, out, q)
	# The ball of the foot lies in the right palm, the fingers go round the outer edge and pull on the top; the thumb lies along the sole towards the big toe.
	foot = lambda *v: quat.rotate(q, np.broadcast_to(np.array(v, float), (b.T, 3)))  # outward, up and forward as the foot sees it
	b.arm(1, b.joint('left_foot') + foot(0.050, -0.029, -0.012), vec(-1.0, 0.1, -0.6, b.T), foot(-0.30, -0.38, 1.0), hand=foot(1.0, 0.12, 0.25))
	shin = b.joint('left_knee') - ankle
	b.arm(0, ankle + 0.34 * shin + vec(0.0, 0.046, 0.0, b.T), vec(1.0, 0.0, -0.5, b.T), vec(-0.35, 0.0, -1.0, b.T), hand=vec(-0.80, 0.0, 0.60, b.T))
	return b


def lean_back(s):
	"""Feet flat, the whole body leans back from straight arms, palms up under a fixed bar at chest height."""
	b = Body(len(s), breath=0.5)
	tip = np.radians(keys(s, 21, 24))
	ankle = np.array([0.0, 0.091, 0.0])
	leg = 0.997 * (rig.THIGH + rig.SHIN)
	lean = -np.degrees(tip)
	fixed_hips(b, ankle[1] + leg * np.cos(tip), ankle[2] - leg * np.sin(tip), lean=lean + 4, spine=6, head=keys(s, -2, -4), shrug=keys(s, 2, 6), protract=keys(s, 8, 16))
	for side in (0, 1):
		q = foot_at(b, side, 0.12, 0.0, 0.0, 0.0, turn=-10)[0]
		b.plant(side, 0.12, -float(q[2]), turn=-10)
	sh = b.joint('left_shoulder')
	x, y = 0.19, float(sh[:, 1].min()) - 0.08
	# As far away as the arms reach when he leans back furthest.
	z = float((sh[:, 2] + np.sqrt((0.988 * ARM_REACH) ** 2 - (x - sh[:, 0]) ** 2 - (y - sh[:, 1]) ** 2)).min())
	grip(b, x, y, z, pole=(0.25, -1.0, 0.0), thumb=UNDERHAND)
	return b


# ── benches, a landmine and a kettlebell ───────────────────────────────────


def fixed_hips(b: Body, y, z, **angles) -> None:
	"""Trunk with the hip joints, not the pelvis, at (y, z): for a pelvis that tips over something."""
	b.trunk(y=0.0, z=0.0, **angles)
	at = (b.joint('left_hip') + b.joint('right_hip')) / 2
	b.trunk(y=y - at[:, 1], z=z - at[:, 2], **angles)


def fore_swing(b: Body, side: int, elbow, upper, towards, flex, thumb) -> None:
	"""A forearm that swings about a resting elbow: flex degrees from the line of the upper arm towards a direction."""
	u = unit(np.broadcast_to(upper, (b.T, 3)))
	e = np.broadcast_to(np.asarray(towards, float), (b.T, 3))
	e = unit(e - np.sum(e * u, -1, keepdims=True) * u)
	f = np.radians(np.broadcast_to(flex, (b.T,)))[:, None]
	palm = elbow + 0.999 * FOREARM * (np.cos(f) * u + np.sin(f) * e)
	sh = b.joint(f'{rig.SIDES[side]}_shoulder')
	b.arm(side, palm, elbow - sh - 0.5 * (palm - sh), thumb(u, e))


def concentration_curl(s):
	"""Sitting, bent over wide knees; the left elbow rests against the inside of the thigh and only the forearm moves."""
	b = Body(len(s), breath=0.5)
	lo, hi = np.full(b.T, 5.0), np.full(b.T, 60.0)
	for _ in range(30):
		lean = (lo + hi) / 2
		b.trunk(y=0.535, z=0.0, lean=lean, spine=14, head=lean - 4, shrug=-9, protract=6, twist=-6, side=8)
		for side in (0, 1):
			b.plant(side, 0.30, 0.46, turn=16, knee_out=2)
		# A hand's width before the knee, at the inside of the thigh.
		hip, knee = b.joint('left_hip'), b.joint('left_knee')
		elbow = hip + 0.86 * (knee - hip) + [-0.095, 0.030, 0.0]
		far = np.linalg.norm(elbow - b.joint('left_shoulder'), axis=1) > 0.999 * UPPER_ARM
		lo, hi = np.where(far, lean, lo), np.where(far, hi, lean)
	upper = elbow - b.joint('left_shoulder')
	fore_swing(b, 0, elbow, upper, (-0.45, 0.15, 1.0), keys(s, 32, 130), lambda u, e: -np.cross(u, e))
	hip, knee = b.joint('right_hip'), b.joint('right_knee')
	b.arm(1, hip + 0.80 * (knee - hip) + [0.0, 0.085, 0.0], vec(-0.8, 0.1, -0.6, b.T), vec(1.0, 0.0, 0.3, b.T), hand=vec(-0.25, -0.15, 1.0, b.T))
	return b


PREACHER = 48  # upper arms forward of vertical, the slope of the pad


def preacher_curl(s):
	"""Sitting with the upper arms on a sloping pad: the bar comes up until the forearms are nearly upright."""
	b = Body(len(s), breath=0.5)
	b.trunk(y=0.53, z=-0.02, lean=9, spine=8, head=keys(s, 26, 18), shrug=3, protract=12)
	for side in (0, 1):
		b.plant(side, 0.27, 0.40, turn=10)
	a = np.radians(PREACHER)
	for side, sx in enumerate(SIGN):
		sh = b.joint(f'{rig.SIDES[side]}_shoulder')
		upper = unit(vec(-sx * 0.04, -np.cos(a), np.sin(a), b.T))
		fore_swing(b, side, sh + UPPER_ARM * upper, upper, (sx * 0.10, np.sin(a), np.cos(a)), keys(s, 16, 122), lambda u, e: vec(sx * 1.0, 0.0, 0.0, b.T))
	return b


def cable_crunch(s):
	"""Kneeling under a high pulley, the rope beside the head: the hips stay, the back rounds and the elbows go to the knees."""
	b = Body(len(s))
	fixed_hips(b, 0.052 + np.sqrt(rig.THIGH**2 - 0.09**2), -0.09, lean=keys(s, 20, 44), spine=keys(s, 6, 58), head=keys(s, 34, 122), shrug=-1, protract=6)
	for side, sx in enumerate(SIGN):
		kneel(b, side, (0.12, 0.0))
	turn = b.world[:, rig.J['head']]
	at = lambda *v: quat.rotate(turn, np.broadcast_to(np.array(v, float), (b.T, 3)))
	pulley, strand = np.array([0.0, 2.15, 0.95]) / figure.UNIT, 0.36 / figure.UNIT  # as in the spec
	for side, sx in enumerate(SIGN):  # at the temples, wide enough for the rope to pass the head on both sides
		palm, pole = b.joint('head') + at(sx * 0.155, 0.046, 0.058), at(sx * 0.35, -1.0, 0.45)
		# Seen from the head the rope swings from straight up to straight back. The thumb points halfway and turns
		# with it a little; following it all the way, the hand would turn over where rope and forearm line up.
		middle = palm * [0, 1, 1]
		rope = rig.unit(middle + rig.unit(pulley - middle) * np.sqrt(strand**2 - palm[:, :1] ** 2) - palm)
		thumb = rig.unit(at(sx * -0.66, 0.44, -0.60) + 0.4 * rope)
		# The wrist gives towards a fist square to the rope.
		elbow, wrist, _, _ = rig.two_bone(b.joint(f'{rig.SIDES[side]}_shoulder'), palm, pole, rig.UPPER_ARM, rig.FOREARM)
		b.arm(side, palm, pole, thumb, hand=rig.unit(wrist - elbow) - 0.65 * thumb)
	return b


LANDMINE = 1.45 / figure.UNIT  # along the bar, from the pivot on the floor to the handle


def t_bar_row(s):
	"""Astride a bar that pivots on the floor behind: flat back, the handle from straight arms to the belly."""
	b = Body(len(s))
	b.trunk(y=0.835, z=-0.165, lean=keys(s, 53, 49), spine=keys(s, 5, 1), head=38, shrug=0, protract=keys(s, 8, -16))
	stand(b, x=0.21, turn=4)
	x, z0, i = 0.052, 0.225, int(np.argmin(s))
	hang = float(hang_y(b, x, z0, 0.99)[i])
	pivot = np.array([0.0, 0.05, 0.0])
	pivot[2] = z0 - np.sqrt(LANDMINE**2 - (hang - pivot[1]) ** 2)
	y = keys(s, hang, 0.765)
	z = pivot[2] + np.sqrt(LANDMINE**2 - (y - pivot[1]) ** 2)
	grip(b, x, y, z, pole=(0.30, keys(s, 0.1, 0.4), -1.0), thumb=(0.0, 0.25, 1.0))
	return b


def hyperextension(s):
	"""On a 45 degree bench, the legs fixed: from one straight line the trunk folds down over the pad."""
	b = Body(len(s))
	fixed_hips(b, 0.86, 0.0, lean=keys(s, 43, 104), spine=keys(s, 0, 12), head=keys(s, 40, 112), shrug=-1, protract=8)
	d = np.array([0.0, -np.sin(np.pi / 4), -np.cos(np.pi / 4)])
	for side, sx in enumerate(SIGN):
		hip = b.joint(f'{rig.SIDES[side]}_hip')[0]
		b.leg(side, np.tile(hip + [sx * 0.015, 0, 0] + 0.993 * (rig.THIGH + rig.SHIN) * d, (b.T, 1)), vec(0.0, -0.7, 0.7, b.T), b._rot('x', 45))
	turn = b.world[:, rig.J['spine3']]
	at = lambda *v: quat.rotate(turn, np.broadcast_to(np.array(v, float), (b.T, 3)))
	for side, sx in enumerate(SIGN):  # each hand on the other shoulder, one forearm over the other
		b.arm(side, b.joint('spine3') + at(-sx * 0.115, 0.135, 0.145 + 0.03 * side), at(sx * 0.45, -1.0, 0.55), at(sx * 0.5, 0.9, 0.0), hand=at(-sx * 0.75, 0.65, -0.1))
	return b


SWING = 1.6  # seconds from one backswing to the next


def kettlebell_swing(t):
	"""Bell between the legs at t = 0 and at chest height half a loop later. A function of time, not of s.

	As in the clip, the hips and the arms have a clock each: the hips snap through and are done while the bell
	is only halfway up; it floats on alone, falls, and the trunk folds when the arms are nearly back at the body.
	"""
	b = Body(len(t), breath=0)
	go = partial(track, t / SWING, 1.0, soft=0.03)
	hips = go((0, 0), (0.10, 0.27), (0.20, 0.74), (0.29, 0.97), (0.36, 1), (0.64, 1), (0.71, 0.97), (0.80, 0.73), (0.90, 0.27))
	phase = 2 * np.pi * t / SWING
	up = (1 - np.cos(phase)) / 2
	back = up ** 3  # standing, the body leans away from the bell in front of it
	at = (0, 0.45, 1)
	b.trunk(y=keys(hips, 0.775, 0.86, stand_y(0.22, 0.10, 0.045, 4, 0, 8), at=at), z=keys(hips, -0.19, -0.09, 0.035, at=at) + 0.012 * back, lean=keys(hips, 64, 35, -1, at=at) - 4 * back,
		spine=keys(hips, 4, 2, 0), head=keys(hips, 46, 22, 0), shrug=-3, protract=keys(hips, 8, 4))
	stand(b, x=0.22, turn=8, knee_out=keys(hips, 4, 0))
	# A pendulum: from 26 degrees behind vertical to 84 in front, fastest in between; the top is close to free fall.
	a = np.radians(31 - 55 * np.cos(phase) - 2 * np.cos(2 * phase))
	sh = (b.joint('left_shoulder') + b.joint('right_shoulder')) / 2
	palm = sh + np.sqrt((0.991 * ARM_REACH) ** 2 - (b.joint('left_shoulder')[:, 0] - 0.032) ** 2)[:, None] * vec(0.0, -np.cos(a), np.sin(a), b.T)
	grip(b, 0.032, palm[:, 1], palm[:, 2], pole=(0.8, -np.sin(a) - 0.2, -np.cos(a)), thumb=(-1.0, 0.0, 0.0))
	return b


# ── seated and sliding machines ─────────────────────────────────────────────


def pec_deck(s):
	"""Sitting upright, the hands on upright handles that swing in a wide arc from beside the body to in front of it."""
	b = Body(len(s))
	b.trunk(y=0.53, z=0.0, lean=-5, spine=keys(s, -2, 2), head=keys(s, 2, -2), shrug=keys(s, -3, -6), protract=keys(s, -14, 10))
	for side in (0, 1):
		b.plant(side, 0.20, 0.42, turn=4)
	a = np.radians(keys(s, 0, 99))
	for side, sx in enumerate(SIGN):
		palm = vec(sx * (DECK_X + DECK_R * np.cos(a)), 0.90, DECK_Z + DECK_R * np.sin(a), b.T)
		b.arm(side, palm, vec(sx * (0.3 + np.sin(a)), -0.45, -np.cos(a) - 0.3, b.T), vec(0.0, 1.0, 0.0, b.T))
	return b


DECK_X, DECK_Z, DECK_R = 0.155, -0.02, 0.50  # the axle of each arm over the shoulders, and how far out the handle is


def chest_press(s):
	"""Sitting against the pad, the handles go from beside the chest straight ahead until the arms are nearly straight."""
	b = Body(len(s))
	b.trunk(y=0.53, z=0.0, lean=-6, spine=0, head=keys(s, 2, -2), shrug=keys(s, -3, -5), protract=keys(s, -14, 2))
	for side in (0, 1):
		b.plant(side, 0.20, 0.42, turn=4)
	z = keys(s, 0.135, 0.530)
	y = PRESS_Y - np.sqrt(PRESS_R**2 - (z - PRESS_Z) ** 2)
	grip(b, 0.285, y, z, pole=(keys(s, 1.0, 0.8), -0.55, -0.5), thumb=OVERHAND)
	return b


PRESS_Y, PRESS_Z, PRESS_R = 1.80, 0.345, 0.93  # the axle the arms hang from, and their length


def hip_abduction(s):
	"""Sitting back, the thighs push two pads apart and let them come back."""
	b = Body(len(s))
	# He braces against the backrest and pulls on the grips while he pushes.
	b.trunk(y=0.56, z=0.0, lean=-14, spine=keys(s, 6, 1), head=keys(s, 6, -2), shrug=keys(s, -2, -6), protract=keys(s, 2, -5))
	a = np.radians(keys(s, 5, 41))
	for side, sx in enumerate(SIGN):
		hip = b.joint(f'{rig.SIDES[side]}_hip')
		thigh = unit(vec(sx * np.sin(a), 0.02, np.cos(a), b.T))
		shin = unit(vec(sx * 0.30 * np.sin(a), -1.0, keys(s, 0.34, 0.24) * np.cos(a), b.T))
		b.leg(side, hip + rig.THIGH * thigh + rig.SHIN * shin, thigh, quat.mul(b._rot('y', sx * np.degrees(a) * 0.9), b._rot('x', -8)))
	hold_on(b, 0.275, 0.50, -0.02)
	return b


# Metres: the axle over and in front of the pelvis, from it to the pad, the pad over the knee joints, the grips over the pad.
CALF_LEVER = (0.038, 1.02, 0.655, 0.098, 0.081)


def seated_calf_raise(s):
	"""Sitting, the balls of the feet on a bar, the weight on the knees: the heels sink below the bar and rise high."""
	b = Body(len(s))
	# As the thighs come up, the buttocks would lift off the seat by a centimetre: the pelvis sinks by that.
	sits = keys(s, 0.60, 0.60 - 0.0095 / figure.UNIT)
	b.trunk(y=sits, z=0.0, lean=keys(s, 3, 1), spine=3, head=keys(s, 8, 4), shrug=keys(s, -2, -4))
	sits = sits.mean()
	for side in (0, 1):
		b.plant(side, 0.12, 0.47, y=0.16, heel=keys(s, -14, 30))
	# The grips are part of a rigid lever that turns about an axle in front; its pad rides on the knees.
	knee = (b.joint('left_knee') + b.joint('right_knee'))[:, 1] / 2
	up, ahead, reach, pad, high = (x / figure.UNIT for x in CALF_LEVER)
	a = np.arcsin((knee + pad - sits - up) / reach)
	for side, sx in enumerate(SIGN):
		b.arm(side, vec(sx * 0.10, sits + up + reach * np.sin(a) + high * np.cos(a), ahead - reach * np.cos(a) + high * np.sin(a), b.T),
			vec(sx * 1.0, -0.4, -0.5, b.T), vec(-sx * 1.0, 0.0, 0.0, b.T))
	return b


def hack_squat(t):
	"""Leaning back on a sled at 45 degrees, the shoulders under pads: down until the knees are past a right angle, and up.

	The sled leaves one way to go, so the filmed knees say how far down it is; knees, pelvis and head have a little play."""
	b = Body(len(t), breath=0)
	c = _filmed('hack-squat-machine', t)
	up = np.array([0.0, np.sin(np.pi / 4), -np.cos(np.pi / 4)])
	top, ankle = np.array([rig.REST[rig.J['left_hip'], 0], 0.735, -0.205]), np.array([0.15, 0.315, 0.425])
	down = np.linspace(-0.01, 0.41, 85)
	far = np.linalg.norm(top - down[:, None] * up - ankle, axis=1)
	bent = np.degrees(np.arccos(np.clip((far**2 - rig.THIGH**2 - rig.SHIN**2) / (2 * rig.THIGH * rig.SHIN), -1, 1)))
	at = top - np.interp(c['knee'], bent, down)[:, None] * up
	deep = _smooth(between(c['knee'], 34, 123), 3.0, repeat=True)
	fixed_hips(b, at[:, 1], at[:, 2], lean=-43 - 1.5 * deep, spine=2 + 1.5 * deep, head=-26 + 0.15 * (c['head'] - c['head'].mean()), shrug=0.8 * (1 - deep), protract=4)
	apart = 0.30 + 0.10 * (c['apart'] - c['apart'].min()) / np.ptp(c['apart'])
	for side, sx in enumerate(SIGN):
		b.leg(side, vec(sx * 0.15, 0.315, 0.425, b.T), vec(sx * apart, 0.8, 0.6, b.T), quat.mul(b._rot('x', -33), b._rot('y', sx * 6)))
	turn = b.world[:, rig.J['spine3']]
	local = lambda *v: quat.rotate(turn, np.broadcast_to(np.array(v, float), (b.T, 3)))
	for side, sx in enumerate(SIGN):
		b.arm(side, b.joint(f'{rig.SIDES[side]}_shoulder') + local(sx * 0.055, 0.09, 0.20), local(sx * 0.6, -1.0, 0.2), local(-sx * 1.0, 0.0, 0.0))
	return b


def rowing(s):
	"""One stroke: the legs push first, then the trunk leans back, then the arms pull; the way back in reverse."""
	b = Body(len(s))
	legs, trunk, arms = keys(s, 0, 0.94, 1, at=(0, 0.62, 1)), keys(s, 0, 0.08, 0.9, 1, at=(0, 0.35, 0.8, 1)), keys(s, 0, 0.03, 1, at=(0, 0.60, 1))
	ankle = np.array([0.0, 0.285, 0.46])
	far = 0.36 + (0.986 * (rig.THIGH + rig.SHIN) - 0.36) * legs
	hip = 0.452 + 0.034 * trunk  # sits as deep leaning forward as leaning back
	fixed_hips(b, hip, ankle[2] - np.sqrt(far**2 - (hip - ankle[1]) ** 2), lean=14 - 34 * trunk, spine=18 - 14 * trunk, head=8 - 14 * trunk, shrug=-3, protract=12 - 26 * arms)
	for side, sx in enumerate(SIGN):
		b.leg(side, vec(sx * 0.10, ankle[1], ankle[2], b.T), vec(sx * 0.12, 1.0, 0.1, b.T), b._rot('x', -38))
	sh = (b.joint('left_shoulder') + b.joint('right_shoulder')) / 2
	x, y = 0.17, 0.70 + 0.03 * arms
	reach = np.sqrt((0.988 * ARM_REACH) ** 2 - (b.joint('left_shoulder')[:, 0] - x) ** 2 - (sh[:, 1] - y) ** 2)
	# In to just in front of the belly, which leaning back pushes forward.
	low, high = b.joint('pelvis'), b.joint('spine3')
	belly = low[:, 2] + (high - low)[:, 2] * (y - low[:, 1]) / (high - low)[:, 1] + 0.175
	z = (sh[:, 2] + reach) * (1 - arms) + belly * arms
	grip(b, x, y, z, pole=(0.45, -0.5, -0.9), thumb=OVERHAND)
	return b


# ── on the move: walking, stepping, hopping ─────────────────────────────────
# Functions of time, not of s. build() appends the mirrored step, so each covers one side.
# Walking stays in the picture: planted feet travel backwards at a constant speed, as on a moving floor.


def clock(seconds: float, fps: float = FPS) -> np.ndarray:
	return np.arange(round(seconds * fps)) / fps


def between(t, start: float, end: float) -> np.ndarray:
	"""0 before, 1 after, easing in between."""
	return ease(np.clip((t - start) / (end - start), 0, 1))


def foot_at(b: Body, side: int, x, z, y, heel, turn=0.0) -> np.ndarray:
	"""Where Body.plant would put the ankle."""
	sx = SIGN[side]
	q = quat.mul(b._rot('y', sx * np.asarray(turn, float)), b._rot('x', heel))
	s = rig.SIDES[side]
	to_ball = np.broadcast_to(rig.REST[rig.J[f'{s}_foot']] - rig.REST[rig.J[f'{s}_ankle']], (b.T, 3))
	return vec(sx * np.asarray(x, float), np.asarray(y, float) + rig.REST[rig.J['left_foot'], 1], z, b.T) - quat.rotate(q, to_ball)


def _leg_room(b: Body, side: int, ankle, stretch: float) -> np.ndarray:
	"""How far the trunk could move up before this leg would be too short."""
	hip = b.joint(f'{rig.SIDES[side]}_hip')
	flat = (hip[:, 0] - ankle[:, 0]) ** 2 + (hip[:, 2] - ankle[:, 2]) ** 2
	return ankle[:, 1] + np.sqrt(np.maximum((stretch * (rig.THIGH + rig.SHIN)) ** 2 - flat, 0.0)) - hip[:, 1]


def hang_dumbbells(b: Body, lag=LAG, forward=0.03) -> None:
	"""Arms straight down with a weight in each hand, trailing the shoulders a little (see lunge)."""
	for side, sx in enumerate(SIGN):
		here, other = (b.joint(f'{n}_shoulder') * m for n, m in ((rig.SIDES[side], 1), (rig.SIDES[1 - side], (-1, 1, 1))))
		late = np.concatenate([other[-lag:], here[:-lag]])
		x, z = late[:, 0] + sx * 0.072, late[:, 2] + forward
		drop = np.sqrt((0.99 * ARM_REACH) ** 2 - (x - here[:, 0]) ** 2 - (z - here[:, 2]) ** 2)
		b.arm(side, np.stack([x, here[:, 1] - drop, z], 1), vec(sx * 0.3, 0.0, -1.0, b.T), vec(*NEUTRAL, b.T))


HEEL_BACK, TOE_AHEAD = 0.131, 0.075  # from the ball of the foot to the edge the heel rolls on, and to the tip of the toes
FOOT_LINE = 13.5  # how far the line from heel to second toe points outwards with no turn; the ankle joint sits off it
# One walking cycle of a foot, in steps: 0 it lands, 1 the other one does. After the average of yt-farmers-walk-1, -2 and -4.
FOOT_PITCH = ((0, -16), (0.09, -9), (0.24, 0), (0.70, 0), (0.82, 3), (0.94, 11), (1.05, 25), (1.15, 42), (1.26, 53), (1.37, 48), (1.50, 29), (1.66, 5), (1.85, -11), (1.94, -17))


def wave(u, mean: float, *parts: tuple[int, float, float]) -> np.ndarray:
	"""A mean plus cosines: (how many per two steps, size, the step at which it peaks). Odd ones change sides with every step."""
	return mean + sum(size * np.cos(np.pi * k * (u - peak)) for k, size, peak in parts)


def gait(t, step: float, stride: float, toe_out=6.0, width=0.082, lean=2.0, spine=4.0, shrug=0.0, protract=0.0, twist=3.0, arms=2.5, stance=1.085) -> Body:
	"""Walking on the spot, one step; build() appends the mirrored one. The left foot lands at 0, the right one at `step`.

	step: seconds. stride: length of a step, in rig units (a leg is 0.79). width: from the midline to the ball of the foot.
	lean, spine: forward bend of the pelvis, and more of it up to the chest. twist: how far the chest turns against the pelvis.
	arms: how far the weights in the hands swing (deg); None leaves the arms to the caller, for walking without a load.
	stance: how long the ball of the foot stays down, in steps; the toes leave a little later. Above 1 there is always a foot on the floor.
	"""
	b = Body(len(t), breath=0.4)
	u = t / step
	big = stride / 0.55  # the turns and the height of a step grow with its length
	ball = rig.REST[rig.J['left_foot'], 1]
	turn = toe_out - FOOT_LINE
	front = 0.5 * stance * stride + 0.036  # where the heel lands, in front of the pelvis

	def pitch_at(c):
		return track(c % 2, 2.0, *((k, v * (big if v > 0 else 1)) for k, v in FOOT_PITCH), soft=0.06)

	def planted(c):
		"""Ball of the foot (z, y) on a floor that moves back at a constant speed: first the heel stays put on it, then the ball."""
		up = np.radians(np.maximum(-pitch_at(c), 0))
		return np.stack([front - stride * c - HEEL_BACK * (1 - np.cos(up)) - ball * np.sin(up), HEEL_BACK * np.sin(up) - ball * (1 - np.cos(up))])

	# In the air: one curve that leaves the floor and meets it again with its speed and acceleration, so nothing jerks.
	ends = []
	for c in (stance, 0.0):
		e = 0.01
		p = planted(c + e * np.arange(3) - 2 * e * (c > 0))
		ends.append((p[:, 2 if c else 0], (p[:, 2] - p[:, 0]) / (2 * e), (p[:, 0] - 2 * p[:, 1] + p[:, 2]) / e**2))
	air = BPoly.from_derivatives([stance, 2], [np.array(e) for e in ends])
	feet = []
	for side in (0, 1):
		c = (u + side) % 2  # steps since this foot landed
		w = np.clip((c - stance) / (2 - stance), 0, 1)
		z, y = np.where(c < stance, planted(c), air(np.maximum(c, stance)).T)
		hump = 64 * (w * (1 - w)) ** 3
		z, y = z + big * hump * (0.003 + 0.08 * (w - 0.5)), y + big * hump * (0.062 - 0.133 * (w - 0.5))
		pitch = pitch_at(c)
		# The toes stay flat until they leave the floor, then straighten.
		toes = np.where(c < 0.5, np.minimum(pitch, 0), pitch * between(c, stance, stance + 0.45))
		feet.append((z, y, pitch, toes))

	body = dict(z=wave(u, 0.0, (2, 0.006, 0.05)), x=wave(u, 0, (1, 0.020, 0.52)),
		lean=wave(u, lean, (2, 1.0 * big, 0.28)), spine=wave(u, spine, (2, 0.5, 0.9)), head=wave(u, 2, (2, 0.8, 0.9)),
		turn=wave(u, 0, (1, -6.3 * big, 0.13)), drop=wave(u, 0, (1, -1.8, 0.40)),
		twist=wave(u, 0, (1, -twist, 0.62)), side=wave(u, 0, (1, 2.6, 0.48)), tilt=wave(u, 0, (1, 1.3, 0.55)),
		shrug=wave(u, shrug, (2, 0.8, 0.75)), protract=protract)
	b.trunk(y=0.0, **body)
	ankles = [foot_at(b, side, width, z, y, pitch, turn) for side, (z, y, pitch, _) in enumerate(feet)]
	# Lowest while both feet are down, highest over the standing leg, and never so high that a knee locks.
	bob = wave(u, 0, (2, 0.0106 * big, 0.54))
	bob += np.min([_leg_room(b, side, a, 0.996) for side, a in enumerate(ankles)] - bob)  # one height for the whole loop
	b.trunk(y=bob, **body)
	for side, (z, y, pitch, toes) in enumerate(feet):
		sx = SIGN[side]
		way = b._rot('y', sx * turn)
		yaw = np.radians(toe_out - 2)
		b.leg(side, foot_at(b, side, width, z, y, pitch, turn), vec(sx * np.sin(yaw), 0.15, np.cos(yaw), b.T), quat.mul(way, b._rot('x', pitch)), quat.mul(way, b._rot('x', toes)))
		if arms is None:
			continue
		# The weights trail the body: forward and back once per step, and a little out to the side with the trunk.
		c = u + side
		hold_weight(b, side, wave(c, 1.0, (1, -0.3 * arms, 0.25), (2, 0.7 * arms, 0.90)), wave(c, 0.0, (1, 1.2, 1.45)))
	return b


def hold_weight(b: Body, side: int, swing, sway=0.0, out=0.075) -> None:
	"""A weight at a straight arm, swung forward and outwards by these angles (deg)."""
	sx = SIGN[side]
	reach = 0.992 * ARM_REACH
	a, swing = np.arcsin(out / reach) + np.radians(sway), np.radians(swing)
	way = vec(sx * np.sin(a), -np.cos(a) * np.cos(swing), np.cos(a) * np.sin(swing), b.T)
	b.arm(side, b.joint(f'{rig.SIDES[side]}_shoulder') + reach * way, vec(sx * 0.3, 0.0, -1.0, b.T), vec(*NEUTRAL, b.T))


def farmers_walk(t):
	"""Even steps under heavy dumbbells, a little slower and shorter than in the clips: tall, shoulders down and back."""
	return gait(t, WALK_STEP, 0.52, shrug=-6, protract=-3)


WALK_STEP = 2 / 3  # seconds


def _smooth(x, width=1.5, repeat=False) -> np.ndarray:
	"""A short blur; repeat: the curve starts over after its end."""
	k = np.exp(-0.5 * (np.arange(-8, 9) / width) ** 2)
	return np.convolve(np.pad(x, 8, mode='wrap' if repeat else 'edge'), k / k.sum(), mode='valid')




SIDE_LUNGE = 2.9


def side_lunge(t):
	"""A big step out with the left leg, the hips back over it while the right leg stays straight, and a push back up.

	Averaged over the four reps of the clip. The hips hardly move while the foot swings out, and the trunk leans away from it;
	most of the way across and down comes after the foot has landed. On the way back the hips are nearly home before it leaves.
	"""
	b = Body(len(t), breath=0.6)
	go = partial(track, t, SIDE_LUNGE)
	out = go((0.14, 0), (0.22, 0.05), (0.32, 0.22), (0.42, 0.48), (0.53, 0.73), (0.64, 0.91), (0.76, 1), (2.22, 1), (2.33, 0.94), (2.44, 0.72), (2.55, 0.40), (2.65, 0.15), (2.76, 0.01), (2.80, 0), soft=0.02)
	lift = go((0.08, 0), (0.16, 0.009), (0.30, 0.026), (0.50, 0.060), (0.64, 0.055), (0.75, 0.011), (0.80, 0), (2.16, 0), (2.25, 0.011), (2.36, 0.032), (2.47, 0.036), (2.65, 0.022), (2.76, 0.009), (2.83, 0), soft=0.02)
	heel = go((0.02, 0), (0.17, 12), (0.32, 12), (0.45, 3), (0.64, -3), (0.80, 0), (1.98, 0), (2.12, -7), (2.24, -5), (2.36, 2), (2.60, 7), (2.82, 0), soft=0.02)
	body = dict(x=go((0.05, 0.0), (0.32, 0.050), (0.42, 0.085), (0.53, 0.145), (0.64, 0.230), (0.74, 0.325), (0.85, 0.425), (1.06, 0.565), (1.27, 0.635), (1.55, 0.660), (1.80, 0.632), (1.91, 0.602), (2.02, 0.550), (2.12, 0.480), (2.23, 0.385), (2.33, 0.285), (2.44, 0.185), (2.55, 0.105), (2.70, 0.032), (2.86, 0.002)),
		z=go((0, 0.045), (0.64, 0.040), (0.85, 0.015), (1.17, -0.065), (1.55, -0.115), (1.80, -0.085), (2.02, -0.025), (2.30, 0.025), (2.70, 0.045)),
		lean=go((0.05, 1), (0.55, 4), (0.74, 8), (0.96, 17), (1.17, 25), (1.55, 30), (1.80, 27), (2.02, 20), (2.23, 11), (2.50, 4), (2.80, 1)),
		spine=go((0, 0), (0.8, 1), (1.55, 4), (2.2, 2), (2.7, 0)), head=go((0, 2), (0.8, 6), (1.55, 11), (2.3, 5), (2.80, 2)), shrug=-2, protract=8,
		side=go((0.02, 0), (0.30, -5), (0.60, -8), (0.80, -7), (1.10, -2), (1.40, 2.5), (1.70, 2.5), (2.00, -1), (2.25, -5), (2.50, -4.5), (2.78, -0.5)),
		twist=go((0, 0), (0.6, 2), (1.0, 3), (1.7, 2.5), (2.2, 5), (2.6, 2), (2.85, 0)))
	b.trunk(y=0.0, **body)
	turn = 12 * np.clip(out, 0, 1)
	up = lift + 0.135 * np.sin(np.radians(np.maximum(-heel, 0)))
	most = np.minimum(_leg_room(b, 1, foot_at(b, 1, 0.10, 0.10, 0.0, 0.0), 0.980), _leg_room(b, 0, foot_at(b, 0, 0.10 + 0.78 * out, 0.10, up, heel, turn), 0.990))
	tall = stand_y(0.10, 0.10, 0.045, 7)
	# The right leg stays nearly straight, so how far the hips are over says how low they are.
	want = go((0.05, tall), (0.45, tall - 0.012), (2.45, tall - 0.020), (2.75, tall))
	b.trunk(y=_smooth(np.minimum(want, most), 1.5) - 0.002, **body)
	b.plant(0, 0.10 + 0.78 * out, 0.10, y=up, heel=heel, turn=turn, knee_out=6 * out)
	b.plant(1, 0.10, 0.10)
	chest = b.world[:, rig.J['spine3']]
	at = lambda x, y, z: quat.rotate(chest, vec(x, y, z, b.T))
	# The hands give a little forward against the hips going back, and come up with the push.
	fwd, rise = go((0.2, 0), (0.8, 0.02), (1.55, 0.050), (2.0, 0.045), (2.6, 0)), go((0.1, 0.030), (0.7, 0.040), (1.5, 0.020), (2.15, 0.065), (2.7, 0.035))
	for side, sx in enumerate(SIGN):
		b.arm(side, b.joint('spine3') + at(sx * 0.035, rise, 0.255 + fwd), at(sx * 1.0, -0.8, -0.1), at(0.0, 1.0, 0.1))
	return b




JACK = 1.0


def beat(t, period: float, *values: float) -> np.ndarray:
	"""A control through evenly spaced values that repeats every period: one averaged rep of a tracked clip."""
	v = np.array([*values, values[0]], float)
	return CubicSpline(np.linspace(0, period, len(v)), v, bc_type='periodic')(t % period)


def jumping_jack(t):
	"""Two small hops per rep: feet apart with the arms overhead, and together with the arms down.

	The curves are averaged over 13 reps in two clips, which agree to a frame or two. The arms never wait for the feet: they are at their lowest and highest
	while the knees give after a landing, and already on their way before the feet leave the floor.
	"""
	b = Body(len(t), breath=0)
	go = partial(beat, t, JACK)
	p = t / JACK * 28
	# In the air from 2.6 to 11.0 and from 16.8 to 25.2 of 28.
	open_ = between(p, 2.6, 10.8) - between(p, 16.8, 25.0)
	air = [np.clip((p - a) / 8.4, 0, 1) for a in (2.6, 16.8)]
	lift = 0.068 * sum(4 * u * (1 - u) for u in air)
	flex = go(43, 37, 25, 14, 8, 8, 9, 10, 11, 13, 16, 23, 31, 37, 38, 32, 22, 13, 8, 8, 8, 10, 12, 14, 18, 25, 34, 41)
	heel = go(11, 17, 28, 36, 37, 34, 30, 27, 25, 23, 19, 14, 9, 5, 4, 6, 11, 20, 26, 27, 28, 29, 30, 30, 28, 23, 15, 9)
	x, turn = 0.085 + 0.275 * open_, 3 + 8 * open_
	body = dict(z=0.045, lean=go(5, 4, 2, 1, 1, 3, 6, 6, 4, 2, 1, 1, 2, 4), spine=go(2, 1, 0, -1, -2, -2, -2, -3, -2, 0, 1, 2), head=2,
		shrug=go(-4, -3, -1, 2, 6, 12, 18, 20, 17, 11, 5, 2, -1, -3))
	b.trunk(y=0.0, **body)
	ankle = foot_at(b, 0, x, 0.10, lift, heel, turn)
	hip = b.joint('left_hip')
	long = np.sqrt(rig.THIGH**2 + rig.SHIN**2 + 2 * rig.THIGH * rig.SHIN * np.cos(np.radians(flex)))
	b.trunk(y=_smooth(ankle[:, 1] + np.sqrt(long**2 - (hip[:, 0] - ankle[:, 0]) ** 2 - (hip[:, 2] - ankle[:, 2]) ** 2) - hip[:, 1], 0.55, repeat=True), **body)
	yaw = np.radians(rig.TOE_OUT + turn)
	for side, sx in enumerate(SIGN):
		flat = b._rot('y', sx * turn)
		# In the air the toes point with the foot, on the floor they stay flat.
		droop = b._rot('x', 0.7 * heel * np.clip(lift / 0.03, 0, 1))
		b.leg(side, foot_at(b, side, x, 0.10, lift, heel, turn), vec(sx * np.sin(yaw), 0.15, np.cos(yaw), b.T), quat.mul(flat, b._rot('x', heel)), quat.mul(flat, droop))
	# The arm's angle from hanging, and how much of its length is left by the bent elbow.
	a = np.radians(go(13, 20, 34, 52, 73, 95, 118, 141, 163, 182, 190, 185, 167, 145, 117, 94, 72, 52, 33, 19))
	reach = ARM_REACH * go(0.97, 0.97, 0.975, 0.98, 0.985, 0.985, 0.985, 0.98, 0.965, 0.95, 0.945, 0.95, 0.965, 0.975, 0.98, 0.985, 0.98, 0.98, 0.975, 0.97)
	ahead = go(0.08, 0.08, 0.07, 0.06, 0.05, 0.05, 0.06, 0.08, 0.09, 0.08, 0.06, 0.05, 0.04, 0.03, 0.01, -0.01, -0.02, -0.01, 0.01, 0.05)
	out = np.clip((a - 1.0) / 2.0, 0, 1)
	for side, sx in enumerate(SIGN):
		palm = b.joint(f'{rig.SIDES[side]}_shoulder') + reach[:, None] * unit(vec(sx * np.sin(a), -np.cos(a), ahead, b.T))
		b.arm(side, palm, vec(sx * (0.2 + 0.9 * out), -0.35 - 0.3 * np.sin(a), -1.0 + 0.6 * out, b.T), vec(0.0, np.sin(a), np.cos(a), b.T))
	return b


CLIMB = 0.6


def mountain_climber(t):
	"""A high plank on fixed hands; the legs change places in a quick even rhythm.

	Averaged over the leg changes of the clip. The front leg shoots back first and the other one only follows when it is half way,
	so the feet pass with a small hop. The front foot doesn't touch the floor. The clip's hips are higher; ours stay low and level,
	just high enough for a knee to pass under the body.
	"""
	still = push_up(np.zeros(1), width=0.21, top=70.6)
	b = Body(len(t), breath=0)
	u = t / CLIMB
	out, in_ = between(u, 0.02, 0.76), between(u, 0.30, 1.0)
	mid = np.sin(np.pi * np.clip(u, 0, 1)) ** 2  # between two landings
	# The weight goes over the leg that is behind; hips and shoulders give a little as it lands.
	body = dict(x=-0.016 * np.cos(np.pi * (u - 0.05)), lean=77.5 + 1.0 * mid, spine=1, head=72, protract=8, shrug=-4)
	b.trunk(y=0.0, z=0.0, **body)
	ahead = still.joint('left_shoulder')[0, 2] - 0.012 + 0.014 * mid - b.joint('left_shoulder')[:, 2]
	# As high as the arms, as straight as in the push-up, let the shoulders be.
	long, high = np.linalg.norm(still.joint('left_shoulder')[0] - still.palm[0][0]) - 0.002, []
	for side, name in enumerate(rig.SIDES):
		gap = b.joint(f'{name}_shoulder') + vec(0, 0, ahead, b.T) - still.palm[side][0]
		high.append(np.sqrt(long**2 - gap[:, 0] ** 2 - gap[:, 2] ** 2) - gap[:, 1])
	b.trunk(y=np.min(high, axis=0), z=ahead, **body)
	hip = float(b.joint('left_hip')[:, 2].mean())
	back, front = -0.780, hip - 0.145
	for side, sx in enumerate(SIGN):
		way = 1 - out if side == 0 else in_
		heel = 72 + (-8 * between(u, 0.45, 0.72) + 6 * between(u, 0.76, 1.0) if side == 0 else -2 + 14 * between(u, 0.0, 0.42) - 12 * between(u, 0.5, 1.0))
		x, y, z = 0.085 + 0.012 * way, 0.010 + 0.110 * (1 - np.maximum(1 - way, 0) ** 1.8), back + (front - back) * way
		ankle = foot_at(b, side, x, z, y, heel)
		off = np.clip(y / 0.06 - 0.17, 0, 1)
		b.leg(side, ankle, vec(sx * (0.15 + 0.12 * way), -1.0 + 0.75 * way, 1.2 * way, b.T), b._rot('x', heel), b._rot('x', 48 * off))
		b.arm(side, np.tile(still.palm[side][0], (b.T, 1)), vec(sx * 0.8, 0.35, -0.9, b.T), vec(-sx * 1.0, 0.0, 0.0, b.T), hand=vec(sx * 0.05, 0.0, 1.0, b.T))
	return b


CLEAN = 6.05


def _slow_press(t):
	"""The clip's own time, which passes at about half its speed while the bar goes overhead: there the filmed man is too quick to follow."""
	own = np.linspace(0, 5.6, 5601)
	slow = between(own, 1.64, 1.82) - between(own, 2.14, 2.34)
	shown = np.r_[0, np.cumsum(1 + slow[1:])] * 0.001
	return np.interp(t, shown * CLEAN / shown[-1], own)


def clean_and_press(t):
	"""From the floor to the shoulders in one pull, caught in a quarter squat, and out of it straight overhead.

	Order, pace and the depth of the catch follow yt-clean-and-press-1: after the catch there is no standing about, and on the
	way down he stands tall with the bar at the thighs before he sets it down. Only the press is slower than filmed."""
	b = Body(len(t), breath=0)
	t = _slow_press(t)
	go = partial(track, t, 5.6, soft=0.045)
	tall = stand_y(0.16, 0.10, 0.045, 6)
	b.trunk(y=go((0.0, 0.645), (0.12, 0.648), (0.50, 0.785), (0.80, tall + 0.010), (1.06, 0.800), (1.30, 0.745), (1.62, 0.850), (1.84, tall + 0.006), (2.65, tall), (3.08, tall - 0.055), (3.35, tall - 0.004), (3.95, tall), (4.40, 0.815), (4.95, 0.665), (5.30, 0.645)),
		z=go((0.0, -0.185), (0.12, -0.185), (0.50, -0.165), (0.80, 0.045), (1.06, 0.015), (1.30, -0.010), (1.62, 0.030), (1.84, 0.045), (3.95, 0.045), (4.40, -0.150), (4.95, -0.185)),
		lean=go((0.0, 64), (0.12, 63), (0.50, 50), (0.80, -4), (1.06, 4), (1.30, 8), (1.62, 0), (1.90, -4), (2.20, 0), (2.65, 0), (3.08, -3), (3.5, -2), (3.95, 2), (4.40, 46), (4.95, 63)),
		spine=go((0, 5), (0.50, 3), (0.80, -3), (1.30, 1), (1.85, -3), (2.20, 0), (3.08, -3), (3.95, 0), (4.95, 5)), head=go((0, 34), (0.12, 34), (0.50, 26), (0.80, -2), (1.30, -4), (1.80, -9), (2.15, 2), (2.65, 2), (3.0, -8), (3.5, 2), (3.95, 4), (4.40, 25), (4.95, 34)),
		shrug=go((0, -3), (0.60, -2), (0.84, 15), (1.10, 3), (1.60, 1), (2.15, 22), (2.65, 22), (3.08, 1), (3.95, -4)), protract=go((0, 0), (1.12, 8), (1.60, 6), (2.15, 0), (3.08, 5), (3.6, 0)))
	heel = np.maximum(go((0.60, 0), (0.80, 20), (0.98, 0), (1.66, 0), (1.84, 9), (2.06, 0)), 0)
	stand(b, x=0.16, heel=heel, knee_out=go((0, 2), (0.8, 0), (1.30, 4), (1.84, 0), (4.0, 0)))
	x = 0.27
	z = go((0.0, 0.085), (0.12, 0.085), (0.50, 0.110), (0.74, 0.155), (0.92, 0.215), (1.10, 0.175), (1.30, 0.160), (1.62, 0.168), (2.02, 0.060), (2.20, 0.012), (2.65, 0.012), (2.85, 0.10), (3.08, 0.170), (3.28, 0.195), (3.46, 0.205), (3.66, 0.165), (3.95, 0.160), (4.40, 0.110), (4.95, 0.085))
	low = np.maximum(hang_y(b, x, z, 0.992), props.PLATE_RADIUS / figure.UNIT)
	i = int(np.argmin(np.abs(t - 2.4)))
	top = hang_top_at(b, i, x, 0.012)
	# On the shoulders the bar goes wherever they go.
	rack = b.joint('left_shoulder')[:, 1] + 0.070
	over = go((0.64, 0.84), (0.82, 1.04), (1.00, 1.31), (1.10, 1.28), (1.60, 1.28), (1.80, 1.46), (2.16, top), (2.65, top), (3.02, 1.42), (3.22, 1.36), (3.46, 1.06), (3.68, 0.84))
	racked = between(t, 1.00, 1.14) - between(t, 1.62, 1.80) + between(t, 2.90, 3.06) - between(t, 3.10, 3.26)
	high = over * (1 - racked) + rack * racked
	arms = between(t, 0.66, 0.86) - between(t, 3.42, 3.68)  # 0: hanging, 1: the arms carry
	y = low * (1 - arms) + high * arms
	pole = (go((0, 0.4), (0.62, 0.5), (0.86, 1.0), (1.00, 1.0), (1.14, 0.4), (1.60, 0.4), (2.10, 1.0), (2.65, 1.0), (3.05, 0.4), (3.22, 0.7), (3.42, 1.0), (3.72, 0.4)),
		go((0, 0.0), (0.62, 0.0), (0.86, 0.7), (1.00, 0.0), (1.14, -1.0), (1.60, -1.0), (2.10, -0.2), (2.65, -0.2), (3.05, -1.0), (3.22, -0.7), (3.42, 0.3), (3.72, 0.0)),
		go((0, -1.0), (0.62, -1.0), (0.86, -0.4), (1.00, -0.15), (1.14, 0.25), (1.60, 0.2), (2.10, -0.25), (2.65, -0.25), (3.05, 0.15), (3.22, -0.2), (3.42, -0.5), (3.72, -1.0)))
	grip(b, x, y, z, pole=pole, thumb=OVERHAND)
	return b


# ── jumps and floor work ─────────────────────────────────────────────────────


def flight(t, period: float, *knots: tuple[float, float, float]) -> np.ndarray:
	"""A control through (time, value, speed) knots that repeats: for bodies that leave the ground at a given speed."""
	at, v, d = np.array(knots, float).T
	return CubicHermiteSpline(np.concatenate([at - period, at, at + period]), np.tile(v, 3), np.tile(d, 3))(t)


JUMP_SQUAT, JUMP_SQUAT_FPS = 2.9, 60  # two jumps; the arms and the landing are too quick for 30 frames a second

# Two jumps in a row from yt-jump-squat-1, 4 % slower: time, height and depth of the pelvis, lean, head, upper arms and forearms
# (forward of hanging), hands from the midline. Placed so that the centre of mass falls freely in the air and the push is even.
_JUMP_SQUAT = np.array([
	(0.000, 0.425, -0.193, 35, -1, 51, 162, 0.10), (0.100, 0.477, -0.202, 33, -2, 55, 111, 0.15), (0.200, 0.601, -0.185, 29, -5, 37, 57, 0.27),
	(0.283, 0.726, -0.133, 25, -8, 5, 21, 0.36), (0.400, 0.908, -0.018, 18, -6, -31, -26, 0.36), (0.467, 1.012, 0.037, 10, -3, -39, -35, 0.33),
	(0.600, 1.149, 0.051, 4, 0, -30, -21, 0.30), (0.800, 1.050, 0.021, 5, 1, -13, 3, 0.30), (0.850, 0.975, -0.002, 8, 1, -6, 12, 0.29),
	(0.917, 0.902, -0.051, 13, 2, 5, 27, 0.27), (1.000, 0.806, -0.112, 19, 2, 19, 48, 0.22), (1.200, 0.574, -0.186, 33, 4, 38, 129, 0.11),
	(1.400, 0.428, -0.191, 33, -1, 48, 171, 0.10), (1.500, 0.456, -0.198, 32, -2, 50, 136, 0.13), (1.600, 0.566, -0.187, 30, -4, 42, 69, 0.23),
	(1.700, 0.709, -0.127, 26, -8, 6, 22, 0.33), (1.800, 0.860, -0.025, 21, -6, -28, -22, 0.34), (1.900, 1.013, 0.063, 11, 0, -39, -33, 0.30),
	(2.000, 1.137, 0.074, 6, 3, -31, -22, 0.29), (2.117, 1.168, 0.063, 3, 4, -20, -7, 0.28), (2.200, 1.113, 0.052, 3, 5, -14, 1, 0.28),
	(2.250, 1.050, 0.038, 4, 5, -10, 8, 0.28), (2.300, 0.970, 0.012, 7, 5, -5, 15, 0.28), (2.350, 0.910, -0.026, 10, 3, 1, 24, 0.26),
	(2.400, 0.852, -0.067, 14, 2, 7, 34, 0.24), (2.600, 0.612, -0.175, 30, 3, 28, 102, 0.13), (2.800, 0.443, -0.190, 35, -1, 47, 167, 0.10)])


def jump_squat(t, shallow=0.0):
	"""From a squat straight up, both feet off the floor, and softly back into the next squat: two jumps that differ a little.

	In the air from 0.46 to 0.84 and from 1.89 to 2.29. Hips and knees open almost together, the hips a little ahead, the heels last. The
	landing is on the balls of the feet, with the heels down 0.08 later; the trunk has folded before the knees are fully bent.
	shallow: the share of the depth that is left out."""
	b = Body(len(t), breath=0)
	go = partial(track, t, JUMP_SQUAT, soft=0.008)
	at = _JUMP_SQUAT[:, 0]
	ride = CubicSpline(np.concatenate([at - JUMP_SQUAT, at, at + JUMP_SQUAT]), np.tile(_JUMP_SQUAT[:, 1:], (3, 1)))
	y, z, lean, head = ride(t)[:, :4].T
	y, z, lean = y + shallow * 0.06 * np.logaddexp(0, (0.90 - y) / 0.06), z * (1 - 0.6 * shallow), lean * (1 - 0.4 * shallow)
	deep = np.clip(lean / 35, 0, 1)
	body = dict(z=z, lean=lean, spine=lean / 6, head=head, twist=-3 * deep, shrug=go((0.0, 0), (0.30, 1), (0.50, 6), (0.75, 2), (1.0, -2), (1.75, 1), (1.93, 6), (2.18, 2), (2.45, -2)),
		x=go((0.0, -0.004), (0.25, -0.007), (0.60, 0.007), (1.0, -0.002), (1.35, 0.003), (1.65, -0.007), (2.1, 0.004), (2.5, -0.001)))
	heel = np.maximum(go((0.0, 0), (0.365, 0), (0.417, 12), (0.45, 27), (0.517, 40), (0.75, 34), (0.833, 21.5), (0.90, 3), (0.93, 0), (1.78, 0), (1.833, 7), (1.90, 32), (2.0, 40), (2.233, 29), (2.30, 15), (2.35, 3), (2.383, 0)), 0)
	# Off the floor the feet are where the knees leave them, and around take-off and landing the knees set the height of the hips:
	# legs that are almost straight would turn a millimetre into several degrees.
	knee = np.radians(go((0.0, 125), (0.333, 69.6), (0.40, 44.1), (0.483, 13), (0.517, 9.6), (0.65, 9.2), (0.783, 9.4), (0.817, 12.4), (0.90, 37.7), (0.967, 59.5), (1.40, 125),
		(1.767, 69.0), (1.833, 44.1), (1.917, 13), (1.95, 9.8), (2.10, 9.2), (2.217, 9.3), (2.267, 14.2), (2.35, 42.6), (2.417, 64.1), (2.85, 125)))
	leg = np.sqrt(rig.THIGH**2 + rig.SHIN**2 + 2 * rig.THIGH * rig.SHIN * np.cos(knee)) / (rig.THIGH + rig.SHIN)
	aloft = ((t > 0.455) & (t < 0.85)) | ((t > 1.89) & (t < 2.30))
	b.trunk(y=0.0, **body)
	room = np.mean([_leg_room(b, side, foot_at(b, side, 0.21, 0.10, 0.0, heel, 8), leg) for side in (0, 1)], axis=0)
	near = between(t, 0.36, 0.43) - between(t, 0.87, 0.95) + between(t, 1.79, 1.86) - between(t, 2.32, 2.40)
	y = _smooth(np.where(aloft & (y > room), y, y + (room - y) * near), 1.2, repeat=True)
	air = np.where(aloft, np.maximum(y - room, 0.0), 0.0)
	b.trunk(y=y, **body)
	# As Body.plant(), but in the air the toes hang in line with the foot.
	yaw, limp = np.radians(rig.TOE_OUT + 8 + 5 * deep), 0.75 * np.clip(air / 0.04, 0, 1)
	for side, sx in enumerate(SIGN):
		flat = b._rot('y', sx * 8)
		b.leg(side, foot_at(b, side, 0.21, 0.10, air, heel, 8), vec(sx * np.sin(yaw), 0.15, np.cos(yaw), b.T), quat.mul(flat, b._rot('x', heel)), quat.mul(flat, b._rot('x', heel * limp)))
	out = np.radians(go((0.0, 17), (0.15, 16), (0.30, 22), (0.42, 17), (0.75, 12.5), (1.17, 13.5), (1.72, 21), (1.83, 16), (2.33, 13)))
	for side, sx in enumerate(SIGN):
		# The right arm is a moment ahead of the left.
		upper, fore, wide = ride((t + 0.012 * side) % JUMP_SQUAT)[:, 4:].T
		upper, fore = np.radians(upper), np.radians(fore)
		sh = b.joint(f'{rig.SIDES[side]}_shoulder')
		elbow = sh + UPPER_ARM * vec(sx * np.sin(out), -np.cos(upper) * np.cos(out), np.sin(upper) * np.cos(out), b.T)
		across = np.clip((b.pos[:, 0, 0] + sx * wide - elbow[:, 0]) / FOREARM, -0.7, 0.7)
		flat = np.sqrt(1 - across**2)
		palm = elbow + 0.995 * FOREARM * np.stack([across, -np.cos(fore) * flat, np.sin(fore) * flat], 1)
		b.arm(side, palm, elbow - sh - 0.5 * (palm - sh), vec(-sx * 0.25, np.sin(fore), np.cos(fore), b.T))
	return b


BURPEE = 116 / 30  # as filmed
BURPEE_LOOP = 238 / 60  # with the higher jump

# The body after yt-burpee-2, the average of its reps, 4 % slower: time, height and depth of the pelvis, lean, spine, head.
# Between 1.00 and 2.27 push_up() does the push-up. The hips stay high over the hands while the feet are in the air.
_BURPEE = np.array([
	(0.00, 0.959, 0.039, 13, 7, 18), (0.20, 0.896, -0.027, 35, 20, 29), (0.30, 0.823, -0.032, 47, 26, 34),
	(0.40, 0.796, 0.009, 64, 28, 42), (0.50, 0.810, 0.088, 92, 25, 56), (0.57, 0.798, 0.128, 110, 23, 65),
	(0.60, 0.782, 0.129, 110, 21, 69), (0.70, 0.655, 0.078, 94, 15, 72), (0.80, 0.499, 0.012, 77, 6, 66),
	(0.83, 0.460, 0.001, 74, 3, 66), (0.93, 0.426, 0.018, 70, -1, 68), (1.00, 0.431, 0.028, 70, -1, 70),
	(2.27, 0.417, 0.032, 72, -1, 70), (2.37, 0.482, -0.007, 77, 3, 72), (2.40, 0.523, -0.022, 81, 7, 73),
	(2.47, 0.639, -0.025, 93, 15, 76), (2.57, 0.759, 0.003, 107, 22, 76), (2.67, 0.761, 0.013, 106, 25, 63),
	(2.73, 0.719, -0.001, 99, 26, 50), (2.80, 0.731, -0.021, 88, 27, 37),
	(2.87, 0.765, -0.038, 73, 27, 27), (3.00, 0.818, -0.046, 54, 25, 11), (3.17, 0.879, -0.024, 27, 16, -4),
	(3.27, 0.951, -0.002, 17, 9, -1), (3.33, 0.991, 0.012, 13, 5, 2), (3.43, 1.070, 0.028, 9, 2, 5),
	(3.53, 1.075, 0.042, 6, -1, 6), (3.60, 1.028, 0.051, 5, -1, 7), (3.63, 0.990, 0.056, 5, -1, 7),
	(3.67, 0.966, 0.059, 5, 0, 9), (3.77, 0.958, 0.058, 8, 3, 14)])


def burpee(t):
	"""Down to the hands, the feet jump back, one push-up, the feet jump in, and up into the air with the arms overhead.

	Hands down at 0.58, feet back at 0.82, lowest at 1.70, feet off at 2.41 and in at 2.69, hands off at 2.74.

	He who was filmed only hops, 0.32 s in the air. Here he drives up in a third of a second and flies for 0.55 s, 37 cm high: from the hands'
	leaving on the filmed pose runs on its own time. The times below are the filmed ones."""
	real, up, land = t, 3.22, 3.77
	t = PchipInterpolator((0, 1, 2.60, 2.90, up, land, BURPEE_LOOP), (0, 1, 2.60, 2.90, 3.35, 3.67, BURPEE))(real)
	b = Body(len(t), breath=0)
	go = partial(track, t, BURPEE, soft=0.012)
	at = _BURPEE[:, 0]
	y, z, lean, spine, head = CubicSpline(np.concatenate([at - BURPEE, at, at + BURPEE]), np.tile(_BURPEE[:, 1:], (3, 1)))(t).T
	# The hips in real time: they sink a little under the feet that have come in, the legs push them up, in the air the body only falls, and the
	# legs take up the landing while the trunk already folds into the next one. How the force on the floor comes and goes is that of a jump:
	# it grows soon, is greatest in the last third and fades as the legs straighten; landing, it is greatest early and fades slowly.
	g, off_at, on_at = 9.81 / figure.UNIT, 1.012, 0.988
	rise, fall = ((on_at - off_at) / (land - up) + k * g * (land - up) / 2 for k in (1, -1))
	w = np.linspace(0, 1, 801)

	def legs(push, weight, seconds, before, after):
		"""Seconds, way and speed while the legs push: from one speed to another."""
		push = push * (after - before + g * np.mean(weight) * seconds) / (np.mean(push) * seconds)
		speed = before + cumulative_trapezoid(push - g * weight, w * seconds, initial=0)
		return w * seconds, cumulative_trapezoid(speed, w * seconds, initial=0), speed

	drive, way, _ = legs(w * (1 - w) ** 0.7, w**8, 0.34, 0.0, rise)
	give, sunk, _ = legs(w * (1 - w) ** 1.8, (1 - w) ** 10, 0.30, fall, 0.0)
	low, deep, end = off_at - way[-1], on_at + sunk[-1], land + give[-1] - BURPEE_LOOP
	table = CubicSpline(np.concatenate([at - BURPEE, at, at + BURPEE]), np.tile(_BURPEE[:, 1], 3))
	after = np.where(real < up - drive[-1] - 1, real + BURPEE_LOOP, real)  # seconds, the landing in one piece
	y = np.select([(real >= 0.60) & (real <= 2.50), (real > 2.50) & (real < up - drive[-1]), (real >= up - drive[-1]) & (real < up), (real >= up) & (real < land), after < land + give[-1]], [
		y, CubicHermiteSpline((2.50, up - drive[-1]), (table(2.50), low), (table(2.50, 1), 0.0))(real), low + np.interp(real - up + drive[-1], drive, way),
		off_at + rise * (real - up) - g * (real - up) ** 2 / 2, on_at + np.interp(after - land, give, sunk)],
		CubicHermiteSpline((end, 0.60), (deep, table(0.60)), (0.0, table(0.60, 1)))(real))
	calm = between(real, 2.50, 2.62) - between(real, 2.86, 3.08) + (real < 0.72) * (1 - between(real, 0.60, 0.72)) * between(after, land + 0.24, land + 0.32)
	y = y + calm * (gaussian_filter1d(y, 2.5, mode='wrap') - y)  # no corners where one piece meets the next
	depth = go((1.00, 0), (1.17, 0.088), (1.33, 0.468), (1.53, 0.913), (1.70, 1), (1.80, 0.968), (2.00, 0.692), (2.20, 0.12), (2.31, 0))
	down = push_up(depth, width=0.22, top=70.9, elbows=(0.6, 0.4, -1.0))
	plank = between(t, 0.86, 1.04) - between(t, 2.17, 2.33)
	mix = lambda a, c: a * (1 - plank) + c * plank
	pelvis = down.joint('pelvis')
	body = dict(z=mix(z, pelvis[:, 2]), lean=mix(lean, keys(depth, 70.9, (70.9 + 178.0) / 3 - 4.7, 89.0)), spine=mix(spine, keys(depth, -1, 1)), head=mix(head, keys(depth, 70, 80)),
		protract=go((0.05, 0), (0.45, 7), (1.10, 7), (1.70, -6), (2.25, 7), (2.80, 6), (3.15, 0)), shrug=go((0.05, -2), (0.80, -4), (2.75, -4), (3.15, 0), (3.45, 14), (3.60, 12), (3.80, 0)))
	# The feet by their balls: at 0.13 under the body, at -0.828 in the plank, and low over the floor in between.
	back = go((0.55, 0), (0.60, 0.15), (0.65, 0.47), (0.70, 0.74), (0.80, 0.975), (0.83, 1), (2.41, 1), (2.47, 0.831), (2.60, 0.247), (2.67, 0.03), (2.69, 0))
	back = gaussian_filter1d(back, 1.0, mode='wrap')
	high = go((0.57, 0), (0.63, 0.052), (0.70, 0.085), (0.77, 0.056), (0.83, 0.012), (2.41, 0.012), (2.49, 0.056), (2.57, 0.056), (2.69, 0))
	u = np.clip((real - up) / (land - up), 0, 1)
	high = high + g * (land - up) ** 2 / 2 * u * (1 - u)
	high = gaussian_filter1d(high, 1.5, mode='wrap')  # the feet take a moment to leave the floor and to meet it
	heel = go((0.00, 0), (0.50, 0), (0.57, 12), (0.67, 43), (0.77, 57), (0.85, 70), (1.00, 74), (2.42, 74), (2.49, 58), (2.57, 33), (2.67, 8), (2.75, 4), (3.08, 4), (3.22, 12), (3.35, 42), (3.42, 52), (3.55, 40), (3.67, 27), (3.74, 8), (3.81, 0))
	wide, turn = 0.16 - 0.075 * back, 8 * (1 - back)
	ankle = [foot_at(b, side, wide, 0.130 - 0.958 * back, high, heel, turn) for side in (0, 1)]
	b.trunk(y=0.0, **body)
	b.trunk(y=np.minimum(mix(y, pelvis[:, 1]), np.where(plank > 0, 9.0, _leg_room(b, 0, ankle[0], 0.997))), **body)
	off = 0.6 * np.clip(high / 0.04 - 0.31, 0, 1)
	for side, sx in enumerate(SIGN):
		b.leg(side, ankle[side], unit(vec(sx * 0.35, 0.15, 1.0, b.T) * (1 - back)[:, None] + vec(sx * 0.15, -1.0, 0.3, b.T) * back[:, None]),
			quat.mul(b._rot('y', sx * turn), b._rot('x', heel)), quat.mul(b._rot('y', sx * turn), b._rot('x', heel * off)))
	# The hands: falling past the knees to the floor, then thrown forward and overhead. He only takes them to his head.
	floor = between(t, 0.36, 0.585) - between(t, 2.74, 2.92)
	swing = np.radians(track(t, BURPEE, (0.03, 10), (0.20, -14), (0.35, -6), (0.57, 12), (2.77, 12), (3.00, 24), (3.10, 56), (3.20, 100), (3.30, 142), (3.40, 166), (3.50, 172), (3.58, 166), (3.67, 128), (3.77, 70), soft=0.02))
	bend = (between(t, 0.26, 0.585) - between(t, 2.74, 3.02))[:, None]
	reach = go((0.00, 0.84), (0.15, 0.94), (0.40, 0.97), (2.80, 0.97), (3.00, 0.92), (3.20, 0.86), (3.32, 0.88), (3.48, 0.97), (3.56, 0.96), (3.70, 0.80), (3.78, 0.78)) * ARM_REACH
	for side, sx in enumerate(SIGN):
		sh = b.joint(f'{rig.SIDES[side]}_shoulder')
		way = unit(vec(sx * 0.14, -np.cos(swing), np.sin(swing), b.T))
		f = floor[:, None]
		palm = (sh + reach[:, None] * way) * (1 - f) + down.palm[side][0] * f
		# Reaching for the floor and leaving it, no further than the arm is long with the wrist bent back.
		palm = np.where(f < 1, sh + np.minimum(np.linalg.norm(palm - sh, axis=-1), (0.985 - 0.055 * floor) * ARM_REACH)[:, None] * unit(palm - sh), palm)
		palm = gaussian_filter1d(palm, 1.5, axis=0, mode='wrap')
		over = np.clip(np.degrees(swing) / 90, 0, 1) * (1 - floor)  # elbows out to the sides as the arms go up
		b.arm(side, palm, vec(sx * (0.6 + 0.6 * over), 0.4 * floor - 0.5 * over, -1.0 + 0.9 * over, b.T),
			unit(vec(-sx * 0.35, np.sin(swing), np.cos(swing), b.T) * (1 - bend) + vec(-sx * 1.0, 0.0, 0.0, b.T) * bend), hand=unit(way * (1 - bend) + vec(sx * 0.05, 0.0, 1.0, b.T) * bend))
	return b


ROPE, ROPE_FPS = 32 / 60, 60  # seconds per turn; at 30 frames a second the rope would leap 22 degrees each


def jump_rope(t):
	"""Two low jumps on the balls of the feet, one turn of the rope each, that differ a little; the wrists turn the rope."""
	b = Body(len(t), breath=0)
	g, high = 9.81 / figure.UNIT, 0.065 / figure.UNIT
	aloft = np.sqrt(8 * high / g)  # seconds in the air
	down = ROPE - aloft
	c = (t + down / 2) % ROPE  # seconds since landing; the loop starts at the lowest point
	v = g * aloft / 2
	u = np.clip((c - down) / aloft, 0, 1)
	air = high * 4 * u * (1 - u)
	# The floor pushes back quickly but not at once, as much as it takes to send the body up again: where that leaves it.
	w = np.linspace(0, 1, 601)
	push = np.sin(np.pi * w) ** 0.6
	push *= g * ROPE / down / push.mean()
	speed = -v + cumulative_trapezoid(push - g, w * down, initial=0)
	y = np.where(c > down, air, np.interp(c, w * down, cumulative_trapezoid(speed, w * down, initial=0)))
	tall = stand_y(0.08, 0.10, 0.045, 14, 3) + 0.042
	go = partial(track, c, ROPE, soft=0.018)
	turn = 2 * np.pi * t / ROPE  # 0: lowest, pi: highest
	sway, late = np.sin(turn / 2 + 0.4), np.sin(turn / 2 - 0.5)  # once in two jumps
	heel = go((0.0, 36), (0.05, 23), (0.5 * down, 4), (down - 0.07, 21), (down, 43), (down + 0.4 * aloft, 49), (ROPE - 0.04, 44))
	# The hips go back as the knees bend; the trunk gives a moment after the legs, the head after the trunk.
	b.trunk(x=0.005 * sway, y=tall + y, z=0.030 - 0.016 * np.cos(turn), lean=5 + 2.6 * np.cos(turn - 0.25), spine=2 + 2.2 * np.cos(turn - 0.7) + 0.5 * late,
		head=3 + 2.4 * np.cos(turn - 1.1) + 0.8 * late, shrug=-1 - 2.6 * np.cos(turn - 0.9), protract=2 + 1.0 * np.cos(turn - 0.6), side=0.9 * sway, twist=1.2 * late, tilt=0.7 * late)
	for side in (0, 1):
		b.plant(side, 0.08, 0.10, y=air, heel=heel + SIGN[side] * 1.2 * sway)
	# The hands ride along with about half of the jump and draw small circles ahead of the rope.
	chest = b.joint('spine3')
	for side, sx in enumerate(SIGN):
		w = turn + 0.35
		palm = vec(sx * (0.368 + 0.008 * np.cos(turn)) + chest[:, 0], tall - 0.015 + 0.50 * (y - y.mean()) + 0.020 * np.cos(w) + sx * 0.003 * late, 0.215 + 0.022 * np.sin(w), b.T)
		b.arm(side, palm, vec(sx * 0.10, -0.6, -1.0, b.T), vec(sx * 1.0, -0.10, 0.10 + 0.10 * np.sin(w), b.T))
	return b


def single_leg_squat(t):
	"""All the way down on the left leg, the right one straight out in front, the arms forward for balance.

	As filmed, the free leg swings forward first and the knee follows; the arms give a little with every change of direction."""
	b = Body(len(t), breath=0)
	c = _filmed('single-leg-squat', t)
	deep = between(c['knee'], 10, 132)
	_one_leg_down(b, c, (0.055, 0.10, 2), lean=3, spine=2, head=4, tuck=0.24, fold=1.05, x=0.055, shrug=0, protract=4 + 6 * deep)
	b.plant(0, 0.055, 0.10, turn=2, knee_out=2 * deep)
	hip = b.joint('right_hip')
	free = (c['free'] - c['free'].min()) / np.ptp(c['free'])
	a = np.radians(22 + 69 * free)
	b.leg(1, hip + 0.991 * (rig.THIGH + rig.SHIN) * unit(vec(-0.01, -np.cos(a), np.sin(a), b.T)), vec(0.0, 1.0, 0.4, b.T), b._rot('x', -17 - 65 * free))
	for side, sx in enumerate(SIGN):
		sh = b.joint(f'{rig.SIDES[side]}_shoulder')
		lift = -0.10 + 0.18 * _smooth(deep, 2.0, repeat=True) + (np.roll(sh[:, 1], LAG) - sh[:, 1]) / ARM_REACH
		b.arm(side, sh + 0.965 * ARM_REACH * unit(vec(-sx * 0.16, lift, 1.0, b.T)), vec(sx * 0.8, -0.8, 0.0, b.T), vec(-sx * 0.5, 1.0, 0.0, b.T))
	return b


def v_up(s):
	"""From lying stretched out, straight legs and trunk fold up together until the hands reach for the feet."""
	b = Body(len(s))
	b.trunk(y=keys(s, SIT + 0.006, SIT + 0.028), z=0.0, lean=keys(s, -89, -50), spine=keys(s, 0, 30), head=keys(s, -88, -4), shrug=keys(s, 2, -2), protract=keys(s, 0, 14))
	a = np.radians(keys(s, 2, 54))
	for side, sx in enumerate(SIGN):
		hip = b.joint(f'{rig.SIDES[side]}_hip')
		b.leg(side, hip + 0.992 * (rig.THIGH + rig.SHIN) * unit(vec(-sx * 0.03, np.sin(a), np.cos(a), b.T)), vec(0.0, 1.0, -0.2, b.T), b._rot('x', -90 - np.degrees(a) + 38))
	w = np.radians(keys(s, 3, 78, 122, 152, at=(0, 0.22, 0.55, 1)))  # ahead of the legs, as in the clip
	for side, sx in enumerate(SIGN):
		sh = b.joint(f'{rig.SIDES[side]}_shoulder')
		b.arm(side, sh + 0.975 * ARM_REACH * unit(vec(-sx * 0.08, np.sin(w), -np.cos(w), b.T)), vec(sx * 1.0, 0.0, 0.0, b.T), vec(0.0, -np.cos(w), -np.sin(w), b.T))
	return b


WHEEL = 0.10 / figure.UNIT  # radius


def ab_wheel(s):
	"""Kneeling with a rounded back, the wheel rolls out until the body is one long line just over the floor."""
	b = Body(len(s))
	a = np.radians(keys(s, 14, 60))
	fixed_hips(b, 0.052 + rig.THIGH * np.cos(a), rig.THIGH * np.sin(a), lean=keys(s, 62, 76, 85), spine=keys(s, 20, 7, -3), head=keys(s, 84, 80, 76), shrug=keys(s, 0, 24), protract=keys(s, 14, 2))
	for side in (0, 1):
		kneel(b, side, (0.095, 0.0))
	sh = (b.joint('left_shoulder') + b.joint('right_shoulder')) / 2
	x = 0.115
	far = np.sqrt((0.985 * ARM_REACH) ** 2 - (b.joint('left_shoulder')[:, 0] - x) ** 2 - (sh[:, 1] - WHEEL) ** 2)
	grip(b, x, np.full(b.T, WHEEL), sh[:, 2] + far, pole=(1.0, 0.2, -0.4), thumb=OVERHAND)
	return b


NORDIC = 5.9


def nordic_curl(t):
	"""Kneeling tall with the ankles held, the body sinks forward from the knees until it gives way, the hands take the fall and push off again.

	Traced from the film of a man doing it with a partner on his ankles (yt-nordic-curl-1), frame by frame; the slow part is a little slower here. He sinks ever faster, the hands
	leave the chest only when he can't hold it any more, the bent arms catch him, and he lies there a moment. Pushed up, the hips go back first and the trunk follows.
	The hands come back loosely past the thighs, the left one ahead of the right. The text wants one line from knees to head, so the hips bend less on the way down than his.
	"""
	b = Body(len(t), breath=0.3)
	go = partial(track, t, NORDIC, soft=0.045)
	thigh = go((0, 0), (0.5, 3), (0.8, 7), (1.1, 12), (1.4, 18), (1.7, 25), (2.0, 32), (2.3, 39.5), (2.53, 47), (2.75, 57), (2.97, 67.5), (3.2, 71.5), (3.45, 71.5), (3.67, 67), (3.9, 53), (4.1, 37), (4.32, 18),
		(4.55, 4.5), (4.78, -1.5), (5.0, -3.5), (5.45, -2))
	hips = go((0, 2), (0.5, 4), (1.1, 7), (1.7, 9), (2.3, 10), (2.75, 9), (2.97, 6), (3.2, 3), (3.45, 3), (3.67, 6), (3.9, 12), (4.1, 18), (4.32, 22), (4.55, 18), (4.78, 13), (5.0, 8), (5.45, 3))
	head = go((0, 12), (0.8, 16), (1.4, 26), (2.0, 37), (2.53, 49), (2.97, 66), (3.3, 72), (3.67, 62), (4.1, 37), (4.32, 28), (4.78, 14), (5.2, 10))
	# The shoulder blades give when the hands take the weight and come forward as they push. The right hand lands a moment later, the chest turns with it.
	blades = go((0, 4), (2.4, 5), (2.80, 8), (3.15, -5), (3.45, -5), (3.9, 6), (4.15, 10), (4.6, 2), (5.2, 2))
	a = np.radians(thigh)
	fixed_hips(b, 0.052 + rig.THIGH * np.cos(a), rig.THIGH * np.sin(a), lean=thigh + 0.6 * hips, spine=0.4 * hips, head=head, shrug=go((0, -2), (2.6, -1), (3.0, 3), (3.4, 2), (4.1, -3), (5.0, -3)),
		protract=blades, twist=go((0, 0), (2.5, 0), (2.85, -2.0), (3.3, 0.5), (4.0, 1.0), (4.45, 4.0), (4.9, -2.0), (5.4, 0)), side=go((0, 0), (2.6, 0.5), (3.0, -1.0), (3.4, 0), (4.2, 1.5), (4.8, 0)))
	for side in (0, 1):
		kneel(b, side, (0.10, 0.0))
	mid = (b.joint('left_shoulder') + b.joint('right_shoulder')) / 2
	size = np.linalg.norm(mid - (b.joint('left_hip') + b.joint('right_hip')) / 2, axis=1).mean() / 155  # a pixel of the film
	up = unit(mid - (b.joint('left_hip') + b.joint('right_hip')) / 2)
	front = unit(np.cross([1.0, 0.0, 0.0], up))
	lowest = mid[np.argmax(thigh)]
	swing = ( # ahead of and below the shoulders while the arms swing freely, in pixels: left, right
		(((4.10, 118), (4.32, 95), (4.55, 5), (4.80, -52), (5.02, -5), (5.24, 85), (5.46, 108), (5.7, 100)), ((4.10, 190), (4.32, 208), (4.55, 208), (4.80, 200), (5.02, 203), (5.24, 160), (5.46, 92), (5.7, 72))),
		(((4.10, 118), (4.38, 115), (4.62, 70), (4.88, 18), (5.08, 30), (5.28, 90), (5.48, 108), (5.7, 100)), ((4.10, 190), (4.38, 200), (4.62, 205), (4.88, 207), (5.08, 198), (5.28, 152), (5.48, 92), (5.7, 72))))
	for side, sx in enumerate(SIGN):
		late = 0.05 * side
		held = mid - up * (size * go((0, 66), (1.1, 58), (2.3, 40), (2.7, 25), (5.3, 66)))[:, None] + front * (size * go((0, 97), (1.1, 94), (2.4, 94), (2.8, 112), (5.3, 100)))[:, None] + [sx * 0.047, 0.0, 0.0]
		ahead, below = (go(*k) for k in swing[side])
		free = mid + np.stack([sx * go((4.2, 0.23), (4.8, 0.25), (5.12, 0.245), (5.48, 0.065), (5.8, 0.047)), -size * below, size * ahead], axis=1)
		down = np.array([sx * 0.215, 0.034, lowest[2] + size * (12 + 16 * side)])
		floor = go((0, 0), (2.42 + late, 0), (2.90 + late, 1), (4.06 + late, 1), (4.36 + late, 0))[:, None]
		loose = go((0, 0), (3.0, 0), (3.3, 1), (5.22, 1), (5.62, 0))[:, None]
		mix = lambda h, f, d: (h * (1 - loose) + f * loose) * (1 - floor) + d * floor
		out = np.array([sx, 0.0, 0.0])
		palm = mix(held, free, down)
		shoulder = b.joint(f'{rig.SIDES[side]}_shoulder')
		arm = unit(palm - shoulder)
		pole = mix(out * 0.75 - up * 0.8 - front * 0.45, out * 0.35 + [0.0, 0.1, -1.0], np.array([sx * 0.8, 0.5, -0.9]))
		thumb = mix(up + front * 0.2, front * 0.9 - out * 0.45, -out)
		hand = unit(mix(front * 0.85 + up * 0.30 - out * 0.35, arm + front * 0.15, np.array([sx * 0.05, 0.0, 1.0])))
		# The hands leave the floor when the arms are long, not later.
		wrist = palm - rig.GRIP_ALONG * hand + [0.0, rig.GRIP_OUT, 0.0] * floor - shoulder
		far = np.linalg.norm(wrist, axis=1)
		palm = palm + wrist * (no_longer(far, 0.985 * (UPPER_ARM + rig.LOWER_ARM), 0.025) / far - 1)[:, None]
		b.arm(side, palm, unit(pole), unit(thumb), hand=hand)
		b.closed[side] = go((0, 0.42), (2.42, 0.42), (2.75 + late, -0.10), (4.2 + late, -0.10), (4.5, 0.14), (5.2, 0.16), (5.65, 0.42))
	return b


def pike_push_up(s):
	"""The hips high over the feet, the head goes down between the hands and up again."""
	b = Body(len(s))
	ankle_y, ankle_z = 0.165, -0.46
	a = np.radians(keys(s, 21.5, 32.0))  # how far the legs lean forward
	leg = 0.985 * (rig.THIGH + rig.SHIN)
	fixed_hips(b, ankle_y + leg * np.cos(a), ankle_z + leg * np.sin(a), lean=keys(s, 133, 143), spine=keys(s, -4, 0), head=keys(s, 138, 152), shrug=keys(s, 10, 4), protract=keys(s, 4, -2))
	for side, sx in enumerate(SIGN):
		b.leg(side, vec(sx * 0.10, ankle_y, ankle_z, b.T), vec(sx * 0.1, -0.3, 1.0, b.T), b._rot('x', 62), b._rot('x', 0))
	top = b.joint('left_shoulder')[np.argmin(s)]
	up = np.sqrt((0.980 * (UPPER_ARM + rig.LOWER_ARM)) ** 2 - (top[0] - 0.235) ** 2 - (top[1] - 0.06) ** 2) if top[1] - 0.06 < 0.99 * (UPPER_ARM + rig.LOWER_ARM) else 0.0
	for side, sx in enumerate(SIGN):
		b.arm(side, vec(sx * 0.235, 0.020, top[2] + up + 0.075, b.T), vec(sx * 0.75, 0.35, -0.8, b.T), vec(-sx * 1.0, 0.0, 0.0, b.T), hand=vec(sx * 0.05, 0.0, 1.0, b.T))
	return b


# ── variants of the exercises above ────────────────────────────────────────


def incline_bench_dumbbell(s):
	"""On the incline, dumbbells from beside the upper chest to together over the shoulders."""
	b = Body(len(s))
	b.trunk(y=0.56, z=-0.36, lean=-55, spine=-5, head=-58, shrug=-4, protract=keys(s, -6, -16))
	stand(b, x=0.25, z=0.10, turn=-4)
	sh = b.joint('left_shoulder')
	grip(b, keys(s, 0.22, 0.38, 0.42), y=keys(s, hang_top(b, 0.22, 0.03), float(sh[0, 1]) + 0.085), z=sh[:, 2] + keys(s, 0.03, 0.075, 0.10),
		pole=(0.75, -0.75, keys(s, 0.3, 0.1)), thumb=OVERHAND)
	return b


DECLINE = 20  # degrees that the head end is lower


def decline_bench(s):
	"""Head down on a decline with the legs hooked in, the bar down to the lower chest."""
	b = Body(len(s))
	b.trunk(y=0.66, z=0.0, lean=-86 - DECLINE, spine=-8, head=-97 - DECLINE, shrug=-4, protract=keys(s, -8, -14))
	for side in (0, 1):
		b.dangle(side, thigh=116, knee=62, spread=4, point=8)
	x, a = 0.32, np.radians(DECLINE)
	sh = b.joint('left_shoulder')
	# As on the flat bench, tipped back: so far along the chest and so far above it. At lockout the arms are upright.
	along, off = 0.170, 0.202
	low = np.array([off * np.cos(a) + along * np.sin(a), along * np.cos(a) - off * np.sin(a)])
	grip(b, x, y=keys(s, hang_top(b, x, 0.02, 0.988), float(sh[-1, 1]) + low[0]), z=sh[:, 2] + keys(s, 0.02, 0.075, low[1]),
		pole=(0.5, -0.75, keys(s, 0.3, 0.2)), thumb=OVERHAND)
	return b


def skullcrusher_barbell(s):
	"""Upper arms stay upright; the bar comes down to just over the forehead."""
	b = Body(len(s))
	b.trunk(y=0.56, z=-0.36, lean=-86, spine=-10, head=-92, shrug=-4, protract=-10)
	stand(b, x=0.25, z=0.08, turn=-4)
	fold_arms(b, keys(s, 8, 6), keys(s, 2, -104), 0.205, 0.205, lambda sx, a: vec(-sx * 1.0, 0.0, 0.0, b.T), pole=(0.12, 0.45, 1.0))
	return b


def arnold_press(t):
	"""Palms to the face and elbows in front at the bottom; on the way up the elbows open and the palms turn forward.

	Two filmed reps (lib/drills.py), each hand at its own pace: off quickly, a hold overhead that sinks a little, and down. Chest and knees give with the
	weight as filmed, though less. Ours: where the hands go, and that the elbows get straight."""
	b, c = Body(len(t), breath=0), drills.at('arnold-press', t)
	# Filmed, the arms give a little overhead and come up again: a bounce that looks odd in a loop. Up there the curve is pressed flat.
	still = lambda u: u - 0.035 * np.logaddexp(0, (u - 1) / 0.035)
	hands = [still((c[k] - c[k].min()) / np.ptp(c[k]) / 0.90) for k in rig.SIDES]
	hands = [h / max(x.max() for x in hands) for h in hands]
	both = (hands[0] + hands[1]) / 2
	b.trunk(y=np.array([stand_y(0.16, 0.10, 0.05, 4.5 + 0.55 * k, -3) for k in c['knees']]), z=0.05 + 0.001 * c['chest'], lean=keys(both, -3, 0) - 0.15 * c['chest'], spine=keys(both, -1.5, 0) + 0.65 * c['chest'],
		head=keys(both, 0, 2) + 0.3 * c['chest'], shrug=keys(both, 0, 6, 22), protract=keys(both, 6, 0, 0))
	stand(b, x=0.16)
	top = hang_top_at(b, int(np.argmax(both)), 0.22, 0.01)
	way = lambda s: np.stack([keys(s, 0.185, 0.315, 0.345, 0.22, at=(0, 0.28, 0.55, 1)), keys(s, 1.455, 1.51, 1.64, top, at=(0, 0.28, 0.55, 1)), keys(s, 0.27, 0.17, 0.06, 0.01, at=(0, 0.28, 0.55, 1))], axis=-1)
	# The filmed pace is that along the way of the hand. Taken as its height, the hand would rush where the way is nearly level, just over the shoulders.
	fine = np.linspace(0, 1, 400)
	gone = np.r_[0, np.cumsum(np.linalg.norm(np.diff(way(fine), axis=0), axis=1))]
	for side, sx in enumerate(SIGN):
		s = np.interp(hands[side], gone / gone[-1], fine)
		# Half a turn, past palms facing each other. Not quite all of it: a dumbbell turned right round has no defined way there.
		turn = np.radians(keys(s, 4, 70, 150, 172, at=(0, 0.28, 0.62, 1)))
		palm = way(s) * [sx, 1, 1]
		b.arm(side, palm, vec(sx * keys(s, 0.15, 0.8, 1.0), keys(s, -1.0, -0.6, -0.2), keys(s, 0.5, 0.15, -0.25), b.T), vec(sx * np.cos(turn), 0.0, -np.sin(turn), b.T))
	return b


def cable_lateral_raise(s):
	"""The left arm from in front of the thighs out to the side, against a low pulley on the right."""
	b = Body(len(s))
	b.trunk(y=stand_y(0.15, 0.10, 0.045, 7), z=keys(s, 0.045, 0.038), lean=keys(s, 1, -1), spine=0, head=keys(s, 1, 0), shrug=keys(s, -3, 2), protract=keys(s, 3, 0))
	stand(b, x=0.15)
	sh = b.joint('left_shoulder')
	ways = [unit(np.array(d)) for d in ((-0.22, -0.92, 0.36), (0.62, -0.68, 0.42), (0.97, -0.05, 0.28))]
	d = unit(np.stack([keys(s, *(w[c] for w in ways)) for c in range(3)], axis=-1))
	b.arm(0, sh + 0.978 * ARM_REACH * d, vec(0.4, keys(s, 0.0, -0.3), -1.0, b.T), vec(keys(s, -0.5, 0.0), 0.12, 1.0, b.T))
	other = b.joint('right_shoulder')
	b.arm(1, other + vec(-0.075, -0.965 * ARM_REACH, 0.02, b.T), vec(-0.3, 0.0, -1.0, b.T), vec(*NEUTRAL, b.T))
	return b


def floor_split_squat(t):
	"""Left foot in front, the right one on its ball behind: straight down until the back knee is just over the floor."""
	b = Body(len(t), breath=0)
	c = _filmed('split-squat', t)
	_one_leg_down(b, c, (0.10, 0.33, -10), lean=1, spine=0, head=1, tuck=0.03, fold=0.16, x=0.01, wander=0.3, shrug=-3)
	b.plant(0, 0.10, 0.33, turn=-10, knee_out=-4)
	b.plant(1, 0.10, -0.58, turn=-14, heel=46 + 16 * between(c['knee'], 28, 90), knee_out=-2)
	hands_on_waist(b)
	return b


def sumo_squat(t):
	"""Feet wide and turned out, knees over the toes, the trunk more upright than in the squat; the arms just hang.

	The curves are those of the bodyweight squat: there is no clip of its own."""
	b = Body(len(t), breath=0)
	c = _filmed('sumo-squat', t)
	lean, aim = np.full(b.T, 3.0), None
	for _ in range(5):  # the shoulders go down almost straight
		_squat_down(b, c, x=0.435, z=0.15, turn=45 - rig.TOE_OUT, lean=lean, spine=0, head=2, opens=5, tuck=0.06, shrug=-3, fold=0.52)
		sh = b.joint('left_shoulder')
		aim = sh[0, 2] + 0.3 * (sh[:, 2] - sh[0, 2]) if aim is None else aim
		lean = lean + np.degrees((aim - sh[:, 2]) / (sh[:, 1] - b.joint('pelvis')[:, 1]))
	deep = _smooth(between(c['knee'], 8, 95), 3.0, repeat=True)
	for side, sx in enumerate(SIGN):
		sh = b.joint(f'{rig.SIDES[side]}_shoulder')
		late = np.roll(sh, LAG, axis=0) - sh  # hanging arms trail the shoulders
		b.arm(side, sh + 0.965 * ARM_REACH * unit(vec(-sx * (0.16 * deep - 0.04) + late[:, 0] / ARM_REACH, -1.0, 0.20 + late[:, 2] / ARM_REACH, b.T)), vec(sx * 0.7, 0.0, -1.0, b.T), vec(-sx * 0.55, 0.0, 1.0, b.T))
	return b


def wide_pull_up(s):
	"""Hands one and a half shoulder widths apart: the elbows come down beside the body."""
	bar_y, x = 2.45, 0.42
	angles = dict(lean=keys(s, 0, -10, -12), spine=keys(s, 0, -4, -6), head=keys(s, -8, -16, -10), shrug=keys(s, 24, 8, -6), protract=keys(s, 0, -10))
	b = Body(len(s))
	low = b.trunk(y=0.0, z=-0.01, **angles).joint('left_shoulder')[np.argmin(s)]
	start = bar_y - np.sqrt((0.992 * ARM_REACH) ** 2 - (x - low[0]) ** 2 - low[2] ** 2) - low[1]
	b.trunk(y=keys(s, start, 1.77, 1.95, at=(0, 0.7, 1)), z=keys(s, -0.01, -0.07, -0.085), **angles)
	for side in (0, 1):
		b.dangle(side, thigh=keys(s, 3, 8), knee=keys(s, 14, 24), point=25)
	grip(b, x, bar_y, 0.0, pole=(keys(s, 1.0, 0.7), keys(s, -0.3, -1.0), keys(s, -0.2, 0.0)), thumb=OVERHAND)
	return b


def neutral_pull_up(s):
	"""Palms facing each other on two parallel handles: the elbows come down close in front of the body."""
	b = Body(len(s))
	b.trunk(y=keys(s, 1.385, 1.75, 1.95, at=(0, 0.7, 1)), z=keys(s, -0.02, -0.09, -0.115), lean=keys(s, 0, -8, -9), spine=keys(s, 0, -3, -4),
		head=keys(s, -8, -14, -8), shrug=keys(s, 24, 8, -6), protract=keys(s, 2, -6))
	for side in (0, 1):
		b.dangle(side, thigh=keys(s, 3, 8), knee=keys(s, 14, 24), point=25)
	grip(b, 0.215, 2.45, 0.0, pole=(keys(s, 1.0, 0.6, 0.4), keys(s, -0.1, -1.0), keys(s, 0.3, 0.6, 0.3)), thumb=(0.0, 0.0, -1.0))
	return b


def cable_hammer_curl(s):
	"""A rope on a low pulley, thumbs up. Elbows stay at the ribs."""
	b = Body(len(s))
	b.trunk(y=stand_y(0.15, 0.10, 0.045, 6), z=0.045, lean=keys(s, -1, -3), spine=0, head=keys(s, 2, 0), shrug=-2, protract=-4)
	stand(b, x=0.15)
	up, flex = np.radians(keys(s, 16, 16, 20)), np.radians(keys(s, 27, 126))
	# The fists tip up a little at the bottom, towards the line of the rope.
	a = up + flex
	tip = a + np.radians(keys(s, 18, 4, 0))
	for side, sx in enumerate(SIGN):
		sh = b.joint(f'{rig.SIDES[side]}_shoulder')
		elbow = sh + UPPER_ARM * unit(vec(sx * 0.10, -np.cos(up), np.sin(up), b.T))
		palm = elbow + 0.995 * FOREARM * unit(vec(-sx * 0.17, -np.cos(a), np.sin(a), b.T))
		b.arm(side, palm, elbow - sh - 0.5 * (palm - sh), vec(0.0, np.sin(tip), np.cos(tip), b.T), hand=unit(vec(-sx * 0.17, -np.cos(tip), np.sin(tip), b.T)))
	return b


def over_feet(b: Body, side: int, x, z, y, heel, turn, at, flex, lean=0.0) -> np.ndarray:
	"""Pelvis height at at = (x, z) that keeps this knee bent by flex degrees, whatever the heel does (feet as in Body.plant)."""
	ankle = foot_at(b, side, x, z, y, heel, turn)
	s = rig.SIDES[side]
	hip = quat.rotate(b._rot('x', lean), np.broadcast_to(rig.REST[rig.J[f'{s}_hip']] - rig.REST[rig.J['pelvis']], (b.T, 3)))
	leg2 = rig.THIGH**2 + rig.SHIN**2 + 2 * rig.THIGH * rig.SHIN * np.cos(np.radians(flex))
	flat = (at[0] + hip[:, 0] - ankle[:, 0]) ** 2 + (at[1] + hip[:, 2] - ankle[:, 2]) ** 2
	return ankle[:, 1] + np.sqrt(leg2 - flat) - hip[:, 1]


def calf_raise_barbell(s):
	"""A bar on the back, nothing to hold on to: the weight stays over the balls of the feet on the edge of a step."""
	b = Body(len(s), breath=0.6)
	x, ball, turn, heel, z = 0.14, 0.10, -8, keys(s, -13, 35), keys(s, 0.072, 0.092)
	lean = keys(s, 4, 3)
	b.trunk(y=over_feet(b, 0, x, ball, STEP, heel, turn, (0.0, z), 4, lean), z=z, lean=lean, head=keys(s, 3, 1), shrug=4, protract=-12)
	for side in (0, 1):
		b.plant(side, x, ball, y=STEP, heel=heel, turn=turn)
	centre, _ = props.anchor_point(b.pos, 'upper_back', rig.BACK_OFFSET / figure.UNIT, lift=rig.BACK_LIFT / figure.UNIT)
	grip(b, 0.42, centre[:, 1], centre[:, 2], pole=(0.15, -0.95, -0.6), thumb=OVERHAND)
	return b


def calf_raise_machine(s):
	"""Under the shoulder pads of a machine that only goes straight up and down, the hands on its grips."""
	b = Body(len(s), breath=0.4)
	x, ball, turn, heel = 0.12, 0.10, -10, keys(s, -14, 35)
	b.trunk(y=over_feet(b, 0, x, ball, STEP, heel, turn, (0.0, 0.075), 4), z=0.075, lean=0, head=keys(s, 2, 0), shrug=-2)
	for side in (0, 1):
		b.plant(side, x, ball, y=STEP, heel=heel, turn=turn)
	sh = b.joint('left_shoulder')
	grip(b, 0.235, sh[:, 1] - 0.02, sh[:, 2].mean() + 0.235, pole=(0.45, -1.0, -0.2), thumb=OVERHAND)
	return b


def calf_raise_one_leg(s, side=0, dumbbell=False):
	"""On the floor on one leg, the other foot lifted behind. With a dumbbell on the working side the other hand holds on to an upright."""
	b = Body(len(s), breath=0.6)
	sx, x, ball, turn, heel = SIGN[side], 0.062, 0.10, -10, keys(s, 0, 42)
	at = sx * keys(s, 0.050, 0.055), keys(s, 0.050, 0.088)
	b.trunk(x=at[0], y=over_feet(b, side, x, ball, 0.0, heel, turn, at, 6), z=at[1], lean=keys(s, 2, 1), head=keys(s, 2, 0), shrug=-3)
	b.plant(side, x, ball, heel=heel, turn=turn)
	b.dangle(1 - side, thigh=keys(s, 12, 10), knee=keys(s, 72, 76), spread=2, point=22)
	if not dumbbell:
		hands_on_waist(b)
		return b
	sh = b.joint(f'{rig.SIDES[side]}_shoulder')
	hx, hz = sh[:, 0] + sx * 0.075, sh[:, 2] + 0.02
	b.arm(side, np.stack([hx, sh[:, 1] - np.sqrt((0.985 * ARM_REACH) ** 2 - 0.075**2 - 0.02**2), hz], 1), vec(sx * 0.3, 0.0, -1.0, b.T), vec(*NEUTRAL, b.T))
	b.arm(1 - side, vec(-sx * 0.43, 1.15, 0.36, b.T), vec(-sx * 0.45, -1.0, -0.3, b.T), vec(0.0, 1.0, 0.15, b.T))
	return b


def seated_calf_raise_barbell(s):
	"""At the end of a bench, the balls of the feet on a block, a bar across the thighs just behind the knees."""
	b = Body(len(s), breath=0.6)
	b.trunk(y=(0.45 + 0.158) / figure.UNIT, z=0.0, lean=keys(s, 13, 11), spine=7, head=keys(s, 18, 14), shrug=keys(s, -4, -2), protract=8)
	for side in (0, 1):
		b.plant(side, 0.115, 0.47, y=0.08 / figure.UNIT, heel=keys(s, -14, 30), turn=-10, knee_out=4)
	# The bar lies on the thighs, so it turns with them about the hips.
	hip, knee = ((b.joint(f'left_{n}') + b.joint(f'right_{n}')) / 2 for n in ('hip', 'knee'))
	d = unit((knee - hip) * [0, 1, 1])
	bar = hip + 0.345 * d + 0.080 * np.stack([0 * d[:, 0], d[:, 2], -d[:, 1]], 1)
	grip(b, 0.27, bar[:, 1], bar[:, 2], pole=(0.6, -0.2, -1.0), thumb=OVERHAND)
	return b


def stiff_leg_deadlift(s):
	"""As the Romanian deadlift with the knees almost straight all the way, so the trunk has to go lower for the same stretch."""
	b = Body(len(s))
	x, ball, turn = 0.14, 0.10, -8
	z, lean = keys(s, 0.045, -0.060, -0.135), keys(s, 0, 42, 85)
	b.trunk(y=over_feet(b, 0, x, ball, 0.0, 0.0, turn, (0.0, z), keys(s, 5, 10, 12), lean), z=z, lean=lean, spine=keys(s, 0, 2, 4), head=keys(s, 0, 29, 64), shrug=-3)
	stand(b, x=x, turn=turn)
	reach = keys(s, 0.212, 0.172, 0.135)
	grip(b, 0.205, hang_y(b, 0.205, reach), reach, pole=(0.4, 0.0, -1.0), thumb=OVERHAND)
	return b


def cross_body_curl(s):
	"""The left dumbbell goes up across the chest to the other shoulder, palm to the body; the right one hangs. Then the other way round.

	The rest of him is not a stand: he leans back against the weight as it starts to move, the hips shift away from it, the chest turns after the hand
	and the working shoulder comes up with it, all a moment later than the arm. The hanging arm swings along a little."""
	b = Body(len(s))
	level = lambda x: x - x[0]  # nothing left over where the mirrored rep begins
	late = lambda n: level(gaussian_filter1d(np.roll(s, n), 2.0, mode='wrap'))
	heave = np.maximum(np.gradient(late(0)), 0)  # only on the way up
	heave = level(gaussian_filter1d(heave / heave.max(), 2.0, mode='wrap'))
	b.trunk(y=stand_y(0.15, 0.10, 0.045, 7) - 0.004 * heave, x=-0.014 * late(1), z=0.045 + 0.010 * heave, lean=keys(s, 1.5, 0) - 2.5 * heave, spine=1.5 * late(3) - 2.0 * heave, head=keys(late(3), 3, 7),
		side=-3.5 * late(2), twist=-9 * late(3), turn=-2.5 * late(2), drop=1.5 * late(1), tilt=-2 * late(4), shrug=-2 + 3.5 * heave + 1.5 * late(2), protract=-4 + 3 * late(2))
	stand(b, x=0.15, turn=-6)
	for side, sx in enumerate(SIGN):
		u = s if side == 0 else np.zeros(b.T)
		sh = b.joint(f'{rig.SIDES[side]}_shoulder')
		sway = 0 if side == 0 else 3 * heave - 2.5 * late(4)
		up, a = np.radians(keys(u, 2, 15, 31) + sway), np.radians(keys(u, 16, 84, 136) + 1.6 * sway)
		across = np.radians(keys(u, 0, 36, 72))  # the forearm turns in front of the body, the elbow stays at the ribs
		elbow = sh + UPPER_ARM * unit(vec(sx * keys(u, 0.31, 0.14, -0.12), -np.cos(up), np.sin(up), b.T))
		palm = elbow + 0.995 * FOREARM * vec(-sx * np.sin(across) * np.sin(a), -np.cos(a), np.cos(across) * np.sin(a), b.T)
		b.arm(side, palm, elbow - sh - 0.5 * (palm - sh), vec(-sx * np.sin(across) * np.cos(a), np.sin(a), np.cos(across) * np.cos(a), b.T))
	return b


def raised_push_up(s, hands=0.0, feet=0.0, pitch=74, sole=0.031, depth=0.182, width=0.265, elbows=(0.8, 0.35, -0.9), turned=0.05):
	"""The push-up with the hands or the feet on something that high (rig units). The body's angles at both ends follow from that.

	pitch: how steeply the feet stand on their toes; sole: how high the balls of the feet are then. depth: from the shoulders to the hands at the bottom.
	"""
	foot = rig.REST[rig.J['left_foot']] - rig.REST[rig.J['left_ankle']]
	ankle = np.array([0.0, feet + sole, -0.828]) - quat.rotate(quat.axis_rotation('x', np.array([float(pitch)])), foot[None])[0] * [0, 1, 1]
	leg = 0.795

	def body(lean, **angles):
		b, r = Body(len(lean)), np.radians(lean)
		angles = dict(lean=lean, shrug=-4) | angles
		b.trunk(y=0.0, z=0.0, **angles)
		hip = (b.joint('left_hip') + b.joint('right_hip')) / 2
		b.trunk(y=ankle[1] + leg * np.cos(r) - hip[:, 1], z=ankle[2] + leg * np.sin(r) - hip[:, 2], **angles)
		return b

	def solve(f, hi=125.0):
		"""The lean where f, which falls as the body sinks, gets to zero."""
		lo = 35.0
		for _ in range(40):
			mid = (lo + hi) / 2
			lo, hi = (mid, hi) if f(mid) > 0 else (lo, mid)
		return lo

	def shoulder(lean, end):
		return body(np.full(2, lean), spine=(-1, 1)[end], protract=(7, -6)[end]).joint('left_shoulder')[0]

	def under(sh):
		"""Where the hands belong when the shoulders are at the bottom: square to the body below them."""
		d = unit((sh - ankle) * [0, 1, 1])
		return sh + depth * np.array([0.0, -d[2], d[1]])

	low = solve(lambda x: under(shoulder(x, 1))[1] - hands - 0.020)
	palm = under(shoulder(low, 1)) * [0, 0, 1] + [width, hands + 0.020, 0]
	wrist = palm + [0, rig.GRIP_OUT, -rig.GRIP_ALONG]  # over the flat hand
	top = solve(lambda x: np.linalg.norm(shoulder(x, 0) - wrist) - 0.992 * (UPPER_ARM + rig.LOWER_ARM), low)
	lean = keys(s, top, top + 0.404 * (low - top), low)  # as the push-up, whose pace it takes
	b = body(lean, spine=keys(s, -1, 1), head=lean - keys(s, 1, 9) - np.maximum(0.65 * (lean - 89), 0), protract=keys(s, 7, -6))
	q = b._rot('x', pitch)
	for side, sx in enumerate(SIGN):
		b.leg(side, vec(sx * 0.085, ankle[1], ankle[2], b.T), vec(sx * 0.15, -1.0, 0.0, b.T), q, np.tile(quat.IDENTITY, (b.T, 1)))
		b.arm(side, vec(sx * width, palm[1], palm[2], b.T), vec(sx * elbows[0], elbows[1], elbows[2], b.T), vec(-sx * 1.0, 0.0, 0.0, b.T), hand=vec(sx * turned, 0.0, 1.0, b.T))
	return b


FLUTTER = 1.5  # seconds for both legs


def flutter_kicks(t):
	"""On the back, straight legs pass each other between just over the floor and 35 degrees. Half of it; build() mirrors the rest."""
	b = Body(len(t), breath=0)
	u = np.mod(t / FLUTTER, 1)

	def leg(u):  # up a little quicker than down, and round at both ends
		u = np.mod(u, 1)
		return 0.5 - 0.5 * np.cos(np.pi * np.where(u < 0.46, u / 0.46, 1 + (u - 0.46) / 0.54))

	b.trunk(y=0.130, z=0.0, lean=-89, spine=0, head=-84, shrug=-3)
	for side in (0, 1):
		up = leg(u + 0.5 * side)
		b.dangle(side, thigh=100 + 25 * up, knee=5 - 2 * up, spread=1.5, point=48)
	for side, sx in enumerate(SIGN):  # palms down beside the hips, on the mat
		sh = b.joint(f'{rig.SIDES[side]}_shoulder').mean(axis=0)
		b.arm(side, vec(sx * 0.252, 0.033, sh[2] + 0.565, b.T), vec(sx * 1.0, -0.2, 0.0, b.T), vec(-sx * 1.0, 0.0, 0.1, b.T), hand=vec(sx * 0.04, 0.0, 1.0, b.T))
	return b


def settle(f, x, step=1e-3, rounds=10) -> np.ndarray:
	"""Newton's method for every frame on its own: the controls (T, k) at which all k errors f(controls) vanish."""
	x = np.array(x, float)
	for _ in range(rounds):
		off = f(x)
		slope = np.stack([(f(x + step * np.eye(x.shape[1])[k]) - off) / step for k in range(x.shape[1])], axis=-1)
		x = x - np.clip(np.linalg.solve(slope, off[..., None])[..., 0], -12, 12)
	return x


STRAIGHT = UPPER_ARM + rig.LOWER_ARM  # from shoulder to wrist


def wrist_over(palm) -> np.ndarray:
	"""The wrist of a hand that lies flat with the fingers forward."""
	return np.asarray(palm, float) + [0, rig.GRIP_OUT, -rig.GRIP_ALONG]


def no_longer(d, most, soft=0.008) -> np.ndarray:
	"""d, but easing into an upper limit."""
	return most - soft * np.logaddexp(0, (most - d) / soft)


def line_body(lean, ankle, **angles) -> Body:
	"""The straight line of a push-up, turned about the ankles."""
	b, r, leg = Body(len(lean)), np.radians(lean), 0.795
	b.trunk(y=0.0, z=0.0, lean=lean, **angles)
	hip = (b.joint('left_hip') + b.joint('right_hip')) / 2
	b.trunk(y=ankle[1] + leg * np.cos(r) - hip[:, 1], z=ankle[2] + leg * np.sin(r) - hip[:, 2], lean=lean, **angles)
	return b


def donkey_calf_raise(s):
	"""Bent over with straight arms on a bench, the balls of the feet on a step. The shoulders stay where they are, the hips go up and down."""
	b = Body(len(s), breath=0.4)
	x, ball, turn, heel = 0.12, 0.10, -10, keys(s, -13, 35)
	ankle = foot_at(b, 0, x, ball, STEP, heel, turn)
	z = keys(s, 0.015, 0.035)
	y = ankle[:, 1] + np.sqrt((0.997 * (rig.THIGH + rig.SHIN)) ** 2 - (z - ankle[:, 2]) ** 2)
	palm = np.array([0.20, BENCH_TOP + 0.020, 0.0])

	def pose(lean):
		fixed_hips(b, y, z, lean=lean, spine=keys(s, 2, 0), head=keys(s, 74, 80), protract=4, shrug=0)
		return b.joint('left_shoulder')

	palm[2] = pose(np.full(b.T, 86.0))[np.argmin(s), 2] + rig.GRIP_ALONG + 0.03
	lean = settle(lambda v: (np.linalg.norm(pose(v[:, 0]) - wrist_over(palm), axis=1) - 0.988 * STRAIGHT)[:, None], np.full((b.T, 1), 90.0))[:, 0]
	pose(lean)
	for side in (0, 1):
		b.plant(side, x, ball, y=STEP, heel=heel, turn=turn)
		flat_palm(b, side, palm, (0.7, 0.2, -0.9), (0.06, 0.0, 1.0))
	return b


def forearm_push_up(s):
	"""From straight arms down until both forearms lie on the floor, over hands that stay where they are, and up again."""
	ankle, floor = np.array([0.0, 0.1496, -0.800]), 0.052
	angles = dict(spine=-1, protract=7, shrug=-4)
	at = lambda lean: line_body(np.full(2, lean), ankle, **angles).joint('left_shoulder')[0]

	def find(f, lo, hi):
		for _ in range(40):
			mid = (lo + hi) / 2
			lo, hi = (mid, hi) if f(mid) > 0 else (lo, mid)
		return lo

	low = find(lambda x: at(x)[1] - 0.285, 50.0, 100.0)
	sh = at(low)
	# The elbows touch down behind the shoulders, a forearm's length behind the wrists.
	x = 0.205
	elbow = sh[2] - np.sqrt(UPPER_ARM**2 - (sh[1] - floor) ** 2 - (x - sh[0]) ** 2)
	palm = np.array([x, floor - rig.GRIP_OUT + 0.004, elbow + 0.998 * rig.LOWER_ARM + rig.GRIP_ALONG])
	top = find(lambda v: np.linalg.norm(at(v) - wrist_over(palm)) - 0.990 * STRAIGHT, 50.0, low)
	lean = keys(s, top, top + 0.45 * (low - top), low)
	b = line_body(lean, ankle, head=keys(s, top - 2, low - 9), **angles)
	for side, sx in enumerate(SIGN):
		b.leg(side, vec(sx * 0.085, ankle[1], ankle[2], b.T), vec(sx * 0.15, -1.0, 0.0, b.T), b._rot('x', 74.0), np.tile(quat.IDENTITY, (b.T, 1)))
		b.arm(side, palm * np.array([sx, 1, 1]) + np.zeros((b.T, 3)), vec(sx * keys(s, 0.45, 0.12, 0.03), keys(s, 0.1, -0.35, -0.5), -1.0, b.T), vec(-sx * 1.0, 0.0, 0.0, b.T), hand=vec(sx * 0.03, 0.0, 1.0, b.T))
	return b


def prone_legs(b: Body, x=0.095, ankle=0.037, foot=149) -> None:
	"""Straight legs on the floor behind, insteps down."""
	for side, sx in enumerate(SIGN):
		hip = b.joint(f'{rig.SIDES[side]}_hip')
		far = np.sqrt((0.998 * (rig.THIGH + rig.SHIN)) ** 2 - (hip[0, 1] - ankle) ** 2 - (x - 0.087) ** 2)
		b.leg(side, vec(sx * x, ankle, hip[:, 2].mean() - far, b.T), vec(0.0, -1.0, 0.0, b.T), b._rot('x', foot))


def cobra_push_up(s):
	"""Lying face down, the arms push the chest up into an arch; hips and legs stay on the floor."""
	b = Body(len(s), breath=0.6)
	fixed_hips(b, 0.157, 0.0, lean=keys(s, 90, 76, 59), spine=keys(s, -10, -36, -62), head=keys(s, 74, 32, 0), shrug=keys(s, 2, -8), protract=keys(s, -6, -2, -8))
	prone_legs(b)
	sh = b.joint('left_shoulder')[np.argmax(s)]
	x = 0.235
	z = sh[2] + np.sqrt((0.985 * STRAIGHT) ** 2 - (sh[1] - 0.020 - rig.GRIP_OUT) ** 2 - (x - sh[0]) ** 2) + rig.GRIP_ALONG
	for side in (0, 1):
		flat_palm(b, side, (x, 0.020, z), (keys(s, 0.30, 0.45), keys(s, 0.9, 0.2), -1.0), (0.05, 0.0, 1.0))
	return b


PIKE_COBRA = drills.stored('pike-to-cobra-push-up')['seconds']


def pike_to_cobra(t):
	"""From the pike the chest dives down between the hands and forward, up into the arch, and the hips push back up.

	Legs, hips, spine and head each follow a filmed rep (lib/drills.py) between our two ends: the legs and hips go first and the back only arches when the
	chest is through, and on the way back it rounds again before the hips rise. Hands and toes stay where they are, and the arms follow from that."""
	b = Body(len(t), breath=0)
	c = drills.at('pike-to-cobra-push-up', t)
	ball = -0.60
	forward = 29.5 + 59.0 * np.minimum(no_longer(c['legs'] / 0.88, 1.0, 0.04), 1) * (c['legs'] > 0)  # how far the legs lean, in degrees
	heel = np.interp(forward, (29.5, 58, 83, 88.5), (20, 48, 72, 80))
	ankle = foot_at(b, 0, 0.10, ball, 0.0, heel, -10)
	leg = 0.994 * (rig.THIGH + rig.SHIN)
	fold, arch = c['hips'], np.clip(c['spine'], -0.1, 1)
	lean = forward + 108.5 - 133.0 * fold
	body = dict(spine=-4 - 54 * arch, shrug=13 - 21 * arch, protract=2 - 10 * arch)
	body['head'] = lean + body['spine'] + 12 - 16 * c['head']

	up = np.zeros((b.T, 2))  # how much chest and head are lifted, so that they pass over the floor

	def pose(forward):
		a = np.radians(forward)
		fixed_hips(b, ankle[:, 1] + leg * np.cos(a), ankle[:, 2] + leg * np.sin(a), lean=lean - up[:, 0], **(body | {'head': body['head'] - up[:, 0] - up[:, 1]}))
		return b.joint('left_shoulder')

	def heights(v):
		nonlocal up
		up = v
		pose(forward)
		face = b.joint('head') + quat.rotate(b.world[:, rig.J['head']], np.broadcast_to([0.0, 0.09, 0.02], (b.T, 3)))
		return np.stack([b.joint('spine3')[:, 1], face[:, 1]], axis=1)

	x = 0.215
	sh = pose(forward)[0]
	palm = np.array([x, 0.020, sh[2] + np.sqrt((0.985 * STRAIGHT) ** 2 - (sh[1] - 0.020 - rig.GRIP_OUT) ** 2 - (x - sh[0]) ** 2) + rig.GRIP_ALONG])
	# Where the arms would be too short, the hips give way.
	off = lambda v: np.linalg.norm(pose(v[:, 0]) - wrist_over(palm), axis=1)
	for _ in range(2):
		chest = lambda v: heights(np.column_stack([v[:, 0], up[:, 1]]))[:, :1]
		low = -no_longer(-chest(np.zeros((b.T, 1))), -0.195, 0.012)
		settle(lambda v: chest(v) - low, np.zeros((b.T, 1)))
		far = off(forward[:, None])
		forward = settle(lambda v: (off(v) - no_longer(far, 0.990 * STRAIGHT, 0.003))[:, None], forward[:, None])[:, 0]
	for _ in range(12):  # trunk() lets the head follow two frames later
		up = up + np.outer(_smooth(np.roll(np.maximum(0.135 - heights(up)[:, 1], 0), -2), 1.5, True) * 250, (0, 1))
	heights(up)
	for side, sx in enumerate(SIGN):
		turn = b._rot('y', -10 * sx)
		b.leg(side, ankle * [sx, 1, 1], vec(sx * 0.12, np.interp(forward, (30, 83), (-0.3, -1.0)), np.interp(forward, (30, 83), (1.0, 0.1)), b.T), quat.mul(turn, b._rot('x', heel)), turn)
		flat_palm(b, side, palm, (0.65, 0.45, -0.9), (0.05, 0.0, 1.0))
	return b


CHILD = 6.0


def knee_line(b: Body, lean, **angles) -> np.ndarray:
	"""Hips and trunk in one line from the knees, which are on the floor at z = 0. Returns the left shoulder."""
	a = np.radians(lean)
	fixed_hips(b, 0.052 + rig.THIGH * np.cos(a), rig.THIGH * np.sin(a), lean=lean, **angles)
	return b.joint('left_shoulder')


def kneeling_child(t):
	"""A push-up on the knees, then the hips go back over the heels with the arms stretched out, and forward again. The hands stay where they are."""
	b = Body(len(t), breath=0)
	go = partial(track, t, CHILD, soft=0.06)
	x, knees = 0.205, 0.135
	low = go((0.0, 0), (0.20, 0), (0.75, 0.50), (1.25, 0.96), (1.45, 1), (1.60, 0.95), (1.95, 0.45), (2.35, 0.02), (2.50, 0))
	rest = go((2.42, 0), (2.80, 0.26), (3.38, 0.74), (3.86, 1), (4.36, 1), (4.80, 0.74), (5.34, 0.26), (5.78, 0))
	body = lambda p, d: dict(spine=-1 + 1 * d + 27 * p, protract=7 - 13 * d - 3 * p, shrug=-3 + 17 * p)
	# The hands right under the shoulders with straight arms.
	top = 55.2
	palm = knee_line(Body(2, breath=0), np.full(2, top), head=0, **body(0.0, 0.0))[0] * [0, 0, 1] + [x, 0.020, rig.GRIP_ALONG]
	down = top + 23.8 * low
	lean = down + (92 - down) * rest
	head = (down - 4 - 8 * low) * (1 - rest) + 131 * rest

	long = np.sqrt(rig.THIGH**2 - (knees - rig.REST[rig.J['left_hip'], 0]) ** 2)  # of a thigh that points a little outwards, seen from the side

	def pose(thigh):
		a = np.radians(thigh)
		fixed_hips(b, 0.064 + long * np.cos(a), long * np.sin(a), lean=lean, head=head, **body(rest, low))
		return np.linalg.norm(b.joint('left_shoulder') - wrist_over(palm), axis=1)

	# The hips go back as far as the arms are long.
	thigh = down + (-44 - down) * rest
	far = pose(thigh)
	thigh = settle(lambda v: (pose(v[:, 0]) - no_longer(far, 0.992 * STRAIGHT))[:, None], thigh[:, None])[:, 0]
	pose(thigh)
	for side in (0, 1):
		kneel(b, side, (knees, 0.0))
		flat_palm(b, side, palm, (go((2.45, 0.75), (3.75, 1.0), (4.45, 1.0), (5.65, 0.75)), 0.45, -0.9 + 0.6 * rest), (0.05, 0.0, 1.0))
	return b




def _kneeling_clock() -> tuple[np.ndarray, int]:
	"""When in the filmed reps each frame lies, and the frame the second one begins with. He rests on both hands before every turn and every push-up: that
	is passed over in a fifth of the time."""
	d = drills.stored('kneeling-rotational-push-up')
	film = np.linspace(0, d['seconds'], 4001)
	rests = ((1.68, 2.00), (4.72, 5.38), (6.84, 7.14), (9.50, d['seconds'] + 0.20), (9.50 - d['seconds'], 0.20))
	pace = 1 - 0.8 * sum(between(film, a, a + 0.1) - between(film, b - 0.1, b) for a, b in rests)
	took = np.concatenate([[0], np.cumsum((pace[1:] + pace[:-1]) / 2 * np.diff(film))])
	half = int(np.ceil(np.interp(d['half'], film, took) * FPS))
	frames = half + int(np.ceil((took[-1] - np.interp(d['half'], film, took)) * FPS))
	at = np.interp(d['half'], film, took)
	own = np.where(film < d['half'], took * half / at, half + (took - at) * (frames - half) / (took[-1] - at))  # in frames, both reps whole
	return np.interp(np.arange(frames), own, film), half


KNEE_FILM, KNEE_HALF = _kneeling_clock()
KNEE_TURN = len(KNEE_FILM) / FPS


def kneeling_rotation(t):
	"""A push-up on the knees; coming up, the trunk turns to the right and the right arm goes up to the ceiling, then the same to the left.

	Two filmed reps (lib/drills.py), one to each side: the hand leaves the floor when the arms are straight, the shoulders turn after it, and it comes down before
	they are back. build() mirrors the second. Ours: the straight line from the knees, and that both arms end up in one."""
	b = Body(len(t), breath=0)
	c = drills.at('kneeling-rotational-push-up', KNEE_FILM)
	b.half = KNEE_HALF
	x, knees = 0.205, 0.125
	low = np.clip(c['low'], 0, 1)
	# Nothing arrives all at once. The chest is still turning as the hand lands, and goes a little past the middle, which is where the mirrored rep takes
	# over; the head comes after it. The arms give with the weight, and that runs straight into the next push-up.
	first = np.where(np.arange(b.T) < b.half, 1.0, -1.0)
	after = lambda x, lag: _smooth(np.roll(x, lag), 2.0, True)
	swing = after(np.clip(c['turn'], 0, 1) * first, 2)
	turn, behind = swing * first, after(swing, 4) * first
	give = sum(np.exp(-0.5 * (((np.arange(b.T) - at + b.T / 2) % b.T - b.T / 2) / 7.0) ** 2) for at in (3, b.half + 7))
	low = 0.07 * give * (1 - low) + low
	body = dict(spine=-1 + low + 2 * give, protract=7 - 13 * low - 5 * after(give, 2), shrug=-3 - 2 * np.clip(turn, 0, 1) + 2 * give, turn=-28 * turn, twist=-56 * turn, side=12 * turn, face=-30 * (behind - turn))
	nod = 5 * after(give, 4)
	one, top = Body(2, breath=0), 56.0
	sh = knee_line(one, np.full(2, top), spine=-1, protract=7, shrug=-3, head=0)[0]
	palm = np.array([x, 0.020, sh[2] + np.sqrt(max((0.990 * STRAIGHT) ** 2 - (sh[1] - 0.020 - rig.GRIP_OUT) ** 2 - (x - sh[0]) ** 2, 0)) + rig.GRIP_ALONG])
	far = 0.990 * STRAIGHT + (0.262 - 0.990 * STRAIGHT) * low
	knee = np.array([knees, 0.061, 0.0])

	def pose(hips):
		"""Around the middle between the hips, in line with the knees."""
		lean = np.degrees(np.arctan2(hips[:, 2], hips[:, 1] - 0.052))
		angles = dict(lean=lean, head=lean - 4 - 8 * low + nod, **body)
		b.trunk(y=0.0, z=0.0, **angles)
		at = hips - (b.joint('left_hip') + b.joint('right_hip')) / 2
		b.trunk(x=at[:, 0], y=at[:, 1], z=at[:, 2], **angles)
		return np.stack([np.linalg.norm(b.joint('left_hip') - knee, axis=1) - rig.THIGH, np.linalg.norm(b.joint('right_hip') - knee * [-1, 1, 1], axis=1) - rig.THIGH,
			np.linalg.norm(b.joint('left_shoulder') - wrist_over(palm), axis=1) - far], axis=1)

	a = np.radians(top + 28 * low)
	hips = settle(pose, vec(0.0, 0.052 + rig.THIGH * np.cos(a), rig.THIGH * np.sin(a), b.T))
	pose(hips)
	for side in (0, 1):
		kneel(b, side, (knees, 0.0))
	flat_palm(b, 0, palm, (0.75, 0.45, -0.9), (0.05, 0.0, 1.0))
	# The free hand leaves the floor, comes past the chest to the side and up, and back the same way. Its wrist is led, and the hand hangs from it: so
	# the elbow opens and closes evenly, and arm and hand are back exactly where the mirrored rep begins.
	lift = np.clip(c['lift'], 0, 1)
	# In his second rep the shoulders turn before the hand leaves the floor and are back after it, which pulls the arm out straight: here the hand
	# goes a little earlier and lands a little later.
	wide = np.max([np.roll(lift, k) for k in range(-7, 8)], axis=0)
	lift = _smooth(np.where(np.arange(b.T) < b.half, lift, wide), 4.0, True)  # he flings it up; here it is led
	lift = lift * ease(np.clip(lift / 0.10, 0, 1))
	sh, start = b.joint('right_shoulder'), b.joint('left_wrist')[0] * [-1, 1, 1]
	th = np.radians(176 * lift)
	way = unit(vec(-np.sin(th) * 0.75, -np.cos(th), 0.75 * np.sin(th), b.T))  # in front of the chest as filmed, not out to the side
	free = between(lift, 0.0, 0.40)[:, None]
	wrist = start * (1 - free) + (sh + (STRAIGHT * (0.985 - 0.07 * np.sin(th) ** 2))[:, None] * way) * free - sh
	length = np.linalg.norm(wrist, axis=1)
	wrist = sh + unit(wrist) * no_longer(length, 0.996 * STRAIGHT, 0.0012)[:, None]
	hang = between(wrist[:, 1], start[1], start[1] + 1.0)[:, None]  # only as far as there is room over the floor
	fingers = unit(vec(-0.05, 0.0, 1.0, b.T) * (1 - hang) + way * hang + vec(0, -0.22 * np.sin(np.pi * np.clip(lift / 0.6, 0, 1)), 0, b.T) * hang)
	thumb = vec(1.0, 0.0, 0.0, b.T) * (1 - free) + vec(0.15, 0.25, 1.0, b.T) * free
	across = unit(thumb - np.sum(thumb * fingers, -1, keepdims=True) * fingers)
	palm = wrist + rig.GRIP_ALONG * fingers - rig.GRIP_OUT * np.cross(fingers, across)
	b.arm(1, palm, unit(vec(-0.75, 0.45, -0.9, b.T) * (1 - free) + vec(-0.4, -0.5, -0.9, b.T) * free), across, hand=fingers)
	return b


SLIDE = 6.0
MAT, TOWEL = 0.012 / figure.UNIT, 0.010 / figure.UNIT  # how thick they are


def bridge_curl(t):
	"""Hips up into the bridge, the heels slide away on a towel until the legs are straight, and back; then the hips come down.

	The upper back stays on the floor; the further the feet are away, the lower the hips, but they don't touch down."""
	b = Body(len(t), breath=0)
	go = partial(track, t, SLIDE, soft=0.07)
	up = go((0.0, 0), (0.12, 0), (0.50, 0.55), (0.95, 0.98), (1.10, 1), (4.65, 1), (4.85, 0.95), (5.35, 0.42), (5.80, 0))
	out = go((1.10, 0), (1.35, 0.06), (2.05, 0.55), (2.75, 0.96), (2.95, 1), (3.10, 1), (3.35, 0.90), (3.85, 0.42), (4.40, 0.03), (4.60, 0))
	body = dict(lean=-80.5 - up * (45 - 23.5 * out), spine=-7 + up * (20 - 8 * out), head=-92 + 5 * up, shrug=-3)
	b.trunk(y=0.0, z=0.0, **body)
	at = b.joint('spine3')
	b.trunk(y=0.126 + MAT - at[:, 1], z=-0.33 - at[:, 2], **body)
	# The soles flat on the towel close by; far out only the heels carry.
	pitch = np.radians(-34 * out ** 1.5)
	heel = vec(0.0, TOWEL + 0.001, 0.335 + 0.512 * out, b.T)
	low = np.array([0.0, -rig.REST[rig.J['left_ankle'], 1], -0.030])  # from the ankle to where the heel rolls
	for side, sx in enumerate(SIGN):
		q = quat.mul(b._rot('y', -9 * sx), quat.axis_rotation('x', np.degrees(pitch)))
		ankle = heel * [0, 1, 1] + vec(sx * 0.095, 0, 0, b.T) - quat.rotate(quat.axis_rotation('x', np.degrees(pitch)), np.broadcast_to(low, (b.T, 3)))
		b.leg(side, ankle, vec(sx * 0.10, 1.0, 0.05, b.T), q)
		sh = b.joint(f'{rig.SIDES[side]}_shoulder').mean(axis=0)
		b.arm(side, vec(sx * 0.252, 0.022 + MAT, sh[2] + 0.555, b.T), vec(sx * 1.0, -0.2, 0.0, b.T), vec(-sx * 1.0, 0.0, 0.1, b.T), hand=vec(sx * 0.04, 0.0, 1.0, b.T))
	return b


def high_knee_lunge(t):
	"""Trunk and legs as filmed. He holds his knee for a moment; here the bent arms swing against the legs instead, as in running."""
	b = _moved(t, 'walking-high-knees-lunge', Stage(upright=True, waist=True, flex=0.975))
	thighs = [b.joint(f'{n}_knee') - b.joint(f'{n}_hip') for n in rig.SIDES]
	thighs = [np.degrees(np.arctan2(v[:, 2], -v[:, 1])) for v in thighs]
	for side, sx in enumerate(SIGN):
		high = thighs[1 - side] - thighs[side]
		swing = np.roll(gaussian_filter1d(np.tanh(high / 50), 0.07 * 60, mode='wrap'), 2)  # it trails the legs a little
		upper, flex = np.radians(2 + 42 * swing), np.radians(88 + 8 * swing)
		sh = b.joint(f'{rig.SIDES[side]}_shoulder')
		elbow = sh + UPPER_ARM * unit(vec(sx * 0.22, -np.cos(upper), np.sin(upper), b.T))
		a = upper + flex
		palm = elbow + 0.995 * FOREARM * unit(vec(-sx * (0.22 * np.clip(swing, 0, 1) - 0.26 * np.clip(0.4 - swing, 0, 1)), -np.cos(a), np.sin(a), b.T))
		b.arm(side, palm, elbow - sh - 0.5 * (palm - sh), vec(-sx * 0.15, np.sin(a), np.cos(a), b.T))
	return b


THRUST, THRUST_FPS = 5.9, 60  # two reps; the feet are too quick for 30 frames a second

# The body after yt-burpee-1 and -2, the average of their six reps, with the hips lower over the hands, in a squat. Standing up and
# bending down are after yt-squat-thrust-1: the knees straighten first and the trunk follows, and down he bends at the hips before the knees. Seconds from when the feet leave (out) or land under the body (in): height of the pelvis, its depth from the ankles, lean of
# the pelvis and of the chest, head.
_THRUST_OUT = np.array([
	(-0.80, 0.958, 0.045, 2, 4, 4), (-0.68, 0.954, 0.020, 12, 20, 13), (-0.56, 0.940, -0.018, 28, 43, 26), (-0.44, 0.895, -0.055, 43, 66, 38),
	(-0.32, 0.812, -0.078, 53, 84, 45), (-0.21, 0.722, -0.078, 62, 99, 51), (-0.10, 0.668, -0.053, 73, 114, 59), (0.00, 0.672, 0.000, 87, 129, 69),
	(0.07, 0.690, 0.030, 90, 130, 75), (0.13, 0.658, 0.058, 87, 122, 76), (0.20, 0.553, 0.074, 78, 98, 74), (0.27, 0.456, 0.070, 71, 80, 71)])
_THRUST_IN = np.array([
	(-0.40, 0.428, 0.086, 70, 73, 70), (-0.33, 0.446, 0.070, 73, 80, 71), (-0.28, 0.478, 0.060, 77, 90, 73), (-0.22, 0.562, 0.054, 83, 108, 76), (-0.13, 0.694, 0.044, 91, 129, 77),
	(-0.05, 0.712, 0.018, 92, 135, 73), (0.00, 0.684, -0.012, 87, 131, 66), (0.07, 0.642, -0.050, 75, 121, 55), (0.15, 0.630, -0.077, 60, 106, 44),
	(0.25, 0.676, -0.085, 49, 92, 36), (0.35, 0.755, -0.082, 43, 83, 33), (0.46, 0.846, -0.064, 35, 68, 28), (0.57, 0.912, -0.034, 25, 48, 20),
	(0.68, 0.946, 0.000, 14, 28, 13), (0.80, 0.957, 0.030, 5, 12, 7), (1.00, 0.958, 0.044, 1, 4, 4)])


def squat_thrust(t):
	"""Into a squat with the hands on the floor, the feet jump back into the push-up position and in again, and up: two reps that differ a little.

	As in the clips the feet are in the air for 0.27 s on the way out and 0.29 s on the way in, the trunk tips forward over the hands with a
	round back, and the hips already rise before the toes leave the push-up position."""
	b = Body(len(t), breath=0)
	go = partial(track, t, THRUST, soft=0.012)
	# Feet off, back, off again and in; how much deeper the squat is and how much further ahead the feet land.
	reps = ((0.75, 1.02, 1.41, 1.70, 0.0, 0.0), (3.70, 3.97, 4.33, 4.62, -0.014, 0.018))
	knots = lambda *pairs: [(r[k] + at, v) for r in reps for k, at, v in pairs]
	rows = np.concatenate([np.column_stack([part[:, 0] + r[k], part[:, 1] + r[4] * np.clip((0.95 - part[:, 1]) / 0.2, 0, 1), part[:, 2:]]) for r in reps for k, part in ((0, _THRUST_OUT), (3, _THRUST_IN))])
	at = rows[:, 0]
	y, z, lean, chest, head = CubicSpline(np.concatenate([at - THRUST, at, at + THRUST]), np.tile(rows[:, 1:], (3, 1)))(t).T
	# The push-up position: a straight line that gives a little when the feet land.
	plank = sum(between(t, r[1] - 0.12, r[1] + 0.12) - between(t, r[2] - 0.22, r[2] + 0.06) for r in reps)
	mix = lambda a, c: a * (1 - plank) + c * plank
	give = go(*knots((1, -0.14, 0), (1, 0.0, 0.85), (1, 0.07, 1), (1, 0.22, 0.15), (2, -0.05, 0)))
	heel = go(*knots((0, -0.30, 0), (0, -0.08, 8), (0, 0.0, 22), (0, 0.07, 42), (0, 0.15, 58), (1, 0.0, 70), (1, 0.09, 75), (1, 0.22, 74), (2, 0.0, 74), (2, 0.09, 60), (2, 0.17, 40), (2, 0.24, 20), (3, 0.0, 12), (3, 0.10, 6), (3, 0.30, 0)))
	width, hold, line = 0.21, 0.020, 70.2
	palm_z = line_body(np.full(2, line), foot_at(b, 0, 0.085, -0.828, 0.0, 74.0)[0], spine=-1, protract=7, shrug=-4).joint('left_shoulder')[0, 2] + 0.07
	flat = line_body(line + 1.4 * give, foot_at(b, 0, 0.085, -0.828, 0.0, np.maximum(heel, 68)).T, spine=-1 - 3 * give, protract=7, shrug=-4).joint('pelvis')
	flat = flat - vec(0.0, 0.0, 0.003 + 0.017 * give, b.T)  # back over the feet a little, so the knees are soft
	# The feet by their balls: under the body, in the push-up position, and low over the floor in between.
	stance = 0.04 + np.where((t > reps[0][1] + 0.1) & (t < reps[1][1] + 0.1), reps[0][5], reps[1][5])
	body = dict(z=mix(stance - 0.106 + z, flat[:, 2]), spine=mix(chest - lean, -1 - 3 * give), head=mix(head, 70 + 2 * give),
		protract=go(*knots((0, -0.60, 0), (0, -0.15, 8), (1, 0.0, 7), (3, 0.10, 7), (3, 0.50, 0))), shrug=go(*knots((0, -0.60, -2), (1, 0.0, -4), (3, 0.10, -4), (3, 0.50, -2))))
	feet = []
	for side in (0, 1):
		late = 0.006 * side  # the right foot
		far = go(*knots((0, late, 0), (0, 0.03 + late, 0.07), (0, 0.07 + late, 0.24), (0, 0.13 + late, 0.55), (0, 0.20 + late, 0.85), (0, 0.24 + late, 0.96), (1, late, 1),
			(2, late, 1), (2, 0.04 + late, 0.93), (2, 0.09 + late, 0.75), (2, 0.16 + late, 0.43), (2, 0.22 + late, 0.16), (2, 0.26 + late, 0.04), (3, late, 0)))
		high = np.maximum(go(*knots((0, late, 0), (0, 0.06 + late, 0.050), (0, 0.13 + late, 0.085), (0, 0.20 + late, 0.052), (1, late, 0), (2, late, 0), (2, 0.08 + late, 0.052), (2, 0.16 + late, 0.066), (2, 0.23 + late, 0.030), (3, late, 0))), 0)
		wide, turn = 0.16 - 0.075 * far, 4 * (1 - far)
		feet.append((foot_at(b, side, wide, stance * (1 - far) - 0.828 * far, high, heel, turn), far[:, None], high, turn))
	tip = mix(lean, line + 1.4 * give)
	b.trunk(y=0.0, lean=tip, **body)
	room = np.min([_leg_room(b, side, f[0], 0.994 + 0.004 * plank) for side, f in enumerate(feet)], axis=0)
	y = _smooth(no_longer(mix(y, flat[:, 1]), _smooth(room, 2.0, True), 0.006), 1.2, True)

	def pose(off):
		b.trunk(y=y, lean=tip + off, **body)
		return np.linalg.norm(b.joint('left_shoulder') - wrist_over([width, hold, palm_z]), axis=1)

	# While the hands are down, the trunk tips as far as the arms reach: they are nearly straight as the feet leave and land.
	held = sum(between(t, r[0] - 0.10, r[0] - 0.01) - between(t, r[1] - 0.10, r[1] + 0.10) + between(t, r[2] - 0.14, r[2] + 0.02) - between(t, r[3] + 0.03, r[3] + 0.14) for r in reps)
	want = np.clip(pose(0.0), 0.965 * STRAIGHT, 0.984 * STRAIGHT)
	pose(held * np.clip(settle(lambda v: (pose(v[:, 0]) - want)[:, None], np.zeros((b.T, 1)))[:, 0], -8, 8))
	swing = np.radians(go(*knots((0, -0.70, 1), (0, -0.50, -6), (0, -0.33, -12), (0, -0.18, -6), (0, -0.06, 12), (3, 0.06, 14), (3, 0.25, 15), (3, 0.40, 10), (3, 0.55, 1), (3, 0.68, -5)), soft=0.03))
	reach = go(*knots((0, -0.70, 0.965), (0, -0.33, 0.945), (0, -0.08, 0.97), (3, 0.08, 0.97), (3, 0.30, 0.95), (3, 0.55, 0.945), (3, 0.70, 0.965))) * ARM_REACH
	for side, sx in enumerate(SIGN):
		ankle, far, high, turn = feet[side]
		yaw, limp = b._rot('y', sx * turn), 0.6 * ease(np.clip(high / 0.06, 0, 1))
		b.leg(side, ankle, unit(vec(sx * 0.38, 0.15, 1.0, b.T) * (1 - far) + vec(sx * 0.15, -1.0, 0.3, b.T) * far), quat.mul(yaw, b._rot('x', heel)), quat.mul(yaw, b._rot('x', heel * limp)))
		late = 0.012 * side
		floor = sum(between(t, r[0] - 0.25 + late, r[0] - 0.01 + late) - between(t, r[3] + 0.03 + late, r[3] + 0.25 + late) for r in reps)
		bend = sum(between(t, r[0] - 0.34, r[0] - 0.04) - between(t, r[3] + 0.03, r[3] + 0.34) for r in reps)[:, None]
		sh = b.joint(f'{rig.SIDES[side]}_shoulder')
		way = unit(vec(sx * 0.14, -np.cos(swing), np.sin(swing), b.T))
		f = floor[:, None]
		palm = (sh + reach[:, None] * way) * (1 - f) + np.array([sx * width, hold, palm_z]) * f
		palm = np.where(f < 1, sh + np.minimum(np.linalg.norm(palm - sh, axis=1), (0.985 - 0.045 * floor) * ARM_REACH)[:, None] * unit(palm - sh), palm)
		b.arm(side, palm, vec(sx * (0.4 + 0.2 * floor), 0.4 * floor, -1.0, b.T), unit(vec(-sx * 0.35, np.sin(swing), np.cos(swing), b.T) * (1 - bend) + vec(-sx * 1.0, 0.0, 0.0, b.T) * bend),
			hand=unit(way * (1 - bend) + vec(sx * 0.05, 0.0, 1.0, b.T) * bend))
	return b


DUMBBELL_BURPEE = 5.7


def dumbbell_burpee(t):
	"""Into a squat with the dumbbells on the floor, the feet jump back into the push-up position and in again, and up with the weights overhead.

	Hips, trunk and feet follow the filmed burpee of burpee() from the hands' coming down to the feet's coming in: the legs push the hips up and forward
	over the hands, then the feet shoot back low while the knees straighten. The hands stay on the dumbbells, and he takes them along close to the
	body to the shoulders and overhead."""
	b = Body(len(t), breath=0)
	# The times below are those of the filmed burpee. With weights in the hands nobody is that quick: the jump back takes half as long again, the one in a third more.
	own = np.linspace(0, 5.2, 5201)
	slow = 0.60 * (between(own, 0.84, 0.98) - between(own, 1.26, 1.42)) + 0.40 * (between(own, 1.56, 1.68) - between(own, 1.92, 2.06))
	shown = np.r_[0, np.cumsum(1 + slow[1:])]
	t = np.interp(t, shown * DUMBBELL_BURPEE / shown[-1], own)
	# Hands down, feet off, feet back, feet off, feet in, hands off.
	down, off, back_at, off2, in_, free = 0.86, 1.00, 1.26, 1.66, 1.94, 2.04
	go = partial(track, t, 5.2, soft=0.02)
	tall = stand_y(0.16, 0.10, 0.045, 5, 0, -4)
	hold = 0.066 / figure.UNIT  # the height of the palms, on the handles
	line = 67.0  # the push-up position
	x = 0.215
	plank = line_body(np.full(2, line), np.array([0.0, 0.1496, -0.800]), spine=0, protract=7, shrug=-4, head=70)
	p, sh0 = plank.joint('pelvis')[0], plank.joint('left_shoulder')[0]
	reach = 0.985 * STRAIGHT - 0.004
	hand_z = sh0[2] + 0.030
	end = 2.95
	# A squat with the hands on the floor, the thighs well below level: deeper down, trunk and thighs would fold up like a knife.
	y = go((0.0, tall), (0.08, tall - 0.004), (0.30, 0.800), (0.55, 0.655), (0.76, 0.580), (0.86, 0.585), (0.94, 0.640), (1.00, 0.690), (1.06, 0.705), (1.13, 0.665), (1.22, 0.560), (1.29, p[1] - 0.014), (1.40, p[1] - 0.006), (1.52, p[1] + 0.004), (1.60, p[1] + 0.006), (1.66, 0.530), (1.73, 0.625), (1.82, 0.690), (1.90, 0.680), (1.98, 0.625), (2.08, 0.580), (2.16, 0.575), (2.40, 0.680), (2.64, 0.830), (end, tall))
	z = go((0.0, 0.045), (0.08, 0.040), (0.30, -0.040), (0.55, -0.095), (0.76, -0.100), (0.86, -0.065), (0.94, 0.005), (1.00, 0.055), (1.06, 0.090), (1.13, 0.080), (1.22, p[2] + 0.012), (1.29, p[2]), (1.40, p[2] + 0.006), (1.52, p[2]), (1.60, p[2] - 0.012), (1.66, -0.020), (1.73, -0.022), (1.82, 0.003), (1.92, 0.000), (2.00, -0.050), (2.12, -0.100), (2.36, -0.085), (2.64, -0.020), (end, 0.045))
	lean = go((0.0, 1), (0.08, 2), (0.30, 27), (0.55, 57), (0.76, 84), (0.86, 91), (0.94, 99), (1.00, 104), (1.06, 104), (1.13, 94), (1.22, 76), (1.29, line + 1), (1.40, line - 0.5), (1.55, line), (1.62, line + 4), (1.66, 80), (1.73, 94), (1.82, 105), (1.90, 104), (1.98, 95), (2.10, 82), (2.36, 52), (2.64, 20), (end, 1))
	spine = go((0.0, 0), (0.30, 4), (0.76, 13), (0.90, 17), (1.02, 20), (1.13, 14), (1.28, -1), (1.40, 0), (1.56, 2), (1.73, 15), (1.86, 22), (2.00, 17), (2.12, 11), (2.40, 3), (end, 0))
	head = go((0.0, 2), (0.30, 18), (0.78, 46), (0.95, 58), (1.10, 69), (1.28, 66), (1.40, 69), (1.60, 72), (1.78, 70), (1.92, 54), (2.08, 38), (2.40, 16), (end, 2))
	protract = go((0.0, 0), (0.78, 8), (1.20, 7), (1.60, 7), (2.00, 8), (2.40, 0))
	# 0 hanging, 1 on the shoulders; 0 there, 1 overhead.
	lift = go((0.0, 0), (2.34, 0), (2.56, 0.22), (2.80, 0.80), (2.98, 1), (4.18, 1), (4.36, 0.82), (4.62, 0.26), (4.90, 0), soft=0.035)
	press = go((0.0, 0), (2.96, 0), (3.12, 0.22), (3.32, 0.74), (3.52, 0.98), (3.60, 1), (3.72, 1), (3.86, 0.62), (4.02, 0.10), (4.10, 0), soft=0.035)
	# The hands are higher up than on the floor.
	y = y + 0.065 * (between(t, 0.30, 0.75) - between(t, 1.12, 1.28) + between(t, 1.58, 1.72) - between(t, 2.05, 2.50))
	# Standing he isn't a statue: the knees give as the weights arrive at the shoulders, drive them overhead and give again as they come down.
	dip = go((0.0, 0.2), (0.10, 0), (2.90, 0), (3.06, 1), (3.22, -0.25), (3.40, 0), (4.10, 0), (4.30, 0.75), (4.52, 0.1), (4.72, 0), (4.95, 0.65), (5.12, 0.35), soft=0.035)
	y, z = y - 0.034 * dip, z - 0.012 * dip
	sway = go((0.0, 0.3), (0.60, 0), (2.20, 0), (2.60, 0.6), (3.10, -0.7), (3.60, 0.5), (4.10, -0.6), (4.60, 0.7), (5.10, 0.4))
	body = dict(x=0.006 * sway, turn=1.3 * sway, twist=-2.0 * sway, side=1.1 * sway, lean=lean - 4 * lift * (1 - press) - 2.5 * press + 3.5 * dip, spine=spine, head=head - 5 * np.sin(np.pi * press) - 6 * press + 2 * dip, shrug=go((0.0, -2), (0.78, -3), (2.00, -4), (2.60, -1)) + 6 * lift * (1 - lift) + 20 * press, protract=protract)
	# The feet by their balls: under the body, in the plank, and low over the floor in between.
	far = go((0.0, 0), (off, 0), (1.03, 0.13), (1.08, 0.47), (1.13, 0.76), (1.20, 0.965), (back_at, 1), (off2, 1), (1.72, 0.831), (1.85, 0.247), (1.92, 0.03), (in_, 0), soft=0.012)
	high = np.maximum(go((0.0, 0), (off, 0), (1.06, 0.040), (1.12, 0.058), (1.19, 0.034), (back_at, 0.002), (off2, 0.002), (1.74, 0.046), (1.83, 0.050), (1.90, 0.020), (in_, 0), soft=0.012), 0)
	heel = go((0.0, 0), (0.50, 0), (0.76, 10), (0.88, 22), (off, 42), (1.10, 54), (1.19, 64), (back_at, 71), (1.36, 75), (1.52, 73), (off2, 75), (1.74, 58), (1.82, 34), (in_, 16), (2.08, 12), (2.34, 0))
	far, high = (gaussian_filter1d(v, 1.6, mode='wrap') for v in (far, high))
	wide, turn = 0.16 - 0.075 * far, -4 * (1 - far)
	feet = [foot_at(b, side, wide, 0.115 - 0.943 * far, high, heel, turn) for side in (0, 1)]
	# The hands stay put while they are down: the trunk keeps within the arms' length.
	floor = between(t, 0.60, down) - between(t, free, free + 0.26)
	spot = np.array([x, hold + rig.GRIP_ALONG, hand_z])

	def pose(y):
		b.trunk(y=y, z=z, **body)
		return np.linalg.norm(b.joint('left_shoulder') - spot, axis=1)

	dist = pose(y)
	held = between(t, down - 0.10, down) - between(t, free - 0.04, free + 0.06)
	y = y - held * np.maximum(dist - no_longer(dist, reach), 0) * 1.15
	b.trunk(y=0.0, z=z, **body)
	y = _smooth(no_longer(y, _smooth(_leg_room(b, 0, feet[0], 0.975), 2.0, True) - 0.006, 0.012), 1.5, True)
	dist = pose(y)
	sole = far[:, None]
	for side, sx in enumerate(SIGN):
		flat = b._rot('y', sx * turn)
		b.leg(side, feet[side], unit(vec(sx * 0.42, 0.15, 1.0, b.T) * (1 - sole) + vec(sx * 0.15, -1.0, 0.3, b.T) * sole), quat.mul(flat, b._rot('x', heel)), quat.mul(flat, b._rot('x', heel * 0.45 * ease(np.clip(high / 0.075, 0, 1)))))
		sh = b.joint(f'{rig.SIDES[side]}_shoulder')
		f = floor[:, None]
		# The weights hang, trailing a little, and go to the floor beside the feet; a straight wrist on top of the handle.
		late = np.roll(sh, 2 * LAG, axis=0)
		drop = sh + 0.985 * ARM_REACH * unit(np.stack([late[:, 0] - sh[:, 0] + sx * 0.100, np.full(b.T, -ARM_REACH), late[:, 2] - sh[:, 2] + go((0.0, 0.02), (0.30, 0.04), (0.60, 0.20), (2.10, 0.22), (2.40, 0.09), (2.60, 0.05), (4.6, 0.02))], 1))
		ground = np.array([sx * x, hold, hand_z])
		rack, top = sh + vec(sx * 0.160, 0.065, 0.085, b.T), sh + vec(sx * 0.030, 0.988 * ARM_REACH, 0.0, b.T)
		l, o = lift[:, None], press[:, None]
		# Up past the front of the body, with the elbows behind the weights.
		path = drop * (1 - l) + rack * l + vec(sx * 0.02, 0.0, 0.16, b.T) * np.sin(np.pi * l)
		over = rack * (1 - o) + top * o + vec(sx * 0.055, 0, 0, b.T) * np.sin(np.pi * o)
		palm = np.where(o > 0, over, path) * (1 - f) + ground * f
		far_out = np.linalg.norm(palm - sh, axis=1)
		palm = sh + unit(palm - sh) * no_longer(far_out, 0.990 * ARM_REACH, 0.006)[:, None]
		palm = gaussian_filter1d(palm, 1.8, axis=0, mode='wrap')
		thumb = unit(vec(-sx * np.sin(np.radians(80 * np.clip(lift, 0, 1))), 0.45 * np.sin(np.pi * np.clip(lift, 0, 1)), np.cos(np.radians(80 * np.clip(lift, 0, 1))), b.T))
		pole = (sx * (0.35 + 0.35 * lift + 0.35 * press), -0.1 * floor - 0.9 * lift + 0.6 * press, -1.0 + 0.75 * lift - 0.05 * press)
		b.arm(side, palm, vec(*pole, b.T), thumb)
		# On the floor the handles lie level, so the hands point straight down.
		fore = unit(b.joint(f'{rig.SIDES[side]}_wrist') - b.joint(f'{rig.SIDES[side]}_elbow'))
		level = (between(t, 0.40, down - 0.08) - between(t, free, free + 0.40))[:, None]
		free_arm = b.world.copy(), b.pos.copy()
		b.arm(side, palm, vec(*pole, b.T), thumb, hand=unit(fore * (1 - level) + vec(0.0, -1.0, 0.0, b.T) * level))
		b.world, b.pos = (np.where(level[:, None] > 0, now, then) for now, then in zip((b.world, b.pos), free_arm))
	return b


def jump_squat_dumbbells(t):
	"""The body of jump_squat() with a dumbbell in each hand: they hang beside the legs, the jump throws them up to the shoulders, and they come down with him."""
	b = jump_squat(t, shallow=0.34)  # seen from behind, thighs below the level cover the buttocks
	go = partial(track, t, JUMP_SQUAT, soft=0.03)
	# In the air from 0.46 to 0.84 and from 1.89 to 2.29. The weights only leave the hang once the legs have thrown them; they are
	# highest a moment after the body and sink back during the landing.
	throw = go(*((at + start, v) for start in (0.0, 1.43) for at, v in ((0.27, 0), (0.42, 0.14), (0.60, 0.72), (0.73, 0.98), (0.77, 1), (0.86, 0.90), (1.02, 0.46), (1.18, 0.08), (1.30, 0))))
	deep = np.clip((0.95 - b.pos[:, 0, 1]) / 0.5, 0, 1)
	for side, sx in enumerate(SIGN):
		sh = b.joint(f'{rig.SIDES[side]}_shoulder')
		late = np.roll(sh, 2 * LAG, axis=0) - sh
		wide = 0.18 + 0.185 * ease(np.clip(1.5 * deep, 0, 1))  # round the knees
		hang_at = unit(np.stack([sx * wide, np.full(b.T, -1.0), np.clip(late[:, 2] / ARM_REACH, -0.08, 0.08) + 0.03 - 0.10 * deep], 1))
		upper, flex = np.radians(26 * throw), np.radians(9 + 121 * throw)
		# Shoulder to elbow turns forward from the hang, the forearm folds up in front, thumbs up.
		w = np.clip(throw * 1.6, 0, 1)[:, None]
		arm = unit(hang_at * (1 - w) + vec(sx * 0.16, -np.cos(upper), np.sin(upper), b.T) * w)
		elbow = sh + UPPER_ARM * arm
		a = np.arctan2(arm[:, 2], -arm[:, 1]) + flex
		palm = elbow + 0.995 * FOREARM * unit(vec(sx * wide * (1 - throw) * 0.8, -np.cos(a), np.sin(a), b.T))
		b.arm(side, palm, elbow - sh - 0.5 * (palm - sh), vec(0.0, np.sin(a), np.cos(a), b.T))
	return b


CLEAN_DUMBBELLS = 4.9


def clean_and_press_dumbbells(t):
	"""From hanging at the sides: a short dip, the hips throw the dumbbells up to the shoulders, caught with soft knees, pressed and held overhead, and down in two stages.

	Pull, catch and press keep the times of clean_and_press(), 0.05 s later."""
	b = Body(len(t), breath=0)
	go = partial(track, t, CLEAN_DUMBBELLS, soft=0.045)
	tall = stand_y(0.16, 0.10, 0.045, 6, 0, -4)
	b.trunk(y=go((0.0, tall), (0.10, tall - 0.006), (0.55, 0.828), (0.85, tall + 0.010), (1.11, 0.822), (1.35, 0.780), (1.67, 0.858), (1.89, tall + 0.006), (2.70, tall), (3.10, tall), (3.48, tall - 0.028), (3.75, tall - 0.003), (4.15, tall - 0.022), (4.50, tall)),
		z=go((0.0, 0.045), (0.10, 0.040), (0.55, -0.070), (0.85, 0.045), (1.11, 0.015), (1.35, -0.005), (1.67, 0.030), (1.89, 0.045), (4.00, 0.045), (4.15, 0.030), (4.50, 0.045)),
		lean=go((0.0, 1), (0.10, 2), (0.55, 34), (0.85, -4), (1.11, 4), (1.35, 8), (1.67, 0), (1.95, -4), (2.25, 0), (3.05, 0), (3.48, -3), (3.85, -1), (4.15, 5), (4.50, 1)),
		spine=go((0, 0), (0.55, 3), (0.85, -3), (1.35, 1), (1.90, -3), (2.25, 0), (3.48, -2), (4.0, 0)), head=go((0, 1), (0.55, 22), (0.85, -2), (1.35, -2), (1.85, -8), (2.20, 2), (3.0, 2), (3.35, -6), (3.80, 2), (4.50, 1)),
		shrug=go((0, -3), (0.65, -2), (0.89, 13), (1.15, 2), (1.65, 1), (2.20, 22), (3.05, 22), (3.48, 1), (4.10, -3)), protract=go((0, 0), (1.17, 5), (1.65, 3), (2.20, 0), (3.48, 2), (4.1, 0)))
	heel = np.maximum(go((0.65, 0), (0.85, 18), (1.03, 0), (1.71, 0), (1.89, 8), (2.11, 0)), 0)
	stand(b, x=0.16, heel=heel, turn=-4, knee_out=go((0, 0), (1.35, 3), (1.89, 0)))
	top = hang_top_at(b, int(np.argmin(np.abs(t - 2.6))), 0.22, 0.01)
	lift = go((0.0, 0), (0.68, 0), (0.84, 0.17), (0.99, 0.62), (1.14, 0.96), (1.24, 1), (3.62, 1), (3.76, 0.90), (3.98, 0.38), (4.18, 0.04), (4.32, 0), soft=0.03)
	press = go((0.0, 0), (1.66, 0), (1.86, 0.28), (2.08, 0.82), (2.24, 1), (3.02, 1), (3.18, 0.86), (3.36, 0.30), (3.54, 0.02), (3.60, 0), soft=0.035)
	for side, sx in enumerate(SIGN):
		sh = b.joint(f'{rig.SIDES[side]}_shoulder')
		late = np.roll(sh, LAG, axis=0) - sh
		hang_at = sh + 0.988 * ARM_REACH * unit(np.stack([late[:, 0] + sx * 0.080, np.full(b.T, -ARM_REACH), late[:, 2] + go((0.0, 0.03), (0.55, 0.045), (0.80, 0.02), (4.2, 0.03))], 1))
		rack = sh + vec(sx * 0.170, 0.075, 0.070, b.T)
		over = np.stack([np.full(b.T, sx * 0.22), np.full(b.T, top), sh[:, 2] * 0 + 0.01], 1)
		l, o = lift[:, None], press[:, None]
		path = hang_at * (1 - l) + rack * l + vec(sx * 0.015, 0.0, 0.175, b.T) * np.sin(np.pi * l)
		palm = np.where(o > 0, rack * (1 - o) + over * o + vec(sx * 0.045, 0, 0, b.T) * np.sin(np.pi * o), path)
		palm = sh + unit(palm - sh) * np.minimum(np.linalg.norm(palm - sh, axis=1), 0.992 * ARM_REACH)[:, None]
		turn = np.radians(90 * np.clip(lift, 0, 1) ** 1.3)  # from palms to the body to palms forward
		thumb = unit(vec(-sx * np.sin(turn), 0.5 * np.sin(np.pi * np.clip(lift, 0, 1)), np.cos(turn), b.T))
		b.arm(side, palm, vec(sx * (0.35 + 0.45 * lift + 0.2 * press), -0.95 * lift + 0.65 * press, -1.0 + 0.85 * lift - 0.10 * press, b.T), thumb)
	return b


# ── bikes and the elliptical ────────────────────────────────────────────────
# lib/cardio.py knows where pedals, plates and levers are; the body is fitted to them. Two turns of the cranks per loop,
# and whatever moves once in two turns makes the second one a little different.


SPIN, ROAD, AIR, STRIDE = 84 / 60, 84 / 60, 56 / 30, 62 / 30  # seconds for two turns
M = 1 / figure.UNIT  # a metre in rig units


def crank_angle(t) -> np.ndarray:
	return cardio.angle(len(t), 2)


def on_pedals(b: Body, machine: str, a, knees=0.10, toe_out=3.0) -> None:
	"""The balls of both feet on the pedals, soles flat on them. knees: how far they point outwards."""
	for side, sx in enumerate(SIGN):
		pitch = cardio.tilt(machine, side, a)
		q = quat.mul(b._rot('y', sx * (toe_out - FOOT_LINE)), b._rot('x', pitch))
		up = quat.rotate(b._rot('x', pitch), vec(0, cardio.MACHINES[machine]['deck'] * M + rig.REST[rig.J['left_foot'], 1], 0.01 * M, b.T))
		s = rig.SIDES[side]
		to_ball = np.broadcast_to(rig.REST[rig.J[f'{s}_foot']] - rig.REST[rig.J[f'{s}_ankle']], (b.T, 3))
		b.leg(side, cardio.pin(machine, side, a) * M + up - quat.rotate(q, to_ball), vec(sx * knees, 0.15, 1.0, b.T), q)


def hold(b: Body, side: int, at, pole, thumb, bend=0.0) -> None:
	"""One hand on a grip. bend: the hand turned down against the forearm (deg), as far as the wrist gives to lie square on a handle."""
	thumb = unit(np.broadcast_to(np.asarray(thumb, float), (b.T, 3)))
	b.arm(side, at, pole, thumb)
	if np.any(bend):
		s = rig.SIDES[side]
		for _ in range(6):  # the wrist moves with the hand, and the forearm with the wrist
			fore = unit(b.joint(f'{s}_wrist') - b.joint(f'{s}_elbow'))
			axis = unit(np.cross(fore, thumb))
			b.arm(side, at, pole, thumb, hand=quat.rotate(quat.from_axis_angle(-np.radians(bend) * axis), fore))


def lean_over(b: Body, deg) -> None:
	"""Body and bike together, about the line on the floor between the wheels; positive to the left."""
	q = b._rot('z', -np.asarray(deg, float))
	for j in range(b.world.shape[1]):
		b.world[:, j] = quat.mul(q, b.world[:, j])
		b.pos[:, j] = quat.rotate(q, b.pos[:, j])
	for d in (b.palm, b.thumb):
		for side in d:
			d[side] = quat.rotate(q, d[side])


def spinning(t):
	"""On a spin bike at 86 turns a minute, hands loosely on the sloping part of the bar."""
	b, a = Body(len(t), breath=0.35), crank_angle(t)
	w = lambda size, at, k=1.0: size * np.cos(k * a - np.radians(at))  # k = 0.5: once per loop, 1: with the left leg, 2: with both
	b.trunk(x=w(0.004, 100) + w(0.002, 40, 0.5), y=1.181 * M + w(0.0015, 60, 2), z=-0.215 * M, lean=32 + w(0.7, 150, 2), spine=22 + w(0.6, 190, 2) + w(0.5, 30, 0.5),
		head=14 + w(1.0, 230, 2) + w(1.0, 80, 0.5), shrug=-2 + w(0.8, 120, 2), protract=6 + w(0.6, 60, 0.5), drop=w(1.4, 165), turn=w(1.6, 250), side=w(1.0, 320) + w(0.4, 10, 0.5),
		twist=w(1.4, 80), tilt=w(0.6, 350) + w(0.6, 60, 0.5))
	on_pedals(b, 'spin_bike', a)
	x, y, z = (c * M for c in cardio.MACHINES['spin_bike']['grip'])
	for side, sx in enumerate(SIGN):
		hold(b, side, vec(sx * x, y, z, b.T), vec(sx * 0.75, -0.8, -0.35, b.T), (sx * -0.10, 0.48, 0.87), 14)
	return b


def road_cycling(t):
	"""On a road bike at 86 turns a minute, hands on the brake hoods, trunk at 45 degrees. It stays in the picture and sways a little."""
	b, a = Body(len(t), breath=0.35), crank_angle(t)
	w = lambda size, at, k=1.0: size * np.cos(k * a - np.radians(at))
	b.trunk(x=w(0.004, 100) + w(0.002, 40, 0.5), y=1.091 * M + w(0.0015, 60, 2), z=-0.213 * M, lean=38 + w(0.6, 150, 2), spine=20 + w(0.6, 190, 2) + w(0.5, 30, 0.5),
		head=16 + w(1.0, 230, 2) + w(0.9, 80, 0.5), shrug=-2 + w(0.8, 120, 2), protract=10 + w(0.6, 60, 0.5), drop=w(1.5, 165), turn=w(1.8, 250), side=w(1.0, 320) + w(0.4, 10, 0.5),
		twist=w(1.5, 80), tilt=w(0.6, 350) + w(0.6, 60, 0.5))
	on_pedals(b, 'road_bike', a, knees=0.04)
	# The hood passes between thumb and index finger: the palm lies on it from above and outside, four fingers go round the outer side and under it, the thumb inside.
	x, y, z = (c * M for c in cardio.MACHINES['road_bike']['grip'])
	for side, sx in enumerate(SIGN):
		b.arm(side, vec(sx * x, y, z, b.T), vec(sx * 0.65, -0.9, -0.3, b.T), vec(-sx * 0.56, 0.76, 0.35, b.T), hand=vec(sx * -0.10, -0.42, 0.90, b.T))
	lean_over(b, cardio.sway('road_bike', a))
	return b


AIR_SWAY = (5.5, 143), (12.0, 90), -20.5, -60  # hips up and down, shoulders up and down, hips and shoulders turned by the distance between the hands


def air_cycling(t):
	"""On an air bike at 64 turns a minute: each arm pulls its lever back while the leg on that side pushes, and the trunk turns along.

	How far is filmed (yt-assault-bike-1, 62 turns a minute): the shoulders 21 degrees to each side, the hips 8 with them, and the hip of the leg that comes up
	rises by 4. No two turns are quite the same there, nor here."""
	b, a = Body(len(t), breath=0.5), crank_angle(t)
	w = lambda size, at, k=1.0: size * np.cos(k * a - np.radians(at))
	grips = [cardio.lever_point('air_bike', side, a, cardio.MACHINES['air_bike']['grip']) * M for side in (0, 1)]
	apart = (grips[0] - grips[1])[:, 2] / M  # the left hand in front, up to 40 cm
	b.trunk(x=w(0.005, 100) + w(0.002, 40, 0.5), y=1.195 * M + w(0.0015, 60, 2), z=-0.245 * M, lean=16 + w(0.9, 150, 2), spine=10 + w(0.8, 190, 2) + w(0.6, 30, 0.5),
		head=8 + w(1.0, 230, 2) + w(1.0, 80, 0.5), shrug=-2 + w(0.9, 120, 2), protract=5 + w(1.0, 200, 2), drop=w(*AIR_SWAY[0]) + w(0.5, 120, 0.5), turn=AIR_SWAY[2] * apart * (1 + w(0.07, 60, 0.5)), side=w(*AIR_SWAY[1]) + w(0.5, 10, 0.5),
		twist=AIR_SWAY[3] * apart * (1 + w(0.05, 200, 0.5)), tilt=w(0.8, 350) + w(0.6, 60, 0.5))
	on_pedals(b, 'air_bike', a, toe_out=0)
	for side, sx in enumerate(SIGN):
		hold(b, side, grips[side], vec(sx * 0.75, -0.9, -0.35, b.T), (-sx, 0.0, 0.0))
	return b


def elliptical(t):
	"""58 strides a minute per leg. The balls of the feet stay on the plates, the heel comes up behind; the levers move against the legs."""
	b, a = Body(len(t), breath=0.5), crank_angle(t)
	w = lambda size, at, k=1.0: size * np.cos(k * a - np.radians(at))
	m = cardio.MACHINES['elliptical']
	grips = [cardio.lever_point('elliptical', side, a, m['grip']) * M for side in (0, 1)]
	apart = (grips[0] - grips[1])[:, 2] / M
	b.trunk(x=w(0.016, 135) + w(0.003, 40, 0.5), y=1.212 * M + w(0.008, 60, 2), z=0.385 * M + w(0.004, 100, 2), lean=5 + w(0.8, 150, 2), spine=5 + w(0.8, 190, 2) + w(0.5, 30, 0.5),
		head=4 + w(0.9, 230, 2) + w(0.9, 80, 0.5), shrug=-2 + w(0.9, 120, 2), protract=4 + w(0.8, 200, 2), drop=w(2.2, 300), turn=10 * apart, side=w(1.2, 320) + w(0.4, 10, 0.5),
		twist=-28 * apart, tilt=w(0.7, 350) + w(0.5, 60, 0.5))
	along, above = m['plate']
	for side, sx in enumerate(SIGN):
		c = a + np.pi * side
		plate = np.degrees(cardio.linkage('elliptical', side, a)[1])
		lift = 8 + 8 * np.cos(c - np.radians(285)) + 1.5 * np.cos(2 * c - np.radians(210)) + 1.2 * np.cos(c / 2 - 0.6)
		turn = b._rot('y', sx * (2 - FOOT_LINE))
		q, toes = quat.mul(turn, b._rot('x', plate + lift)), quat.mul(turn, b._rot('x', plate))
		s = rig.SIDES[side]
		to_ball = np.broadcast_to(rig.REST[rig.J[f'{s}_foot']] - rig.REST[rig.J[f'{s}_ankle']], (b.T, 3))
		ball = cardio.plate_point(side, a, along, above + rig.REST[rig.J['left_foot'], 1] / M) * M
		b.leg(side, ball - quat.rotate(q, to_ball), vec(sx * 0.10, 0.15, 1.0, b.T), q, toes)
	for side, sx in enumerate(SIGN):
		# Thumbs up along the lever, which leans outwards and back a little.
		lever = cardio.linkage('elliptical', side, a)[0]
		hold(b, side, grips[side], vec(sx * 0.55, -1.0, -0.25, b.T), cardio.turned((sx * 0.07, 1.0, 0.02), lever))
	return b


# ── body weight, on a bench, rings and a post ────────────────────────────────


def rise_on(b: Body, side: int, ankle, flex) -> np.ndarray:
	"""How far up the trunk has to go for this leg to reach its ankle with the knee bent by `flex` degrees."""
	hip = b.joint(f'{rig.SIDES[side]}_hip')
	long2 = rig.THIGH**2 + rig.SHIN**2 + 2 * rig.THIGH * rig.SHIN * np.cos(np.radians(flex))
	return ankle[:, 1] + np.sqrt(long2 - (hip[:, 0] - ankle[:, 0]) ** 2 - (hip[:, 2] - ankle[:, 2]) ** 2) - hip[:, 1]


def on_heel(z, up) -> tuple[np.ndarray, np.ndarray]:
	"""Depth and height of the ball of a foot that rests on its heel, toes `up` degrees; z is where the ball would be on the floor."""
	a, ball = np.radians(up), rig.REST[rig.J['left_foot'], 1]
	return z - HEEL_BACK * (1 - np.cos(a)) - ball * np.sin(a), HEEL_BACK * np.sin(a) - ball * (1 - np.cos(a))


def in_plane(pitch) -> np.ndarray:
	"""Directions (T, 3) in the side plane: 0 up, 90 forward, 180 down, 270 backward."""
	a = np.radians(pitch)
	return np.stack([0 * a, np.cos(a), np.sin(a)], axis=-1)


BENCH_DIP = 2.55


def bench_dip(t):
	"""Hands on the edge of a bench behind, straight legs on their heels: down to a right angle at the elbows, the back close to the bench.

	Averaged over six reps of the clip, 1.8 times slower. Elbows and knees settle where the body is: the hips swing about the heels."""
	b = Body(len(t), breath=0)
	go = partial(beat, t, BENCH_DIP)
	flex = 9 + 82 * go(0, 0.07, 0.26, 0.50, 0.72, 0.87, 0.96, 1, 1, 0.95, 0.78, 0.52, 0.26, 0.08)
	body = dict(lean=-17 + go(0, 0, 0, 0, 0.5, 1, 1.5, 2, 2, 1.5, 1, 0.5, 0, 0), spine=go(10, 10.3, 12, 15, 18, 20.5, 22, 22.5, 22.5, 21.5, 19, 16, 13, 10.8),
		head=go(5, 5, 6, 7, 8.5, 9.5, 10, 10.5, 10.5, 10, 9, 7.5, 6, 5), shrug=go(-6, -5, -3, 0, 3, 5, 6.5, 7, 7, 6, 3.5, 0.5, -2.5, -5), protract=go(-8, -8, -7.5, -7, -6, -5.5, -5, -5, -5, -5.5, -6, -7, -7.5, -8))
	b.trunk(y=0.0, z=0.0, **body)
	x, top, wide = 0.205, BENCH_TOP + 0.014, 0.095
	# The hand tips a little over the edge, the fingers hang down in front of it.
	fingers = np.array([0.0, -np.sin(0.10), np.cos(0.10)])
	palm = np.array([x, top, rig.GRIP_ALONG])
	wrist = (palm - rig.GRIP_ALONG * fingers + rig.GRIP_OUT * np.array([0.0, fingers[2], -fingers[1]])) * [0, 1, 1] + np.zeros((b.T, 3))
	z, y = on_heel(1.135, 50.0)
	ankle = foot_at(b, 0, wide, z, y + 0.013, -50.0, -4)
	# Two lengths settle where the shoulders are: from the hands as bent as the elbows, from the heels as bent as the knees.
	sh, hip = b.joint('left_shoulder'), b.joint('left_hip')
	arm = np.sqrt(UPPER_ARM**2 + rig.LOWER_ARM**2 + 2 * UPPER_ARM * rig.LOWER_ARM * np.cos(np.radians(flex)) - (sh[:, 0] - x) ** 2)
	knee = np.radians(go(8, 8.2, 8.5, 8.8, 9.2, 9.8, 10.6, 11, 11, 10.2, 9.4, 8.8, 8.3, 8))
	leg = np.sqrt(rig.THIGH**2 + rig.SHIN**2 + 2 * rig.THIGH * rig.SHIN * np.cos(knee) - (hip[:, 0] - ankle[:, 0]) ** 2)
	flat = np.array([0.0, 1.0, 1.0])
	at = rig.two_bone(wrist, ankle * flat - (hip - sh) * flat, vec(0, 1, 0, b.T), arm, leg)[0]
	b.trunk(y=at[:, 1] - sh[:, 1], z=at[:, 2] - sh[:, 2], **body)
	for side, sx in enumerate(SIGN):
		q = quat.mul(b._rot('y', sx * -4.0), b._rot('x', -50.0))
		b.leg(side, ankle * [sx, 1, 1], vec(sx * 0.12, 1.0, 0.5, b.T), q)
		b.arm(side, vec(*palm, b.T) * [sx, 1, 1], vec(sx * 0.12, 0.25, -1.0, b.T), vec(-sx * 1.0, 0.0, 0.0, b.T), hand=vec(*fingers, b.T))
	return b


SINGLE_DEADLIFT = 4.2


def single_leg_deadlift(t):
	"""Standing on the left leg, the trunk tips forward and the right leg rises behind it until both are level.

	Averaged over the two full reps of the clip, at its speed. The free foot leaves first, the trunk is level a moment before the leg stops, and on the way
	back the foot only touches the floor. His pelvis opens by 18 degrees, ours stays nearly square; the arms hang, he folds them."""
	b = Body(len(t), breath=0.3)
	go = partial(beat, t, SINGLE_DEADLIFT)
	ankle = foot_at(b, 0, 0.065, 0.10, 0.0, 0.0, -8)
	body = dict(x=0.052 + 0.006 * go(-1, -0.6, 0, 0.6, 1, 1, 0.8, 0.5, 0.2, 0, 0, 0, 0.1, 0.2, 0.4, 0.7, 1, 1, 0.7, 0.2, -0.4, -0.8),
		z=ankle[:, 2] + go(0.078, 0.077, 0.072, 0.066, 0.064, 0.060, 0.053, 0.045, 0.041, 0.041, 0.044, 0.048, 0.052, 0.053, 0.050, 0.045, 0.046, 0.060, 0.076, 0.083, 0.082, 0.080),
		lean=go(2, 2.6, 5, 11.5, 22, 33, 43, 53, 61.5, 69, 75, 79, 81.5, 82.5, 82, 78, 68.5, 54, 38, 23.5, 12, 5),
		spine=go(2, 2, 2.5, 3.5, 4.5, 5, 5.5, 6, 6, 6, 6, 6, 6, 6, 6, 6, 5.5, 5, 4, 3, 2.5, 2),
		head=go(5, 5, 6, 9, 15, 21, 27, 33, 38, 42, 45, 47, 48, 48, 47, 44, 37, 28, 19, 11, 7, 5), shrug=-3,
		protract=go(0, 0, 0, 1, 2, 4, 5, 7, 8, 9, 10, 10, 10, 10, 10, 9, 8, 6, 3, 1, 0, 0),
		drop=go(1, 1, 1.5, 2.5, 4, 5.5, 6.5, 7, 7, 7, 7, 6.5, 6.5, 6, 6.5, 7, 7, 6, 4.5, 3, 2, 1), turn=go(3, 2.5, 1.5, 0.5, 0, -0.5, -0.5, -0.5, -0.5, -1, -1, -1.5, -2, -2, -2, -1.5, -1, 0, 0.5, 1.5, 2, 3))
	b.trunk(y=0.0, **body)
	b.trunk(y=rise_on(b, 0, ankle, go(9, 9, 9.5, 10, 11, 12, 13, 14, 15.5, 17, 18.5, 20, 21.5, 22, 21.5, 19.5, 17, 15, 13, 11, 9.5, 9)), **body)
	b.plant(0, 0.065, 0.10, turn=-8, knee_out=2)
	# The free leg by its angles in the air, by its spot on the floor when it touches down beside the other foot.
	thigh = go(174, 174.5, 177, 184.5, 198, 213, 227.5, 240.5, 251, 259, 265, 269, 271.5, 272.5, 271.5, 267, 256, 237, 211, 189.5, 178, 174.5)
	shin = thigh + go(16, 18, 23, 28, 25, 19, 14.5, 11.5, 10, 9, 8.5, 8, 8, 8, 8.5, 10, 13, 18, 26, 33, 29, 20)
	point = go(6, 7, 11, 20, 35, 49, 56, 57, 56, 53, 50, 48, 47, 47, 47.5, 49, 51, 51, 43, 27, 14, 8)
	hip = b.joint('right_hip')
	free = hip + rig.THIGH * in_plane(thigh) + rig.SHIN * in_plane(shin) - vec(0.020, 0, 0, b.T)
	u = t / SINGLE_DEADLIFT
	down = (1 - between(u, 0.02, 0.12) + between(u, 0.87, 0.99))[:, None]
	# In the air at a right angle to the shin, as if standing on a wall behind him; the clip's foot hangs pointed. On the floor as filmed.
	point = point * down[:, 0] + (shin - 180) * (1 - down[:, 0])
	spot = foot_at(b, 1, 0.062, 0.055, 0.0, point, -8)
	foot = free * (1 - down) + spot * down
	slack = 1 - down[:, 0]
	# The toes, straight in the air, stay clear of the floor.
	ball = foot[:, 1] + (rig.REST[rig.J['left_foot'], 1] - rig.REST[rig.J['left_ankle'], 1]) * np.cos(np.radians(point)) - 0.118 * np.sin(np.radians(point))
	room = ball - rig.REST[rig.J['left_foot'], 1] - TOE_AHEAD * np.sin(np.radians(point)) * slack - 0.012 * slack
	foot = foot + vec(0, 0.018 * np.logaddexp(0, -room / 0.018) * slack, 0, b.T)
	b.leg(1, foot, in_plane(thigh - 90) + vec(-0.05, 0, 0, b.T), quat.mul(b._rot('y', 8.0), b._rot('x', point)),
		quat.mul(b._rot('y', 8.0), b._rot('x', point * slack)))
	for side, sx in enumerate(SIGN):
		# Nearly plumb from the shoulders, and a moment behind them.
		here = b.joint(f'{rig.SIDES[side]}_shoulder')
		late = np.roll(here, 3, axis=0)
		px, pz = late[:, 0] + sx * 0.080, late[:, 2] + 0.025
		drop = np.sqrt((0.972 * ARM_REACH) ** 2 - (px - here[:, 0]) ** 2 - (pz - here[:, 2]) ** 2)
		b.arm(side, np.stack([px, here[:, 1] - drop, pz], 1), vec(sx * 0.35, 0.0, -1.0, b.T), vec(-sx * 0.15, 0.0, 1.0, b.T))
	return b


RING_ROW, RINGS = 3.0, (2.05, 0.30)  # seconds; height and depth of the bar that the straps hang from, in metres


def suspended_row(t):
	"""Leaning back on the heels with straight arms, the straight body pulled up until the hands are beside the chest.

	Averaged over three reps of the clip, 1.4 times slower. The rings can only swing about the bar; the elbows follow from where they and the body are."""
	b = Body(len(t), breath=0)
	go = partial(beat, t, RING_ROW)
	up = go(0, 0.01, 0.08, 0.26, 0.52, 0.76, 0.93, 1, 0.97, 0.87, 0.74, 0.58, 0.42, 0.27, 0.15, 0.07, 0.02)
	back = 56 - 24 * up  # the body from vertical; his feet are further back and he ends nearly upright
	toes = 17 - 13 * up
	z, y = on_heel(0.0, toes)
	ankle = foot_at(b, 0, 0.11, z, y, -toes, -6)
	a = np.radians(back - 3.9)
	long = 0.998 * (rig.THIGH + rig.SHIN)
	fixed_hips(b, ankle[:, 1] + long * np.cos(a), ankle[:, 2] - long * np.sin(a), lean=-back, spine=go(4, 4, 3.5, 2, 0, -2, -3, -3.5, -3.5, -3, -2, -0.5, 1, 2, 3, 3.5, 4),
		head=-back + go(24, 24, 23, 21, 19, 18, 17, 16, 16, 17, 18, 19, 20, 21, 22, 23, 24), shrug=go(4, 4, 2, -1, -3, -5, -6, -6, -6, -5, -4, -3, -1, 1, 2.5, 3.5, 4),
		protract=go(12, 11, 7, 0, -7, -12, -15, -16, -16, -14, -11, -7, -2, 3, 7, 10, 12))
	for side, sx in enumerate(SIGN):
		b.leg(side, ankle * [sx, 1, 1], vec(sx * 0.15, 0.6, 1.0, b.T), quat.mul(b._rot('y', sx * -6.0), b._rot('x', -toes)))
	bar = np.array([0.0, RINGS[0], RINGS[1]]) / figure.UNIT
	x = 0.200
	# Straight arms and straps are one line at the start: that sets the length of the straps.
	sh = b.joint('left_shoulder')
	i = int(np.argmin(up))
	start = sh[i] - bar
	swing0 = np.arctan2(-start[2], -start[1])
	strap = np.hypot(start[1], start[2]) - np.sqrt((0.992 * ARM_REACH) ** 2 - (sh[i, 0] - x) ** 2)
	swing = swing0 - np.radians(RING_SWING) * up
	for side, sx in enumerate(SIGN):
		palm = vec(sx * x, bar[1] - strap * np.cos(swing), bar[2] - strap * np.sin(swing), b.T)
		# The thumb lies on the ring, square to the strap.
		b.arm(side, palm, vec(sx * (0.45 + 0.15 * up), -1.0, -0.35 - 0.4 * up, b.T), vec(0.0, np.sin(swing), -np.cos(swing), b.T))
	return b


RING_SWING = 8.0  # degrees that the straps come forward on the way up


SISSY = 3.8


def sissy_squat(t):
	"""On the balls of the feet the knees go forward and the body leans back, one line from the knees to the head; a post for one hand.

	Averaged over four reps of the clip, at its speed: the angles of feet, shins, thighs and trunk, built up from the planted toes. The hips give back a
	little before they open, as the text has it; he leans back 10 degrees more than his thighs at the bottom, ours stay in line."""
	b = Body(len(t), breath=0.3)
	go = partial(beat, t, SISSY)
	heel = go(0, 2.5, 13, 25, 37, 46, 52, 55, 56, 56, 55.5, 53, 46, 36.5, 26, 16, 7, 1.5)
	shin = go(183, 188, 202, 217.5, 231, 242, 249, 253, 255.5, 257, 257.5, 256.5, 251, 242, 230, 214.5, 199, 187)
	thigh = go(177.5, 170.5, 161, 152, 143.5, 136, 130.5, 127, 124.5, 123.5, 123.5, 125.5, 129.5, 135.5, 143.5, 153, 163, 172.5)
	ankle = foot_at(b, 0, 0.10, 0.10, 0.0, heel, -6)
	hip = ankle - rig.SHIN * in_plane(shin) - rig.THIGH * in_plane(thigh)
	fixed_hips(b, hip[:, 1], hip[:, 2], lean=go(2, 2.5, -7, -20.5, -33.5, -43, -49, -52.5, -55, -56, -56, -53.5, -48, -40, -29.5, -17.5, -7, 0), spine=go(2, 5, 7, 5, 3, 2, 1, 0, 0, 0, 0, 0.5, 2, 4, 6, 7, 5, 3),
		head=go(6, 5, -3, -13, -23, -31, -36, -39.5, -41.5, -42.5, -42.5, -40, -35, -28, -19, -9.5, -1.5, 4), shrug=go(-3, -3, -2, -1, 0, 1, 2, 2, 2, 2, 2, 2, 1, 0, -1, -2, -3, -3), protract=-4)
	for side in (0, 1):
		b.plant(side, 0.10, 0.10, heel=heel, turn=-6)
	# The free arm hangs beside the hip and lets the trunk turn about it.
	upper = go(193, 192.5, 187, 177, 167, 158, 152, 148, 145, 144, 144, 147, 152, 160, 170, 180, 188, 192)
	fore = go(176, 175, 168, 157, 146, 138, 133, 129, 127, 126, 126, 128, 133, 141, 151, 161, 169, 174)
	sh = b.joint('left_shoulder')
	elbow = sh + UPPER_ARM * unit(in_plane(upper) + vec(0.24, 0, 0, b.T))
	palm = elbow + 0.998 * FOREARM * unit(in_plane(fore) + vec(0.05, 0, 0, b.T))
	b.arm(0, palm, elbow - sh - 0.5 * (palm - sh), in_plane(fore - 90) + vec(-0.30, 0, 0, b.T))
	b.arm(1, vec(-0.43, 0.97, 0.08, b.T), vec(-0.8, -0.6, go(-0.7, -0.7, -0.6, -0.4, -0.2, 0, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0, -0.2, -0.4, -0.6, -0.7), b.T), vec(0.0, 1.0, 0.0, b.T))
	return b


UP_DOWN = 4.2


def up_down_plank(t):
	"""From the forearms to the hands and back, the right arm first; build() appends the mirrored rep, so the arms take turns at leading.

	Order and times after the average of the two reps of the clip, with shorter rests. While a forearm carries the body, its shoulder stays exactly over the
	resting elbow; the chest rolls a few degrees towards the arm that carries, the hips hardly. The palms face the floor all the time, he makes fists below."""
	b = Body(len(t), breath=0)
	go, sway = partial(track, t, UP_DOWN), partial(track, t, UP_DOWN, swap=True)
	x, floor, low_hand = 0.195, 0.047, 0.020
	roll = sway((0.0, -0.5), (0.32, -3.0), (0.80, -1.5), (1.25, 1.0), (1.75, 0), (2.15, 0.5), (2.65, 4.5), (3.05, 4.5), (3.50, 0.8), (3.90, 0.2))
	lean_to = sway((0.0, 0.010), (0.27, 0.024), (0.60, 0.006), (0.95, -0.026), (1.30, -0.010), (1.70, 0.004), (2.10, 0.022), (2.55, 0.016), (2.95, -0.022), (3.45, -0.010), (3.90, -0.004))
	ankle_y, ankle_z, leg = 0.160, -0.80, 0.795
	high = go((0.0, 0), (0.28, 0), (0.46, 0.12), (0.68, 0.48), (0.90, 0.78), (1.12, 0.94), (1.34, 1), (2.06, 1), (2.22, 0.93), (2.45, 0.60), (2.66, 0.24), (2.84, 0.08), (3.12, 0.05), (3.40, 0.01), (3.55, 0), soft=0.05)

	def trunk_at(lean):
		# One line that turns about the ankles, as in push_up().
		body = dict(x=lean_to, lean=lean, spine=-1.5 + 1.0 * high, head=lean - 3, protract=8, shrug=-4, twist=roll, turn=0.22 * roll)
		b.trunk(y=0.0, z=0.0, **body)
		hip = (b.joint('left_hip') + b.joint('right_hip')) / 2
		a = np.radians(lean)
		b.trunk(y=ankle_y + leg * np.cos(a) - hip[:, 1], z=ankle_z + leg * np.sin(a) - hip[:, 2], **body)

	top, low = 0.5785, floor + UPPER_ARM - 0.002
	lean = np.full(b.T, 82.0)
	# How much each forearm carries, left and right.
	carries = [go((0, 0.5), (0.12, 1), (0.34, 1), (0.50, 0), (3.34, 0), (3.52, 0.5)), go((0, 0.5), (0.12, 0), (2.70, 0), (2.86, 1), (3.34, 1), (3.52, 0.5))]
	elbow = None
	for _ in range(16):
		trunk_at(lean)
		sh = [b.joint(f'{n}_shoulder') for n in rig.SIDES]
		if elbow is None or _ < 8:
			elbow = [np.array([sx * (x + 0.006), floor, sh[0][0, 2] + 0.012]) for sx in SIGN]
		off = (1 - carries[0] - carries[1]) * ((sh[0] + sh[1])[:, 1] / 2 - (low + (top - low) * high))
		for c, s, e in zip(carries, sh, elbow):
			off = off + c * (s[:, 1] - floor - np.sqrt(UPPER_ARM**2 - (s[:, 0] - e[0]) ** 2 - (s[:, 2] - e[2]) ** 2))
		lean = lean + np.degrees(off) / 1.2
	spots = np.array([x, low_hand, elbow[0][2] + rig.LOWER_ARM + rig.GRIP_ALONG]), np.array([x + 0.01, low_hand, sh[0][int(np.argmax(high)), 2] + 0.070])
	# When each hand is in the air: on the way up, and on the way down. The right one leads.
	times = ((0.72, 1.32), (2.96, 3.52)), ((0.02, 0.52), (2.10, 2.80))
	for side, sx in enumerate(SIGN):
		(a0, a1), (d0, d1) = times[side]
		on_hand = between(t, a0, a1) - between(t, d0, d1)
		hop = 0.045 * np.sin(np.pi * np.clip((t - a0) / (a1 - a0), 0, 1)) ** 2 + 0.065 * np.sin(np.pi * np.clip((t - d0) / (d1 - d0), 0, 1)) ** 2
		palm = spots[0] + (spots[1] - spots[0]) * on_hand[:, None] + vec(0, hop, 0, b.T)
		w = on_hand[:, None]
		pole = 4 * (elbow[side] - sh[side]) * (1 - w) + vec(sx * 0.55, 0.25, -1.0, b.T) * w
		# The fingers hang a little while the hand is in the air.
		b.arm(side, palm * [sx, 1, 1], pole, vec(-sx * 1.0, 0.0, 0.0, b.T), hand=vec(sx * 0.03, -4.0 * hop, 1.0, b.T))
		b.leg(side, vec(sx * 0.085, ankle_y, ankle_z, b.T), vec(sx * 0.15, -1.0, 0.0, b.T), b._rot('x', 74.0), np.tile(quat.IDENTITY, (b.T, 1)))
	return b


# ── on foot ────────────────────────────────────────────────────────────────

@dataclass
class Gait:
	"""Climbing stairs on the spot: they move down and back under the feet at an even speed. Metres, seconds, degrees; "steps" count
	from the moment a foot lands to the moment the other one does.

	trail: one row per step of the loop, left first, none quite like the other: when and where each foot comes down (seconds, metres ahead and
	out), how high it was lifted for it, and how it lands (degrees more on the heel).
	pitch: of a foot against the ground, over the steps since it landed.
	"""
	step: float
	stride: float  # along the ground, per step
	stance: float  # steps from a foot's landing until its toes leave; below 1 there is a flight
	pitch: tuple
	trail: np.ndarray
	front: float  # how far ahead of the pelvis the ball of a flat foot comes down
	sole: soles.Sole = soles.BARE
	width: float = 0.095  # from the midline to the ball of the foot
	toe_out: float = 6.0
	slope: float = 0.0
	rise: float = 0.0  # height of a step of the stairs; stride is its depth then, and the stairs come down as they move back
	floor: float = 0.0  # height of the ground under the pelvis; on stairs, of the step a foot lands on at that moment
	swing: tuple = ()  # a foot's way through the air, relative to the pelvis: (share of the swing, metres ahead, metres above the ground)
	flex: float = 0.995  # how far a leg straightens at most

	@property
	def seconds(self) -> float:
		return len(self.trail) * self.step


def _footfalls(t, g: Gait):
	"""Steps since the first landing, and per foot the ball's way along the ground (0 where it lands), its height, sideways shift and pitch."""
	n, M = len(g.trail), figure.UNIT
	speed = g.stride / g.step
	landing = np.arange(-n, 2 * n) * g.step + np.tile(g.trail[:, 0], 3)
	u = CubicSpline(landing, np.arange(-n, 2 * n))(t)  # through all the landings: what the body follows
	feet = []
	for side in (0, 1):
		f = {k: np.zeros(len(t)) for k in ('s', 'h', 'pitch', 'x')}
		for k in range(side - 2, n + 2, 2):  # every landing of this foot that the loop sees
			here, then = g.trail[k % n], g.trail[(k + 2) % n]
			start, end = k * g.step + here[0], (k + 2) * g.step + then[0]
			on = (t >= start) & (t < end)
			if not on.any():
				continue
			stay, last = g.stance, (end - start) / g.step

			def pitch_at(c):
				# A swing that is a little longer or shorter plays the same curve.
				w = np.clip((c - stay) / (last - stay), 0, 1)
				plain = track((c + (2 - last) * ease(w)) % 2, 2.0, *g.pitch, soft=0.06)
				return plain - here[4] * np.exp(-0.5 * (c / 0.16) ** 2) - then[4] * np.exp(-0.5 * ((last - c) / 0.16) ** 2)

			def standing(c, q, row):
				ahead, high = g.sole.roll(pitch_at(c if q == k else c + last))
				return np.stack([q * g.stride + row[1] + ahead, q * g.rise + high])

			# In the air: one curve that leaves the ground and meets it again with its speed and acceleration, so nothing jerks.
			ends = []
			for c, q, row in ((stay, k, here), (0.0, k + 2, then)):
				e = 0.01
				p = standing(c + e * np.arange(3) - 2 * e * (q == k), q, row)
				ends.append((p[:, 2 if q == k else 0], (p[:, 2] - p[:, 0]) / (2 * e), (p[:, 0] - 2 * p[:, 1] + p[:, 2]) / e**2))
			c = (t[on] - start) / g.step
			w = np.clip((c - stay) / (last - stay), 0, 1)
			share, ahead, high = np.array(g.swing).T
			at = stay + share * (last - stay)
			way = np.stack([ahead - g.front + speed * (start + at * g.step), g.sole.ball + (high - g.sole.ball) * then[3] + g.rise / g.step * (start + at * g.step)], axis=1)
			air = make_interp_spline(np.r_[stay, at, last], np.vstack([ends[0][0], way, ends[1][0]]), k=5, bc_type=tuple([(1, e[1]), (2, e[2])] for e in ends))
			s, h = np.where(c < stay, standing(c, k, here), air(np.maximum(c, stay)).T)
			f['s'][on] = (s - speed * t[on]) / M
			f['h'][on] = (h - g.rise / g.step * t[on]) / M
			f['pitch'][on] = pitch_at(c)
			f['x'][on] = (here[2] + (then[2] - here[2]) * ease(w)) / M
		feet.append(f)
	return u, feet


def lively(g: Gait, u, column: int) -> np.ndarray:
	"""A column of the trail as a smooth curve over the steps."""
	n = len(g.trail)
	return CubicSpline(np.arange(n + 1), np.append(g.trail[:, column], g.trail[0, column]), bc_type='periodic')(u % n)


def _on_feet(b: Body, g: Gait, feet, body: dict, height, dip=0.0) -> None:
	"""Trunk and legs. height: how the pelvis rises and falls; its level is as high as the legs reach without locking a knee.
	dip: it may be higher by this and give way where a leg would be too short."""
	up, M = np.radians(g.slope), figure.UNIT
	b.trunk(y=0.0, **body)
	slope = b._rot('x', -g.slope)
	placed = []
	for side, f in enumerate(feet):
		sx, s = SIGN[side], g.front / M + f['s']
		way, rest = quat.mul(slope, b._rot('y', sx * g.toe_out)), b._rot('y', -sx * soles.TURN)
		foot, toe = (quat.mul(quat.mul(way, b._rot('x', a)), rest) for a in (f['pitch'], f.get('toes', g.sole.toes(f['pitch']))))
		ball = vec(sx * (g.width / M + f['x']), g.floor / M + s * np.sin(up) + f['h'] * np.cos(up), s * np.cos(up) - f['h'] * np.sin(up), b.T)
		to_ball = np.broadcast_to(rig.REST[rig.J[f'{rig.SIDES[side]}_foot']] - rig.REST[rig.J[f'{rig.SIDES[side]}_ankle']], (b.T, 3))
		placed.append((ball - quat.rotate(foot, to_ball), foot, toe))
	room = np.min([_leg_room(b, side, a, g.flex) for side, (a, *_) in enumerate(placed)], axis=0)
	height = height + np.min(room - height) + dip
	if dip:
		over = _smooth(np.logaddexp(0, (height - room) / (0.3 * dip)) * 0.3 * dip, 3.0, repeat=True)
		height = height - over
		height = height + min(np.min(room - height), 0.0)
	b.trunk(y=height, **body)
	yaw = np.radians(g.toe_out - 1)
	for side, (ankle, foot, toe) in enumerate(placed):
		b.leg(side, ankle, vec(SIGN[side] * np.sin(yaw), 0.15, np.cos(yaw), b.T), foot, toe)


@dataclass
class Track:
	"""How a recorded walk or run (lib/strides.py) is put on our body. Degrees and metres."""
	floor: float = 0.01  # height of the ground under the pelvis
	width: float = 0.07  # from the midline to the ball of a foot, on average: our legs need more room than his
	toe_out: float = 6.0
	slope: float = 0.0
	flex: float = 0.997  # how far a leg straightens at most
	lean: float = 4.0  # the pelvis' pitch on average, and how much more the chest's is
	spine: float = 3.0
	head: float = 2.0
	open: float = 4.0  # how much further the arms hang out, past a broader chest and thighs
	loose: float = 1.6  # how much more than the forearm the hand lags, and by how many seconds
	late: float = 0.05
	reach: float = 0.95  # of his steps' length: our feet are longer, and the knees shouldn't lock
	dip: float = 0.0  # how far the body may give way at most, in metres, where a leg would be straight otherwise
	blend: float = 0.12  # seconds in which a foot changes from the ground to its filmed way, and back
	soft: float = 1.4  # frames
	meet: bool = False  # the filmed swing is shifted to start and end where the foot stands, a little more from frame to frame all the way
	clear: float = 0.018  # metres that a foot passes over the ground at least
	sole: soles.Sole = soles.BARE
	upper: str | None = None  # another recording for chest, head and arms, in step with this one


def _planted(t, c: dict, g: Track) -> list[dict]:
	"""Per foot the ball's way along the ground (0 under the pelvis), its height and sideways place in metres, the pitch of foot and toes.

	On the ground the recorded pitch rolls the sole over a floor that moves at an even speed. In the air the ball goes its recorded way."""
	T, V = c['seconds'], c['speed']
	curve = lambda name: lambda q: strides.at(c['curves'][name], np.asarray(q, float), T)
	middle = c['curves']['z'].mean()
	feet = []
	for side, sx in zip(rig.SIDES, SIGN):
		mine = [s for s in c['steps'] if s[0] == side]
		pitch, along, up, across = (curve(f'{side}_{k}') for k in ('pitch', 'ball_z', 'ball_up', 'ball_x'))
		wide = sx * (g.width - np.mean([s[0 + 4] * (1 if s[0] == 'left' else -1) for s in c['steps']]))
		f = {k: np.zeros(len(t)) for k in ('s', 'h', 'x', 'pitch', 'toes', 'down', 'air')}
		f['pitch'] = pitch(t)
		for k, (_, land, off, at, x) in enumerate(mine):
			_, again, _, there, nx = mine[(k + 1) % len(mine)]
			if k + 1 == len(mine):
				again, there = again + T, there + V * T

			def standing(q, at, x):
				ahead, high = g.sole.roll(pitch(q))
				return np.stack([at + ahead / g.reach, high, 0 * high + x])

			filmed = lambda q: np.stack([along(q) + V * q, up(q), across(q)])
			if g.meet:
				as_is, ends = filmed, np.array([off, again])
				(leave, come), air = (standing(ends, np.array([at, there]), np.array([x, nx])) - as_is(ends)).T, again - off
				filmed = lambda q: as_is(q) + leave[:, None] + (come - leave)[:, None] * ease(np.clip((q - off) / air, 0, 1))
			soft = min(g.blend, 0.3 * (again - off))

			for turn in (-T, 0, T):  # the swing may run over the end of the loop
				on = (t + turn >= land - 1e-9) & (t + turn < again - 1e-9)
				if not on.any():
					continue
				q = t[on] + turn
				# Into the air and back by way of both: for a moment the filmed foot and the rolling one move almost alike.
				early, late = 1 - between(q, off, off + soft), between(q, again - soft, again)
				s, h, w = early * standing(q, at, x) + late * standing(q, there, nx) + (1 - early - late) * filmed(q)
				f['s'][on], f['h'][on], f['x'][on] = g.reach * (s - V * q - middle), h, w + wide
				f['down'][on] = q <= off
				f['air'][on] = np.sin(np.pi * np.clip((q - off) / (again - off), 0, 1))
				# The toes stay on the ground until the foot leaves, then they straighten.
				give = f['pitch'][on] - g.sole.toes(f['pitch'][on])
				f['toes'][on] = f['pitch'][on] - give * (1 - between(q, off, off + 0.16))
		for k in ('s', 'h', 'x', 'toes'):  # the last corners, and what they have pressed into the ground
			f[k] = gaussian_filter1d(f[k], g.soft, mode='wrap')
		pitch, toes = np.radians(f['pitch'])[:, None], np.radians(f['toes'])[:, None]
		ahead, high = g.sole.outline.T
		tilt = np.where(ahead < -0.04, pitch, toes)
		low = np.min(f['h'][:, None] + high * np.cos(tilt) - ahead * np.sin(tilt), axis=1)
		over = gaussian_filter1d(np.maximum(g.clear * f['air'] - low, 0), 2.5, mode='wrap')  # his shoes were shorter than our feet
		f['h'] += over
		low += over
		f['h'] -= np.where(low > 0, low * np.clip(1.5 * gaussian_filter1d(f['down'], 2.5, mode='wrap') - 0.5, 0, 1), low)
		feet.append(f)
	return feet


def _recorded(t, slug: str, g: Track, height=None) -> Body:
	"""A recorded person's walk or run on our body: pelvis, chest, head, arms and feet each with their own curve.

	Only averages are ours: how upright he is, how far the arms hang out, how wide apart the feet are."""
	c = strides.stored(slug)
	b, M, T = Body(len(t), breath=0.3), figure.UNIT, c['seconds']
	t = np.arange(b.T) * T / b.T
	other, then = (strides.stored(g.upper), strides.in_step(slug, g.upper, t)) if g.upper else (c, t)

	def get(name, mean=True):
		there = name in ('pitch', 'twist', 'side', 'head', 'face', 'tilt') or 'upper' in name or 'fore' in name
		v = strides.at((other if there else c)['curves'][name], then if there else t, (other if there else c)['seconds'])
		return v - v.mean() * mean

	lean = get('lean')
	twist = get('twist')
	body = dict(x=get('x') / M, z=g.reach * get('z') / M, lean=g.lean + lean, spine=g.spine + get('pitch') - lean, turn=get('turn'), drop=get('drop'), twist=twist, side=get('side'),
		head=np.roll(g.head + get('head'), -2), face=get('face') - 0.75 * twist, tilt=get('tilt'), shrug=-2.0)
	feet = _planted(t, c, g)
	_on_feet(b, Gait(step=1, stride=0, stance=1, pitch=(), trail=np.zeros((1, 5)), front=0.0, width=0.0, toe_out=g.toe_out, slope=g.slope, floor=g.floor, sole=g.sole, flex=g.flex),
		[{'s': f['s'] / M, 'h': f['h'] / M, 'x': sx * f['x'] / M, 'pitch': f['pitch'], 'toes': f['toes']} for f, sx in zip(feet, SIGN)], body, (get('y') if height is None else height(c, t)) / M, g.dip / M)
	for side, sx in enumerate(SIGN):
		n = rig.SIDES[side]
		way = []
		for part in ('upper', 'fore'):
			a, o = np.radians(get(f'{n}_{part}', False)), np.radians(get(f'{n}_{part}_out', False) + g.open)
			way.append(vec(sx * np.sin(o), -np.cos(o) * np.cos(a), np.cos(o) * np.sin(a), b.T))
		upper, fore = way
		shoulder = b.joint(f'{n}_shoulder')
		middle = shoulder + UPPER_ARM * upper
		# No recording shows a hand well. It hangs loosely: where the forearm was a moment ago, and a little past that.
		behind = np.roll(fore, round(g.late * b.T / T), axis=0)
		hand = unit(fore + g.loose * (behind - fore))
		up = unit(np.cross(fore, vec(sx, 0, 0, b.T))) * sx
		thumb = up + vec(-sx * 0.35, 0, 0, b.T)
		across = unit(thumb - hand * np.sum(thumb * hand, -1, keepdims=True))
		palm = middle + rig.LOWER_ARM * fore + rig.GRIP_ALONG * hand + rig.GRIP_OUT * sx * np.cross(hand, across)
		b.arm(side, palm, unit(upper - fore * np.sum(upper * fore, -1, keepdims=True)) + vec(0, 0, -0.05, b.T), thumb, hand=hand)
	return b


# How upright and how wide are ours; everything else is as recorded. The walks bend the knees a little where the recorded legs were straight.
WALK = Track(flex=0.990, dip=0.03, reach=0.94, blend=0.15, soft=1.9, open=11.0)
BELT = 0.17  # height of a treadmill's belt in metres
BELT_WALK = replace(WALK, floor=BELT, open=8.0)
RUN = Track(width=0.045, open=10.0, lean=8.0, spine=4.0, head=5.0, flex=0.988, reach=0.90, blend=0.07, sole=soles.RUNNER)
BELT_RUN = replace(RUN, floor=BELT)


def recorded_clock(slug: str) -> np.ndarray:
	return clock(round(strides.stored(slug)['seconds'] * 60) / 60, 60)


# Hips and legs were recorded on a slope of 7 degrees, ours is a little steeper. That person held his arms oddly, so chest and arms are from the
# walk on the level, in step with his feet. On the machine the trunk stays upright, on a trail it leans into the slope.
RAMP = replace(WALK, floor=0.34, slope=9.0, lean=5.0, head=1.0, open=8.0, flex=0.986, reach=0.92, blend=0.05, soft=2.2, meet=True, upper='walking-on-treadmill')
TRAIL = replace(RAMP, floor=0.16, slope=10.0, lean=9.0, spine=5.0, head=4.0, open=9.0, sole=soles.BOOT)


# Up stairs a foot comes down almost level, the whole of it on the step, and the heel only leaves late. Knee and thigh after the known angles
# of stair climbing (McFadyen and Winter; Riener).
STAIR_PITCH = ((0, 4), (0.10, 2), (0.22, 0), (0.72, 0), (0.90, 6), (1.04, 17), (1.18, 30), (1.30, 38), (1.44, 38), (1.60, 29), (1.78, 14), (1.92, 6))
FLIGHT = np.array([(0.0, 0.0, 0.0, 1.0, 0.0), (0.0, 0.004, 0.003, 1.02, 0.0), (0.0, -0.003, -0.003, 0.99, 0.0), (0.0, 0.003, 0.002, 1.01, 0.0)])
STAIRS = Gait(step=0.70, stride=0.30, stance=1.25, pitch=STAIR_PITCH, trail=FLIGHT, front=0.384, flex=0.9977, rise=0.17, floor=0.80, width=0.10,
	swing=((0.25, -0.043, -0.092), (0.5, 0.139, 0.116), (0.75, 0.336, 0.091)))


def _climb(t, g: Gait, lean=12.0, bob=(0.0225, 0.82), hands=None) -> Body:
	"""Up stairs that come down to meet the feet. hands: (out, up, ahead) of the rails they rest on, up from the floor."""
	b = Body(len(t), breath=0.5)
	u, feet = _footfalls(t, g)
	body = dict(z=wave(u, 0.0, (2, 0.010, 0.45)), x=wave(u, 0, (1, 0.030, 0.55)) + 0.3 * lively(g, u, 2) / figure.UNIT,
		lean=wave(u, lean, (2, 2.0, 0.15)), spine=wave(u, 5.0, (2, 0.8, 0.5)), head=wave(u, 8.0, (2, 0.8, 0.5)),
		turn=wave(u, 0, (1, -5.0, 0.10)), drop=wave(u, 0, (1, -3.0, 0.45)), twist=wave(u, 0, (1, -3.5 if hands is None else -1.5, 0.55)),
		side=wave(u, 0, (1, 3.0, 0.55)), tilt=wave(u, 0, (1, 1.5, 0.60)), shrug=wave(u, -2.0, (2, 0.6, 0.6)))
	_on_feet(b, g, feet, body, wave(u, 0, (2, bob[0] / figure.UNIT, bob[1])))
	for side, sx in enumerate(SIGN):
		c = u + side
		if hands is None:
			swing_arm(b, side, upper=wave(c, 2.0, (1, -18.0, 0.08)), elbow=wave(c, 42.0, (1, -12.0, 0.20)), out=14.0, inward=-3.0)
		else:
			x, y, z = (v / figure.UNIT for v in hands)
			b.arm(side, vec(sx * x, y, z, b.T), vec(sx * 0.5, -0.4, -1.0, b.T), vec(-sx * 0.2, 0.15, 1.0, b.T))
	return b


def stairs_up(t):
	"""Step by step up a flight that comes down under him."""
	return _climb(t, STAIRS)


CLIMBER_PITCH = ((0, 4), (0.10, 2), (0.22, 0), (0.72, 0), (0.90, 6), (1.04, 16), (1.18, 28), (1.30, 35), (1.44, 35), (1.60, 27), (1.78, 13), (1.92, 6))
CLIMBER = replace(STAIRS, step=0.75, stride=0.25, rise=0.20, stance=1.28, pitch=CLIMBER_PITCH, front=0.3735, flex=0.9979, floor=0.84,
	swing=((0.25, 0.009, -0.134), (0.5, 0.160, 0.117), (0.75, 0.332, 0.097)))


def stair_climber(t):
	"""On the machine: higher, shallower steps, the hands light on the rails."""
	return _climb(t, CLIMBER, bob=(0.024, 0.82), hands=(0.345, CLIMBER.floor + 0.955, 0.40))


PEDAL = 0.95  # seconds from one foot's lowest point to the other's


def stepper(t):
	"""Both feet stay on their pedals: one is pushed down, the other comes up."""
	b, u, M = Body(len(t), breath=0.5), t / PEDAL, figure.UNIT
	up, ahead = props.STEPPER['pivot']
	# Four pushes, none quite as deep as the last.
	deep = CubicSpline(np.arange(5), (1.0, 0.95, 1.02, 0.97, 1.0), bc_type='periodic')(u % 4)
	turn = np.radians(np.array([wave(u + side, -12.0, (1, -6.5, 0.0), (2, 0.5, 0.25)) * np.array([1.0]) for side in (0, 1)]))
	turn = np.radians(-12.0) + (turn - np.radians(-12.0)) * deep
	body = dict(z=wave(u, 0.02, (2, 0.006, 0.3)), x=wave(u, 0, (1, 0.030, 0.92)), lean=wave(u, 11.0, (2, 1.2, 0.5)), spine=wave(u, 5.0, (2, 0.6, 0.7)),
		head=wave(u, 7.0, (2, 0.6, 0.7)), turn=wave(u, 0, (1, 2.5, 0.0)), drop=wave(u, 0, (1, 3.5, 0.02)), twist=wave(u, 0, (1, -1.5, 0.1)),
		side=wave(u, 0, (1, 2.5, 0.95)), tilt=wave(u, 0, (1, 1.2, 1.0)), shrug=wave(u, -2.0, (2, 0.6, 0.6)))
	balls = [np.stack([up + props.STEPPER['arm'] * np.sin(a), ahead - props.STEPPER['arm'] * np.cos(a)]) / M for a in turn]
	b.trunk(y=0.0, **body)
	feet = [foot_at(b, side, 0.115 / M, z, y, 0.0, 5.0 - FOOT_LINE) for side, (y, z) in enumerate(balls)]
	bob = wave(u, 0, (2, 0.012 / M, 0.08))
	b.trunk(y=bob + np.min([_leg_room(b, side, a, 0.990) for side, a in enumerate(feet)] - bob), **body)
	for side, sx in enumerate(SIGN):
		flat = b._rot('y', sx * (5.0 - FOOT_LINE))
		b.leg(side, feet[side], vec(sx * np.sin(np.radians(5)), 0.15, np.cos(np.radians(5)), b.T), flat)
		b.arm(side, vec(sx * 0.30 / M, 1.26 / M, 0.42 / M, b.T), vec(sx * 0.5, -0.4, -1.0, b.T), vec(-sx * 0.2, 0.15, 1.0, b.T))
	return b


def swing_arm(b: Body, side: int, upper, elbow, out=10.0, inward=1.0) -> None:
	"""An empty arm that swings from the shoulder. upper: the upper arm ahead of vertical; elbow: its bend (deg); the forearm points a little inwards."""
	sx = SIGN[side]
	upper, fore = np.radians(upper), np.radians(upper + elbow)
	out, inward = np.radians(out), np.radians(inward)
	top = vec(sx * np.sin(out), -np.cos(out) * np.cos(upper), np.cos(out) * np.sin(upper), b.T)
	low = vec(-sx * np.sin(inward), -np.cos(inward) * np.cos(fore), np.cos(inward) * np.sin(fore), b.T)
	middle = b.joint(f'{rig.SIDES[side]}_shoulder') + UPPER_ARM * top
	b.arm(side, middle + FOREARM * low, middle - b.joint(f'{rig.SIDES[side]}_shoulder') + vec(0, 0, -0.5, b.T), vec(-sx * 0.35, np.sin(fore), np.cos(fore), b.T))


def resting_hand(b: Body, side: int, along=0.21, over=0.122) -> None:
	"""Lying on a bench: the hand that has nothing to do lies flat on the top of its thigh. over: from the bone to the palm."""
	n, sx = rig.SIDES[side], SIGN[side]
	hip, knee = b.joint(f'{n}_hip'), b.joint(f'{n}_knee')
	thigh = unit(knee - hip)
	up = unit(np.array([0.0, 1.0, 0.0]) - thigh[:, 1:2] * thigh)
	b.arm(side, hip + along * (knee - hip) + over * up + vec(sx * 0.010, 0, 0, b.T), vec(sx * 1.0, -0.5, -0.3, b.T), vec(-sx * 1.0, 0.0, 0.15, b.T), hand=unit(thigh + vec(-sx * 0.12, 0, 0, b.T)))


def neutral_incline_press(s, one=False):
	"""The incline press with the palms facing each other and the elbows close to the body. one: the left arm alone."""
	b = Body(len(s))
	b.trunk(y=0.56, z=-0.36, lean=-55, spine=-5, head=-58, shrug=-4, protract=keys(s, -4, -15))
	stand(b, x=0.25, z=0.10, turn=-4)
	sh = b.joint('left_shoulder')
	x = keys(s, 0.195, 0.235, 0.256)
	low, ahead = (0.285, 0.245) if one else (0.105, 0.135)  # alone, only until the elbow is at a right angle, as the site's text has it
	grip(b, x, y=keys(s, hang_top(b, 0.195, 0.03), float(sh[0, 1]) + low), z=sh[:, 2] + keys(s, 0.03, 0.7 * ahead, ahead), pole=(0.28, -1.0, 0.75), thumb=(0.0, 0.15, -1.0))
	if one:
		resting_hand(b, 1)
	return b


def decline_hammer_press(s):
	"""One dumbbell on the decline, palm in: down beside the lower chest until the elbow is at a right angle, close to the body."""
	b = Body(len(s))
	b.trunk(y=0.66, z=0.0, lean=-86 - DECLINE, spine=-8, head=-97 - DECLINE, shrug=-4, protract=keys(s, -6, -14))
	for side in (0, 1):
		b.dangle(side, thigh=116, knee=62, spread=4, point=8)
	sh = b.joint('left_shoulder')
	b.arm(0, vec(keys(s, 0.195, 0.232, 0.250), keys(s, hang_top(b, 0.195, 0.02), float(sh[0, 1]) + 0.265), sh[:, 2] + keys(s, 0.02, 0.14, 0.225), b.T),
		vec(0.28, -1.0, 0.75, b.T), vec(0.0, -0.1, -1.0, b.T))
	resting_hand(b, 1, along=0.09)
	return b


def side_bend(s):
	"""The trunk bends to the right over a still pelvis, the dumbbell hanging from that arm; the left side brings it up again."""
	b = Body(len(s), breath=0.6)
	b.trunk(x=keys(s, 0, 0.012), y=stand_y(0.15, 0.10, 0.045, 5) - 0.002, z=0.045, lean=0, spine=0, side=keys(s, 1, -44), tilt=keys(s, 1, -41), head=1, shrug=-3)
	stand(b, x=0.15, turn=-6)
	hands_on_waist(b)
	sh = b.joint('right_shoulder')
	x, z = sh[:, 0] - keys(s, 0.082, 0.055), sh[:, 2] + 0.02
	drop = np.sqrt((0.988 * ARM_REACH) ** 2 - (x - sh[:, 0]) ** 2 - (z - sh[:, 2]) ** 2)
	b.arm(1, vec(x, sh[:, 1] - drop, z, b.T), vec(-0.3, 0.0, -1.0, b.T), vec(*NEUTRAL, b.T))
	return b


def l_pull_up(s):
	"""A pull-up with the straight legs level in front; the hips stay behind the bar to balance them."""
	bar_y, x = 2.45, 0.31
	angles = dict(lean=keys(s, 11, 4, 3), spine=keys(s, 4, 0, -3), head=keys(s, 4, -6, -4), shrug=keys(s, 24, 8, -6), protract=keys(s, 0, -10))
	z = keys(s, -0.115, -0.165, -0.175)
	b = Body(len(s))
	i = int(np.argmin(s))
	low = b.trunk(y=0.0, z=z, **angles).joint('left_shoulder')[i]
	start = bar_y - np.sqrt((0.992 * ARM_REACH) ** 2 - (x - low[0]) ** 2 - low[2] ** 2) - low[1]
	b.trunk(y=keys(s, start, start + 0.36, 1.955, at=(0, 0.7, 1)), z=z, **angles)
	for side in (0, 1):
		b.dangle(side, thigh=keys(s, 89, 91), knee=2, spread=-2, point=52)
	grip(b, x, bar_y, 0.0, pole=(keys(s, 1.0, 0.6), keys(s, -0.2, -1.0), keys(s, -0.2, 0.05)), thumb=OVERHAND)
	return b


COMMANDO = effort(1.15, 0.2, 1.65, 0.3, snap=0.86, give=0.02)  # one side


def commando_pull_up(t):
	"""Along the bar, the left hand in front of the right: the head passes the bar on the left, then on the right, until that bar touches a shoulder.

	As the head goes past, the chest turns towards the bar. Square to it, the arm on the far side would have to reach right across the chest for its hand,
	which folds the shoulder up."""
	s = np.tile(COMMANDO, 2)
	way = np.repeat([1.0, -1.0], len(COMMANDO))  # 1: the head goes to the left of the bar
	bar_y, hands = 2.45, (0.235, -0.055)
	out = way * keys(s, 0, 0.75, 1, at=(0, 0.5, 1))  # the head is beside the bar before it gets that high
	behind = np.clip(-out, 0, 1)  # over on the right it is the arm of the rear hand, so he stays further back
	angles = dict(x=0.070 * out, lean=keys(s, 0, -3), spine=keys(s, 0, -2), side=8 * out, tilt=10 * out, twist=-10 * (1 - np.abs(out)) - 10 * out, turn=-(8 - 2 * behind) * out,
		z=keys(s, 0.02, 0.012, -0.035) - 0.17 * behind, head=keys(s, -8, -4), shrug=keys(s, 24, 8, -2), protract=keys(s, 4, -4))
	b = Body(len(t), breath=0)

	def reach(y):
		return b.trunk(y=y, **angles)

	reach(0.0)
	# How high the trunk has to be for each arm: in every frame, because shifting sideways takes a shoulder away from its hand before the pull
	# starts. An arm stretched beyond its length snaps straight and takes the hand along.
	need = []
	for side, sx in enumerate(SIGN):
		sh = b.joint(f'{rig.SIDES[side]}_shoulder')
		need.append(bar_y - np.sqrt((0.984 * ARM_REACH) ** 2 - sh[:, 0] ** 2 - (hands[side] - sh[:, 2]) ** 2) - sh[:, 1])
	need = np.max(need, axis=0)
	reach(-no_longer(-keys(s, need[0], 1.71, 1.885, at=(0, 0.7, 1)), -need, 0.004))
	for side, sx in enumerate(SIGN):
		b.dangle(side, thigh=keys(s, 6, 12), knee=keys(s, 38, 46) + 5 * side, spread=-1, point=28)
		far = sx * out  # 1 where the body has moved away from this hand's side of the bar, -1 where the shoulder comes up under it
		pole = vec(sx * (1.0 - 0.35 * s - 0.2 * np.maximum(-far, 0)), -0.2 - 0.8 * s, keys(s, 0.4, 0.8), b.T)
		m = np.clip(far, 0, 1)[:, None]
		pole = unit(pole) * (1 - m) + unit(rotated(b, 'spine3')(sx * 1.5, -1.0, 1.0)) * m
		b.arm(side, vec(0.0, bar_y, hands[side], b.T), pole, vec(0.0, 0.0, -1.0, b.T))
	return b


def supported_single_leg_squat(t):
	"""On the left leg until the thigh is level, the right one straight in front; the right hand holds on to a post.

	The curves are those of the free single-leg squat, less deep, and slower through the bottom, where the hand takes some of the weight. The hand holds at
	the height of the chest, far enough ahead that the elbow opens into the bottom: lower and nearer, the shoulder went past it and the arm folded and
	opened twice a rep."""
	b = Body(len(t), breath=0)
	c = _filmed('single-leg-squat-with-support', t - sum(0.25 * between(t, at - 0.45, at + 0.70) for at in (1.88, 5.63)))
	deep = np.clip((c['knee'] - 12) / 96, 0, 1)
	pull = _smooth(np.roll(deep, 3), 4.0, True)  # the arms follow the legs a moment later
	_one_leg_down(b, c, (0.055, 0.10, -4), lean=2, spine=1, head=3, tuck=0.12, fold=0.78, x=0.050, shrug=-1, protract=2 + 4 * pull, twist=1 + 6 * pull, turn=2 * pull)
	b.plant(0, 0.055, 0.10, turn=-4, knee_out=2 * deep)
	hip = b.joint('right_hip')
	free = (c['free'] - c['free'].min()) / np.ptp(c['free'])
	a = np.radians(26 + 48 * free)
	b.leg(1, hip + 0.991 * (rig.THIGH + rig.SHIN) * unit(vec(-0.03, -np.cos(a), np.sin(a), b.T)), vec(0.0, 1.0, 0.4, b.T), b._rot('x', -18 - 46 * free))
	sh = b.joint('left_shoulder')
	up = np.radians(30 + 48 * pull)
	b.arm(0, sh + 0.965 * ARM_REACH * unit(vec(0.05, -np.cos(up), np.sin(up), b.T)), vec(0.7, -0.4, -0.7, b.T), vec(-0.4, np.sin(up), np.cos(up), b.T))
	b.arm(1, vec(-0.335, 1.125, 0.42, b.T), vec(-0.6, -1.0, -0.2, b.T), vec(0.1, 1.0, 0.0, b.T))
	return b


def floor_arms(b: Body) -> None:
	"""On the back: palms down on the mat beside the hips."""
	for side, sx in enumerate(SIGN):
		sh = b.joint(f'{rig.SIDES[side]}_shoulder').mean(axis=0)
		b.arm(side, vec(sx * 0.252, 0.033, sh[2] + 0.565, b.T), vec(sx * 1.0, -0.2, 0.0, b.T), vec(-sx * 1.0, 0.0, 0.1, b.T), hand=vec(sx * 0.04, 0.0, 1.0, b.T))


def one_leg_raise(s):
	"""On the back: the straight left leg goes up until it is upright while the other one rests on the floor. build() mirrors the next."""
	b = Body(len(s), breath=0)
	b.trunk(y=0.130, z=0.0, lean=keys(s, -89, -91), spine=keys(s, 0, 1), head=-86, shrug=-3)
	b.dangle(0, thigh=keys(s, 88.2, 178), knee=keys(s, 2, 6), spread=2, point=keys(s, 24, 14))
	b.dangle(1, thigh=88.2, knee=2, spread=2, point=24)
	floor_arms(b)
	return b


def scissor_kick(s):
	"""On the back, both straight legs up at 45 degrees; one at a time goes down to just over the floor and comes back to the other."""
	b = Body(len(s), breath=0)
	b.trunk(y=0.130, z=0.0, lean=-90, spine=1, head=-84, shrug=-3)
	b.dangle(0, thigh=keys(s, 136, 91), knee=keys(s, 3.5, 3), spread=1.5, point=44)  # both knees alike where the legs change over
	b.dangle(1, thigh=keys(s, 136, 143), knee=keys(s, 3.5, 4), spread=1.5, point=44)
	floor_arms(b)
	return b


def plank_leg_lift(s):
	"""The forearm plank; the straight left leg lifts from the hip, which stays level."""
	b = plank(0.6 * s)
	hip = b.joint('left_hip')
	rest = b.joint('left_ankle') - hip
	long = np.linalg.norm(rest, axis=1)
	a = np.arctan2(rest[:, 1], -rest[:, 2]) + np.radians(keys(s, 0, 23))
	x = rest[:, 0]
	flat = np.sqrt(long**2 - x**2)
	heel = keys(s, 72, 100, 116, at=(0, 0.35, 1))
	b.leg(0, hip + vec(x, flat * np.sin(a), -flat * np.cos(a), b.T), vec(0.15, -1.0, 0.0, b.T), b._rot('x', heel), b._rot('x', keys(s, 0, 55, 100, at=(0, 0.2, 1))))
	return b


def on_hands(s, x=0.0, feet=0.085, twist=0.0, width=0.265, top=71.1, level=False, **more):
	"""The push-up, with the weight free to move sideways (x) over fixed hands and feet. Returns the body and where the palms are.

	level: both feet equally far back, which a mirrored second rep needs: else they change places at the seam."""
	still = push_up(np.zeros(1), width=width, top=top)
	b, lean = Body(len(s), breath=0), keys(s, top, (top + 2 * 89.0) / 3 - 4.7, 89.0)
	body = dict(x=x, lean=lean, spine=keys(s, -1, 1), head=keys(s, 70, 80), protract=keys(s, 7, -6), shrug=-4, twist=twist, **more)
	ankle = np.array([0.160, -0.80])
	b.trunk(y=0.0, z=0.0, **body)
	hip, r = (b.joint('left_hip') + b.joint('right_hip')) / 2, np.radians(lean)
	b.trunk(y=ankle[0] + 0.790 * np.cos(r) - hip[:, 1], z=ankle[1] + 0.790 * np.sin(r) - hip[:, 2], **body)
	back = []
	for side, sx in enumerate(SIGN):
		hip = b.joint(f'{rig.SIDES[side]}_hip')
		# A foot further out stands a little further forward: the leg keeps its length.
		far = np.sqrt(0.787**2 - (sx * feet - hip[:, 0]) ** 2 - (hip[:, 1] - ankle[0]) ** 2)
		back.append(float((hip[:, 2] - far).max()))
	for side, sx in enumerate(SIGN):
		b.leg(side, vec(sx * feet, ankle[0], np.full(b.T, max(back) if level else back[side]), b.T), vec(sx * 0.15, -1.0, 0.0, b.T), b._rot('x', 74.0), np.tile(quat.IDENTITY, (b.T, 1)))
	return b, [still.palm[side][0] for side in (0, 1)]


def hand_down(b: Body, side: int, palm) -> None:
	sx = SIGN[side]
	b.arm(side, np.tile(palm, (b.T, 1)), vec(sx * 0.8, 0.35, -0.9, b.T), vec(-sx * 1.0, 0.0, 0.0, b.T), hand=vec(sx * 0.05, 0.0, 1.0, b.T))


TOE_TAP = 2.1  # seconds per side


def plank_toe_tap(t):
	"""A high plank; the left foot goes out through the air, taps the floor with its toes and comes back. The weight is over the other leg before it leaves."""
	go = partial(track, t, TOE_TAP)
	b, palms = on_hands(np.zeros(len(t)), x=go((0, 0.0), (0.35, -0.016), (1.65, -0.016), (2.05, 0.0)))
	for side in (0, 1):
		hand_down(b, side, palms[side])
	out = between(t, 0.22, 0.98) - between(t, 1.10, 1.92)
	y = 0.050 * np.sin(np.pi * np.clip((t - 0.20) / 0.80, 0, 1)) ** 1.6 + 0.050 * np.sin(np.pi * np.clip((t - 1.10) / 0.82, 0, 1)) ** 1.6
	hip, at = b.joint('left_hip'), b.joint('left_ankle')
	x, up = at[:, 0] + 0.30 * out, at[:, 1] + y
	z = hip[:, 2] - np.sqrt(np.sum((at - hip) ** 2, axis=1) - (x - hip[:, 0]) ** 2 - (up - hip[:, 1]) ** 2)
	air = np.clip(y / 0.05, 0, 1)
	q = quat.mul(b._rot('y', -12 * out), b._rot('x', 74 + 12 * air))
	b.leg(0, vec(x, up, z, b.T), vec(0.15 + 0.2 * out, -1.0, 0.0, b.T), q, quat.mul(b._rot('y', -12 * out), b._rot('x', 34 * air)))
	return b


def shoulder_tap(t):
	"""A push-up, then at the top the right hand to the left shoulder and back, and the same with the left hand. The weight goes over the other hand first.

	The push-ups and their pace are filmed (lib/drills.py); build() mirrors the second. The taps have a pace of their own, the second a little calmer: in the
	clip they are too quick to follow. The weight is over the other hand before this one leaves the floor, it comes up in one soft sweep, touches briefly and is
	set down under control while the weight comes back. The shoulders turn away from the hand on the floor less than half as far as filmed, and the hips hardly:
	the text wants them still."""
	c, d = drills.at('shoulder-tap-push-up', t), drills.stored('shoulder-tap-push-up')
	glide = lambda start, end: (lambda u: u**3 * (10 - 15 * u + 6 * u**2))(np.clip((t - start) / (end - start), 0, 1))  # starts and stops without a jerk
	half = int(round(d['half'] * FPS))
	tap = turn = over = 0
	# Seconds: off the floor, at the shoulder, away from it, on the floor again.
	for off, there, leave, down, end in ((2.42, 3.20, 3.32, 4.18, half / FPS), (6.68, 7.50, 7.68, 8.54, d['seconds'])):
		tap = tap + glide(off, there) - glide(leave, down)
		turn = turn + glide(off - 0.10, there) - glide(leave, down + 0.06)
		over = over + glide(off - 0.55, off + 0.12) - glide(down - 0.45, end)
	b, palms = on_hands(np.clip(c['low'], 0, 1), x=0.045 * over, feet=0.15, level=True, twist=3.0 * over - 8.0 * turn, turn=-3.5 * turn, drop=1.5 * turn)
	b.half = half
	hand_down(b, 0, palms[0])
	# The shoulder blade comes along round the ribs, and the elbow stays out and low as filmed: across the chest the shoulder would fold up.
	b.world[:, rig.J['right_collar']] = quat.mul(b.world[:, rig.J['right_collar']], b._rot('y', 13 * tap))
	b._attach('right_shoulder')
	turn = np.radians(165 * _smooth(np.roll(tap, 1), 1.5, True))  # the hand trails a little
	# The hand turns over on its way: it hangs from the wrist half way, and lies on the shoulder with the palm up.
	c, s = np.cos(turn)[:, None], np.sin(turn)[:, None]
	axis, side, down = np.array([0.5, 0.0, 0.5]), np.array([-0.5, 0.0, 0.5]), np.array([0.0, -0.7071, 0.0])
	hand, thumb = axis + c * side + s * down, axis - c * side - s * down
	goal = b.joint('left_shoulder') + [-0.060, -0.050, 0.075]
	w = tap[:, None]
	hand = unit(hand + vec(0.0, 0.75, 0.0, b.T) * w**2 + vec(-0.05, 0.0, 0.0, b.T) * (1 - w))  # the fingers reach up to the shoulder
	bow = np.sin(np.pi * np.clip(tap, 0, 1))[:, None] * np.array([-0.02, -0.03, 0.10])
	pole = vec(-0.8, 0.35, -0.9, b.T) * (1 - w) + vec(-1.0, -0.45, -0.75, b.T) * w
	b.arm(1, palms[1] * (1 - w) + goal * w + bow, pole, thumb, hand=hand)
	return b


LOW_BAR = 0.50 / figure.UNIT


def triceps_press(s):
	"""Hands on a low bar, the body in one line about the toes: the elbows bend, pointing ahead, until the head is down at the hands.

	A bar and not a bench: the forearms turn from over the hands to under them, which flat hands could only follow with broken wrists."""
	lean = keys(s, 62.0, 77.5)
	pitch, sole, long = 66.0, 0.031, 0.795
	foot = rig.REST[rig.J['left_foot']] - rig.REST[rig.J['left_ankle']]
	ankle = np.array([0.0, sole, -0.80]) - quat.rotate(quat.axis_rotation('x', np.array([pitch])), foot[None])[0] * [0, 1, 1]
	b, r = Body(len(s)), np.radians(lean)
	body = dict(lean=lean, spine=keys(s, 0, 3), head=lean + keys(s, 6, 24), shrug=keys(s, 4, 8), protract=4)
	b.trunk(y=0.0, z=0.0, **body)
	hip = (b.joint('left_hip') + b.joint('right_hip')) / 2
	b.trunk(y=ankle[1] + long * np.cos(r) - hip[:, 1], z=ankle[2] + long * np.sin(r) - hip[:, 2], **body)
	for side, sx in enumerate(SIGN):
		b.leg(side, vec(sx * 0.085, ankle[1], ankle[2], b.T), vec(sx * 0.15, -1.0, 0.0, b.T), b._rot('x', pitch), np.tile(quat.IDENTITY, (b.T, 1)))
	sh = b.joint('left_shoulder')[np.argmin(s)]
	x, y = 0.19, LOW_BAR
	z = sh[2] + np.sqrt((0.9955 * ARM_REACH) ** 2 - (sh[1] - y) ** 2 - (x - sh[0]) ** 2)
	grip(b, x, y, z, pole=(0.12, -1.0, 0.25), thumb=OVERHAND)
	return b


# ── catalogue ──────────────────────────────────────────────────────────────


# ── small joint movements ──────────────────────────────────────────────────


def both_ways(t, seconds: float, turns: int, pull=0.0, uneven=0.16, low=np.pi) -> np.ndarray:
	"""The angle (rad) of something that circles `turns` times one way and as often back, all within `seconds`.
	It slows down to change direction. pull: the angle it starts at. uneven: how much faster it goes through the angle `low`, and slower opposite of it."""
	u = np.linspace(0, 1, 2001)
	way = np.tanh(2.6 * np.sin(2 * np.pi * u))
	a = cumulative_trapezoid(way, u, initial=0)
	a *= 2 * np.pi * turns / a.max()
	a = np.interp(np.asarray(t) / seconds % 1.0, u, a) + pull
	return a + uneven * np.sin(a - low)


def bent_hand(b: Body, side: int, elbow, fore, thumb, flex, dev=0.0) -> np.ndarray:
	"""A hand on a bent wrist; returns where it points. elbow: where it is; fore: where the forearm points; thumb: where the thumb does while the wrist is straight.
	flex: how far the hand bends towards its palm, dev: towards its thumb (deg)."""
	sx = SIGN[side]
	fore = unit(np.broadcast_to(fore, (b.T, 3)))
	across = np.broadcast_to(thumb, (b.T, 3))
	across = unit(across - np.sum(across * fore, -1, keepdims=True) * fore)
	flex, dev = (np.radians(np.broadcast_to(np.asarray(a, float), (b.T,)))[:, None] for a in (flex, dev))
	bend = np.maximum(np.hypot(flex, dev), 1e-9)
	hand = np.cos(bend) * fore + np.sin(bend) * (flex * sx * np.cross(fore, across) + dev * across) / bend
	across = quat.rotate(rig._arc(fore, hand), across)
	wrist = elbow + rig.LOWER_ARM * fore
	sh = b.joint(f'{rig.SIDES[side]}_shoulder')
	palm = wrist + rig.GRIP_ALONG * hand + rig.GRIP_OUT * sx * np.cross(hand, across)
	b.arm(side, palm, elbow - sh - 0.5 * (wrist - sh), across, hand=hand)
	return hand


def seat_handle(b: Body, side: int, hand, slope=16.0, deep=0.010, close=0.002) -> None:
	"""Lay the dumbbell's handle along the knuckles, which slope: straight across the hand it runs into the ring and little finger.
	hand: where the hand points. slope: degrees; deep: towards the heel of the hand, close: into the palm (metres)."""
	a = b.thumb[side]
	b.palm[side] = b.palm[side] - (deep * hand + close * SIGN[side] * np.cross(hand, a)) / figure.UNIT
	b.thumb[side] = unit(a + np.tan(np.radians(slope)) * hand)


def forearm_out(b: Body, side: int, turn, flex, dev=0.0, ahead=6.0, out=9.0, inward=4.0, rise=0.0) -> np.ndarray:
	"""The elbow at the ribs, the forearm level in front. turn: 0 with the thumb up, 90 palm up, -90 palm down; flex and dev as in bent_hand()."""
	sx = SIGN[side]
	ahead, out, inward, rise, turn = (np.radians(a) for a in (ahead, out, inward, rise, turn))
	elbow = b.joint(f'{rig.SIDES[side]}_shoulder') + UPPER_ARM * vec(sx * np.sin(out), -np.cos(out) * np.cos(ahead), np.cos(out) * np.sin(ahead), b.T)
	fore = vec(-sx * np.sin(inward) * np.cos(rise), np.sin(rise), np.cos(inward) * np.cos(rise), b.T)
	outward = vec(sx * np.cos(inward), 0.0, np.sin(inward), b.T)
	up = sx * np.cross(fore, outward)
	turn = np.broadcast_to(turn, (b.T,))[:, None]
	return bent_hand(b, side, elbow, fore, np.cos(turn) * up + np.sin(turn) * outward, flex, dev)


def at_ease(b: Body, **angles) -> None:
	"""Standing upright, feet under the hips."""
	b.trunk(**{'y': stand_y(0.14, 0.10, 0.045, 5), 'z': 0.045, 'lean': 0, 'head': 2, 'shrug': -3, **angles})
	stand(b, x=0.14, turn=-8)


def one_hand_low(b: Body, side: int) -> None:
	"""The arm that has nothing to do hangs beside the thigh, its elbow soft."""
	sx = SIGN[side]
	sh = b.joint(f'{rig.SIDES[side]}_shoulder')
	b.arm(side, sh + vec(sx * 0.075, -0.965 * ARM_REACH, 0.02, b.T), vec(sx * 0.3, 0.0, -1.0, b.T), vec(0.0, 0.0, 1.0, b.T))


ARM_CIRCLES = 6.0


def arm_circles(t):
	"""Straight arms out at shoulder height draw circles that start small and grow: first forwards, then backwards."""
	b = Body(len(t), breath=0.5)
	a = both_ways(t, ARM_CIRCLES, 2, pull=-np.pi / 2)
	half = ARM_CIRCLES / 2
	size = track(t % half, half, (0.0, 8), (0.75, 14), (1.5, 21), (2.3, 27), (2.65, 22), soft=0.10)
	up, ahead = size * np.sin(a), size * np.cos(a)
	# The shoulders rise and come forward a little with the arms, the body gives way to them.
	at_ease(b, z=0.045 - 0.0005 * ahead, lean=-0.03 * ahead, spine=-0.04 * up, head=2 - 0.03 * up, shrug=1 + 0.24 * up, protract=0.20 * ahead)
	e, f = np.radians(up - 2), np.radians(ahead + 3)
	for side, sx in enumerate(SIGN):
		way = vec(sx * np.cos(e) * np.cos(f), np.sin(e), np.cos(e) * np.sin(f), b.T)
		b.arm(side, b.joint(f'{rig.SIDES[side]}_shoulder') + 0.997 * ARM_REACH * way, vec(0.0, -0.45, -1.0, b.T), vec(-sx * np.sin(f), 0.0, np.cos(f), b.T))
	return b


KNEE_CIRCLES = 5.8


def knee_circles(t):
	"""On the left leg, the right knee held high draws small circles in the air, first one way, then the other."""
	b = Body(len(t), breath=0.5)
	a = both_ways(t, KNEE_CIRCLES, 2)
	wide = 1 + 0.10 * np.sin(2 * np.pi * t / KNEE_CIRCLES + 0.6)
	out, up = 13 * wide * np.sin(a), 9.5 * wide * np.cos(a)
	late = lambda x, k=3: np.roll(x, k)
	x, turn = 0.060, -10
	at = 0.047 - 0.00035 * late(out), 0.040 - 0.0004 * late(up)
	lean = -2 - 0.10 * late(up)
	b.trunk(x=at[0], y=over_feet(b, 0, x, 0.10, 0.0, 0.0, turn, at, 7 + 0.10 * late(up, 4), lean), z=at[1], lean=lean, spine=3, head=2, shrug=-3,
		side=3 + 0.07 * late(out), drop=4 + 0.16 * late(up), turn=-0.10 * late(out))
	b.plant(0, x, 0.10, turn=turn)
	# The thigh points forwards, a little above level; the shin hangs from it and trails the knee.
	lift, aside = np.radians(101 + up), np.radians(9 + out)
	hip = b.joint('right_hip')
	knee = hip + rig.THIGH * vec(-np.sin(aside) * np.sin(lift), -np.cos(lift), np.cos(aside) * np.sin(lift), b.T)
	swing, tip = np.radians(-4 + 0.30 * late(up)), np.radians(1.5 - 0.35 * late(out))
	ankle = knee + rig.SHIN * unit(vec(np.sin(tip), -1.0, np.sin(swing), b.T))
	foot = quat.mul(b._rot('y', -(4 + 0.5 * late(out))), b._rot('x', 24 + 0.2 * late(up)))
	b.leg(1, ankle, knee - hip - 0.5 * (ankle - hip), foot)
	hands_on_waist(b)
	return b


TOE_TOUCH = 5.0


def toe_touch(t):
	"""From arms overhead down to the toes with straight legs, a few breaths of reaching there, and up again from the hips."""
	b = Body(len(t), breath=0.3)
	go = partial(track, t, TOE_TOUCH)
	x, turn = 0.095, -12
	lean = go((0.10, -2), (0.55, 14), (1.05, 52), (1.50, 77), (1.95, 85), (2.40, 85.6), (2.85, 86), (3.20, 80), (3.60, 58), (4.05, 27), (4.50, 5), (4.80, -1), soft=0.09)
	spine = go((0.10, -5), (0.60, 3), (1.10, 22), (1.60, 41), (2.05, 49.5), (2.45, 50), (2.90, 50.5), (3.30, 46), (3.75, 32), (4.20, 14), (4.60, 0), (4.85, -4), soft=0.09)
	z = go((0.10, 0.058), (0.60, 0.025), (1.10, -0.035), (1.60, -0.070), (2.40, -0.078), (2.95, -0.080), (3.40, -0.062), (3.90, -0.015), (4.40, 0.035), (4.80, 0.056), soft=0.09)
	flex = go((0.10, 4), (1.2, 8), (2.0, 7), (2.9, 5), (3.6, 10), (4.4, 6), soft=0.09)
	head = go((0.10, -8), (0.65, 16), (1.15, 66), (1.65, 118), (2.10, 139), (2.90, 146), (3.35, 130), (3.85, 84), (4.30, 34), (4.70, -2), soft=0.09)
	b.trunk(y=over_feet(b, 0, x, 0.10, 0.0, 0.0, turn, (0.0, z), flex, lean), z=z, lean=lean, spine=spine, head=head,
		shrug=go((0.10, 13), (1.2, 8), (2.0, 10), (2.9, 10.5), (3.6, 5), (4.6, 12), soft=0.09), protract=go((0.10, 0), (1.2, 4), (2.0, 10), (2.9, 10.5), (3.6, 6), (4.6, 0), soft=0.09))
	stand(b, x=x, turn=turn)
	# Where the arms point, in the side plane (0 up, 90 forward, 180 down): a little ahead of the trunk until they hang.
	arm = go((0.10, 2), (0.55, 18), (1.00, 72), (1.45, 130), (1.90, 168), (2.40, 172), (2.90, 173), (3.30, 170), (3.75, 133), (4.20, 70), (4.60, 18), (4.85, 4), soft=0.09)
	toes = b.joint('left_foot') + [0.012, 0.0, 0.055]
	sh = b.joint('left_shoulder')
	free = sh + 0.982 * ARM_REACH * unit(in_plane(arm) + vec(-0.10, 0, 0, b.T))
	# Fingertips on the toes, not the palms: those stay a hand's length above.
	spot = toes + [0.022, 0.093, 0.028]
	near = go((1.50, 0), (2.15, 1), (2.85, 1), (3.40, 0), soft=0.10)[:, None]
	# The arms hang equally long all the way and arrive with the trunk: they only point at that spot, the elbows don't pull the hands there.
	palm = sh + 0.982 * ARM_REACH * unit(free * (1 - near) + spot * near - sh)
	a = np.radians(arm)
	for side, sx in enumerate(SIGN):
		m = np.array([sx, 1.0, 1.0])
		pole, thumb = vec(sx * 0.35, np.sin(a) * -0.8, np.cos(a), b.T), vec(-sx * (0.1 + 0.9 * near[:, 0]), np.sin(a), -np.cos(a), b.T)
		b.arm(side, palm * m, pole, thumb)
		# At the bottom the hand stays in line and the stretched fingers point at the toes.
		fore = unit(b.joint(f'{rig.SIDES[side]}_wrist') - b.joint(f'{rig.SIDES[side]}_elbow'))
		b.arm(side, palm * m, pole, thumb, hand=unit(fore * (1 - 0.8 * near) + vec(0.0, -1.0, -0.22, b.T) * 0.8 * near))
		b.closed[side] = -0.05 - 0.22 * near[:, 0]
	return b


SIDE_TOUCH = 3.0  # seconds per side


def side_toe_touch(t):
	"""Feet wide, arms out: the straight trunk tips to the right until the right hand is at the right foot and the left one points up. Then the other side."""
	b = Body(len(t), breath=0)
	go = partial(track, t, SIDE_TOUCH, soft=0.10)
	way = go((0.12, 0), (0.50, 0.12), (0.85, 0.52), (1.18, 0.88), (1.50, 1.0), (1.72, 1.0), (2.02, 0.84), (2.40, 0.42), (2.72, 0.09), (2.95, 0), swap=True)
	first = go((0.05, 0), (0.40, 0.22), (0.80, 0.72), (1.20, 0.97), (1.75, 1.0), (2.20, 0.72), (2.62, 0.22), (2.92, 0.0), swap=True)  # the hips go before the trunk
	# Both run on through the middle to the other side, where the mirrored rep takes over. What is the same on both sides follows the size alone.
	dip = (np.sqrt(way**2 + 0.005**2) - 0.005) / 0.995
	wide = 0.51
	body = dict(x=0.06 * first, z=0.02 - 0.14 * dip, lean=1 + 40 * dip, spine=-1 + 15 * dip, head=2 + 24 * dip, drop=-43 * way, turn=0, side=-97 * way, twist=-30 * way, tilt=-62 * way,
		shrug=1 - 5 * dip, protract=0)
	b.trunk(y=0.0, **body)
	feet = [foot_at(b, side, wide, 0.06, 0.0, 0.0, 4) for side in (0, 1)]
	room = np.stack([_leg_room(b, side, feet[side], 0.9985) for side in (0, 1)])
	b.trunk(y=-0.006 * np.log(np.exp(-room / 0.006).sum(axis=0)), **body)
	for side in (0, 1):
		b.plant(side, wide, 0.06, turn=4, knee_out=2)
	chest = rotated(b, 'spine3')
	for side, sx in enumerate(SIGN):
		sh = b.joint(f'{rig.SIDES[side]}_shoulder')
		line = chest(sx * 1.0, 0.0, 0.0)
		plumb = vec(0.05 * sx, -1.0 if side else 1.0, 0.0, b.T)
		arm = unit(line * (1 - (0.85 if side else 0.6) * dip[:, None]) + plumb * (0.85 if side else 0.6) * way[:, None])
		palm = sh + 0.985 * ARM_REACH * arm
		if side:  # the fingertips on the instep
			spot = b.joint('right_foot') + [0.036, 0.134, -0.004]
			near = (dip**3)[:, None]
			palm = palm * (1 - near) + spot * near
			far = np.linalg.norm(palm - sh, axis=1)
			far = far + (no_longer(far, 0.998 * ARM_REACH) - far) * between(dip, 0.0, 0.15)  # upright, both elbows are alike
			palm = sh + unit(palm - sh) * far[:, None]
		b.arm(side, palm, chest(0.0, -0.35, -1.0), chest(0.0, 0.0, 1.0))
	return b


FLING = 2.5


def arm_swing(t):
	"""Straight arms swing up over the head, down past the sides and on behind the body; the knees give as they pass."""
	b = Body(len(t), breath=0)
	go = partial(beat, t, FLING)
	a = go(-42, -36, -12, 27, 71, 112, 144, 163, 172, 172, 162, 139, 103, 59, 14, -22, -39)
	late = np.roll(a, 2)
	up = np.clip(late, 0, 180) / 180
	flex = go(17, 18, 18, 15, 10, 6, 4, 3.5, 3.5, 4, 5, 7, 10, 14, 17, 17, 16)
	lean = go(10, 10, 8, 5, 2, -0.5, -2, -2.5, -3, -3, -2.5, -1, 1, 4, 7, 9, 10)
	z = 0.045 + go(-0.020, -0.020, -0.014, -0.004, 0.004, 0.009, 0.012, 0.013, 0.013, 0.013, 0.011, 0.008, 0.003, -0.005, -0.012, -0.017, -0.019)
	b.trunk(y=over_feet(b, 0, 0.14, 0.10, 0.0, 0.0, -8, (0.0, z), flex, lean), z=z, lean=lean, spine=3 - 10 * up, head=5 - 11 * up, shrug=-3 + 17 * up**1.5, protract=go(-8, -7, -3, 3, 6, 7, 5, 3, 1, 1, 2, 4, 5, 3, 0, -4, -7))
	stand(b, x=0.14, turn=-8)
	for side, sx in enumerate(SIGN):
		out = 0.11 - 0.06 * up
		way = unit(vec(sx * out, -np.cos(np.radians(a)), np.sin(np.radians(a)), b.T))
		b.arm(side, b.joint(f'{rig.SIDES[side]}_shoulder') + (0.980 + 0.008 * up)[:, None] * ARM_REACH * way, vec(sx * 0.25, -np.sin(np.radians(a)), -np.cos(np.radians(a)), b.T), vec(0.0, np.sin(np.radians(a)), np.cos(np.radians(a)), b.T))
	return b


NECK_NOD = 6.0


def seated_neck(t):
	"""Sitting upright, hands on the thighs: the chin sinks to the chest and stays, then the head goes back and stays."""
	b = Body(len(t), breath=0.6)
	go = partial(track, t, NECK_NOD, soft=0.10)
	head = go((0.05, 2), (0.45, 13), (0.95, 37), (1.40, 46), (2.00, 48), (2.40, 41), (2.85, 18), (3.25, 0), (3.70, -22), (4.20, -37), (4.80, -39), (5.15, -33), (5.55, -13), (5.85, -1))
	b.trunk(y=0.545, z=0.0, lean=-1, spine=1 + 0.05 * head, head=head, shrug=-4, protract=0.03 * head)
	for side, sx in enumerate(SIGN):
		b.plant(side, 0.155, 0.44, turn=-6)
		hip, knee = b.joint(f'{rig.SIDES[side]}_hip'), b.joint(f'{rig.SIDES[side]}_knee')
		b.arm(side, hip + 0.66 * (knee - hip) + [0.0, 0.098, 0.0], vec(sx * 0.7, 0.0, -0.8, b.T), vec(-sx * 1.0, 0.0, 0.25, b.T), hand=vec(-sx * 0.22, -0.12, 1.0, b.T))
	return b


WRIST_CIRCLES = 5.6


def wrist_circles(t):
	"""Both fists circle at the wrists, the forearms level in front and nearly still: inwards, then outwards."""
	b = Body(len(t), breath=0.6)
	a = both_ways(t, WRIST_CIRCLES, 2)
	wide = 1 + 0.07 * np.sin(2 * np.pi * t / WRIST_CIRCLES + 0.9)
	flex, dev = -3 + 43 * wide * np.sin(a), -5 + 21 * wide * np.cos(a)
	late = np.roll(flex, 2)
	at_ease(b, head=12)
	for side in (0, 1):
		# Between thumb up and palm down; the forearm turns a little with every round.
		forearm_out(b, side, -38 + 0.10 * late, flex, dev, ahead=9, out=13, inward=12 - 0.03 * late, rise=3 - 0.05 * np.roll(dev, 2))
	return b


def wrist_flexion(s):
	"""Palm up with a light dumbbell: only the hand bends up, the forearm stays where it is."""
	b = Body(len(s), breath=0.6)
	at_ease(b, head=11, twist=2)
	seat_handle(b, 0, forearm_out(b, 0, 80, keys(s, -34, 52), keys(s, 0, 2), ahead=10, out=10, inward=-4, rise=keys(s, 1, 2.5)))
	one_hand_low(b, 1)
	return b


def wrist_extension(s):
	"""Palm down with a light dumbbell: only the back of the hand comes up."""
	b = Body(len(s), breath=0.6)
	at_ease(b, head=11, twist=2)
	forearm_out(b, 0, -80, keys(s, 38, -50), keys(s, -2, 2), ahead=10, out=14, inward=6, rise=keys(s, 1, 2.5))
	one_hand_low(b, 1)
	return b


def forearm_turn(s):
	"""A light dumbbell held upright, the palm to the body: the forearm turns until the palm is up, the elbow stays at the ribs."""
	b = Body(len(s), breath=0.6)
	at_ease(b, head=11, twist=2)
	forearm_out(b, 0, keys(s, -6, 86), keys(s, 4, -2), keys(s, 2, 0), ahead=10, out=10, inward=keys(s, 6, 3), rise=1)
	one_hand_low(b, 1)
	return b


def wrist_curl(s, up=True):
	"""Sitting, the left forearm along the thigh with the hand past the knee; only the wrist bends. up: palm up, else the back of the hand."""
	b = Body(len(s), breath=0.4)
	lo, hi = np.full(b.T, 5.0), np.full(b.T, 60.0)
	past, high = (0.055, 0.080) if up else (0.105, 0.078)
	for _ in range(30):
		lean = (lo + hi) / 2
		b.trunk(y=0.535, z=0.0, lean=lean, spine=24, head=lean + 34, shrug=-2, protract=6, twist=-6)
		for side in (0, 1):
			b.plant(side, 0.21, 0.45, turn=4)
		hip, knee = b.joint('left_hip'), b.joint('left_knee')
		along = unit((knee - hip) * [1, 0, 1] + [0.0, -0.012, 0.0])
		elbow = knee + past * along + [0.0, high, 0.0] - rig.LOWER_ARM * along
		far = np.linalg.norm(elbow - b.joint('left_shoulder'), axis=1) > 0.999 * UPPER_ARM
		lo, hi = np.where(far, lean, lo), np.where(far, hi, lean)
	outward = np.cross([0.0, 1.0, 0.0], along)
	tip = np.radians(82 if up else -80)
	hand = bent_hand(b, 0, elbow, along, np.cos(tip) * np.array([0.0, 1.0, 0.0]) + np.sin(tip) * outward, keys(s, -50, 47) if up else keys(s, 44, -46), 0.0)
	if up:
		seat_handle(b, 0, hand)
	hip, knee = b.joint('right_hip'), b.joint('right_knee')
	b.arm(1, hip + 0.72 * (knee - hip) + [0.0, 0.092, 0.0], vec(-0.8, 0.1, -0.6, b.T), vec(1.0, 0.0, 0.3, b.T), hand=vec(0.15, -0.15, 1.0, b.T))
	return b


def sit_back(b: Body, **angles) -> None:
	"""On the floor, leaning back a little on straight arms, the hands flat behind the hips."""
	b.trunk(**{'y': SIT + 0.050, 'z': 0.0, 'lean': -22, 'spine': 2, 'head': 2, 'shrug': 0, 'protract': -6, **angles})
	for side in (0, 1):
		sh = b.joint('left_shoulder').mean(axis=0)
		flat_palm(b, side, (0.245, 0.020, float(sh[2]) - 0.245), (0.5, 0.2, -1.0), (0.35, 0.0, -1.0))


def ankle_stretch(s):
	"""Sitting with straight legs, both feet at once: the toes as far away as they go (0), then drawn back to the shins (1)."""
	b = Body(len(s), breath=0.5)
	sit_back(b, head=keys(s, 14, 11))
	for side in (0, 1):
		sx, pull = SIGN[side], keys(s, -44, 13)
		q = quat.mul(b._rot('x', -90 - pull), b._rot('y', sx * -12))
		# The ankle stays where it is, the heel rolls under it.
		ankle = vec(sx * 0.10, 0.077, 0.0, b.T)
		hip = b.joint(f'{rig.SIDES[side]}_hip')
		ankle[:, 2] = hip[0, 2] + np.sqrt((0.996 * (rig.THIGH + rig.SHIN)) ** 2 - ((ankle - hip)[:, :2] ** 2).sum(axis=1)).min()
		b.leg(side, ankle, vec(sx * 0.1, 1.0, 0.0, b.T), q, quat.mul(q, b._rot('x', keys(s, 14, -6))))
	return b


FOOT_CIRCLES = 5.8


def foot_circles(t):
	"""Sitting, the left leg straight and lifted: its foot circles at the ankle, first one way, then the other."""
	b = Body(len(t), breath=0.5)
	a = both_ways(t, FOOT_CIRCLES, 2)
	wide = 1 + 0.07 * np.sin(2 * np.pi * t / FOOT_CIRCLES + 0.9)
	down, inward = 17 + 25 * wide * np.cos(a), 5 + 23 * wide * np.sin(a)
	late = lambda x: np.roll(x, 3)
	sit_back(b, head=12, lean=-24)
	pulled_foot(b, 1, 0.11, -12, turn=-8)
	rise = np.radians(17 + 0.02 * late(down - 17))
	hip = b.joint('left_hip')
	ankle = hip + 0.995 * (rig.THIGH + rig.SHIN) * unit(vec(0.10 - 0.0004 * late(inward), np.sin(rise), np.cos(rise), b.T))
	# The toes swing round the line of the shin, the sole tips with them; the whole leg turns a little too.
	q = quat.mul(b._rot('x', -np.degrees(rise)), quat.mul(quat.mul(b._rot('z', inward), b._rot('y', -0.35 * inward)), quat.mul(b._rot('x', -90 + down), b._rot('y', -10))))
	b.leg(0, ankle, vec(0.12 - 0.006 * late(inward), 1.0, 0.0, b.T), q)
	return b


def heel_raise(s):
	"""On the floor, both heels as high as they go and slowly down again, nothing to hold on to."""
	b = Body(len(s), breath=0.6)
	x, ball, turn, heel, z = 0.115, 0.10, -10, keys(s, 0, 41), keys(s, 0.052, 0.090)
	b.trunk(y=over_feet(b, 0, x, ball, 0.0, heel, turn, (0.0, z), 4), z=z, lean=keys(s, 1, 0), head=keys(s, 2, 0), shrug=-3)
	stand(b, x=x, turn=turn)
	for side in (0, 1):
		b.plant(side, x, ball, heel=heel, turn=turn)
	relaxed(b)
	return b


def toe_raise(s):
	"""Standing, the front of the left foot lifts off the floor, its heel stays down; the weight is on the other leg."""
	b = Body(len(s), breath=0.6)
	x, turn, up = 0.125, -8, keys(s, 0, 25)
	at = keys(s, -0.014, -0.026), keys(s, 0.030, 0.022)
	b.trunk(x=at[0], y=over_feet(b, 1, x, 0.10, 0.0, 0.0, turn, (-at[0], at[1]), 4), z=at[1], lean=1, spine=keys(s, 0, 1), side=keys(s, 0, 1), head=3, shrug=-3)
	b.plant(1, x, 0.10, turn=turn)
	z, y = on_heel(0.16, up)
	q = quat.mul(b._rot('y', turn), b._rot('x', -up))
	# The toes lift first and furthest.
	toes = quat.mul(b._rot('y', turn), b._rot('x', -up - 14 * np.clip(s, 0, 1) ** 0.7))
	b.leg(0, foot_at(b, 0, x, z, y, -up, turn), vec(np.sin(np.radians(rig.TOE_OUT + turn)), 0.15, 1.0, b.T), q, toes)
	relaxed(b)
	return b


def floor_dip(t):
	"""Hands on the floor behind, feet flat, knees bent: the elbows bend until the seat almost touches the floor, and push it up again."""
	b = Body(len(t), breath=0)
	go = partial(beat, t, BENCH_DIP)
	low = go(0, 0.07, 0.26, 0.50, 0.72, 0.87, 0.96, 1, 1, 0.95, 0.78, 0.52, 0.26, 0.08)
	late = np.roll(low, 2)
	b.trunk(y=0.262 - 0.106 * low, z=0.0 - 0.010 * low, lean=-42 - 5 * low, spine=8 + 4 * late, head=2 + 3 * late, shrug=-5 + 8 * low, protract=-8 + 2 * low)
	for side in (0, 1):
		b.plant(side, 0.125, 0.47, turn=-8, knee_out=-3, lying=True)
	sh = b.joint('left_shoulder')
	z = float(sh[:, 2].max()) - 0.135
	for side in (0, 1):
		flat_palm(b, side, (0.215, 0.020, z + rig.GRIP_ALONG), (0.16, 0.2, -1.0), (0.10, 0.0, 1.0))
	return b


def mirrored(b: Body) -> Body:
	"""The same motion with left and right swapped."""
	order = [rig.J[n.replace('left', '#').replace('right', 'left').replace('#', 'right')] for n in rig.skeleton.NAMES]
	flip = np.array([-1.0, 1.0, 1.0])
	b.world, b.pos = b.world[:, order] * [1.0, -1.0, -1.0, 1.0], b.pos[:, order] * flip
	b.palm, b.thumb = ({1 - k: v * flip for k, v in d.items()} for d in (b.palm, b.thumb))
	return b


def reaching_deadlift(t):
	"""The single-leg deadlift on the right leg; the right arm rises in front as the trunk tips, until hand, back and heel are in one line."""
	b = single_leg_deadlift(t)  # on the left leg: turned round at the end
	lean = np.roll(np.degrees(np.arctan2(*(b.joint('neck') - b.joint('pelvis'))[:, [2, 1]].T)), 1)
	k = np.clip((lean - lean.min()) / np.ptp(lean), 0, 1)
	reach = 176 - 88 * k**0.85
	rest = 178 + 0.93 * lean
	for side, pitch, out in ((0, reach, 0.10 - 0.06 * k), (1, rest, 0.11 + 0 * k)):
		sx = SIGN[side]
		b.arm(side, b.joint(f'{rig.SIDES[side]}_shoulder') + 0.982 * ARM_REACH * unit(in_plane(pitch) + vec(sx * out, 0, 0, b.T)),
			in_plane(pitch + 90) + vec(sx * 0.35, 0, 0, b.T), in_plane(pitch - 90) + vec(-sx * 0.25, 0, 0, b.T))
	return mirrored(b)


# ── on the water ────────────────────────────────────────────────────────────


def _around(stored: dict, frames: int) -> Callable[[str], np.ndarray]:
	"""The curves of a stored loop by name, at so many frames."""
	t = np.arange(frames) * stored['seconds'] / frames
	return lambda name: strides.at(np.asarray(stored['curves'][name], float), t, stored['seconds'])


def sculling_strokes(t):
	"""Two strokes in a single scull (lib/sculling.py): legs, trunk and arms as filmed on the machine, an oar in each hand.

	With long arms the hands are where the shoulders let them be on their arcs around the oarlocks; the bending arms bring them in to the
	lower ribs. Last the whole boat, rower included, surges a little against the way he moves in it."""
	b, M = Body(len(t), breath=0), 1 / figure.UNIT
	get = _around(sculling.stored(), b.T)
	legs, trunk, chest, arms = np.clip(get('legs'), 0, 1), np.clip(get('trunk'), 0, 1) ** 1.35, np.clip(get('chest'), 0, 1) ** 1.2, _smooth(np.clip((get('arms') - 0.085) / 0.895, 0, 1), 6.0, repeat=True)
	once = lambda size, at: size * np.cos(2 * np.pi * np.arange(b.T) / b.T - np.radians(at))  # what makes the second stroke a little different
	ankle = np.array([0.285, 0.46])
	far = 0.365 + once(0.004, 60) + (0.984 * (rig.THIGH + rig.SHIN) - 0.369) * legs
	hip = 0.452 + 0.034 * trunk
	fixed_hips(b, hip, ankle[1] - np.sqrt(far**2 - (hip - ankle[0]) ** 2), lean=14 - 33 * trunk + once(0.5, 200), spine=18 - 15 * chest, head=5 - 10 * get('head') + once(0.8, 110), shrug=-3 + once(0.5, 300),
		protract=12 - 26 * arms, x=once(0.002, 40), side=once(0.5, 250), twist=-1.5 * np.exp(-((legs - 0.8) / 0.3) ** 2))
	for side, sx in enumerate(SIGN):
		b.leg(side, vec(sx * 0.072, ankle[0], ankle[1], b.T), vec(sx * (0.15 + 0.10 * (1 - legs)), 1.0, 0.1, b.T), quat.mul(b._rot('x', -38), b._rot('y', -sx * 10)))
	wet, flat = sculling.phases(b.T)
	low, high = b.joint('pelvis') / M, b.joint('spine3') / M
	for side, sx in enumerate(SIGN):
		s, lead = rig.SIDES[side], np.radians(2.6) * -side  # the right hand stays a little behind where they cross
		shoulder, lock, r = b.joint(f'{s}_shoulder') / M, sculling.pin(side), sculling.INBOARD
		pole = vec(sx * (0.55 + 0.35 * arms), -0.65 + 0.15 * arms, -0.9, b.T)
		a, held = np.zeros(b.T), np.zeros((b.T, 3))
		for _ in range(12):  # angle and height of the oar and the bend of the wrist hang together: settle them in turns
			blade = sculling.turns(wet, side, a)
			least, most = np.full(b.T, -1.2), np.full(b.T, 1.4)
			for _ in range(30):
				middle = (least + most) / 2
				short = np.linalg.norm(sculling.handle(side, middle, blade) - held - shoulder, axis=1) < 0.985 * STRAIGHT / M
				least, most = np.where(short, middle, least), np.where(short, most, middle)
			palm = sculling.handle(side, least, blade)
			belly = low[:, 2] + (high - low)[:, 2] * (palm[:, 1] - low[:, 1]) / (high - low)[:, 1] + 0.185
			z = palm[:, 2] * (1 - arms) + belly * arms
			level = np.sqrt(1 - ((palm[:, 1] - lock[1]) / r) ** 2)
			a = np.arcsin((z - lock[2]) / r / level) + lead * np.exp(-((np.degrees(least) - 5) / 40) ** 2)
			palm = sculling.handle(side, a, blade)
			along = unit(palm - lock)  # the handle, towards its end
			if not held.any():
				b.arm(side, palm * M, pole, along)
			# The hand goes round with the handle for the most part, the fingers do the rest. To turn the blade flat the wrist drops and the
			# handle rolls out into the fingers; to set it upright again both come back.
			fore = unit(b.joint(f'{s}_wrist') - b.joint(f'{s}_elbow'))
			square = fore - 0.70 * np.sum(fore * along, -1, keepdims=True) * along
			b.arm(side, palm * M, pole, along, hand=quat.rotate(quat.from_axis_angle(sx * np.radians(-4 + 46 * flat)[:, None] * along), unit(square)))
			held = palm - b.joint(f'{s}_wrist') / M
		b.closed[side] = 1.0 - 0.30 * flat
	slide = b.joint('pelvis')[:, 2]
	surge = -sculling.SURGE * (slide - slide.mean())
	b.pos[..., 2] += surge[:, None]
	for side in (0, 1):
		b.palm[side] = b.palm[side] + surge[:, None] * [0, 0, 1]
	return b


# ── punches, kicks and jumps after recordings (lib/moves.py) ───────────────


@dataclass
class Stage:
	"""How a recorded move is put on our body. Degrees and metres."""
	lean: float = 0.0  # added to the recorded pitch of the whole trunk, the chest alone and the head
	chest: float = 0.0
	head: float = 0.0
	flat: tuple[float, float] = (24.0, 24.0)  # the recorded pitch of a foot that stands flat, left and right
	toe_out: float = 0.0
	flex: float = 0.995  # how far a leg straightens at most
	merge: float = 0.05  # places closer together than this are the same footprint
	one: bool = False  # each foot comes down in the same place every time
	open: float = 0.0  # how much further the upper arms hang out, past a broader chest
	fold: float = 128.0  # how far an elbow bends at most: his arms were thinner
	higher: float = 1.0  # feet in the air: the far one often came up higher than it was tracked
	lift: float = 0.0  # metres that the feet come up, instead of the recorded height
	square: bool = False  # he stood a little askew: hips and chest straight ahead on average, feet side by side, arms held alike
	stride: float = 1.0  # and how much further apart, front and back
	swing: float = 0.0  # degrees that the arms swing against the legs, more than recorded
	nearer: float = 0.0  # degrees the forearms turn towards the midline
	deeper: float = 0.0  # the pelvis lower than recorded
	straight: float = 1.0  # the share that is left of the bend of an arm that punches straight ahead
	least: float = 0.0  # and how far at least: a hook keeps its elbow bent all the way
	level: float = 0.0  # how far the forearm of a hook is brought down to the horizontal
	straighter: float = 0.0  # degrees of bend that the knee of a leg in the air loses
	guard: float = 0.0  # how far the fists of the guard come up to the chin: 1 is all the way
	upright: bool = False  # on average he neither tilts nor turns to a side; the steps stay as they are
	waist: bool = False  # the hands rest on the hips
	ahead: float = 0.0  # how far the knees are brought over the feet: a folded knee is tracked too far in, up to across the other leg
	aside: float = 0.0  # metres that a leg which never stands is held further out, clear of the other knee
	curl: float = 0.0  # degrees that a raised heel comes closer to the buttocks than tracked
	tight: bool = False  # a fist leaves the guard only for the punch: the recorded boxers let it drop to the hip first, which gives a hook away


def _footprints(t, c: dict, side: str, merge: float, one: bool) -> tuple[np.ndarray, np.ndarray]:
	"""The ball of a foot over the ground (T, 3) and how much it stands (0 to 1). Where it stands it doesn't move at all; in between it goes its
	recorded way, led to the next footprint. On a box a footprint has a height."""
	T = c['seconds']
	stands = [list(s) for s in c['stands'][side]]
	path = lambda q: np.stack([strides.at(c['curves'][f'{side}_ball{k}'], np.asarray(q, float), T) for k in 'xyz'], -1)
	if not stands:
		return path(t), np.zeros(len(t))
	if len(stands) == 1 and stands[0][1] - stands[0][0] >= T:
		return np.tile([stands[0][2], 0.0, stands[0][3]], (len(t), 1)), np.ones(len(t))
	# Neighbours in the same place are one footprint, over the seam too.
	lifted = lambda a, b: np.max(path(np.linspace(a[1], b[0] + (T if b[0] < a[0] else 0), 12))[:, 1]) > 0.04
	k = 0
	while len(stands) > 1 and k < len(stands) and not one:
		a, b = stands[k], stands[(k + 1) % len(stands)]
		if np.hypot(a[2] - b[2], a[3] - b[3]) < merge and not lifted(a, b):
			w = np.array([a[1] - a[0], b[1] - b[0]]) / (a[1] - a[0] + b[1] - b[0])
			a[2], a[3], a[1] = a[2] * w[0] + b[2] * w[1], a[3] * w[0] + b[3] * w[1], b[1] + (T if b[0] < a[0] else 0)
			stands.pop((k + 1) % len(stands))
			k = 0
		else:
			k += 1
	if len(stands) == 1 and stands[0][1] - stands[0][0] >= 0.9 * T:
		return np.tile([stands[0][2], 0.0, stands[0][3]], (len(t), 1)), np.ones(len(t))
	if one:
		for s in stands:
			s[2:] = np.mean([x[2:] for x in stands], axis=0)
	out, down = np.zeros((len(t), 3)), np.zeros(len(t))
	for k, (on, off, x, z, *high) in enumerate(stands):
		y = high[0] if high else 0.0
		again, _, nx, nz, ny = (*stands[(k + 1) % len(stands)][:5], 0.0)[:5]
		if k + 1 == len(stands):
			again += T
		for turn in (-T, 0, T):
			q = t + turn
			here = (q >= on) & (q <= off)
			out[here], down[here] = (x, y, z), 1
			here = (q > off) & (q < again)
			w = between(q[here], off, again)[:, None]
			way = path(q[here])
			here_, there = np.array([x, y, z]) - path(off), np.array([nx, ny, nz]) - path(again)
			way = way + here_ * (1 - w) + there * w
			u = np.clip((q[here] - off) / (again - off), 0, 1)
			least = y + (ny - y) * between(u, *((0.0, 0.55) if ny > y else (0.45, 1.0))) + min(0.020, 0.10 * np.hypot(nx - x, nz - z)) * np.sin(np.pi * u) ** 1.5
			way[:, 1] = np.maximum(way[:, 1], least)
			out[here] = way
	return np.stack([_smooth(v, 1.5, repeat=True) for v in out.T], 1), _smooth(down, 1.5, repeat=True)


def _strides(t, c: dict, side: str, sx: int, wide=0.09) -> tuple[np.ndarray, ...]:
	"""A foot of somebody who gets ahead, two steps to a loop: the way of its ball (T, 3), the pitch of foot and toes, how much it stands.

	It lands on the heel, stands flat, lifts the heel and leaves over the toes; the sole rolls over a floor that moves back evenly, so nothing of it slides
	or sinks in. In the air it goes its filmed way, shifted bit by bit to where it lands."""
	T, V = c['seconds'], c['speed']
	(land, off, _, z, flat, rise), = c['stands'][side]
	curve = lambda name: lambda q: strides.at(c['curves'][f'{side}_{name}'], np.asarray(q, float), T)
	q = land + (t - land) % T
	again, air = land + T, land + T - off
	filmed = curve('pitch')
	up = lambda q: no_longer(np.maximum(filmed(q) - filmed(rise), 0) * ease(np.clip((q - rise) / 0.12, 0, 1)), 72.0, 6.0)
	leaves, down = float(up(np.array([off]))[0]), q <= off
	u = np.clip((q - off) / air, 0, 1)
	pitch = np.where(q < flat, -15.0 * (1 - ease(np.clip((q - land) / (flat - land), 0, 1))), np.where(q < rise, 0.0, up(q)))
	pitch = np.where(down, pitch, PchipInterpolator((0, 0.18, 0.45, 0.75, 1), (leaves, 0.8 * leaves, 18, 0, -15))(u))
	pitch = gaussian_filter1d(pitch, 2.0, mode='wrap')
	toes = soles.BARE.toes(pitch)
	ahead, high = soles.BARE.roll(pitch)
	stand = np.stack([z + ahead - V * q, high - soles.BARE.ball], 1)
	way = np.stack([curve('ballz')(q), curve('bally')(q)], 1)
	ends = [np.array([np.interp(at, q[np.argsort(q)], stand[np.argsort(q), k]) for k in (0, 1)]) for at in (off, again - 1e-6)]
	ends[1] = np.array([z - soles.BARE.roll(0.0)[0] + soles.BARE.roll(-15.0)[0] - V * land, soles.BARE.roll(-15.0)[1] - soles.BARE.ball])
	film = [np.array([curve('ballz')(at), curve('bally')(at)]) for at in (off, again)]
	way = way + (ends[0] - film[0]) + ((ends[1] - film[1]) - (ends[0] - film[0])) * ease(u)[:, None]
	ball = np.where(down[:, None], stand, way)
	toes = np.where(down, toes, toes + (pitch - toes) * ease(np.clip((q - off) / 0.14, 0, 1)))
	ball = gaussian_filter1d(ball, 1.5, axis=0, mode='wrap')
	# Clear of the floor in the air, on it otherwise.
	out, rest = soles.BARE.outline.T
	tilt = np.radians(np.where(out < -0.04, pitch[:, None], toes[:, None]))
	low = np.min(ball[:, 1:] + soles.BARE.ball + rest * np.cos(tilt) - out * np.sin(tilt), axis=1)
	ball[:, 1] += gaussian_filter1d(np.maximum(0.02 * np.sin(np.pi * u) ** 0.7 * ~down - low, 0), 2.0, mode='wrap') * ~down
	low = np.min(ball[:, 1:] + soles.BARE.ball + rest * np.cos(tilt) - out * np.sin(tilt), axis=1)
	ball[:, 1] += np.maximum(-low, 0)
	return np.stack([np.full(len(t), sx * wide), ball[:, 1], ball[:, 0]], 1), pitch, toes, down.astype(float)


def _degrees_between(a, b) -> np.ndarray:
	return np.degrees(np.arccos(np.clip(np.sum(a * b, 1), -1, 1)))


def _moved(t, slug: str, g: Stage, palms=None) -> Body:
	"""A recorded move on our body: pelvis, chest, head, arms and feet each with their own curve.

	palms: for either side the direction the palm faces (T, 3); by default as boxers hold their fists: towards the face in the guard, and down in the punch."""
	c = moves.stored(slug)
	b, M, T = Body(len(t), breath=0.2), figure.UNIT, c['seconds']
	t = np.arange(b.T) * T / b.T
	skew = {k: c['curves'][k].mean() if g.square or g.upright else 0.0 for k in ('turn', 'drop', 'twist', 'side', 'face', 'tilt')}
	get = lambda name: strides.at(c['curves'][name], t, T) - skew.get(name, 0.0)
	three = lambda name: np.stack([get(name + k) for k in 'xyz'], 1)
	twist, lean = get('twist'), get('lean')
	body = dict(lean=lean, spine=get('pitch') + g.chest - lean, turn=get('turn'), drop=get('drop'), twist=twist, side=get('side'), head=np.roll(get('head') + g.head, -2), face=get('face') - 0.75 * twist, tilt=get('tilt'), shrug=1.0)
	if g.square:
		ahead = np.mean([s[3] for n in rig.SIDES for s in c['stands'][n]])
		wide = np.mean([sx * s[2] for n, sx in zip(rig.SIDES, SIGN) for s in c['stands'][n]])
		for n, sx in zip(rig.SIDES, SIGN):
			c['stands'][n] = [[on, off, sx * wide, ahead] for on, off, _, _ in c['stands'][n]]
	if c.get('speed'):
		body['turn'], body['drop'] = 0.6 * body['turn'], 0.3 * body['drop']
	b.trunk(y=0.0, z=0.0, **body)
	# Leaning as far forward as he did, on average: how the bones of two skeletons are turned at rest can differ by some degrees.
	up = b.joint('neck') - (b.joint('left_hip') + b.joint('right_hip')) / 2
	body['lean'] = body['lean'] + (get('line') - np.degrees(np.arctan2(up[:, 2], up[:, 1]))).mean() + g.lean
	b.trunk(y=0.0, z=0.0, **body)
	hips = (b.joint('left_hip') + b.joint('right_hip')) / 2
	boxed = any(len(s) > 4 for n in rig.SIDES for s in c['stands'][n])
	feet, lift, weight = [], np.zeros((b.T, 2)), np.full(b.T, 1e-6)
	for side, sx in enumerate(SIGN):
		n = rig.SIDES[side]
		ball, pitch, toes, down = _strides(t, c, n, sx) if c.get('speed') else (None, None, None, None)
		if c.get('speed'):
			turn = np.full(b.T, g.toe_out - rig.TOE_OUT)
			feet.append((foot_at(b, side, sx * ball[:, 0] / M, ball[:, 2] / M, ball[:, 1] / M, pitch, turn), pitch, turn, toes))
			continue
		ball, down = _footprints(t, c, n, g.merge, g.one)
		if boxed:
			lift, weight = lift + down[:, None] * (ball[:, 1:] - np.stack([get(f'{n}_bally'), get(f'{n}_ballz')], 1)), weight + down
		# Only well off the ground, so that footprints stay what they are.
		far = (g.stride - 1) * np.clip(ball[:, 1] / 0.15, 0, 1)
		if g.lift:
			ball = ball * [1, g.lift / np.percentile(ball[:, 1], 94), 1]
		ball = ball * [1, g.higher, 1] + far[:, None] * (ball - np.stack([0 * t, 0 * t, get('z')], 1)) * [0, 0, 1]
		heel = get(f'{n}_pitch') - g.flat[side]
		heel = np.maximum(heel, -25 * (1 - down))
		turn = sx * get(f'{n}_yaw') * (not g.upright or slug == 'jump-split') - rig.TOE_OUT + g.toe_out  # from the side it is mostly noise
		feet.append((foot_at(b, side, sx * ball[:, 0] / M, ball[:, 2] / M, np.maximum(ball[:, 1], 0) / M, heel, turn), heel, turn, np.maximum(ball[:, 1], 0) * ((1 - down) if boxed else 1)))
	x, y, z = (get(k) / M for k in 'xyz')
	if c.get('speed'):
		x = 0.25 * x  # filmed from the side, too
	if boxed:  # over a foot that stands he is as high as filmed
		x = 0.4 * x  # how far he sways over it is hardly visible from the side
		y, z = np.stack([y, z]) + gaussian_filter1d(lift / weight[:, None], 0.09 / T * b.T, axis=0, mode='wrap').T / M
	b.trunk(x=x - hips[:, 0], y=0.0, z=z - hips[:, 2], **body)
	room = np.min([_leg_room(b, side, f[0], g.flex) for side, f in enumerate(feet)], axis=0)
	want = y - hips[:, 1] + rig.REST[rig.J['left_foot'], 1] - g.deeper / M
	b.trunk(x=x - hips[:, 0], y=_smooth(no_longer(want, room, 0.01), 1.5, repeat=True), z=z - hips[:, 2], **body)
	for side, sx in enumerate(SIGN):
		n = rig.SIDES[side]
		ankle, heel, turn, high = feet[side]
		if g.straighter and not c['stands'][n]:
			hip = b.joint(f'{n}_hip')
			long = np.linalg.norm(ankle - hip, axis=1)
			bend = np.degrees(np.arccos(np.clip((long**2 - rig.THIGH**2 - rig.SHIN**2) / (2 * rig.THIGH * rig.SHIN), -1, 1)))
			bend = np.radians(-no_longer(g.straighter - bend, -4.0, 6.0))
			ankle = hip + (ankle - hip) / long[:, None] * np.sqrt(rig.THIGH**2 + rig.SHIN**2 + 2 * rig.THIGH * rig.SHIN * np.cos(bend))[:, None]
			ankle = np.stack([ankle[:, 0], -no_longer(-ankle[:, 1], -0.15, 0.012), ankle[:, 2]], 1)  # its heel passes over the floor
		if g.aside and not c['stands'][n]:
			ankle = ankle + vec(sx * g.aside / M, 0, 0, b.T)
		knee = unit(three(f'{n}_knee'))
		if g.upright:  # filmed from the side, where the knee is across can't be seen: in line with the foot
			knee = unit(knee * [0, 1, 1])
		if c.get('speed'):  # hip, knee and foot in one plane, straight ahead
			leg = unit(ankle - b.joint(f'{n}_hip'))
			knee = knee - leg * np.sum(knee * leg, 1, keepdims=True)
			knee = unit(knee - vec(1.0, 0, 0, b.T) * knee[:, :1])
		if g.ahead:
			out = np.radians(turn)
			knee = unit(knee + g.ahead * (vec(sx * np.sin(out), 0.0, np.cos(out), b.T) - knee))
		if g.curl:
			# In the air the foot goes up behind its own hip, and the shin folds further about the knee.
			hip, off = b.joint(f'{n}_hip'), between(high, 0.10, 0.35)
			ankle = np.stack([ankle[:, 0] + off * (hip[:, 0] + sx * 0.012 - ankle[:, 0]), ankle[:, 1], ankle[:, 2]], 1)
			mid, end, hinge, _ = rig.two_bone(hip, ankle, knee + vec(0, 0.1, 0, b.T), rig.THIGH, rig.SHIN)
			bend = _degrees_between(mid - hip, end - mid)
			more = g.curl * between(bend, 55, 112)
			fold = quat.rotate(b._rot('x', more), end - mid)
			ankle, heel = mid + fold, heel + more
		# The toes only hang as far as there is room under the ball of the foot.
		yaw, limp = b._rot('y', sx * turn), np.where(heel < 0, heel, np.minimum(0.8 * heel, np.degrees(np.arcsin(np.clip(high / M / 0.095, 0, 1)))))
		if c.get('speed'):
			limp = high
		b.leg(side, ankle, knee + vec(0, 0.1, 0, b.T), quat.mul(yaw, b._rot('x', heel)), quat.mul(yaw, b._rot('x', limp)))
		if g.waist:
			continue
		upper, fore = (unit(three(f'{n}_{k}')) for k in ('upper', 'fore'))
		if g.upright:  # nor can it be seen how far out the arms are: beside the thighs
			upper, fore = (unit(v * [0, 1, 1] + vec(sx * out, 0, 0, b.T)) for v, out in ((upper, 0.32), (fore, 0.17)))
		if g.square:
			back = b._rot('y', -skew['twist'])
			alike = []
			for k, v in (('upper', upper), ('fore', fore)):
				other = quat.rotate(back, unit(three(f'{rig.SIDES[1 - side]}_{k}'))) * [-1, 1, 1]
				v = quat.rotate(back, v)
				alike.append(unit(v - v.mean(0) + (v.mean(0) + other.mean(0)) / 2))
			upper, fore = alike
		if g.swing:
			# Towards the front as the same leg's heel comes up behind.
			lead = get(f'{n}_bally') - get(f'{rig.SIDES[1 - side]}_bally')
			a = g.swing * _smooth(lead / np.percentile(np.abs(lead), 95), 1.5, repeat=True)
			upper, fore = (quat.rotate(b._rot('x', -a), v) for v in (upper, fore))
		if g.open:
			upper = quat.rotate(b._rot('z', sx * g.open), upper)
		if g.nearer:
			fore = quat.rotate(b._rot('y', -sx * g.nearer), fore)
		# An elbow that is bent too far opens in its own plane.
		bend = _degrees_between(upper, fore)
		bow = -no_longer(-bend, -g.least, 8.0) if g.least else bend
		# The plane it bends in means little while it is almost straight: there it follows from the moments around it.
		hinge = fore - upper * np.sum(upper * fore, 1, keepdims=True)
		calm = np.stack([_smooth(v, 5.0, repeat=True) for v in hinge.T], 1)
		hinge = hinge + (calm - hinge) * (1 - between(bend, 25, 70))[:, None]
		hinge = unit(hinge - upper * np.sum(upper * hinge, 1, keepdims=True))
		bent = np.radians(no_longer(bow * np.interp(bow, (30, 95), (g.straight, 1.0)), g.fold, 4.0))[:, None]
		fore = np.cos(bent) * upper + np.sin(bent) * hinge
		elbow = b.joint(f'{n}_shoulder') + UPPER_ARM * upper
		if palms is None:
			punch = between(-bend, -85, -35) + (1 - between(-bend, -85, -35)) * between(upper[:, 1], -0.55, -0.10)
			if g.tight:
				punch = between(upper[:, 1], -0.60, -0.15)
			punch = _smooth(punch, 2.0, repeat=True)[:, None]
			fore = unit(fore * np.stack([np.ones(b.T), 1 - g.level * punch[:, 0], np.ones(b.T)], 1))
			chest = b.world[:, rig.J['spine3']]
			if g.guard:
				chin = b.joint('head') + quat.rotate(chest, vec(sx * 0.085, -0.045, 0.175, b.T))
				mid, end, *_ = rig.two_bone(b.joint(f'{n}_shoulder'), chin, vec(0.35 * sx, -1.0, 0.0, b.T), UPPER_ARM, rig.LOWER_ARM + rig.GRIP_ALONG)
				# By the turn of both bones: straight from a drawn back arm to the chin the fist would go through the shoulder.
				up = _smooth(g.guard * (1 - punch[:, 0]) * (1 if g.tight else between(bend, 70, 118)), 3.0, repeat=True)[:, None]
				upper, fore = unit(upper + up * (unit(mid - b.joint(f'{n}_shoulder')) - upper)), unit(fore + up * (unit(end - mid) - fore))
				if g.tight:
					upper, fore = (unit(np.stack([_smooth(x, 3.2, repeat=True) for x in v.T], 1)) for v in (upper, fore))
				elbow = b.joint(f'{n}_shoulder') + UPPER_ARM * upper
			# Half turned, the palm faces along the axis of the elbow: inwards in the guard, where it also turns to the face a little, and down in a hook.
			# An arm that goes straight ahead turns it down.
			bent = np.sin(np.radians(_degrees_between(upper, fore)))[:, None]
			axis = sx * np.cross(upper, fore)
			ahead = between(upper[:, 1], -0.75, -0.25)[:, None] * (1 - fore[:, 1:2] ** 2) * (1 - bent) ** 0.5
			palm = axis - 0.35 * (1 - punch) * upper * bent + 1.5 * ahead * vec(0.0, -1.0, 0.0, b.T)
			palm = unit(palm - fore * np.sum(palm * fore, 1, keepdims=True))
			palm = np.stack([_smooth(v, 2.5, repeat=True) for v in palm.T], 1)
		else:
			palm = palms[side]
		palm = unit(palm - fore * np.sum(palm * fore, 1, keepdims=True))
		thumb = sx * np.cross(palm, fore)
		pole = upper - fore * np.sum(upper * fore, 1, keepdims=True)
		b.arm(side, elbow + (rig.LOWER_ARM + rig.GRIP_ALONG) * fore + rig.GRIP_OUT * palm, pole + 0.08 * vec(0.3 * sx, -1.0, 0.0, b.T), thumb)
	if g.waist:
		hands_on_waist(b)
	return b


def split_jump_dumbbells(t) -> Body:
	"""A dumbbell hangs from each hand, the palms face the thighs."""
	palms = [np.tile([-sx, 0.0, 0.0], (len(t), 1)) for sx in SIGN]
	return _moved(t, 'jump-split-dumbbell', Stage(open=13.0), palms=palms)


def moved_clock(slug: str) -> np.ndarray:
	return clock(round(moves.stored(slug)['seconds'] * 60) / 60, 60)


# One rep of yt-clap-push-up-1, the average of three: from the hands' landing on, how far the body is down (0 to 1), one value per frame of the clip.
_CLAP_DOWN = (0, 0.15, 0.33, 0.52, 0.66, 0.77, 0.84, 0.90, 0.95, 0.98, 1.0, 0.99, 0.97, 0.93, 0.87, 0.80, 0.69, 0.56, 0.44, 0.30, 0.17, 0.06, 0)
_CLAPS = ((0.92, 0.317, 1.0), (0.96, 0.303, 0.97))  # two reps: seconds on the hands, seconds in the air, how deep
CLAP_PUSH_UP = sum(a + b for a, b, _ in _CLAPS)


def clap_push_up(t):
	"""Push-ups that throw the upper body off the floor, with a clap in the air: two reps that differ a little.

	Filmed the hands are in the air for 0.3 s, and together from a third to two thirds of it. The time in the air and the speed at both ends of it are
	those of a straight body that turns about its toes as it falls; only the time on the hands is longer than filmed."""
	width, top, low = 0.25, 71.6, 89.0
	still = push_up(np.zeros(1), width=width, top=71.1)
	b = Body(len(t), breath=0)
	t = (t + 0.45) % CLAP_PUSH_UP  # it begins at the bottom
	fall = np.degrees(1.5 * 9.81 * np.cos(np.radians(90 - top + 4)) / (0.93 * figure.HEIGHT))  # degrees per second squared
	soft = 3.0  # degrees that the arms have given way when the hands land
	lean, pike, fly, start = np.zeros(b.T), np.zeros(b.T), np.full(b.T, -1.0), 0.0
	leaves = [0.5 * fall * air - soft / air for _, air, _ in _CLAPS]
	for k, (down, air, deep) in enumerate(_CLAPS):
		lands = fall * _CLAPS[k - 1][1] - leaves[k - 1]
		on = (t >= start) & (t < start + down)
		u = np.linspace(0, down, len(_CLAP_DOWN))
		way = top + soft * np.linspace(1, 0, len(u)) ** 4 + deep * (low - top) * np.array(_CLAP_DOWN)
		lean[on] = CubicSpline(u, way, bc_type=((1, lands), (1, -leaves[k])))(t[on] - start)
		pike[on] = np.interp((t[on] - start) / down, (0, 0.25, 0.48, 0.72, 0.9, 1), (0, 0.3, 0.8, -1.6, -0.9, 0))
		on = (t >= start + down) & (t < start + down + air)
		q = t[on] - start - down
		lean[on] = top - leaves[k] * q + 0.5 * fall * q**2
		fly[on] = q / air
		start += down + air
	lean, pike = _smooth(lean, 1.2, repeat=True), _smooth(pike, 3.0, repeat=True)
	depth = np.clip((lean - top) / (low - top), 0, 1)
	body = dict(lean=lean - 0.6 * pike, spine=keys(depth, -1, 1) + 0.6 * pike, head=_smooth(keys(depth, 66, 76), 2.0, repeat=True), protract=_smooth(keys(depth, 8, -6), 1.5, repeat=True), shrug=-4)
	heel_y, heel_z, leg = 0.160, -0.80, 0.795  # as in push_up()
	b.trunk(y=0.0, z=0.0, **body)
	hip, r = (b.joint('left_hip') + b.joint('right_hip')) / 2, np.radians(lean + pike)
	b.trunk(y=heel_y + leg * np.cos(r) - hip[:, 1], z=heel_z + leg * np.sin(r) - hip[:, 2], **body)
	for side, sx in enumerate(SIGN):
		b.leg(side, vec(sx * 0.085, heel_y, heel_z, b.T), vec(sx * 0.15, -1.0, 0.0, b.T), b._rot('x', 74.0), b._rot('x', 0.0))
		# In the air: the hands together in front of the chest and back to where they were; on the floor they don't move.
		u = np.clip(fly + 0.02 * side, 0, 1) * (fly >= 0)
		in_ = PchipInterpolator((0, 0.08, 0.39, 0.58, 0.90, 1), (0, 0.05, 1, 1, 0.05, 0))(u)[:, None]
		turned = PchipInterpolator((0, 0.05, 0.30, 0.66, 0.92, 1), (0, 0.02, 1, 1, 0.02, 0))(u)[:, None]
		floor, sh = still.palm[side][0], b.joint(f'{rig.SIDES[side]}_shoulder')
		clap = vec(-sx * 0.002, sh[:, 1] - 0.43 / figure.UNIT, sh[:, 2] + 0.13 / figure.UNIT, b.T)
		# The shoulders take the hands along as they leave.
		risen = np.where(fly >= 0, np.maximum(sh[:, 1] - sh[np.argmin(np.where(fly >= 0, fly, 9.0)), 1], 0.0), 0.0)
		palm = (floor + vec(0.0, risen, 0.0, b.T)) * (1 - in_) + clap * in_
		b.arm(side, palm, vec(sx * 0.8, 0.35, -0.9, b.T), unit(vec(-sx * 1.0, 0.0, 0.0, b.T) * (1 - turned) + vec(0.0, 1.0, 0.3, b.T) * turned),
			hand=unit(vec(sx * 0.05, 0.0, 1.0, b.T) * (1 - turned) + vec(0.0, -0.45, 1.0, b.T) * turned))
	return b


HANDSTAND = 5.6  # seconds for two: 1.7 times as slow as recorded on the way down and up, as a strict one in a video, and a moment longer at the top


def handstand_push_up(t):
	"""Upside down on the hands, free, until the crown of the head touches the floor in front of them, and up again; twice, as recorded (lib/handstand.py).

	As recorded: when and how fast the shoulders go down and up, and how far ahead of the hands; how back, hips, knees and ankles give, left and right
	each on their own; where the elbows point; how head and trunk turn and tip. The text wants a straight body: of the bend that he always has in back
	and knees a little is left, and of what changes about half. How far it all leans is worked out, so that the centre of mass stays over the hands."""
	c = handstand.stored()
	b = Body(len(t), breath=0.4)
	# He goes on at once; here he finds his balance at the top first. Slow there, in between as fast as each other.
	u, parts = np.arange(b.T) / b.T, (0.0, c['split'], 1.0)
	fine = np.linspace(0, 1, 2001)
	top = np.min([np.abs(fine - p + 0.035) for p in (*parts, 1 + parts[0])], axis=0)
	pace = np.cumsum(1 + 2.6 * np.exp(-(top / 0.030) ** 2))
	get = handstand.at(c, np.interp(u, (pace - pace[0]) / (pace[-1] - pace[0]), fine))
	fps = b.T / HANDSTAND
	soft = lambda x, seconds=0.02: gaussian_filter1d(x, seconds * fps, mode='wrap')
	depth = np.clip(soft(get('depth')), 0, 1.02)
	width, hold = 0.265, 0.020
	sway = 0.005 * np.sin(2 * np.pi * (2 * u + 0.13)) + 0.003 * np.sin(2 * np.pi * (5 * u + 0.4))  # somebody who balances is never quite still
	ahead = (soft(get('ahead')) - 0.13) * STRAIGHT * 0.85 + 0.045 + sway
	floor = wrist_over([width, hold, 0.0])
	half = 0.187  # from the midline to a shoulder with the arms overhead, about
	high = floor[1] + np.sqrt((0.994 * STRAIGHT) ** 2 - (width - half) ** 2 - (0.045 - floor[2]) ** 2)
	low = 0.307
	y = high + (low - high) * depth
	x = 0.25 * soft(get('across')) * STRAIGHT
	spine = -5.0 + 0.5 * (soft(get('spine')) + 23.0)
	wobble = {k: share * soft(get(k), 0.03) for k, share in (('drop', 1.0), ('turn', 0.6), ('side', 0.6), ('twist', 0.6), ('tilt', 0.7))}
	head = 158.0 + 0.8 * (soft(get('head')) - 118.0) - keys(depth, 0, 2)
	shrug = keys(depth, 20, 8, 4)
	legs = []
	for n in rig.SIDES:
		knee = np.radians(np.maximum(5.0 + 0.8 * (soft(get(f'{n}_knee')) - 43.5), 2.0))
		legs.append((0.4 * (soft(get(f'{n}_thigh')) + 2.0), np.sqrt(rig.THIGH**2 + rig.SHIN**2 + 2 * rig.THIGH * rig.SHIN * np.cos(knee)), soft(get(f'{n}_ankle'))))

	def pose(tilt):
		body = dict(lean=180.0 - tilt - 0.55 * spine, spine=spine, head=head, shrug=shrug, protract=2.0, face=0.5 * soft(get('face'), 0.03), **wobble)
		b.trunk(y=0.0, z=0.0, **body)
		sh = (b.joint('left_shoulder') + b.joint('right_shoulder')) / 2
		b.trunk(x=x - sh[:, 0], y=0.0, z=ahead - sh[:, 2], **body)
		# As high as he wants, but no higher than the longer way from a hand to its shoulder allows.
		room = []
		for side, sx in enumerate(SIGN):
			at = b.joint(f'{rig.SIDES[side]}_shoulder')
			room.append(floor[1] + np.sqrt((0.996 * STRAIGHT) ** 2 - (at[:, 0] - sx * floor[0]) ** 2 - (at[:, 2] - floor[2]) ** 2) - at[:, 1])
		b.trunk(x=x - sh[:, 0], y=no_longer(y - sh[:, 1], np.min(room, axis=0), 0.003), z=ahead - sh[:, 2], **body)
		ankles = []
		for side, sx in enumerate(SIGN):
			n = rig.SIDES[side]
			line = np.radians(-tilt + legs[side][0])
			ankles.append(b.joint(f'{n}_hip') + legs[side][1][:, None] * unit(vec(-sx * 0.035, np.cos(line), np.sin(line), b.T)))
		return ankles

	def off_balance(tilt):
		"""How far the centre of mass is from a point just before the wrists: shares of the body's mass for trunk and head, legs and arms."""
		ankles = pose(tilt[:, 0])
		hip = (b.joint('left_hip') + b.joint('right_hip')) / 2
		com = 0.42 * (0.45 * hip + 0.55 * b.joint('neck')) + 0.08 * b.joint('head') + 0.36 * (0.57 * hip + 0.43 * (ankles[0] + ankles[1]) / 2) + 0.14 * (b.joint('left_shoulder') * [0, 1, 1] + floor * [0, 1, 1]) / 2
		return (com[:, 2] - floor[2] - 0.045)[:, None]

	# The body answers a moment late: that is what makes the feet swing a little around the balance.
	tilt = np.roll(soft(settle(off_balance, np.full((b.T, 1), 8.0), step=0.2)[:, 0], 0.05), round(0.03 * fps))
	ankles = pose(tilt)
	for side, sx in enumerate(SIGN):
		n = rig.SIDES[side]
		b.leg(side, ankles[side], vec(sx * 0.1, 0.0, -1.0, b.T), b._rot('x', 180.0 - tilt + legs[side][0] + 62.0 - 0.5 * (legs[side][2] - 72.0)))
		# Straight arms have no elbow to point anywhere: there it stays where it is on the way.
		upper = np.stack([soft(get(f'{n}_upper{k}'), 0.04) for k in 'xyz'], 1)
		bent = between(depth, 0.10, 0.35)[:, None]
		pole = unit(upper * [1, 0, 1]) * bent + unit(np.array([sx * 0.55, 0.0, -0.8])) * (1 - bent)
		b.arm(side, np.tile([sx * width, hold, 0.0], (b.T, 1)), pole, vec(-sx * 1.0, 0.0, 0.0, b.T), hand=vec(sx * 0.12, 0.0, 1.0, b.T))
	return b


def superman_row(s):
	"""Face down with chest, arms and legs off the floor, a towel pulled taut in both hands: to the chest and out again, the legs stay up."""
	b = Body(len(s), breath=0.5)
	late = np.roll(s, 4)  # the chest follows the pull
	fixed_hips(b, 0.143, 0.0, lean=keys(late, 86, 84.5), spine=keys(late, -20, -27), head=keys(late, 72, 66), shrug=keys(s, 9, -4), protract=keys(s, 10, -13))
	for side, sx in enumerate(SIGN):
		n = rig.SIDES[side]
		hip = b.joint(f'{n}_hip')
		up = np.radians(7.5 + 1.2 * late)
		b.leg(side, hip + 0.996 * (rig.THIGH + rig.SHIN) * unit(vec(sx * 0.045, np.sin(up), -np.cos(up), b.T)), vec(0.0, -1.0, 0.0, b.T), b._rot('x', 152.0))
		sh = b.joint(f'{n}_shoulder')
		x = 0.285
		far = sh[:, 2] + np.sqrt((0.988 * ARM_REACH) ** 2 - (x - np.abs(sh[:, 0])) ** 2 - (sh[:, 1] - 0.205) ** 2)
		near = sh[:, 2] + 0.10
		w = keys(s, 0, 1)
		# Level all the way, a little lower at the chest, which it has to pass under.
		palm = vec(sx * x, 0.205 - 0.090 * w, far + (near - far) * w, b.T)
		b.arm(side, palm, vec(sx * 1.0, 0.75, keys(s, -0.2, -0.5), b.T), vec(-sx * 1.0, 0.0, 0.0, b.T))
	return b


SURFACE = 0.86  # height of the water a swimmer lies in, metres
HEEL, SOLE = -0.092, -0.072  # the highest an ankle and the ball of a foot may come against it: then heel and sole just touch it from below


def front_crawl(t):
	"""Two strokes of front crawl as Katie Ledecky swims them (lib/swimming.py), at four fifths of her pace, breathing to the right in both.

	From the film: pull and glide of each arm, when the trunk rolls and pitches, when the face turns, and the kick of the left leg as the left hand takes hold of
	the water. Ours: the right leg, which kicks the same way with the right hand, how deep he lies, how far the chest rolls (a camera from below shows too little
	of it), the hands, how loose the ankles are, and that the elbow comes over high. A foot never leaves the water: where the bent leg would lift it
	out, which his longer shins do sooner than hers, the whole leg hangs a little lower."""
	c = swimming.stored()
	b, M = Body(len(t), breath=0), 1 / figure.UNIT
	get = _around(c, b.T)
	pace = b.T / c['seconds']  # frames per second
	blur = lambda x, seconds: gaussian_filter1d(x, seconds * pace, mode='wrap')
	chest, hips, pitch, breath = (get(n) for n in ('chest', 'hips', 'pitch', 'breath'))
	# The head lies still while the body rolls under it, and turns with the arm that leaves the water.
	chest = 1.5 * chest
	head = -82 * breath + 0.15 * chest * (1 - breath)
	b.trunk(y=(SURFACE - 0.128) * M, z=-0.10 * M, lean=87.0 - 0.65 * pitch, spine=-5, head=79 + 4 * breath, turn=hips, twist=chest, face=head - 0.75 * chest)

	for side, sx in enumerate(SIGN):
		s = rig.SIDES[side]
		# The legs roll along with the hips, though less.
		about = b._rot('z', 0.6 * hips)
		thigh, shin = get(f'{s}_thigh'), get(f'{s}_shin')
		shin = thigh + 2.0 * np.logaddexp(0, (shin - thigh) / 2.0)  # a knee doesn't bend the other way
		swung = lambda up, out: vec(sx * np.sin(np.radians(out)), np.sin(np.radians(up)), -np.cos(np.radians(up)), b.T)
		hip = b.joint(f'{s}_hip')
		for _ in range(4):
			high = (hip[:, 1] + rig.THIGH * np.sin(np.radians(thigh)) + rig.SHIN * np.sin(np.radians(shin))) * figure.UNIT - SURFACE
			lower = np.degrees(blur(high - no_longer(high, HEEL, 0.012), 0.02) / ((rig.THIGH + rig.SHIN) * figure.UNIT))
			thigh, shin = thigh - lower, shin - lower
		lag = np.roll(shin, round(0.06 * pace)) - shin  # the water bends loose ankles: the foot trails the shin and whips after it
		point = 62 + 22 * np.tanh(1.2 * blur(lag, 0.02) / 22)
		# As the bent leg comes up, the foot hangs from it and gives way to the water instead of sticking out.
		high = (hip[:, 1] + rig.THIGH * np.sin(np.radians(thigh)) + rig.SHIN * np.sin(np.radians(shin))) * figure.UNIT - SURFACE
		flat = np.degrees(np.arcsin(np.clip((SOLE - high) / 0.13, -0.6, 0.95)))
		point = blur(no_longer(shin + point - 62, flat, 4.0) - shin + 62, 0.025)
		ankle = hip + rig.THIGH * quat.rotate(about, unit(swung(thigh, 1.0))) + rig.SHIN * quat.rotate(about, unit(swung(shin, -1.5)))
		b.leg(side, ankle, quat.rotate(about, vec(sx * 0.10, -1.0, 0.0, b.T)), quat.mul(about, quat.mul(b._rot('x', 90 + shin + point), b._rot('y', -sx * 10))))

		elbow, wrist = (np.stack([sx * get(f'{s}_{n}_x'), get(f'{s}_{n}_y'), get(f'{s}_{n}_z')], 1) for n in ('elbow', 'wrist'))
		# The shoulder blade goes up and forward with the reaching arm.
		z = wrist[:, 2]
		ahead = between(z, 0.1, 0.85)
		i, shoulder = rig.J[f'{s}_collar'], rig.J[f'{s}_shoulder']
		b.world[:, i] = quat.mul(b.world[:, rig.J['spine3']], quat.mul(b._rot('y', -sx * 4), b._rot('z', sx * blur(-2 + 17 * ahead, 0.04))))
		b._attach(f'{s}_shoulder')

		# In the air the elbow leads and the hand hangs from it, low over the water.
		height = b.pos[:, shoulder, 1] * figure.UNIT + wrist[:, 1] * STRAIGHT * figure.UNIT - SURFACE
		over = blur(between(height, -0.06, 0.10), 0.03)
		far = np.linalg.norm(wrist, axis=1)
		target = b.pos[:, shoulder] + STRAIGHT * wrist * (no_longer(far, 0.985, 0.01) / far)[:, None]
		pole = elbow - 0.5 * wrist + over[:, None] * vec(sx * 0.30, 0.95, 0.0, b.T) + vec(sx * 0.06, 0.04, 0.0, b.T)
		line = unit(target - b.pos[:, shoulder])
		pole = np.stack([blur(x, 0.05) for x in unit(pole - np.sum(pole * line, -1, keepdims=True) * line).T], 1)
		mid, end, _, _ = rig.two_bone(b.pos[:, shoulder], target, pole, UPPER_ARM, rig.LOWER_ARM)
		fore = unit(end - mid)
		# The hand is loose over the water and firm in the pull, a little bent down at the catch.
		trail = np.roll(fore, round(0.07 * pace), axis=0)
		dip = 0.10 * between(z, 0.45, 0.8) * (1 - over)
		hand = unit(fore + (0.8 * over)[:, None] * (trail - fore) + dip[:, None] * vec(0, -1, 0, b.T))
		thumb = quat.rotate(b._rot('z', 0.5 * chest), vec(-sx, 0.10, 0.0, b.T)) + (0.5 * over * between(-z, -0.3, 0.6))[:, None] * vec(0, -0.6, 0.4, b.T)
		across = unit(thumb - hand * np.sum(thumb * hand, -1, keepdims=True))
		palm = target + rig.GRIP_ALONG * hand + rig.GRIP_OUT * sx * np.cross(hand, across)
		b.arm(side, palm, pole, thumb, hand=hand)
	return b


@dataclass
class Exercise:
	pose: Callable[[np.ndarray], Body]
	tempo: np.ndarray
	references: tuple[str, ...]
	alternate: bool | str = False  # append the mirrored rep; 'halves': the pose has both reps, drawn to the same side, and the second, from Body.half on, is mirrored
	derived: bool = False  # varied from another exercise's motion by hand, with no footage of its own
	source: str | None = None  # the exercise a derived one was varied from
	grip: float | tuple[float, float] = 1.0  # how far the fingers close: 1 around a bar, 0 flat; or (left, right)
	thumb: float | str | None = None  # the same for the thumb alone; below 0 it lies beside a flat hand instead of under it, 'wrap' closes it round a bar
	fingers: dict | None = None  # what single fingers close more than the rest, by name
	side: str | None = None  # 'left' or 'right' when only that side works: the other isn't coloured
	# How flat the glutes get as the hips bend: 0.8 in a squat, where they are stretched; rounder on all fours;
	# SEATED, fuller than standing, for somebody who sits or lies on them.
	glutes: float = 0.8
	# How far the skin round the hips gives way where they bend far (0 to 1): else the top of the thigh stands out past the pelvis and covers the glute.
	soft_hips: float = 0.0
	# Metres the deltoids are filled up by as the arms go overhead, where the skinning flattens them.
	delts: float = 0.08
	reviewed: bool = True  # a derived motion starts unreviewed, and its videos say so
	own_pace: bool = False  # derived, but with the tempo given here instead of its source's
	fps: float = FPS  # frames per second of the loop and its videos; only for what is too fast for 30


PLAIN = tempo((1.3, 1), (0.2, 1), (1.3, 0), (0.2, 0))
EXERCISES: dict[str, Exercise] = {
	'squat-barbell': Exercise(squat, clock(6.4), ('yt-squat-2',), glutes=0.5),
	'bench-press-barbell': Exercise(bench, tempo((1.4, 1), (0.15, 1), (1.1, 0), (0.35, 0)), ('yt-bench-1', 'yt-bench-2')),
	'deadlift-barbell': Exercise(deadlift, tempo((1.5, 1), (0.4, 1), (1.6, 0), (0.4, 0)), ('yt-deadlift-1', 'yt-deadlift-2')),
	'romanian-deadlift-barbell': Exercise(rdl, tempo((2.1, 1), (0.15, 1), (1.5, 0), (0.35, 0)), ('yt-rdl-1', 'yt-rdl-2')),
	'bent-over-row-barbell': Exercise(row, tempo((0.9, 1), (0.2, 1), (1.2, 0), (0.25, 0)), ('yt-row-1', 'yt-row-2')),
	'overhead-press-barbell': Exercise(overhead_press, tempo((1.2, 1), (0.25, 1), (1.4, 0), (0.25, 0)), ('yt-ohp-1',)),
	'decline-crunch': Exercise(decline_crunch, effort(1.1, 0.2, 1.6, 0.25, snap=0.90, give=0.04), ('yt-decline-crunch-1',), grip=0.22),
	'bulgarian-split-squat-dumbbell': Exercise(split_squat, clock(7.0), ('yt-split-squat-1',), glutes=0.5),
	'incline-row-dumbbell': Exercise(incline_row, PLAIN, ('yt-incline-row-1',)),
	'incline-bench-press-barbell': Exercise(incline_bench, PLAIN, ('yt-incline-bench-1',)),
	'skullcrusher-dumbbell': Exercise(skullcrusher, PLAIN, ('yt-skullcrusher-1',)),
	'calf-raise-standing': Exercise(calf_raise, PLAIN, ('yt-calf-raise-1',)),
	'flat-leg-raise': Exercise(leg_raise, PLAIN, ('yt-leg-raise-1',), grip=-0.25),
	'lateral-raise-dumbbell': Exercise(raise_arms, PLAIN, ('yt-lateral-raise-1',)),
	'front-raise-dumbbell': Exercise(partial(raise_arms, front=True), PLAIN, ('yt-front-raise-1',)),
	'upright-row-barbell': Exercise(upright_row, clock(UPRIGHT_ROW), ('yt-upright-row-1',)),
	'goblet-squat-dumbbell': Exercise(goblet_squat, clock(6.6), ('yt-goblet-squat-1',), grip=0.5, glutes=0.5),
	'hip-thrust-barbell': Exercise(hip_thrust, PLAIN, ('yt-hip-thrust-1',)),
	'bicep-curl-barbell': Exercise(curl, tempo((1.2, 1), (0.2, 1), (1.9, 0), (0.25, 0)), ('yt-curl-1', 'yt-curl-2')),
	'lunge-dumbbell': Exercise(lunge, np.arange(round(LUNGE * FPS)) / FPS, ('yt-lunge-1', 'yt-lunge-2'), alternate=True),
	'chest-dip': Exercise(dip, tempo((1.8, 1), (0.1, 1), (1.2, 0), (0.3, 0)), ('yt-dip-1', 'yt-dip-2')),
	'pull-up': Exercise(pull_up, tempo((1.3, 1), (0.2, 1), (1.8, 0), (0.4, 0)), ('yt-pullup-1', 'yt-pullup-2')),
	'lat-pulldown-cable': Exercise(pulldown, tempo((1.3, 1), (0.25, 1), (1.8, 0), (0.25, 0)), ('yt-pulldown-1',), glutes=0.2),
	'cable-crossover': Exercise(crossover, tempo((1.3, 1), (0.3, 1), (1.7, 0), (0.2, 0)), ('yt-crossover-1', 'yt-crossover-2')),
	'side-push-neck-stretch': Exercise(side_push_neck, tempo(*BREATH), (), grip=(0.2, 0.1), side='left'),
	'neck-circle-stretch': Exercise(neck_circle, np.arange(180) / 180, (), grip=0.4),
	'side-lunge-stretch': Exercise(side_lunge_hold, tempo(*BREATH), (), grip=0.75),
	'shoulder-stretch-behind-back': Exercise(behind_back, tempo(*BREATH), (), grip=-0.2, thumb=-0.3),
	'back-pec-stretch': Exercise(clasped_behind, tempo(*BREATH), (), grip=0.85),
	'lying-lower-back-stretch': Exercise(knees_to_chest, tempo(*BREATH), ('yt-lower-back-1',), grip=0.45, glutes=SEATED),
	'kneeling-toe-up-hamstring-stretch': Exercise(kneeling_hamstring, tempo(*BREATH), (), grip=-0.12, side='left'),
	'elbows-back-stretch': Exercise(elbows_back, tempo(*BREATH), (), grip=0.12),
	'calf-stretch-wall': Exercise(calf_wall, tempo(*BREATH), (), grip=-0.2, side='left'),
	'elbow-flexor-stretch': Exercise(elbow_flexor, tempo(*BREATH), (), grip=(0.0, 0.55), side='left'),
	'cow-stretch': Exercise(cat_cow, tempo((2.1, 1), (0.5, 1), (2.1, 0), (0.5, 0)), ('yt-cat-cow-1',), grip=-0.25, glutes=0.35),
	'butterfly-yoga-pose': Exercise(butterfly, tempo(*BREATH), (), grip=0.55, glutes=SEATED),
	'seated-single-leg-hamstring-stretch': Exercise(seated_hamstring, tempo(*BREATH), (), grip=-0.08, side='left', glutes=SEATED),
	'concentration-curl-dumbbell': Exercise(concentration_curl, effort(1.1, 0.35, 1.9, 0.2, snap=0.82, give=0.025), ('yt-concentration-curl-1',), grip=(1.0, 0.15), side='left', glutes=0.2),
	'preacher-curl-barbell': Exercise(preacher_curl, effort(1.0, 0.2, 2.0, 0.2, snap=0.88, give=0.02, brake=0.45), ('yt-preacher-curl-1',), glutes=0.2),
	'cable-crunch': Exercise(cable_crunch, effort(1.05, 0.4, 1.5, 0.2, snap=0.78, give=0.05), ('yt-cable-crunch-1',), glutes=0.35),
	't-bar-row': Exercise(t_bar_row, effort(0.9, 0.3, 1.5, 0.2, snap=0.70, give=0.05, brake=0.3), ('yt-t-bar-row-1',)),
	'hyperextension': Exercise(hyperextension, lowering(2.0, 0.1, 1.05, 0.4, stick=0.12), ('yt-hyperextension-1',), grip=0.1),
	'kettlebell-swing': Exercise(kettlebell_swing, np.arange(round(SWING * FPS)) / FPS, ('yt-kettlebell-swing-1',)),
	'chest-fly-machine': Exercise(pec_deck, effort(1.1, 0.35, 1.8, 0.2, snap=0.76, give=0.03), ('yt-pec-deck-1',), glutes=0.2),
	'chest-press-machine': Exercise(chest_press, effort(1.1, 0.25, 1.7, 0.2, give=0.015, brake=0.32, stick=0.3), ('yt-chest-press-1',), glutes=0.2),
	'hip-abduction-machine': Exercise(hip_abduction, effort(0.9, 0.5, 2.0, 0.25), ('yt-hip-abduction-1',), glutes=0.2),
	'lever-seated-calf-raise': Exercise(seated_calf_raise, effort(0.8, 0.6, 1.5, 0.25, snap=0.7, give=0.06), ('yt-seated-calf-raise-1',), grip=0.8, glutes=0.2),
	'hack-squat-machine': Exercise(hack_squat, clock(7.6), ('yt-hack-squat-1',), glutes=0.4),
	'rowing-machine': Exercise(rowing, effort(1.0, 0.12, 1.85, 0.1, snap=0.85, give=0.01, brake=0.3), ('yt-rowing-1',), glutes=0.2),
	'rowing-outdoor': Exercise(sculling_strokes, clock(sculling.stored()['seconds'], 60), ('yt-rowing-1',), glutes=0.2, fps=60),
	'swimming': Exercise(front_crawl, clock(swimming.stored()['seconds'], 60), (), grip=-0.2, delts=0.05, fps=60),
	'farmers-walk': Exercise(farmers_walk, clock(WALK_STEP), ('yt-farmers-walk-1', 'yt-farmers-walk-2', 'yt-farmers-walk-4'), alternate=True),
	'walking-lunge': Exercise(partial(_moved, slug='walking-lunge', g=Stage(waist=True, upright=True, chest=-4.0, flex=0.975)), moved_clock('walking-lunge'), ('yt-walking-lunge-1',), grip=0.04, fps=60),
	'side-lunge': Exercise(side_lunge, clock(SIDE_LUNGE), ('yt-side-lunge-1',), alternate=True, grip=0.9),
	'step-up-on-chair': Exercise(partial(_moved, slug='step-up-on-chair', g=Stage(upright=True, open=5.0, flex=0.985)), moved_clock('step-up-on-chair'), ('yt-step-up-1',), grip=0.35, fps=60),
	'jumping-jack': Exercise(jumping_jack, clock(JACK), ('yt-jumping-jack-1', 'yt-jumping-jack-2'), grip=0.1),
	'mountain-climber': Exercise(mountain_climber, clock(CLIMB), ('yt-mountain-climber-1',), alternate=True, grip=-0.25, glutes=-0.5),
	'clean-and-press-barbell': Exercise(clean_and_press, clock(CLEAN), ('yt-clean-and-press-1',)),
	'burpee': Exercise(burpee, clock(BURPEE_LOOP, 60), ('yt-burpee-2', 'yt-burpee-1'), grip=-0.25, glutes=-0.5, fps=60),
	'jump-squat': Exercise(jump_squat, clock(JUMP_SQUAT, JUMP_SQUAT_FPS), ('yt-jump-squat-1',), grip=0.2, glutes=0.45, fps=JUMP_SQUAT_FPS),
	'jump-rope': Exercise(jump_rope, clock(2 * ROPE, ROPE_FPS), ('yt-jump-rope-1',), fps=ROPE_FPS),
	'single-leg-squat': Exercise(single_leg_squat, clock(7.2), ('yt-single-leg-squat-1',), side='left', grip=0.0, glutes=0.15),
	'v-up': Exercise(v_up, effort(0.85, 0.22, 1.25, 0.18, snap=0.9, give=0.02), ('yt-v-up-1',), grip=-0.1, glutes=0.2),
	'ab-wheel-rollout': Exercise(ab_wheel, lowering(2.1, 0.25, 1.35, 0.25, stick=0.2), ('yt-ab-wheel-1',), glutes=0.35),
	'nordic-hamstring-curl': Exercise(nordic_curl, clock(NORDIC), ('yt-nordic-curl-1',), grip=-0.1),
	'pike-push-up': Exercise(pike_push_up, lowering(1.35, 0.12, 1.0, 0.45), ('yt-pike-push-up-1',), grip=-0.25, glutes=-0.4),
	'thoracic-bridge': Exercise(thoracic_bridge, tempo((2.1, 1), (0.5, 1), (2.1, 0), (0.25, 0)), (), alternate=True, grip=-0.1, glutes=0.2),
	'seated-shoulder-flexor-stretch-bent-knee': Exercise(seated_shoulder, tempo(*BREATH), (), grip=-0.25, glutes=0.2),
	'crunch': Exercise(crunch, clock(CRUNCH), ('yt-crunch-1',), grip=0.22),
	# Its clip sets no speed (lib/timing.py): the hip angle is at its end value halfway up, so the rest became a jump.
	'glute-bridge': Exercise(glute_bridge, effort(1.5, 0.15, 1.95, 0.25, snap=0.85, give=0.02), ('yt-glute-bridge-1',), grip=-0.25),
	'chest-fly-dumbbell': Exercise(chest_fly, PLAIN, ('yt-chest-fly-1',)),
	'overhead-tricep-extension-dumbbell': Exercise(overhead_extension, PLAIN, ('yt-overhead-extension-1',), grip=0.45),
	'kickback-dumbbell': Exercise(kickback, clock(KICKBACK), ('yt-kickback-1',)),
	'squat': Exercise(air_squat, clock(6.8), ('yt-air-squat-1',), grip=0.12, glutes=0.5),
	'leg-extension-machine': Exercise(leg_extension, PLAIN, ('yt-leg-extension-1',)),
	# Its clip sets no speed (lib/timing.py): the tracked legs stop halfway down, the filmed ones don't.
	'leg-curl-machine': Exercise(leg_curl, effort(1.05, 0.3, 1.85, 0.15, snap=0.74, give=0.05, brake=0.42), ('yt-leg-curl-1',)),
	'leg-press-machine': Exercise(leg_press, PLAIN, ('yt-leg-press-1',)),
	'tricep-pushdown-cable': Exercise(pushdown, effort(0.9, 0.25, 1.35, 0.2, snap=0.72, give=0.03, brake=0.34), ('yt-pushdown-1',)),
	'face-pull-cable': Exercise(face_pull, PLAIN, ('yt-face-pull-1',)),
	'seated-row-cable': Exercise(seated_row, PLAIN, ('yt-seated-row-1',), glutes=0.2),
	'front-squat-barbell': Exercise(front_squat, clock(6.8), ('yt-front-squat-1',), grip=0.5, thumb=0.5, fingers={'little': -0.35, 'ring': -0.08}, glutes=0.5),
	'dumbbell-row': Exercise(dumbbell_row, PLAIN, ('yt-dumbbell-row-1',), grip=(1.0, -0.25), side='left'),
	'reverse-fly-dumbbell': Exercise(reverse_fly, PLAIN, ('yt-reverse-fly-1',)),
	'hanging-leg-raise': Exercise(hanging_leg_raise, effort(0.9, 0.2, 1.5, 0.25, snap=0.8, give=0.03, brake=0.45), ('yt-hanging-leg-raise-1',)),
	'russian-twist': Exercise(russian_twist, clock(RUSSIAN_TWIST), ('yt-russian-twist-1',), grip=0.7, glutes=0.2),
	'push-up': Exercise(push_up, PLAIN, ('yt-push-up-1',), grip=-0.25),
	'plank': Exercise(plank, tempo((1.8, 1), (2.2, 0)), ('yt-plank-1',)),
	'bench-dip-on-floor': Exercise(bench_dip, clock(BENCH_DIP), ('yt-bench-dip-1',), grip=0.12, glutes=0.2),
	'bodyweight-single-leg-deadlift': Exercise(single_leg_deadlift, clock(SINGLE_DEADLIFT), ('yt-single-leg-deadlift-1',), side='left', grip=0.35, glutes=-0.4),
	'suspended-row': Exercise(suspended_row, clock(RING_ROW), ('yt-suspended-row-1',)),
	'sissy-squat': Exercise(sissy_squat, clock(SISSY), ('yt-sissy-squat-1',), grip=(0.35, 1.0), glutes=0.2),
	'elbow-up-and-down-dynamic-plank': Exercise(up_down_plank, clock(UP_DOWN), ('yt-up-down-plank-1',), alternate=True, grip=-0.2),
}


def _derived(pose, timing, source: str, reviewed: bool = False) -> Exercise:
	"""The hands stay as closed as in the source."""
	return Exercise(pose, timing, EXERCISES[source].references, derived=True, source=source, reviewed=reviewed, grip=EXERCISES[source].grip)


# Up, a short squeeze, and slowly down; no clip to measure it from.
SHRUG = track(np.arange(69) / FPS, 2.3, (0.05, 0.0), (0.70, 0.96), (1.05, 1.0), (1.95, 0.05))

# Varied from the measured motions above, after the site's own instructions: there is no footage behind
# these. Their videos carry a label until someone has looked at them and passes reviewed=True.
EXERCISES |= {
	'bench-press-close-grip-barbell': _derived(partial(bench, close=True), tempo((1.4, 1), (0.15, 1), (1.1, 0), (0.35, 0)), 'bench-press-barbell', reviewed=True),
	'bench-press-dumbbell': _derived(bench_dumbbell, tempo((1.5, 1), (0.15, 1), (1.2, 0), (0.35, 0)), 'bench-press-barbell', reviewed=True),
	'chin-up': _derived(chin_up, tempo((1.3, 1), (0.2, 1), (1.8, 0), (0.4, 0)), 'pull-up', reviewed=True),
	'tricep-dip': _derived(tricep_dip, tempo((1.7, 1), (0.1, 1), (1.2, 0), (0.3, 0)), 'chest-dip', reviewed=True),
	'bicep-curl-dumbbell': _derived(partial(curl, x=0.315, start=13), tempo((1.2, 1), (0.2, 1), (1.9, 0), (0.25, 0)), 'bicep-curl-barbell', reviewed=True),
	'hammer-curl-dumbbell': _derived(partial(curl, x=0.265, start=2, hammer=True), tempo((1.2, 1), (0.2, 1), (1.9, 0), (0.25, 0)), 'bicep-curl-barbell', reviewed=True),
	'cable-curl': _derived(partial(curl, lean=-2, start=12), tempo((1.2, 1), (0.25, 1), (1.9, 0), (0.2, 0)), 'bicep-curl-barbell', reviewed=True),
	'overhead-press-dumbbell': _derived(overhead_press_dumbbell, tempo((1.2, 1), (0.25, 1), (1.4, 0), (0.25, 0)), 'overhead-press-barbell', reviewed=True),
	'romanian-deadlift-dumbbell': _derived(partial(rdl, dumbbells=True), tempo((2.1, 1), (0.15, 1), (1.5, 0), (0.35, 0)), 'romanian-deadlift-barbell', reviewed=True),
	'wide-hand-push-up': _derived(partial(push_up, width=0.40, top=72.4, elbows=(1.0, 0.35, -0.45), turned=0.25, ahead=0.04), PLAIN, 'push-up', reviewed=True),
	'close-grip-push-up': _derived(partial(push_up, width=0.175, top=70.9, elbows=(0.45, 0.4, -1.0), turned=0.12), PLAIN, 'push-up', reviewed=True),
	'diamond-push-up': replace(_derived(partial(push_up, width=0.075, top=71.1, elbows=(0.7, 0.35, -1.0), turned=-0.40, ahead=0.05, roll=0.13), PLAIN, 'push-up', reviewed=True), thumb=0.12, fingers={'middle': -0.03, 'ring': -0.07, 'little': -0.12}),
	'reverse-lunge': replace(EXERCISES['lunge-dumbbell'], pose=partial(lunge, dumbbells=False), grip=0.04, derived=True, source='lunge-dumbbell'),
	'shrug-barbell': _derived(shrug, SHRUG, 'deadlift-barbell', reviewed=True),
	'shrug-dumbbell': _derived(partial(shrug, dumbbells=True), SHRUG, 'deadlift-barbell', reviewed=True),
}

# Varied from exercises that are varied themselves, or lying, or one-sided.
EXERCISES |= {
	'incline-bench-press-dumbbell': replace(_derived(incline_bench_dumbbell, PLAIN, 'incline-bench-press-barbell', reviewed=True), glutes=0.2),
	'decline-bench-press-barbell': replace(_derived(decline_bench, PLAIN, 'bench-press-barbell', reviewed=True), glutes=0.2),
	'skullcrusher-barbell': replace(_derived(skullcrusher_barbell, PLAIN, 'skullcrusher-dumbbell', reviewed=True), glutes=0.2),
	'arnold-press': Exercise(arnold_press, clock(drills.stored('arnold-press')['seconds']), ('yt-arnold-press-1',)),
	'lateral-raise-cable': replace(_derived(cable_lateral_raise, effort(1.35, 0.15, 1.8, 0.15, snap=0.88, give=0.02), 'lateral-raise-dumbbell', reviewed=True), side='left', grip=(1.0, 0.4), own_pace=True),
	'split-squat': replace(_derived(floor_split_squat, clock(6.8), 'bulgarian-split-squat-dumbbell', reviewed=True), grip=0.04, glutes=0.5, own_pace=True),
	'sumo-squat': replace(_derived(sumo_squat, clock(6.4), 'squat', reviewed=True), grip=0.25, glutes=0.5, own_pace=True),
	'wide-grip-pull-up': _derived(wide_pull_up, PLAIN, 'pull-up', reviewed=True),
	'chin-ups-neutral': _derived(neutral_pull_up, PLAIN, 'pull-up', reviewed=True),
	'hammer-curl-cable': _derived(cable_hammer_curl, effort(1.05, 0.3, 1.7, 0.2, snap=0.78, give=0.02), 'cable-curl', reviewed=True),
	'calf-raise-machine': _derived(calf_raise_machine, PLAIN, 'calf-raise-standing', reviewed=True),
	'barbell-standing-calf-raise': _derived(calf_raise_barbell, PLAIN, 'calf-raise-standing', reviewed=True),
	'one-leg-floor-calf-raise': replace(_derived(calf_raise_one_leg, PLAIN, 'calf-raise-standing', reviewed=True), side='left', grip=0.04),
	'dumbbell-single-leg-calf-raise': replace(_derived(partial(calf_raise_one_leg, side=1, dumbbell=True), PLAIN, 'calf-raise-standing', reviewed=True), side='right'),
	'seated-calf-raise-barbell': replace(_derived(seated_calf_raise_barbell, PLAIN, 'lever-seated-calf-raise', reviewed=True), grip=1.0, glutes=0.2),
	'dumbbell-stiff-leg-deadlift': replace(_derived(stiff_leg_deadlift, lowering(2.0, 0.15, 1.35, 0.3, stick=0.15), 'romanian-deadlift-dumbbell', reviewed=True), own_pace=True, glutes=0.42),
	'cross-body-hammer-curl': replace(_derived(cross_body_curl, effort(1.0, 0.25, 1.5, 0.15, snap=0.82, give=0.02), 'hammer-curl-dumbbell', reviewed=True), alternate=True, own_pace=True),
	'incline-push-up': replace(_derived(partial(raised_push_up, hands=0.45 / figure.UNIT, pitch=62), PLAIN, 'push-up', reviewed=True), grip=-0.18),
	'decline-push-up': replace(_derived(partial(raised_push_up, feet=0.45 / figure.UNIT, pitch=84), PLAIN, 'push-up', reviewed=True), grip=-0.25),
	'elevated-push-up': replace(_derived(partial(raised_push_up, hands=0.15 / figure.UNIT, depth=0.118, width=0.285, pitch=70), PLAIN, 'push-up', reviewed=True), grip=-0.18),
	'flutter-kicks': replace(_derived(flutter_kicks, clock(FLUTTER / 2), 'flat-leg-raise', reviewed=True), alternate=True, glutes=0.2, grip=-0.18, own_pace=True),
	'palms-in-incline-bench-press': replace(_derived(neutral_incline_press, PLAIN, 'incline-bench-press-barbell', reviewed=True), glutes=0.2),
	'dumbbell-incline-one-arm-hammer-press': replace(_derived(partial(neutral_incline_press, one=True), PLAIN, 'incline-bench-press-barbell', reviewed=True), side='left', grip=(1.0, 0.0), fingers={'right_middle': -0.22, 'right_ring': -0.30}, glutes=0.2),
	'dumbbell-decline-one-arm-hammer-press': replace(_derived(decline_hammer_press, PLAIN, 'bench-press-barbell', reviewed=True), side='left', grip=(1.0, 0.0), fingers={'right_middle': -0.22, 'right_ring': -0.30}, glutes=0.2),
	'dumbbell-side-bend': replace(_derived(side_bend, lowering(1.7, 0.2, 1.35, 0.2, stick=0.12), 'shrug-dumbbell', reviewed=True), side='left', grip=(0.04, 1.0), own_pace=True),
	'l-pull-up': _derived(l_pull_up, PLAIN, 'pull-up', reviewed=True),
	'commando-pull-up': replace(_derived(commando_pull_up, np.arange(2 * len(COMMANDO)) / FPS, 'pull-up', reviewed=True), own_pace=True),
	'single-leg-squat-with-support': replace(_derived(supported_single_leg_squat, clock(7.3), 'single-leg-squat', reviewed=True), side='left', grip=(0.0, 1.0), glutes=0.25, own_pace=True),
	'alternate-lying-floor-leg-raise': replace(_derived(one_leg_raise, effort(1.55, 0.3, 1.8, 0.1, snap=0.94, give=0.01), 'flat-leg-raise', reviewed=True), alternate=True, glutes=0.2, grip=-0.18, own_pace=True),
	'lying-scissor-kick': replace(_derived(scissor_kick, lowering(1.15, 0.08, 0.85, 0.08, stick=0.0), 'flat-leg-raise', reviewed=True), alternate=True, glutes=0.2, grip=-0.18, own_pace=True),
	'front-plank-with-leg-lift': replace(_derived(plank_leg_lift, effort(1.0, 0.6, 1.2, 0.3, snap=0.9, give=0.03), 'plank', reviewed=True), alternate=True, own_pace=True),
	'front-plank-toe-tap': replace(_derived(plank_toe_tap, clock(TOE_TAP), 'push-up', reviewed=True), alternate=True, own_pace=True),
	'shoulder-tap-push-up': Exercise(shoulder_tap, clock(drills.stored('shoulder-tap-push-up')['seconds']), ('yt-shoulder-tap-1',), alternate='halves', grip=-0.25),
	'triceps-press': replace(_derived(triceps_press, PLAIN, 'push-up', reviewed=True), grip=1.0),
	'donkey-calf-raise': replace(_derived(donkey_calf_raise, PLAIN, 'calf-raise-standing', reviewed=True), grip=-0.18, glutes=0.1),
	'push-up-on-forearms': replace(_derived(forearm_push_up, lowering(1.55, 0.12, 1.15, 0.45, stick=0.0, brake=0.60), 'push-up', reviewed=True), grip=-0.2, own_pace=True),
	'cobra-push-up': replace(_derived(cobra_push_up, effort(1.35, 0.6, 1.75, 0.3, snap=0.85, give=0.03), 'push-up', reviewed=True), grip=-0.22, glutes=0.2, own_pace=True),
	'pike-to-cobra-push-up': Exercise(pike_to_cobra, clock(PIKE_COBRA), ('yt-cobra-push-up-1',), grip=-0.22, glutes=-0.2),
	'kneeling-push-up-to-child-pose': replace(_derived(kneeling_child, clock(CHILD), 'push-up', reviewed=True), grip=-0.22, glutes=-0.4, own_pace=True),
	'kneeling-rotational-push-up': Exercise(kneeling_rotation, clock(KNEE_TURN), ('yt-kneeling-rotation-1',), alternate='halves', grip=-0.25),
	'sliding-floor-bridge-curl-towel': replace(_derived(bridge_curl, clock(SLIDE), 'glute-bridge', reviewed=True), glutes=0.2, own_pace=True),
	'walking-high-knees-lunge': Exercise(high_knee_lunge, moved_clock('walking-high-knees-lunge'), ('yt-knee-lunge-1',), grip=0.55, fps=60),
	'squat-thrust': Exercise(squat_thrust, clock(THRUST, THRUST_FPS), ('yt-burpee-1', 'yt-burpee-2', 'yt-squat-thrust-1'), grip=-0.25, glutes=-0.5, fps=THRUST_FPS),
	'dumbbell-burpee': replace(_derived(dumbbell_burpee, clock(DUMBBELL_BURPEE, 60), 'burpee', reviewed=True), grip=1.0, glutes=-0.9, soft_hips=1.0, own_pace=True, fps=60),
	'dumbbell-jumping-squat': replace(_derived(jump_squat_dumbbells, clock(JUMP_SQUAT, JUMP_SQUAT_FPS), 'jump-squat', reviewed=True), grip=1.0, glutes=0.45, own_pace=True, fps=JUMP_SQUAT_FPS),
	'dumbbell-clean-and-press': replace(_derived(clean_and_press_dumbbells, clock(CLEAN_DUMBBELLS), 'clean-and-press-barbell', reviewed=True), own_pace=True),
	# No footage: the machines set the motion (lib/cardio.py), real cadences the pace.
	'cycling-indoor': Exercise(spinning, clock(SPIN, 60), (), grip=0.9, glutes=0.6, fps=60),
	'cycling-outdoor': Exercise(road_cycling, clock(ROAD, 60), (), grip=0.75, glutes=0.6, fps=60),
	'assault-bike-run': Exercise(air_cycling, clock(AIR), ('yt-assault-bike-1',), glutes=0.6),
	# No footage either: the walk of the farmer's walk, with what is known about walking uphill.
	'walking': Exercise(partial(_recorded, slug='walking', g=WALK), recorded_clock('walking'), (), grip=0.25, fps=60),
	'walking-on-treadmill': Exercise(partial(_recorded, slug='walking-on-treadmill', g=BELT_WALK), recorded_clock('walking-on-treadmill'), (), grip=0.25, fps=60),
	'walking-on-incline-treadmill': Exercise(partial(_recorded, slug='walking-on-incline-treadmill', g=RAMP), recorded_clock('walking-on-incline-treadmill'), (), grip=0.25, fps=60),
	'running': Exercise(partial(_recorded, slug='running', g=RUN), recorded_clock('running'), (), grip=0.6, fps=60),
	'run-on-treadmill': Exercise(partial(_recorded, slug='run-on-treadmill', g=BELT_RUN), recorded_clock('run-on-treadmill'), (), grip=0.6, fps=60),
	'stair-up': Exercise(stairs_up, clock(STAIRS.seconds, 60), (), grip=0.25, fps=60),
	'stair-climber': Exercise(stair_climber, clock(CLIMBER.seconds, 60), (), grip=0.75, glutes=0.0, fps=60),
	'lever-stepper': Exercise(stepper, clock(4 * PEDAL, 60), (), grip=0.75, fps=60),
	'hiking': Exercise(partial(_recorded, slug='hiking', g=TRAIL), recorded_clock('hiking'), (), grip=0.25, fps=60),
	'elliptical': Exercise(elliptical, clock(STRIDE), ()),
}


# Holds and stretches after the site's text, with no footage. The strength holds tremble a little (tremble()).
EXERCISES |= {
	'wall-sit': Exercise(wall_sit, tempo(*BREATH), (), grip=0.12, glutes=0.35),
	'downward-facing-dog': Exercise(down_dog, tempo(*BREATH), (), grip=-0.25, glutes=0.4),
	'bridge-pose-setu-bandhasana': Exercise(bridge_pose, tempo(*BREATH), (), grip=-0.25),
	'l-sit-on-floor': Exercise(l_sit, tempo(*BREATH), (), grip=-0.22, glutes=0.5, thumb=-0.35, fingers={'middle': -0.05, 'ring': -0.11, 'little': -0.20}),
	'lying-leg-raise-and-hold': Exercise(leg_raise_hold, tempo(*BREATH), (), grip=-0.25, glutes=0.2),
	'calf-stretch-rope': Exercise(calf_strap, tempo(*BREATH), (), grip=0.95, side='left', glutes=0.1),
	'seated-straight-leg-calf-stretch': Exercise(toes_to_shins, tempo(*BREATH), (), grip=0.22, glutes=0.0, thumb=-0.2),
	'neck-side-stretch': Exercise(neck_side, tempo(*BREATH), (), grip=0.4, side='left'),
	'forward-flexion-neck-stretch': Exercise(chin_to_chest, tempo(*BREATH), (), grip=0.35),
	'front-and-back-neck-stretch': Exercise(front_and_back_neck, tempo((1.7, 0.95), (1.0, 1), (1.8, 0.05), (1.0, 0)), (), grip=0.35),
	'rotating-neck-stretch': Exercise(rotating_neck, clock(NECK_TURNS), (), grip=0.4),
	'side-wrist-pull-stretch': Exercise(wrist_pull, tempo(*BREATH), (), grip=(0.5, 0.0), side='right'),
	'seated-shoulder-flexor-stretch': Exercise(across_the_chest, tempo(*BREATH), (), grip=(0.35, 0.1), side='right', glutes=0.1),
	'calves-stretch': Exercise(calf_staggered, tempo(*BREATH), (), grip=0.12, side='right'),
	'peroneals-stretch': Exercise(peroneals, tempo(*BREATH), (), grip=(0.05, 0.60), fingers={'right_thumb': -0.75}, side='left', glutes=-0.6),
	'supination-bar-suspension-stretch': Exercise(lean_back, tempo(*BREATH), ()),
}


# Small joint movements after the site's text, with no footage: warm-ups, wrists, ankles.
EXERCISES |= {
	'circles-arm': Exercise(arm_circles, clock(ARM_CIRCLES), (), grip=-0.22),
	'circles-knee-stretch': Exercise(knee_circles, clock(KNEE_CIRCLES), (), grip=0.12, side='right'),
	'front-toe-touching': Exercise(toe_touch, clock(TOE_TOUCH), (), grip=0.0),
	'side-toe-touching': Exercise(side_toe_touch, clock(SIDE_TOUCH), (), alternate=True, grip=0.0),
	'standing-arms-flinging': Exercise(arm_swing, clock(FLING), (), grip=0.12),
	'seated-flexion-extension-neck': Exercise(seated_neck, clock(NECK_NOD), (), grip=0.12, glutes=0.2),
	'wrist-circles': Exercise(wrist_circles, clock(WRIST_CIRCLES), (), grip=1.45),
	'wrist-flexion-articulations': Exercise(wrist_flexion, effort(1.05, 0.8, 1.45, 0.3, snap=0.82, give=0.05), (), grip=(1.0, 0.3), side='left'),
	'wrist-extension-articulations': Exercise(wrist_extension, effort(1.05, 0.8, 1.45, 0.3, snap=0.82, give=0.05), (), grip=(1.0, 0.3), side='left'),
	'forearm-supination-articulations': Exercise(forearm_turn, effort(1.15, 0.8, 1.5, 0.3, snap=0.88, give=0.04), (), grip=(1.0, 0.3), side='left'),
	'one-arm-wrist-curl': Exercise(wrist_curl, effort(0.95, 0.35, 1.5, 0.15, snap=0.82, give=0.04), (), grip=(1.0, 0.15), side='left', glutes=0.2),
	'one-arm-reverse-wrist-curl': Exercise(partial(wrist_curl, up=False), effort(0.95, 0.45, 1.5, 0.15, snap=0.82, give=0.05), (), grip=(1.0, 0.15), side='left', glutes=0.2),
	'feet-ankles-stretch': Exercise(ankle_stretch, tempo((1.15, 0.94), (1.0, 1), (1.25, 0.05), (1.0, 0)), (), grip=-0.25, glutes=0.2),
	'feet-ankles-rotation-stretch': Exercise(foot_circles, clock(FOOT_CIRCLES), (), grip=-0.25, side='left', glutes=0.2),
	'ankle-plantar-flexion-articulations': Exercise(heel_raise, effort(0.95, 0.75, 1.45, 0.3, snap=0.82, give=0.04), (), grip=0.3),
	'ankle-dorsal-flexion-articulations': Exercise(toe_raise, effort(0.85, 0.9, 1.15, 0.35, snap=0.85, give=0.06), (), grip=0.3, side='left'),
	'triceps-dips-floor': replace(_derived(floor_dip, clock(BENCH_DIP), 'bench-dip-on-floor', reviewed=True), grip=-0.22, glutes=0.2, own_pace=True),
	'single-leg-deadlift-arm-extended': replace(_derived(reaching_deadlift, clock(SINGLE_DEADLIFT), 'bodyweight-single-leg-deadlift', reviewed=True), side='right', grip=0.1, own_pace=True, glutes=-0.4),
}

# Boxing, jumps and the like: after recordings and clips of people (lib/moves.py), at their own pace.
EXERCISES |= {
	'alternate-punching': Exercise(partial(_moved, slug='alternate-punching', g=Stage(guard=0.85, straight=0.55)), moved_clock('alternate-punching'), (), grip=1.35, fps=60),
	'left-hook-boxing': Exercise(partial(_moved, slug='left-hook-boxing', g=Stage(guard=0.92, level=0.75, least=74, tight=True)), moved_clock('left-hook-boxing'), (), grip=1.35, fps=60),
	'right-hook-boxing': Exercise(partial(_moved, slug='right-hook-boxing', g=Stage(guard=0.92, level=0.75, least=74, tight=True)), moved_clock('right-hook-boxing'), (), grip=1.35, fps=60),
	'right-cross-boxing': Exercise(partial(_moved, slug='right-cross-boxing', g=Stage(guard=0.7, straight=0.5)), moved_clock('right-cross-boxing'), (), grip=1.35, fps=60),
	'clap-push-up': Exercise(clap_push_up, clock(CLAP_PUSH_UP, 60), ('yt-clap-push-up-1',), grip=-0.25, fps=60),
	'handstand-push-up': Exercise(handstand_push_up, clock(HANDSTAND), (), grip=-0.25),
	'butt-kicks': Exercise(partial(_moved, slug='butt-kicks', g=Stage(one=True, ahead=0.9, curl=34.0, swing=9.0, open=9.0, nearer=-16.0)), moved_clock('butt-kicks'), ('yt-butt-kicks-1',), grip=0.7, fps=60),
	'superman-row-towel': Exercise(superman_row, effort(0.95, 0.75, 1.15, 0.75, snap=0.85, give=0.03), ('yt-superman-row-1',), glutes=0.2),
	'jump-split': Exercise(partial(_moved, slug='jump-split', g=Stage(waist=True, upright=True, chest=-5.0)), moved_clock('jump-split'), ('yt-jumping-lunge-2',), grip=0.04, fps=60),
	'jump-split-dumbbell': Exercise(split_jump_dumbbells, moved_clock('jump-split-dumbbell'), ('yt-jumping-lunge-1',), fps=60),
	'quick-feet': Exercise(partial(_moved, slug='quick-feet', g=Stage(one=True, lift=0.06, square=True, swing=13.0, open=4.0)), moved_clock('quick-feet'), ('yt-quick-feet-1',), grip=0.7, fps=60),
	'jumping-pistol-squat': Exercise(partial(_moved, slug='jumping-pistol-squat', g=Stage(one=True, straighter=26.0, nearer=-7.0, ahead=0.75, aside=0.045)), moved_clock('jumping-pistol-squat'), ('yt-jumping-pistol-squat-1',), side='right', grip=0.0, glutes=0.15, fps=60),
}


def _pace() -> None:
	"""The speed of each rep comes from footage where there is some (lib/timing.py), and a derived exercise
	moves like the one it comes from. The tempo() in the tables above is only used without that."""
	measured = {k: np.array(x['s']) for k, x in json.loads(Path(__file__).with_name('timing.json').read_text()).items()}
	for slug, ex in EXERCISES.items():
		s = measured.get(slug, measured.get(ex.source) if ex.tempo is not SHRUG and not ex.own_pace else None)
		if s is not None:
			EXERCISES[slug] = replace(ex, tempo=s)


_pace()


# Where a hand closes round a bar or a handle: the thumb goes round it too.
HOLDING = '''
	ab-wheel-rollout arnold-press assault-bike-run barbell-standing-calf-raise bench-press-barbell bench-press-close-grip-barbell bench-press-dumbbell
	bent-over-row-barbell bicep-curl-barbell bicep-curl-dumbbell bulgarian-split-squat-dumbbell cable-crossover cable-crunch cable-curl
	calf-raise-machine calf-raise-standing calf-stretch-rope chest-dip chest-fly-dumbbell chest-fly-machine chest-press-machine chin-up chin-ups-neutral
	clean-and-press-barbell commando-pull-up concentration-curl-dumbbell cross-body-hammer-curl cycling-indoor cycling-outdoor deadlift-barbell
	decline-bench-press-barbell dumbbell-burpee dumbbell-clean-and-press dumbbell-decline-one-arm-hammer-press dumbbell-incline-one-arm-hammer-press
	dumbbell-jumping-squat dumbbell-row dumbbell-side-bend dumbbell-single-leg-calf-raise dumbbell-stiff-leg-deadlift elliptical face-pull-cable
	farmers-walk forearm-supination-articulations front-raise-dumbbell hack-squat-machine hammer-curl-cable hammer-curl-dumbbell hanging-leg-raise
	hip-abduction-machine hip-thrust-barbell incline-bench-press-barbell incline-bench-press-dumbbell incline-row-dumbbell jump-rope jump-split-dumbbell kettlebell-swing
	kickback-dumbbell l-pull-up lat-pulldown-cable lateral-raise-cable lateral-raise-dumbbell leg-curl-machine leg-extension-machine leg-press-machine
	lever-seated-calf-raise lever-stepper lunge-dumbbell one-arm-reverse-wrist-curl one-arm-wrist-curl overhead-press-barbell overhead-press-dumbbell
	palms-in-incline-bench-press preacher-curl-barbell pull-up reverse-fly-dumbbell romanian-deadlift-barbell romanian-deadlift-dumbbell rowing-machine
	rowing-outdoor seated-calf-raise-barbell seated-row-cable shrug-barbell shrug-dumbbell single-leg-squat-with-support sissy-squat skullcrusher-barbell
	skullcrusher-dumbbell squat-barbell stair-climber superman-row-towel supination-bar-suspension-stretch suspended-row t-bar-row tricep-dip
	tricep-pushdown-cable triceps-press upright-row-barbell wide-grip-pull-up wrist-extension-articulations wrist-flexion-articulations
'''.split()
EXERCISES |= {slug: replace(EXERCISES[slug], thumb='wrap') for slug in HOLDING}


# How bars and handles run where a forearm doesn't come square to them, and how much thicker than a barbell they are (metres): see rig.Body.bar.
_ACROSS, _AHEAD = (1.0, 0.0, 0.0), (0.0, 0.0, 1.0)
RAIL = (-0.87, 0.10, 0.48)  # of the stair climber and the stepper, at the hands
BARS = {slug: (_ACROSS, 0.0) for slug in '''
	squat-barbell overhead-press-barbell upright-row-barbell incline-bench-press-barbell decline-bench-press-barbell bench-press-barbell
	seated-calf-raise-barbell hip-thrust-barbell barbell-standing-calf-raise clean-and-press-barbell pull-up l-pull-up
	wide-grip-pull-up chin-up rowing-machine chest-press-machine lever-seated-calf-raise calf-raise-machine hack-squat-machine jump-rope
	lat-pulldown-cable kettlebell-swing superman-row-towel'''.split()} | {
	'commando-pull-up': (_AHEAD, 0.0), 'chest-dip': (_AHEAD, 0.0), 'tricep-dip': (_AHEAD, 0.0), 'assault-bike-run': (_ACROSS, 0.005),
	'stair-climber': (RAIL, 0.004), 'lever-stepper': (RAIL, 0.004), 'cycling-indoor': ((0.0, 0.46, 0.89), 0.003),
	'single-leg-squat-with-support': ((0.0, 1.0, 0.0), 0.005, 1), 'sissy-squat': ((0.0, 1.0, 0.0), 0.005, 1)}


def build(slug: str) -> dict:
	"""The loop for one exercise, in metres: rotations, root, palms (2, T, 3) and the worst contact miss."""
	ex = EXERCISES[slug]
	Body.bar = BARS.get(slug)
	try:
		b = ex.pose(ex.tempo)
	finally:
		Body.bar = None
	q, pos = b.solve()
	palms, thumbs = (np.stack([d[0], d[1]]) for d in (b.palm, b.thumb))
	reps, seams = 1, [0]
	if ex.alternate == 'halves':
		n, reps, seams = b.half, 2, [0, b.half]
		mq, mp = rig.mirror(q[n:], pos[n:])
		q, pos = quat.make_continuous(np.concatenate([q[:n], mq])), np.concatenate([pos[:n], mp])
		palms, thumbs = (np.concatenate([d[:, :n], d[::-1, n:] * np.array([-1.0, 1.0, 1.0])], axis=1) for d in (palms, thumbs))
	elif ex.alternate:
		seams = [0, len(q)]
		mq, mp = rig.mirror(q, pos)
		q, pos, reps = quat.make_continuous(np.concatenate([q, mq])), np.concatenate([pos, mp]), 2
		palms, thumbs = (np.concatenate([d, d[::-1] * np.array([-1.0, 1.0, 1.0])], axis=1) for d in (palms, thumbs))
	miss = {k: round(v * figure.UNIT * 100, 2) for k, v in b.miss.items()}
	return {'local_q': q, 'root_pos': pos * figure.UNIT, 'palms': palms * figure.UNIT, 'thumbs': thumbs, 'closed': np.stack([b.closed[0], b.closed[1]]) if b.closed else None, 'reps': reps, 'seams': seams, 'miss_cm': miss,
		'references': list(ex.references)}
