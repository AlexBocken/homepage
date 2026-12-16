"""The speed of a rep, from footage.

A pose function in choreo.py turns s (0 = start pose, 1 = turnaround) into a body. Here the same
joint angle is measured in a tracked clip and in our own body, and s is solved so that ours moves
through it at the clip's speed. Reps are averaged, so one person's hesitation doesn't stay in.
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.signal import find_peaks

from . import figure, filters, metrics, pipeline, skeleton

FPS = 30.0
FILE = Path(__file__).with_name('timing.json')
REST = 0.2  # seconds that a rep stays in its start pose: people rest between reps, a loop shouldn't

# Exercise: (clip, the joint measure that sets the pace, how much slower than filmed, longest hold in seconds).
# Slower where the clip shows a working set rather than a demonstration.
# Slower as a pair: the way out and the way back, where the clip hurries back under its weight.
# A measure 'name:own' is read from <clip>/name.npy, followed in the picture where the tracker lost the limb; own is ours.
# Not here: the squats, which follow their clips joint by joint (lib/reps.py), and the glute bridge. Its hip angle passes straight on the way up and counts back again, so it can't tell how far up the hips are.
CLIPS = {
	'bench-press-barbell': ('yt-bench-1', 'elbow_flexion', 1.6, 0.2),
	'deadlift-barbell': ('yt-deadlift-1', 'hip_flexion', 1.0, 0.4),
	'romanian-deadlift-barbell': ('yt-rdl-1', 'hip_flexion', 1.2, 0.2),
	'bent-over-row-barbell': ('yt-row-1', 'elbow_flexion', 1.4, 0.25),
	'overhead-press-barbell': ('yt-ohp-1', 'elbow_flexion', 1.15, 0.3),
	'bicep-curl-barbell': ('yt-curl-2', 'elbow_flexion', 1.05, 0.25),
	'chest-dip': ('yt-dip-1', 'elbow_flexion', 1.1, 0.2),
	'pull-up': ('yt-pullup-2', 'elbow_flexion', 1.0, 0.25),
	'lat-pulldown-cable': ('yt-pulldown-1', 'elbow_flexion', 1.0, 0.3),
	'cable-crossover': ('yt-crossover-1', 'wrist_spread', 1.15, 0.25),
	'incline-bench-press-barbell': ('yt-incline-bench-1', 'elbow_flexion', 1.4, 0.2),
	'skullcrusher-dumbbell': ('yt-skullcrusher-1', 'elbow_flexion', 1.15, 0.2),
	'calf-raise-standing': ('yt-calf-raise-1', 'ankle_angle', 1.4, 0.3),
	'flat-leg-raise': ('yt-leg-raise-1', 'hip_flexion', 1.0, 0.2),
	'lateral-raise-dumbbell': ('yt-lateral-raise-1', 'shoulder_elevation', 1.2, 0.2),
	'front-raise-dumbbell': ('yt-front-raise-1', 'shoulder_elevation', 1.2, 0.2),
	'upright-row-barbell': ('yt-upright-row-1', 'elbow_flexion', 1.35, 0.2),
	'hip-thrust-barbell': ('yt-hip-thrust-1', 'hip_flexion', 1.25, 0.35),
	'incline-row-dumbbell': ('yt-incline-row-1', 'elbow_flexion', 1.0, 0.4),
	'crunch': ('yt-crunch-1', 'spine_flexion', 1.15, 0.25),
	'chest-fly-dumbbell': ('yt-chest-fly-1', 'wrist_spread', (0.85, 1.05), 0.2),
	'overhead-tricep-extension-dumbbell': ('yt-overhead-extension-1', 'elbow_flexion', 1.0, 0.2),
	'kickback-dumbbell': ('yt-kickback-1', 'elbow_flexion', 1.15, 0.25),
	'leg-extension-machine': ('yt-leg-extension-1', 'knee_flexion', 1.65, 0.3),
	'leg-press-machine': ('yt-leg-press-1', 'hip_flexion', 0.6, 0.2),
	'face-pull-cable': ('yt-face-pull-1', 'elbow_flexion', 0.75, 0.3),
	'seated-row-cable': ('yt-seated-row-1', 'elbow_flexion', (1.2, 1.55), 0.35),
	'dumbbell-row': ('yt-dumbbell-row-1', 'wrist_height', 1.6, 0.25),
	'reverse-fly-dumbbell': ('yt-reverse-fly-1', 'shoulder_elevation', 0.9, 0.2),
	'push-up': ('yt-push-up-1', 'elbow_flexion', 1.5, 0.2),
	'decline-crunch': ('yt-decline-crunch-1', 'trunk_lean', (1.1, 1.4), 0.3),
	'tricep-pushdown-cable': ('yt-pushdown-1', 'elbow_flexion', (1.25, 1.8), 0.25),
	'hanging-leg-raise': ('yt-hanging-leg-raise-1', 'hip_flexion', (1.2, 1.75), 0.2),
	'concentration-curl-dumbbell': ('yt-concentration-curl-1', 'dumbbell_height:wrist_height', (0.30, 0.42), 0.3),
	'preacher-curl-barbell': ('yt-preacher-curl-1', 'elbow_flexion', (1.15, 1.0), 0.25),
	'cable-crunch': ('yt-cable-crunch-1', 'trunk_lean', (1.2, 1.4), 0.4),
	't-bar-row': ('yt-t-bar-row-1', 'elbow_flexion', (1.5, 1.7), 0.35),
	'hyperextension': ('yt-hyperextension-1', 'hip_flexion', (1.3, 1.45), 0.1),
	'chest-fly-machine': ('yt-pec-deck-1', 'wrist_spread', (1.4, 1.8), 0.3),
	'chest-press-machine': ('yt-chest-press-1', 'elbow_flexion', (1.5, 1.6), 0.2),
	'lever-seated-calf-raise': ('yt-seated-calf-raise-1', 'ankle_angle', (1.4, 1.8), 0.5),
	'rowing-machine': ('yt-rowing-1', 'handle_travel', (1.3, 1.8), 0.1),
	'leg-curl-machine': ('yt-leg-curl-1', 'shoe_angle:knee_flexion', (1.1, 1.2), 0.3),
	'russian-twist': ('yt-russian-twist-1', 'chest_turn', 1.1, 0.1),
}


# Where the filmed speed looks odd in a loop: (the measure that returns at an even speed, how much slower the way out is).
EVEN_RETURN = {
	'deadlift-barbell': ('wrist_height', 1.15),  # the lifter lowers slowly to the knees and then lets the bar drop
}
# Where an angle that fits hides a jump in what one sees moving: the joint whose speed may not exceed half as much again as its average.
CALM = {'hip-thrust-barbell': 'pelvis', 'cable-crossover': 'left_wrist', 'chest-fly-dumbbell': 'left_wrist', 'lat-pulldown-cable': 'left_wrist',
	'chest-fly-machine': 'left_wrist', 'concentration-curl-dumbbell': 'left_wrist', 'calf-raise-standing': 'left_ankle'}


def load(name: str) -> np.ndarray:
	"""s over one loop. timing.json is written by `pnpm motion timing` and needs no footage to read."""
	return np.array(json.loads(FILE.read_text())[name]['s'])


def measure(clips: Path, own) -> dict:
	"""Every exercise in CLIPS. own(slug, metric): the metric in our body for s = 0..1."""
	out = {}
	stored = json.loads(FILE.read_text()) if FILE.exists() else {}
	for slug, (clip, metric, slower, hold) in CLIPS.items():
		if slug in stored and not (clips / clip / 'gvhmr.npz').exists():
			out[slug] = stored[slug]  # its clip is gone: keep what was measured
			continue
		m = own(slug, metric.split(':')[-1])
		progress, reps = curve(clips / clip / 'gvhmr.npz', metric, m, slower, hold)
		s = solve(progress, m)
		if slug in EVEN_RETURN:
			even, slow = EVEN_RETURN[slug]
			s = even_return(s, own(slug, even), slow)
		if slug in CALM:
			s = calm(s, own(slug, f'path:{CALM[slug]}'))
		out[slug] = {'clip': clip, 'phases_measured': len(reps), 's': [round(float(x), 4) for x in s]}
	return out


def curve(clip: Path, metric: str, own: np.ndarray, slower: float | tuple[float, float] = 1.0, longest: float = 0.3) -> tuple[np.ndarray, np.ndarray]:
	"""One average rep of a clip as the metric's progress, 0 -> 1 -> 0, and the length of each rep in seconds.

	own: the metric in our body for s from 0 to 1; only its direction is used here."""
	if ':' in metric:
		x = gaussian_filter1d(np.load(clip.with_name(metric.split(':')[0] + '.npy')), 2.0)
	else:
		est = pipeline.load_estimate(clip)
		q, pos = filters.resample(est['local_q'], est['root_pos'], est['fps'], FPS)
		j, _ = skeleton.fk(q, pos, est['rest_joints'])
		x = gaussian_filter1d(metrics.series(j, metric), 2.0)
	if own[-1] < own[0]:
		x = -x
	lo, hi = np.percentile(x, (3, 97))
	x = (x - lo) / (hi - lo)
	tops, _ = find_peaks(x, prominence=0.5, distance=20)
	# A turnaround with a hold is a plateau: use its middle, or the peak jumps about.
	middle = []
	for t in tops:
		a, b = t, t
		while a > 0 and x[a - 1] > x[t] - 0.06:
			a -= 1
		while b < len(x) - 1 and x[b + 1] > x[t] - 0.06:
			b += 1
		middle.append((a, b))
	ways, back, holds = [], [], []
	for k, (a, b) in enumerate(middle):
		# Out: from the last frame near the start pose. Back: to the first one near it.
		before = x[(middle[k - 1][1] if k else 0):a + 1]
		after = x[b:(middle[k + 1][0] if k + 1 < len(middle) else len(x))]
		if before.min() < 0.3:
			i = np.nonzero(before < before.min() + 0.03)[0][-1]
			ways.append(_unit(before[i:]))
		if after.min() < 0.3:
			i = np.nonzero(after < after.min() + 0.03)[0][0]
			back.append(_unit(after[:i + 1][::-1])[::-1])
		holds.append(b - a)
	if not ways or not back:
		raise ValueError(f'no complete rep in {clip}')
	# A rep only goes one way at a time: no wobble.
	slow_out, slow_back = slower if isinstance(slower, tuple) else (slower, slower)
	out, home = np.maximum.accumulate(_average(ways, slow_out)), np.minimum.accumulate(_average(back, slow_back))
	# Nearly there and hardly moving counts as the hold, whose length is set below.
	out = out[(out < 0.9) | (np.diff(out, append=2.0) > 0.005)]
	hold = int(round(min(np.median(holds), longest * FPS)))
	rest = int(round(REST * FPS))
	s = np.concatenate([out, np.full(max(hold - 1, 0), 1.0), home, np.zeros(rest)])
	return s, np.array([len(w) / FPS for w in ways + back])


def _unit(x):
	return np.clip((x - x[0]) / (x[-1] - x[0]), 0, 1)


def _average(parts: list[np.ndarray], slower: float) -> np.ndarray:
	n = int(round(slower * np.median([len(p) for p in parts])))
	u = np.linspace(0, 1, n)
	return np.median([np.interp(u, np.linspace(0, 1, len(p)), p) for p in parts], axis=0)


def solve(progress: np.ndarray, own: np.ndarray) -> np.ndarray:
	"""s over the loop, from the metric's progress and the metric in our body over s = 0..1."""
	m = (own - own[0]) / (own[-1] - own[0])
	m = np.maximum.accumulate(np.clip(m, 0, 1)) + np.linspace(0, 1e-6, len(m))
	s = np.interp(progress, m / m[-1], np.linspace(0, 1, len(m)))
	# Round the corners where the averaged pieces meet. The loop has no ends, so blur around them.
	s = gaussian_filter1d(s, 2.2, mode='wrap')
	return (s - s.min()) / np.ptp(s)


