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
from scipy.interpolate import PchipInterpolator

from . import figure, props, quat, rig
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


def effort(out: float, hold: float, back: float, rest: float) -> np.ndarray:
	"""s for a rep against a weight: off quickly, slower and slower towards the end, a squeeze that gives a little,
	then a long even way back that is braked before the weights touch."""
	n_out, n_hold, n_back, n_rest = (int(round(x * FPS)) for x in (out, hold, back, rest))
	u = np.arange(n_out) / n_out
	go = ease(u ** 0.72)
	give = 1 - 0.035 * ease(np.arange(n_hold) / n_hold)
	v = np.arange(n_back) / n_back
	speed = np.clip(v / 0.22, 0, 1) * np.clip((1 - v) / 0.38, 0, 1) ** 0.8
	home = 0.965 * (1 - np.cumsum(speed) / speed.sum())
	s = np.concatenate([go, give, home, np.zeros(n_rest)])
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


def squat(s):
	b = Body(len(s))
	b.trunk(y=keys(s, stand_y(0.21, 0.10, 0.08, 5, 9, 8), 0.80, 0.505), z=keys(s, 0.08, -0.055, -0.13), lean=keys(s, 9, 26, 36.5),
		spine=keys(s, 0, 2, 4), head=keys(s, 2, 10, 14), shrug=4, protract=-12)
	stand(b, x=0.21, turn=8, knee_out=keys(s, 0, 4, 6))
	centre, _ = props.anchor_point(b.pos, 'upper_back', rig.BACK_OFFSET / figure.UNIT, lift=rig.BACK_LIFT / figure.UNIT)
	# Elbows behind the bar, turning with the trunk. Straight under it, the shoulder would have to twist
	# past what a real one can (about 90 degrees).
	grip(b, 0.42, centre[:, 1], centre[:, 2], pole=(0.15, keys(s, -0.95, -0.75, -0.58), keys(s, -0.6, -0.9, -1.0)), thumb=OVERHAND)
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


def split_squat(s):
	"""Left foot in front, the right instep on a bench behind."""
	b = Body(len(s))
	b.trunk(y=keys(s, 0.935, 0.75, 0.535), z=keys(s, -0.02, -0.07, -0.13), x=0.035, lean=keys(s, 3, 13, 20), spine=keys(s, 1, 5), head=keys(s, 3, 12), shrug=-3)
	b.plant(0, 0.09, 0.14, knee_out=-6)
	sole_up = b._rot('x', 152)
	b.leg(1, vec(-0.10, 0.485, -0.55, b.T), vec(-0.10, -1.0, 0.7, b.T), sole_up)
	hang(b)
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


def fold_arms(b: Body, upper, fore, x_elbow, x_palm, thumb) -> None:
	"""Both arms from angles in the side plane, as pitches from straight up towards +z (degrees)."""
	up, fo = np.radians(upper), np.radians(fore)
	for side, sx in enumerate(SIGN):
		sh = b.joint(f'{rig.SIDES[side]}_shoulder')
		out = np.clip((x_elbow - np.abs(sh[:, 0])) / UPPER_ARM, -0.9, 0.9)
		elbow = sh + UPPER_ARM * vec(sx * out, np.sqrt(1 - out**2) * np.cos(up), np.sqrt(1 - out**2) * np.sin(up), b.T)
		inn = (x_palm - x_elbow) / FOREARM
		palm = elbow + 0.998 * FOREARM * vec(sx * inn, np.sqrt(1 - inn**2) * np.cos(fo), np.sqrt(1 - inn**2) * np.sin(fo), b.T)
		b.arm(side, palm, elbow - sh - 0.5 * (palm - sh), thumb(sx, fo))


def skullcrusher(s):
	"""Upper arms stay upright; the dumbbells come down beside the forehead, not behind the head."""
	b = Body(len(s))
	b.trunk(y=0.56, z=-0.36, lean=-86, spine=-10, head=-92, shrug=-4, protract=-10)
	stand(b, x=0.25, z=0.08, turn=8)
	fold_arms(b, keys(s, 10, 6), keys(s, 2, -108), 0.205, 0.185, lambda sx, a: vec(0.0, np.sin(a), -np.cos(a), b.T))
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


