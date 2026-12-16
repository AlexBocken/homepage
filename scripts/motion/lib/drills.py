"""How far along each part of a movement is, as filmed: two reps in a row, every part and both sides with their own curve.

For exercises whose poses are ours, because the text asks for more than the person in the clip does, or hands and feet have to stay exactly where
they are. The clip says when each part starts, how fast it goes, what comes first and how one rep differs from the next. Every curve runs from 0 to
about 1 between the two ends of that part; lib/choreo.py says what they mean. drills.json holds them and needs no footage to read;
`uv run python -m lib.drills` measures them again.
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
from scipy.interpolate import CubicSpline, PchipInterpolator
from scipy.ndimage import gaussian_filter1d

from . import metrics, quat, skeleton
from .skeleton import J

FILE = Path(__file__).with_name('drills.json')
RATE = 30  # numbers per second and curve


def stored(slug: str) -> dict:
	return json.loads(FILE.read_text())[slug]


def at(slug: str, t: np.ndarray) -> dict[str, np.ndarray]:
	"""All curves of an exercise at the times t; they close on themselves."""
	out = {}
	for k, v in stored(slug)['curves'].items():
		n = len(v)
		i = np.arange(-n, 2 * n + 1)
		out[k] = CubicSpline(i / RATE, np.array(v)[i % n])(t)
	return out


def _clip(clips: Path, name: str, a: int, b: int):
	"""Places and turns of the joints, facing +z on average from frame a to b."""
	from . import pipeline  # it needs lib/choreo.py, which needs this file

	est = pipeline.load_estimate(clips / name / 'gvhmr.npz')
	j, _ = skeleton.fk(est['local_q'], est['root_pos'], est['rest_joints'])
	across = (j[a:b, J['left_hip']] - j[a:b, J['right_hip']]).mean(0) * [1, 0, 1]
	q, pos = skeleton.apply_global(est['local_q'], est['root_pos'], quat.from_to(across, np.array([1.0, 0.0, 0.0])))
	return skeleton.fk(q, pos, est['rest_joints'])


def _share(x: np.ndarray, start: float, end: float, soft=0.03) -> np.ndarray:
	"""From 0 at start to 1 at end; what wanders beyond the start is taken for standing still."""
	u = (x - start) / (end - start)
	return soft * np.logaddexp(0, u / soft) - soft * np.log(2) * np.exp(-((u / (3 * soft)) ** 2))


def _loop(raw: dict[str, np.ndarray], marks, slower, blur=1.0) -> dict:
	"""The curves between the first and the last mark (frames at 30 a second) on one smooth clock. slower: how much longer each piece between marks takes.
	half: when the second of the two reps begins."""
	marks = np.array(marks, float)
	ends = np.r_[0, np.cumsum(np.diff(marks) / 30 * np.array(slower, float))]
	seconds = round(float(ends[-1]) * RATE) / RATE
	ends *= seconds / ends[-1]
	t = np.arange(round(seconds * RATE)) / RATE
	span = marks[-1] - marks[0]
	frames = PchipInterpolator(np.r_[ends[:-1] - seconds, ends, ends[1:] + seconds], np.r_[marks[:-1] - span, marks, marks[1:] + span])(t)
	out = {}
	for k, v in raw.items():
		c = CubicSpline(np.arange(len(v)), gaussian_filter1d(v, blur))
		x = c(frames) - (c(marks[-1]) - c(marks[0])) * (t / seconds - 0.5)
		out[k] = [round(float(q), 4) for q in gaussian_filter1d(x, 0.8, mode='wrap')]
	return {'seconds': seconds, 'half': round(float(ends[len(slower) // 2]), 4), 'curves': out}


def _pitch(j, w, name) -> np.ndarray:
	up = quat.rotate(w[:, J[name]], np.tile([0.0, 1.0, 0.0], (len(j), 1)))
	return np.degrees(np.unwrap(np.arctan2(up[:, 2], up[:, 1])))


def _turned(j) -> np.ndarray:
	"""How far the shoulders are turned about the vertical, positive to the left."""
	d = j[:, J['left_shoulder']] - j[:, J['right_shoulder']]
	return np.degrees(np.unwrap(np.arctan2(-d[:, 2], d[:, 0])))


def kneeling_rotation(clips: Path) -> dict:
	"""low: the push-up. turn: the shoulders. lift: the free hand, from the floor to the ceiling. First to the right, then to the left (drawn to the right too)."""
	marks = (211, 240, 264, 288, 323, 352, 378, 402, 436)
	j, _ = _clip(clips, 'yt-kneeling-rotation-1', marks[0], marks[-1])
	frames, half = np.arange(len(j)), marks[4]
	first = frames < half
	elbow = np.where(first, metrics.series(j, 'elbow_flexion_l'), metrics.series(j, 'elbow_flexion_r'))
	hand = np.where(first, *((j[:, J[f'{s}_wrist']] - j[:, J['neck']])[:, 1] for s in ('right', 'left')))
	turn = np.where(first, -1, 1) * _turned(j)
	peak = lambda x: np.where(first, x[marks[0]:half].max(), x[half:marks[-1]].max())
	low = _share(elbow, 42, peak(elbow))
	raw = {'low': low, 'turn': _share(turn, 9, peak(turn)), 'lift': _share(hand, -0.50, peak(hand)) * (1 - np.clip(6 * low, 0, 1))}
	return {'clip': 'yt-kneeling-rotation-1'} | _loop(raw, marks, (1.15, 1.15, 1.5, 1.35) * 2, 1.8)


def shoulder_tap(clips: Path) -> dict:
	"""low: the push-up. tap: the free hand, from the floor to the shoulder. turn: the shoulders, which give way to it.

	In the clip both hands tap after every push-up, in the text one does: here the first push-up goes with the tap of the right hand after it, the
	second with one of the left (drawn to the right too)."""
	j, _ = _clip(clips, 'yt-shoulder-tap-1', 130, 440)
	l, r = (metrics.series(j, f'elbow_flexion_{s}') for s in 'lr')
	yaw = _turned(j)
	tap = lambda e, y, a, b: (_share(e, 42, e[a:b].max()), _share(y - np.median(yaw), 3, (y - np.median(yaw))[a:b].max()))
	pieces = []
	for (a, m, b), (e, y, c, d) in (((248, 274, 305), (r, -yaw, 182, 213)), ((376, 402, 432), (l, yaw, 214, 246))):
		low = _share((l + r)[a:b + 1] / 2, 42, (l + r)[a:b + 1].max() / 2)
		hand, turn = (x[c:d + 1] for x in tap(e, y, c, d))
		n = len(low) + len(hand)
		pieces.append((n, np.r_[low, np.zeros(len(hand))], np.r_[np.zeros(len(low)), hand], np.r_[np.zeros(len(low)), turn], (m - a, b - a, n)))
	n = pieces[0][0]
	raw = {k: np.r_[pieces[0][i], pieces[1][i], np.zeros(40)] for i, k in ((1, 'low'), (2, 'tap'), (3, 'turn'))}
	marks = (0, *pieces[0][4], *(n + x for x in pieces[1][4]))
	return {'clip': 'yt-shoulder-tap-1'} | _loop(raw, marks, (1.15, 1.1, 2.0) * 2, 1.3)


def pike_to_cobra(clips: Path) -> dict:
	"""From the pike (0) to the cobra (1) and back: how far the legs lean, the fold of the hips, the bend of the spine, and the head against the chest. One rep: the second is cut off."""
	marks = (44, 76, 122, 160, 198)
	j, w = _clip(clips, 'yt-cobra-push-up-1', marks[0], marks[-1])
	mid = lambda n: (j[:, J[f'left_{n}']] + j[:, J[f'right_{n}']]) / 2
	leg = mid('hip') - mid('ankle')
	pelvis, chest, head = (_pitch(j, w, n) for n in ('pelvis', 'spine3', 'head'))
	raw = {}
	legs = np.degrees(np.arctan2(leg[:, 2], leg[:, 1]))
	for k, x in (('legs', legs), ('hips', pelvis - legs), ('spine', chest - pelvis), ('head', head - chest)):
		x = gaussian_filter1d(x, 1.5)
		start = np.interp(np.arange(len(x)), (marks[0], marks[2], marks[-1]), (x[marks[0]], (x[marks[0]] + x[marks[-1]]) / 2, x[marks[-1]]))
		ends = x[marks[1]:marks[3]]
		raw[k] = (x - start) / ((ends.max() if k == 'legs' else ends.min()) - start)
	return {'clip': 'yt-cobra-push-up-1'} | _loop(raw, marks, (1.3, 1.1, 1.15, 1.0), 2.0)


def arnold_press(clips: Path) -> dict:
	"""left, right: each hand from the shoulder (0) to overhead (1). chest, knees: degrees that the chest leans and the knees give, around their middle."""
	marks = (86, 106, 130, 152, 183, 203, 231, 257, 288)
	j, w = _clip(clips, 'yt-arnold-press-1', marks[0], marks[-1])
	chest = _pitch(j, w, 'spine3')
	raw = {}
	for s in ('left', 'right'):
		y = (j[:, J[f'{s}_wrist']] - j[:, J['neck']])[:, 1]
		lo, hi = np.percentile(y[marks[0]:marks[-1]], (2, 98))  # nearly all of it: the braking before each turn counts
		raw[s] = (y - lo) / (hi - lo)
	both = (raw['left'] + raw['right']) / 2
	raw |= {s: 0.6 * both + 0.4 * raw[s] for s in ('left', 'right')}
	raw['chest'] = chest - chest[marks[0]:marks[-1]].mean()
	knee = metrics.series(j, 'knee_flexion')
	raw['knees'] = knee - knee[marks[0]:marks[-1]].min()
	# The film's own rhythm on one smooth clock: the faster the hands, the slower time passes, and the waits are a little shorter.
	fast = gaussian_filter1d(np.abs(np.gradient(gaussian_filter1d(both, 2.5))), 4.0)
	spent = np.r_[0, np.cumsum(0.75 + 1.25 * np.minimum(fast / fast[marks[0]:marks[-1]].max(), 1))] / 30
	slower = [(spent[q] - spent[p]) * 30 / (q - p) for p, q in zip(range(marks[0], marks[-1]), range(marks[0] + 1, marks[-1] + 1))]
	out = _loop(raw, range(marks[0], marks[-1] + 1), slower, blur=2.0)
	return {'clip': 'yt-arnold-press-1'} | out | {'half': round(float(spent[marks[4]] - spent[marks[0]]), 4)}


DRILLS = {'pike-to-cobra-push-up': pike_to_cobra, 'kneeling-rotational-push-up': kneeling_rotation, 'shoulder-tap-push-up': shoulder_tap, 'arnold-press': arnold_press}


if __name__ == '__main__':
	assets = Path(__file__).resolve().parents[3] / 'motion-assets'
	found = {slug: f(assets) for slug, f in DRILLS.items()}
	FILE.write_text('{\n' + ',\n'.join(f'{json.dumps(k)}: {json.dumps(v)}' for k, v in found.items()) + '\n}\n')
	for slug, x in found.items():
		print(f"  {slug:28} {x['seconds']:.2f} s from {x['clip']}")
