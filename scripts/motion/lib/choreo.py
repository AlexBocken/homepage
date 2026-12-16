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


LAG = 2  # frames that hanging dumbbells trail the shoulders
LUNGE = 2.8  # seconds per side


def lunge(t):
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


def decline_crunch(s):
	"""On a 22 degree decline, ankles under the roller. Only the upper back leaves the pad."""
	b = Body(len(s))
	b.trunk(y=0.66, z=0.0, lean=keys(s, -110, -107), spine=keys(s, -11, 44), head=keys(s, -106, -30), shrug=keys(s, 2, 4), protract=keys(s, 0, 8))
	for side in (0, 1):
		b.dangle(side, thigh=118, knee=62, spread=4, point=8)
	# Fingertips behind the ears, elbows wide: the hands don't pull.
	head, turn = b.joint('head'), b.world[:, rig.J['head']]
	chest = b.world[:, rig.J['spine3']]
	for side, sx in enumerate(SIGN):
		at = lambda q, v: quat.rotate(q, np.broadcast_to(np.array(v, float), (b.T, 3)))
		b.arm(side, head + at(turn, (sx * 0.085, 0.085, -0.045)), at(chest, (sx * 1.0, 0.25, 0.25)), at(turn, (sx * 0.25, -1.0, 0.0)))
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
	relaxed(b)
	return b


def relaxed(b: Body, out=0.075, forward=0.02) -> None:
	"""Empty hands beside the thighs, elbows soft."""
	for side, sx in enumerate(SIGN):
		sh = b.joint(f'{rig.SIDES[side]}_shoulder')
		b.arm(side, sh + vec(sx * out, -0.965 * ARM_REACH, forward, b.T), vec(sx * 0.3, 0.0, -1.0, b.T), vec(0.0, 0.0, 1.0, b.T))


def leg_raise(s):
	"""On the floor: straight legs from just above it to vertical, hands flat beside the hips."""
	b = Body(len(s))
	b.trunk(y=keys(s, 0.118, 0.145), z=0.0, lean=keys(s, -87, -91), spine=keys(s, -9, -8), head=-93, shrug=-3)
	for side in (0, 1):
		b.dangle(side, thigh=keys(s, 98, 176), knee=keys(s, 5, 10), spread=2, point=28)
	for side, sx in enumerate(SIGN):
		b.arm(side, vec(sx * 0.275, 0.085, b.joint('pelvis')[:, 2].mean() - 0.02, b.T), vec(sx * 1.0, 0.15, 0.0, b.T), vec(-sx * 1.0, 0.0, 0.25, b.T))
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


# ── catalogue ──────────────────────────────────────────────────────────────


@dataclass
class Exercise:
	pose: Callable[[np.ndarray], Body]
	tempo: np.ndarray
	references: tuple[str, ...]
	alternate: bool = False  # append the mirrored rep
	derived: bool = False  # varied from another exercise's motion by hand, with no footage of its own
	source: str | None = None  # the exercise a derived one was varied from
	grip: float = 1.0  # how far the fingers close: 1 around a bar, 0 flat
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
	'calf-raise-standing': Exercise(calf_raise, PLAIN, ('yt-calf-raise-1',), grip=0.35),
	'flat-leg-raise': Exercise(leg_raise, PLAIN, ('yt-leg-raise-1',), grip=0.12),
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
	'plank': Exercise(plank, tempo((1.8, 1), (2.2, 0)), ('yt-plank-1',)),
}


def _derived(pose, timing, source: str, reviewed: bool = False) -> Exercise:
	return Exercise(pose, timing, EXERCISES[source].references, derived=True, source=source, reviewed=reviewed)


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