def even_return(s: np.ndarray, own: np.ndarray, slower: float) -> np.ndarray:
	"""The same loop with the way out `slower` times as long and a way back, as long as before, at an even speed.

	own: the measure that should move evenly, in our body for s = 0..1."""
	s = np.roll(s, -int(np.argmin(s)))
	still = np.nonzero(s > 0.995)[0]
	a, b = still[0], still[-1]
	out = np.interp(np.linspace(0, a, int(round(a * slower)) + 1), np.arange(a + 1), s[:a + 1])
	n = len(s) - b
	speed = np.clip(np.minimum(np.arange(n), np.arange(n)[::-1]) / (0.15 * n), 0, 1)  # gets going, stays, slows down
	way = np.cumsum(speed) / speed.sum()
	m = np.maximum.accumulate((own - own[0]) / (own[-1] - own[0])) + np.linspace(0, 1e-6, len(own))
	home = np.interp(1 - way, m / m[-1], np.linspace(0, 1, len(m)))
	s = gaussian_filter1d(np.concatenate([out, s[a + 1:b], home]), 1.5, mode='wrap')
	return (s - s.min()) / np.ptp(s)


def calm(s: np.ndarray, path: np.ndarray, most: float = 1.45) -> np.ndarray:
	"""The same loop, its ways as long as before, without the rushes: the visible speed stays below `most` times its average
	and builds up and dies down at the ends. path: how far that joint has come, for s = 0..1."""
	s = np.roll(s, -int(np.argmin(s)))
	s = np.append(s, s[0])
	still = np.nonzero(s > 0.995)[0]
	grid = np.linspace(0, 1, len(path))
	path = path + np.linspace(0, 1e-6, len(path))
	end = np.nonzero(s[still[-1]:] <= s[0] + 0.005)[0][0] + still[-1]

	def way(part: np.ndarray) -> np.ndarray:
		d = np.interp(part, grid, path)
		u = (np.arange(len(d) - 1) + 0.5) / (len(d) - 1)
		top = most * np.clip(np.minimum(u / 0.2, (1 - u) / 0.25), 0, 1)
		v = np.abs(np.diff(d)) / abs(d[-1] - d[0]) * len(u)
		for _ in range(50):
			v = np.minimum(v, top)
			v = v / v.mean()
		return np.interp(d[0] + np.sign(d[-1] - d[0]) * np.r_[0, np.cumsum(v)] / v.sum() * abs(d[-1] - d[0]), path, grid)

	s = np.concatenate([way(s[:still[0] + 1]), s[still[0] + 1:still[-1]], way(s[still[-1]:end + 1]), s[end + 1:]])[:-1]
	s = gaussian_filter1d(s, 1.2, mode='wrap')
	return (s - s.min()) / np.ptp(s)