def upright_row(s):
	"""The bar close to the body up to the upper chest, elbows leading."""
	b = Body(len(s))
	b.trunk(y=stand_y(0.15, 0.10, 0.045, 7), z=0.045, lean=keys(s, 2, -2), spine=0, head=keys(s, 2, 0), shrug=keys(s, -4, 7))
	stand(b, x=0.15)
	x = 0.235
	z = b.joint('left_shoulder')[:, 2] + keys(s, 0.155, 0.19, 0.165)
	grip(b, x, keys(s, float(hang_y(b, x, z, 0.99)[0]), 1.385), z, pole=(1.0, keys(s, -0.1, 0.72), keys(s, -0.5, 0.0)), thumb=OVERHAND)
	return b


def goblet_squat(s):
	"""A dumbbell held upright against the chest keeps the trunk more upright than a bar does."""
	b = Body(len(s))
	b.trunk(y=keys(s, stand_y(0.20, 0.10, 0.04, 6, 3, 12), 0.78, 0.46), z=keys(s, 0.04, -0.06, -0.12), lean=keys(s, 2, 16, 24), spine=keys(s, 1, 4, 7), head=keys(s, 2, 6, 8), shrug=1, protract=12)
	stand(b, x=0.20, turn=12, knee_out=keys(s, 0, 5, 8))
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


