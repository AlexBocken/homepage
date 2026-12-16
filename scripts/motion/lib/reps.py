"""Whole reps as a person really moves them, from the tracked clips.

lib/timing.py takes only the speed of one measure and leaves the pose to a function of s, so that every joint turns
around on the same frame. For a squat that looks mechanical: here each joint keeps its own curve, over two reps in a
row with their small differences. The curves are stored as a few numbers per second in reps.json, which needs no
footage to read. `uv run python -m lib.reps` measures them again.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

import numpy as np
from scipy.interpolate import CubicSpline
from scipy.ndimage import gaussian_filter1d

from . import metrics, pipeline, quat, skeleton
from .skeleton import J

FILE = Path(__file__).with_name('reps.json')
RATE = 10  # numbers per second and curve


@dataclass
class Clip:
	name: str
	tops: tuple[int, int, int]  # frames where the person stands: before, between and after the two reps
	seconds: float  # the length of the loop
	knee: tuple[float, float]  # our knee bend standing and at the bottom
	hips: tuple[float, float]  # ours ahead of the ankles, standing and at the bottom (deg): farther back than filmed, where the thighs spread more
	still: float = 1.0  # how much of the standing time is kept
	low: float = 1.0  # and of the time spent near the bottom, where a heavy weight makes him creep
	blur: float = 1.2  # frames
	push: float = 0.0  # on the way up the knees straighten at least this fast (deg/s): where he struggles, time passes faster
	seam: float = 1.0  # how much longer he stands where the loop closes
	leg: str | None = None  # the standing leg in the clip, for squats on one leg; it becomes our left one


CLIPS = {
	'goblet-squat-dumbbell': Clip('yt-goblet-squat-1', (58, 110, 163), 6.6, (6, 130), (1.8, -29.0)),
	'squat': Clip('yt-air-squat-1', (66, 134, 200), 6.8, (6, 125), (2.0, -28.5), seam=2.6),
	'squat-barbell': Clip('yt-squat-2', (325, 463, 610), 6.4, (5, 119), (3.5, -27.8), still=0.5, low=0.5, blur=2.5, push=80.0),
	'front-squat-barbell': Clip('yt-front-squat-1', (116, 225, 334), 6.8, (6, 130), (2.4, -28.0), still=0.45),
	'sumo-squat': Clip('yt-air-squat-1', (66, 134, 200), 6.4, (8, 95), (-1.8, -25.0)),
	'bulgarian-split-squat-dumbbell': Clip('yt-split-squat-1', (166, 278, 396), 7.0, (12, 115), (-3.0, -28.5), still=0.35, low=0.6, leg='right'),
	'split-squat': Clip('yt-split-squat-1', (166, 278, 396), 6.8, (28, 90), (-29.6, -45.5), still=0.35, low=0.6, leg='right'),
	'hack-squat-machine': Clip('yt-hack-squat-1', (112, 211, 313), 7.6, (34, 123), (0.0, 0.0)),
	'single-leg-squat': Clip('yt-single-leg-squat-1', (104, 211, 312), 7.2, (10, 132), (1.0, -39.0), still=0.6, leg='right'),
	'single-leg-squat-with-support': Clip('yt-single-leg-squat-1', (104, 211, 312), 6.8, (11, 109), (2.0, -33.8), still=0.6, leg='right'),
}


def curves(slug: str) -> dict[str, np.ndarray]:
	"""The stored curves of an exercise, one value per 1 / RATE seconds."""
	return {k: np.array(v) for k, v in json.loads(FILE.read_text())[slug]['curves'].items()}


def at(values: np.ndarray, t: np.ndarray) -> np.ndarray:
	"""A curve at the times t; it closes on itself."""
	n = len(values)
	k = np.arange(-n, 2 * n + 1)
	return CubicSpline(k / RATE, values[k % n])(t)


def _clock(c: Clip, knee: np.ndarray) -> np.ndarray:
	"""When each frame of the clip is shown: standing between the reps and creeping at the bottom can pass faster."""
	pace = np.where(knee < knee.min() + 4, c.still, np.where(knee > knee.max() - 9, c.low, 1.0))
	if c.push:
		speed = -np.gradient(knee) * 30 * len(knee) / 30 / c.seconds  # deg/s as shown
		sticks = (np.gradient(gaussian_filter1d(knee, 8.0)) < 0) & (knee > 60) & (knee < knee.max() - 4)
		pace = np.where(sticks, np.clip(speed / c.push, 0.22, 1.0) * pace, pace)
	if c.seam != 1:
		near = np.minimum(np.arange(len(knee)), np.arange(len(knee))[::-1])
		pace = np.where((near < 14) & (knee < knee.min() + 4), c.seam * pace, pace)
	pace = gaussian_filter1d(pace, 3.0)
	at = np.r_[0, np.cumsum((pace[1:] + pace[:-1]) / 2)]
	return at * c.seconds / at[-1]


def measure(clips: Path, slug: str) -> dict:
	c = CLIPS[slug]
	est = pipeline.load_estimate(clips / c.name / 'gvhmr.npz')
	q, pos = est['local_q'], est['root_pos']
	# Facing +z, as the hips do on average over the two reps.
	j, _ = skeleton.fk(q, pos, est['rest_joints'])
	a, _, b = c.tops
	across = (j[a:b, J['left_hip']] - j[a:b, J['right_hip']]).mean(0) * [1, 0, 1]
	q, pos = skeleton.apply_global(q, pos, quat.from_to(across, np.array([1.0, 0.0, 0.0])))
	j, turned = skeleton.fk(q, pos, est['rest_joints'])
	mid = lambda n: (j[:, J[f'left_{n}']] + j[:, J[f'right_{n}']]) / 2
	forward = lambda v: np.degrees(np.unwrap(np.arctan2(v[:, 2], v[:, 1])))  # of straight up
	pitch = lambda n: forward(quat.rotate(turned[:, J[n]], np.tile([0.0, 1.0, 0.0], (len(j), 1))))
	below = lambda p, r: np.degrees(np.unwrap(np.arctan2((r - p)[:, 2], -(r - p)[:, 1])))  # of hanging
	wide = lambda n: np.abs(j[:, J[f'left_{n}'], 0] - j[:, J[f'right_{n}'], 0]) / 2
	raw = {
		'knee': metrics.series(j, 'knee_flexion'), 'hips': forward(mid('hip') - mid('ankle')), 'trunk': forward(j[:, J['neck']] - j[:, 0]),
		'bend': pitch('spine3') - pitch('pelvis'), 'head': pitch('head'), 'apart': wide('knee') - wide('ankle'), 'sway': mid('hip')[:, 0] - mid('ankle')[:, 0],
		'upper': below(mid('shoulder'), mid('elbow')), 'fore': below(mid('elbow'), mid('wrist')),
	}
	if c.leg:
		side, other, mirror = ('right', 'left', -1) if c.leg == 'right' else ('left', 'right', 1)
		p = lambda n, s=side: j[:, J[f'{s}_{n}']]
		raw |= {'knee': metrics.series(j, f'knee_flexion_{side[0]}'), 'hips': forward(p('hip') - p('ankle')), 'sway': mirror * (j[:, 0] - p('ankle'))[:, 0],
			'free': below(p('hip', other), p('ankle', other)), 'side': mirror * np.degrees(np.arctan2(*(j[:, J['neck']] - j[:, 0])[:, :2].T))}
	raw = {k: gaussian_filter1d(v, c.blur) for k, v in raw.items()}
	clock = _clock(c, raw['knee'][a:b + 1])
	n = int(round(c.seconds * RATE))
	frames = np.interp(np.arange(n) / RATE, clock, np.arange(a, b + 1))
	out = {}
	for k, v in raw.items():
		curve = CubicSpline(np.arange(len(v)), v)
		x = curve(frames)
		# What has drifted from the first to the last pose is spread over the loop.
		out[k] = x - (curve(b) - curve(a)) * (np.arange(n) / n - 0.5)
	k = out['knee']
	ends = [np.percentile(k, 4), max(k)]
	out['knee'] = np.interp(k, ends, c.knee) + np.minimum(k - ends[0], 0) * 0.5
	# As filmed while standing and high up, the more ours the deeper: thighs that spread more keep the filmed hips closer to the feet.
	deep = np.clip((out['knee'] - c.knee[0]) / (c.knee[1] - c.knee[0]), 0, 1)
	first, last = np.percentile(out['hips'], 96), min(out['hips'])
	out['hips'] += (c.hips[0] - first) * (1 - deep**2) + (c.hips[1] - last) * deep**2
	digits = {'apart': 4, 'sway': 4}
	return {'clip': c.name, 'curves': {key: [round(float(x), digits.get(key, 1)) for x in v] for key, v in out.items()}}


# Arms only: the clip, the frames with the elbows bent and stretched in turns over two reps, and how much longer the way out and the way back take.
ARMS = {'kickback-dumbbell': ('yt-kickback-1', (72, 95, 128, 153, 186), (1.35, 1.9))}


def measure_arms(clips: Path, slug: str) -> dict:
	"""Elbows (0 bent, 1 stretched, left and right), upper arms and trunk (deg) over two reps."""
	from scipy.interpolate import PchipInterpolator

	name, turns, slower = ARMS[slug]
	est = pipeline.load_estimate(clips / name / 'gvhmr.npz')
	j, _ = skeleton.fk(est['local_q'], est['root_pos'], est['rest_joints'])
	a, b = turns[0], turns[-1]
	up = lambda v: np.degrees(np.arccos(np.clip(v[:, 1] / np.linalg.norm(v, axis=1), -1, 1)))  # from straight up
	raw = {f'elbow_{s}': -metrics.series(j, f'elbow_flexion_{s[0]}') for s in ('left', 'right')}
	raw |= {'upper': sum(up(j[:, J[f'{s}_elbow']] - j[:, J[f'{s}_shoulder']]) for s in ('left', 'right')) / 2, 'trunk': up(j[:, J['neck']] - j[:, 0])}
	ends = np.r_[0, np.cumsum([(q - p) / 30 * slower[k % 2] for k, (p, q) in enumerate(zip(turns, turns[1:]))])]
	seconds = round(float(ends[-1]), 1)
	ends *= seconds / ends[-1]
	t = np.arange(round(seconds * RATE)) / RATE
	# One smooth clock over the seam, so that the pace changes gently at the turns.
	frames = PchipInterpolator(np.r_[ends[:-1] - seconds, ends, ends[1:] + seconds], np.r_[np.array(turns[:-1]) - (b - a), turns, np.array(turns[1:]) + (b - a)])(t)
	out = {}
	for k, v in raw.items():
		curve = CubicSpline(np.arange(len(v)), gaussian_filter1d(v, 1.5))
		x = curve(frames) - (curve(b) - curve(a)) * (t / seconds - 0.5)
		if k.startswith('elbow'):
			x = (x - np.percentile(x, 3)) / np.ptp(np.percentile(x, (3, 97)))
		out[k] = [round(float(q), 3) for q in x]
	return {'clip': name, 'curves': out}


# Upper bodies, each joint with its own curve: the clip, the first and last frame of two reps that end as they begin, and how much slower.
UPPER = {'upright-row-barbell': ('yt-upright-row-1', 66, 214, 1.15), 'russian-twist': ('yt-russian-twist-1', 27, 180, 1.12), 'crunch': ('yt-crunch-1', 200, 333, 5.8 * 30 / 133)}
LIES = (200, 267, 333)  # frames of the crunch with the head down, where he turns around at once and ours rests


def measure_upper(clips: Path, slug: str) -> dict:
	"""upright row: the bar's height and distance in front of the shoulders, elbows and shoulder blades (0 to 1), trunk (deg).
	crunch: chest and head, from the floor (0) to the top (1).
	russian twist: chest and trunk (deg), thighs (deg) and the hands as the chest sees them (metres)."""
	name, a, b, slower = UPPER[slug]
	est = pipeline.load_estimate(clips / name / 'gvhmr.npz')
	q, pos = est['local_q'], est['root_pos']
	j, _ = skeleton.fk(q, pos, est['rest_joints'])
	across = (j[a:b, J['left_hip']] - j[a:b, J['right_hip']]).mean(0) * [1, 0, 1]
	q, pos = skeleton.apply_global(q, pos, quat.from_to(across, np.array([1.0, 0.0, 0.0])))
	j, turned = skeleton.fk(q, pos, est['rest_joints'])
	mid = lambda n: (j[:, J[f'left_{n}']] + j[:, J[f'right_{n}']]) / 2
	pitch = lambda v: np.degrees(np.arctan2(v[:, 2], v[:, 1]))
	part = lambda x: (x - np.percentile(x[a:b], 3)) / np.ptp(np.percentile(x[a:b], (3, 97)))
	raw = {'trunk': pitch(j[:, J['neck']] - j[:, 0])}
	if slug == 'crunch':
		raw = {k: part(quat.rotate(turned[:, J[n]], np.tile([0.0, 1.0, 0.0], (len(j), 1)))[:, 1]) for k, n in (('chest', 'spine3'), ('head', 'head'))}
	elif slug == 'russian-twist':
		chest = turned[:, J['spine3']]
		ahead = quat.rotate(chest, np.tile([1.0, 0.0, 0.0], (len(j), 1)))
		hands = quat.rotate(quat.inv(chest), mid('wrist') - j[:, J['spine3']])
		raw |= {'twist': np.degrees(np.unwrap(np.arctan2(-ahead[:, 2], ahead[:, 0]))), 'thigh': pitch(mid('knee') - mid('hip'))} | {f'hands_{k}': hands[:, i] for i, k in enumerate('xyz')}
	else:
		raw |= {'bar': part(mid('wrist')[:, 1] - j[:, 0, 1]), 'ahead': (mid('wrist') - mid('shoulder'))[:, 2], 'elbows': part((mid('elbow') - mid('shoulder'))[:, 1]), 'blades': part(mid('shoulder')[:, 1] - j[:, 0, 1])}
	seconds = round((b - a) / 30 * slower, 1)
	u = np.arange(round(seconds * RATE)) / RATE / seconds
	if slug == 'crunch':
		fine = np.linspace(a, b, 2000)
		spent = np.cumsum(1 + 1.9 * sum(np.exp(-(((fine - f) / 6.5) ** 2)) for f in LIES))
		u = (np.interp(u, (spent - spent[0]) / (spent[-1] - spent[0]), fine) - a) / (b - a)
	out = {}
	for k, v in raw.items():
		curve = CubicSpline(np.arange(len(v)), gaussian_filter1d(v, 1.6))
		x = curve(a + u * (b - a)) - (curve(b) - curve(a)) * (u - 0.5)
		out[k] = [round(float(z), 3) for z in x]
	return {'clip': name, 'curves': out}


if __name__ == '__main__':
	assets = Path(__file__).resolve().parents[3] / 'motion-assets'
	found = {slug: measure(assets, slug) for slug in CLIPS} | {slug: measure_arms(assets, slug) for slug in ARMS} | {slug: measure_upper(assets, slug) for slug in UPPER}
	FILE.write_text('{\n' + ',\n'.join(f'{json.dumps(k)}: {json.dumps(v)}' for k, v in found.items()) + '\n}\n')
	for slug, x in found.items():
		print(f"  {slug:24} {len(next(iter(x['curves'].values()))) / RATE:.1f} s from {x['clip']}")