def push_up(s, width=0.265, top=71.1, elbows=(0.8, 0.35, -0.9), turned=0.05, ahead=0.07):
	"""One straight line from head to heels, turning about the balls of the feet, over flat hands.

	top: the body's angle with straight arms: the wider the hands, the lower the shoulders. elbows: where they point.
	turned: fingers outward (or inward, if negative).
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
		b.arm(side, vec(sx * width, 0.020, over[2] + ahead, b.T), vec(sx * elbows[0], elbows[1], elbows[2], b.T), vec(-sx * 1.0, 0.0, 0.0, b.T), hand=vec(sx * turned, 0.0, 1.0, b.T))
	return b


def front_squat(s):
	"""The bar lies on the front of the shoulders, elbows high; the trunk stays more upright than under a back squat."""
	b = Body(len(s))
	b.trunk(y=keys(s, stand_y(0.19, 0.10, 0.05, 6, 3, 10), 0.78, 0.46), z=keys(s, 0.05, -0.05, -0.115), lean=keys(s, 3, 16, 22), spine=keys(s, 0, 2, 3),
		head=keys(s, -7, -4, -2), shrug=5, protract=8)
	stand(b, x=0.19, turn=10, knee_out=keys(s, 0, 5, 8))
	chest = b.world[:, rig.J['spine3']]
	ahead = lambda *v: quat.rotate(chest, np.broadcast_to(np.array(v, float), (b.T, 3)))
	shoulder = b.joint('left_shoulder')
	bar = shoulder * [0, 1, 1] + ahead(0.0, 0.097, 0.089)
	for side, sx in enumerate(SIGN):
		# Open hands under a bar that rests on the shoulders. Hands, bar and elbows depend on each other: a
		# little wider or lower, and the elbows end up crossed or at the ribs.
		b.arm(side, bar + [sx * 0.236, 0, 0], ahead(sx * 0.33, -0.30, 1.0), vec(-sx * 1.0, 0.0, 0.0, b.T), hand=ahead(sx * 0.2, 2.9, -1.0))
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


def russian_twist(s):
	"""Sitting, leaning back with the feet off the floor: s runs from the left side to the right and back."""
	b = Body(len(s))
	side_to_side = 1 - 2 * s
	b.trunk(y=0.154, z=0.0, lean=-46, spine=14, head=-14, shrug=-2, protract=12, twist=50 * side_to_side)
	for side, sx in enumerate(SIGN):
		b.dangle(side, thigh=127 + 2 * sx * side_to_side, knee=54, spread=1.5, point=12)
	chest = b.world[:, rig.J['spine3']]
	at = lambda *v: quat.rotate(chest, np.stack(np.broadcast_arrays(*v, np.zeros(b.T))[:3], axis=-1))
	# Clasped hands in front of the belly; they swing a little further than the chest.
	hold = b.joint('spine3') + at(0.07 * side_to_side, -0.12, 0.35)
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


def crunch(s):
	"""On the back, knees bent: only the shoulder blades leave the floor, the lower back stays down."""
	b = Body(len(s))
	b.trunk(y=0.105, z=0.0, lean=keys(s, -84.5, -90), spine=keys(s, -5, 45), head=keys(s, -93, -22), shrug=keys(s, 1, 4), protract=keys(s, 0, 8))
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
	fold_arms(b, keys(s, 8, 20), keys(s, 6, -118), keys(s, 0.137, 0.215), 0.045, lambda sx, a: vec(-sx * 1.0, 0.35 * np.sin(a), 0.0, b.T))
	return b


def kickback(s):
	"""Bent over, the upper arms stay level beside the trunk; only the forearms swing back."""
	b = Body(len(s))
	b.trunk(y=0.875, z=-0.14, lean=62, spine=3, head=46, shrug=-3, protract=-10)
	stand(b, x=0.15)
	fold_arms(b, keys(s, -97, -93), keys(s, -190, -98), 0.25, 0.285, lambda sx, a: vec(0.0, -np.sin(a), np.cos(a), b.T) * -1)
	return b


def air_squat(s):
	"""A bodyweight squat: the arms come up in front as a counterweight."""
	b = Body(len(s))
	b.trunk(y=keys(s, stand_y(0.19, 0.10, 0.045, 6, 2, 10), 0.79, 0.485), z=keys(s, 0.045, -0.06, -0.125), lean=keys(s, 1, 22, 33), spine=keys(s, 0, 2, 4), head=keys(s, 1, 9, 13), shrug=-2, protract=keys(s, 0, 8))
	stand(b, x=0.19, turn=10, knee_out=keys(s, 0, 4, 7))
	a = np.radians(keys(s, 8, 82))
	for side, sx in enumerate(SIGN):
		sh = b.joint(f'{rig.SIDES[side]}_shoulder')
		palm = sh + (keys(s, 0.97, 0.98) * ARM_REACH)[:, None] * unit(vec(sx * keys(s, 0.13, 0.0), -np.cos(a), np.sin(a), b.T))
		b.arm(side, palm, vec(sx * 0.5, -0.5, -0.8, b.T), vec(-sx * keys(s, 0.2, 0.5), np.sin(a), np.cos(a), b.T))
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
	blades = b.joint('spine3') + [0.0, 0.035, -0.150]
	b.arm(1, blades + vec(-0.030, keys(s, 0.040, 0.028), 0.0, b.T), vec(-0.35, 1.0, 0.10, b.T), vec(-1.0, 0.0, 0.0, b.T), hand=vec(0.25, -1.0, 0.0, b.T))
	b.arm(0, blades + vec(0.020, keys(s, -0.075, -0.063), -0.005, b.T), vec(0.9, -0.8, 0.0, b.T), vec(1.0, 0.0, 0.0, b.T), hand=vec(-0.30, 1.0, 0.0, b.T))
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
	flat_palm(b, 0, palm, (0.5, 0.2, -1.0), out)
	sh = b.joint('right_shoulder')
	first = palm * [-1, 1, 1] - sh[np.argmin(s)]
	# Past the body with a bent elbow, clear of the mat, then up and over.
	at = (0, 0.10, 0.26, 0.48, 0.74, 1)
	way = unit(np.stack([keys(s, *c, at=at) for c in zip(first / np.linalg.norm(first), (-0.75, -0.50, -0.40), (-0.55, -0.15, 0.60), (-0.15, 0.55, 0.80), (0.10, 0.98, -0.10), (0.42, 0.42, -0.85))], 1))
	far = keys(s, np.linalg.norm(first), 0.70 * ARM_REACH, 0.74 * ARM_REACH, 0.90 * ARM_REACH, 0.96 * ARM_REACH, 0.97 * ARM_REACH, at=at)
	thumb = np.stack([keys(s, *c, at=at) for c in zip((-1.0, 0.0, 0.45), (-0.8, 0.3, 0.5), (-0.4, 0.8, 0.2), (0.2, 0.5, -0.8), (0.4, 0.0, -0.9), (0.5, -0.8, 0.0))], 1)
	flat = keys(s, 1, 0, 0, at=(0, 0.30, 1))[:, None]
	b.arm(1, sh + way * far[:, None], vec(-0.7, 0.3, -0.7, b.T), thumb, hand=unit(out * [-1, 1, 1] * flat + way * (1 - flat)))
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
		b.trunk(y=0.535, z=0.0, lean=lean, spine=30, head=lean + 34, shrug=-2, protract=6, twist=-8)
		for side in (0, 1):
			b.plant(side, 0.30, 0.46, turn=16, knee_out=2)
		# A hand's width before the knee, at the inside of the thigh.
		hip, knee = b.joint('left_hip'), b.joint('left_knee')
		elbow = hip + 0.80 * (knee - hip) + [-0.095, 0.005, 0.0]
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
	for side, sx in enumerate(SIGN):
		b.arm(side, b.joint('head') + at(sx * 0.145, 0.045, 0.095), at(sx * 0.35, -1.0, 0.45), at(0.0, 1.0, 0.1))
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
	b.trunk(y=0.53, z=0.0, lean=-5, spine=keys(s, -2, 2), head=0, shrug=-4, protract=keys(s, -14, 10))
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
	b.trunk(y=0.53, z=0.0, lean=-6, spine=0, head=0, shrug=-4, protract=keys(s, -14, 2))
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
	b.trunk(y=0.60, z=0.0, lean=2, spine=3, head=6, shrug=-3)
	for side in (0, 1):
		b.plant(side, 0.12, 0.47, y=0.16, heel=keys(s, -14, 30))
	# The grips are part of a rigid lever that turns about an axle in front; its pad rides on the knees.
	knee = (b.joint('left_knee') + b.joint('right_knee'))[:, 1] / 2
	up, ahead, reach, pad, high = (x / figure.UNIT for x in CALF_LEVER)
	a = np.arcsin((knee + pad - 0.60 - up) / reach)
	for side, sx in enumerate(SIGN):
		b.arm(side, vec(sx * 0.10, 0.60 + up + reach * np.sin(a) + high * np.cos(a), ahead - reach * np.cos(a) + high * np.sin(a), b.T),
			vec(sx * 1.0, -0.4, -0.5, b.T), vec(-sx * 1.0, 0.0, 0.0, b.T))
	return b


def hack_squat(s):
	"""Leaning back on a sled at 45 degrees, the shoulders under pads: down until the knees are past a right angle, and up."""
	b = Body(len(s))
	up = np.array([0.0, np.sin(np.pi / 4), -np.cos(np.pi / 4)])
	at = np.array([0.0, 0.735, -0.205]) - keys(s, 0.0, 0.40)[:, None] * up
	fixed_hips(b, at[:, 1], at[:, 2], lean=-43, spine=2, head=-26, shrug=0, protract=4)
	for side, sx in enumerate(SIGN):
		b.leg(side, vec(sx * 0.15, 0.315, 0.425, b.T), vec(sx * 0.30, 0.8, 0.6, b.T), quat.mul(b._rot('x', -33), b._rot('y', sx * 6)))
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


# ── catalogue ──────────────────────────────────────────────────────────────


@dataclass
class Exercise:
	pose: Callable[[np.ndarray], Body]
	tempo: np.ndarray
	references: tuple[str, ...]
	alternate: bool = False  # append the mirrored rep
	derived: bool = False  # varied from another exercise's motion by hand, with no footage of its own
	source: str | None = None  # the exercise a derived one was varied from
	grip: float | tuple[float, float] = 1.0  # how far the fingers close: 1 around a bar, 0 flat; or (left, right)
	side: str | None = None  # 'left' or 'right' when only that side works: the other isn't coloured
	# How flat the glutes get as the hips bend: 0.8 in a squat, where they are stretched; rounder on all fours;
	# SEATED, fuller than standing, for somebody who sits or lies on them.
	glutes: float = 0.8
	reviewed: bool = True  # a derived motion starts unreviewed, and its videos say so


PLAIN = tempo((1.3, 1), (0.2, 1), (1.3, 0), (0.2, 0))
EXERCISES: dict[str, Exercise] = {
	'squat-barbell': Exercise(squat, tempo((1.9, 1), (0.1, 1), (1.4, 0), (0.4, 0)), ('yt-squat-1', 'yt-squat-2')),
	'bench-press-barbell': Exercise(bench, tempo((1.4, 1), (0.15, 1), (1.1, 0), (0.35, 0)), ('yt-bench-1', 'yt-bench-2')),
	'deadlift-barbell': Exercise(deadlift, tempo((1.5, 1), (0.4, 1), (1.6, 0), (0.4, 0)), ('yt-deadlift-1', 'yt-deadlift-2')),
	'romanian-deadlift-barbell': Exercise(rdl, tempo((2.1, 1), (0.15, 1), (1.5, 0), (0.35, 0)), ('yt-rdl-1', 'yt-rdl-2')),
	'bent-over-row-barbell': Exercise(row, tempo((0.9, 1), (0.2, 1), (1.2, 0), (0.25, 0)), ('yt-row-1', 'yt-row-2')),
	'overhead-press-barbell': Exercise(overhead_press, tempo((1.2, 1), (0.25, 1), (1.4, 0), (0.25, 0)), ('yt-ohp-1',)),
	'decline-crunch': Exercise(decline_crunch, PLAIN, ('yt-decline-crunch-1',), grip=0.22),
	'bulgarian-split-squat-dumbbell': Exercise(split_squat, PLAIN, ('yt-split-squat-1',)),
	'incline-row-dumbbell': Exercise(incline_row, PLAIN, ('yt-incline-row-1',)),
	'incline-bench-press-barbell': Exercise(incline_bench, PLAIN, ('yt-incline-bench-1',)),
	'skullcrusher-dumbbell': Exercise(skullcrusher, PLAIN, ('yt-skullcrusher-1',)),
	'calf-raise-standing': Exercise(calf_raise, PLAIN, ('yt-calf-raise-1',)),
	'flat-leg-raise': Exercise(leg_raise, PLAIN, ('yt-leg-raise-1',), grip=-0.25),
	'lateral-raise-dumbbell': Exercise(raise_arms, PLAIN, ('yt-lateral-raise-1',)),
	'front-raise-dumbbell': Exercise(partial(raise_arms, front=True), PLAIN, ('yt-front-raise-1',)),
	'upright-row-barbell': Exercise(upright_row, PLAIN, ('yt-upright-row-1',)),
	'goblet-squat-dumbbell': Exercise(goblet_squat, PLAIN, ('yt-goblet-squat-1',), grip=0.5),
	'hip-thrust-barbell': Exercise(hip_thrust, PLAIN, ('yt-hip-thrust-1',)),
	'bicep-curl-barbell': Exercise(curl, tempo((1.2, 1), (0.2, 1), (1.9, 0), (0.25, 0)), ('yt-curl-1', 'yt-curl-2')),
	'lunge-dumbbell': Exercise(lunge, np.arange(round(LUNGE * FPS)) / FPS, ('yt-lunge-1', 'yt-lunge-2'), alternate=True),
	'chest-dip': Exercise(dip, tempo((1.8, 1), (0.1, 1), (1.2, 0), (0.3, 0)), ('yt-dip-1', 'yt-dip-2')),
	'pull-up': Exercise(pull_up, tempo((1.3, 1), (0.2, 1), (1.8, 0), (0.4, 0)), ('yt-pullup-1', 'yt-pullup-2')),
	'lat-pulldown-cable': Exercise(pulldown, tempo((1.3, 1), (0.25, 1), (1.8, 0), (0.25, 0)), ('yt-pulldown-1',)),
	'cable-crossover': Exercise(crossover, tempo((1.3, 1), (0.3, 1), (1.7, 0), (0.2, 0)), ('yt-crossover-1', 'yt-crossover-2')),
	'side-push-neck-stretch': Exercise(side_push_neck, tempo(*BREATH), (), grip=(0.2, 0.1), side='left'),
	'neck-circle-stretch': Exercise(neck_circle, np.arange(180) / 180, (), grip=0.4),
	'side-lunge-stretch': Exercise(side_lunge_hold, tempo(*BREATH), (), grip=0.75),
	'shoulder-stretch-behind-back': Exercise(behind_back, tempo(*BREATH), (), grip=0.45),
	'back-pec-stretch': Exercise(clasped_behind, tempo(*BREATH), (), grip=0.85),
	'lying-lower-back-stretch': Exercise(knees_to_chest, tempo(*BREATH), ('yt-lower-back-1',), grip=0.45, glutes=SEATED),
	'kneeling-toe-up-hamstring-stretch': Exercise(kneeling_hamstring, tempo(*BREATH), (), grip=-0.12, side='left'),
	'elbows-back-stretch': Exercise(elbows_back, tempo(*BREATH), (), grip=0.12),
	'calf-stretch-wall': Exercise(calf_wall, tempo(*BREATH), (), grip=-0.2, side='left'),
	'elbow-flexor-stretch': Exercise(elbow_flexor, tempo(*BREATH), (), grip=(0.0, 0.55), side='left'),
	'cow-stretch': Exercise(cat_cow, tempo((2.1, 1), (0.5, 1), (2.1, 0), (0.5, 0)), ('yt-cat-cow-1',), grip=-0.25, glutes=0.35),
	'butterfly-yoga-pose': Exercise(butterfly, tempo(*BREATH), (), grip=0.55, glutes=SEATED),
	'seated-single-leg-hamstring-stretch': Exercise(seated_hamstring, tempo(*BREATH), (), grip=-0.08, side='left', glutes=SEATED),
	'concentration-curl-dumbbell': Exercise(concentration_curl, tempo((1.2, 1), (0.2, 1), (1.5, 0), (0.2, 0)), ('yt-concentration-curl-1',), grip=(1.0, 0.15), side='left', glutes=0.2),
	'preacher-curl-barbell': Exercise(preacher_curl, PLAIN, ('yt-preacher-curl-1',), glutes=0.2),
	'cable-crunch': Exercise(cable_crunch, PLAIN, ('yt-cable-crunch-1',), glutes=0.35),
	't-bar-row': Exercise(t_bar_row, PLAIN, ('yt-t-bar-row-1',)),
	'hyperextension': Exercise(hyperextension, tempo((1.6, 1), (0.1, 1), (1.4, 0), (0.4, 0)), ('yt-hyperextension-1',), grip=0.1),
	'kettlebell-swing': Exercise(kettlebell_swing, np.arange(round(SWING * FPS)) / FPS, ('yt-kettlebell-swing-1',)),
	'chest-fly-machine': Exercise(pec_deck, PLAIN, ('yt-pec-deck-1',), glutes=0.2),
	'chest-press-machine': Exercise(chest_press, PLAIN, ('yt-chest-press-1',), glutes=0.2),
	'hip-abduction-machine': Exercise(hip_abduction, effort(0.9, 0.5, 2.0, 0.25), ('yt-hip-abduction-1',), glutes=0.2),
	'lever-seated-calf-raise': Exercise(seated_calf_raise, tempo((1.0, 1), (0.35, 1), (1.4, 0), (0.15, 0)), ('yt-seated-calf-raise-1',), grip=0.8, glutes=0.2),
	'hack-squat-machine': Exercise(hack_squat, tempo((1.8, 1), (0.1, 1), (1.3, 0), (0.25, 0)), ('yt-hack-squat-1',), glutes=0.4),
	'rowing-machine': Exercise(rowing, tempo((1.2, 1), (0.1, 1), (1.7, 0)), ('yt-rowing-1',), glutes=0.2),
	'thoracic-bridge': Exercise(thoracic_bridge, tempo((2.1, 1), (0.5, 1), (2.1, 0), (0.25, 0)), (), alternate=True, grip=-0.1, glutes=0.2),
	'seated-shoulder-flexor-stretch-bent-knee': Exercise(seated_shoulder, tempo(*BREATH), (), grip=-0.25, glutes=0.2),
	'crunch': Exercise(crunch, PLAIN, ('yt-crunch-1',), grip=0.22),
	'glute-bridge': Exercise(glute_bridge, PLAIN, ('yt-glute-bridge-1',), grip=-0.25),
	'chest-fly-dumbbell': Exercise(chest_fly, PLAIN, ('yt-chest-fly-1',)),
	'overhead-tricep-extension-dumbbell': Exercise(overhead_extension, PLAIN, ('yt-overhead-extension-1',), grip=0.45),
	'kickback-dumbbell': Exercise(kickback, PLAIN, ('yt-kickback-1',)),
	'squat': Exercise(air_squat, PLAIN, ('yt-air-squat-1',), grip=0.12),
	'leg-extension-machine': Exercise(leg_extension, PLAIN, ('yt-leg-extension-1',)),
	# Its clip sets no speed (lib/timing.py): the tracked legs stop halfway down, the filmed ones don't.
	'leg-curl-machine': Exercise(leg_curl, tempo((1.3, 1), (0.15, 1), (1.9, 0), (0.1, 0)), ('yt-leg-curl-1',)),
	'leg-press-machine': Exercise(leg_press, PLAIN, ('yt-leg-press-1',)),
	'tricep-pushdown-cable': Exercise(pushdown, PLAIN, ('yt-pushdown-1',)),
	'face-pull-cable': Exercise(face_pull, PLAIN, ('yt-face-pull-1',)),
	'seated-row-cable': Exercise(seated_row, PLAIN, ('yt-seated-row-1',), glutes=0.2),
	'front-squat-barbell': Exercise(front_squat, PLAIN, ('yt-front-squat-1',), grip=0.45),
	'dumbbell-row': Exercise(dumbbell_row, PLAIN, ('yt-dumbbell-row-1',), grip=(1.0, -0.25), side='left'),
	'reverse-fly-dumbbell': Exercise(reverse_fly, PLAIN, ('yt-reverse-fly-1',)),
	'hanging-leg-raise': Exercise(hanging_leg_raise, PLAIN, ('yt-hanging-leg-raise-1',)),
	'russian-twist': Exercise(russian_twist, tempo((1.15, 1), (0.1, 1), (1.15, 0), (0.1, 0)), ('yt-russian-twist-1',), grip=0.7, glutes=0.2),
	'push-up': Exercise(push_up, PLAIN, ('yt-push-up-1',), grip=-0.25),
	'plank': Exercise(plank, tempo((1.8, 1), (2.2, 0)), ('yt-plank-1',)),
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
	'diamond-push-up': _derived(partial(push_up, width=0.068, top=71.1, elbows=(0.7, 0.35, -1.0), turned=-0.50, ahead=0.05), PLAIN, 'push-up', reviewed=True),
	'reverse-lunge': replace(EXERCISES['lunge-dumbbell'], pose=partial(lunge, dumbbells=False), grip=0.04, derived=True, source='lunge-dumbbell'),
	'shrug-barbell': _derived(shrug, SHRUG, 'deadlift-barbell', reviewed=True),
	'shrug-dumbbell': _derived(partial(shrug, dumbbells=True), SHRUG, 'deadlift-barbell', reviewed=True),
}


def _pace() -> None:
	"""The speed of each rep comes from footage where there is some (lib/timing.py), and a derived exercise
	moves like the one it comes from. The tempo() in the tables above is only used without that."""
	measured = {k: np.array(x['s']) for k, x in json.loads(Path(__file__).with_name('timing.json').read_text()).items()}
	for slug, ex in EXERCISES.items():
		s = measured.get(slug, measured.get(ex.source) if ex.tempo is not SHRUG else None)
		if s is not None:
			EXERCISES[slug] = replace(ex, tempo=s)


_pace()


def build(slug: str) -> dict:
	"""The loop for one exercise, in metres: rotations, root, palms (2, T, 3) and the worst contact miss."""
	ex = EXERCISES[slug]
	b = ex.pose(ex.tempo)
	q, pos = b.solve()
	palms, thumbs = (np.stack([d[0], d[1]]) for d in (b.palm, b.thumb))
	reps = 1
	if ex.alternate:
		mq, mp = rig.mirror(q, pos)
		q, pos, reps = quat.make_continuous(np.concatenate([q, mq])), np.concatenate([pos, mp]), 2
		palms, thumbs = (np.concatenate([d, d[::-1] * np.array([-1.0, 1.0, 1.0])], axis=1) for d in (palms, thumbs))
	miss = {k: round(v * figure.UNIT * 100, 2) for k, v in b.miss.items()}
	return {'local_q': q, 'root_pos': pos * figure.UNIT, 'palms': palms * figure.UNIT, 'thumbs': thumbs, 'reps': reps, 'miss_cm': miss,
		'references': list(ex.references)}
