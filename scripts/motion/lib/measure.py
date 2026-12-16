"""What a person does in a tracked clip, in the numbers lib/choreo.py is written in."""

from __future__ import annotations

from pathlib import Path

import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.signal import find_peaks

from . import metrics, pipeline, skeleton
from .skeleton import J


def facing(j: np.ndarray) -> np.ndarray:
	"""Turned so the body faces +Z, as everywhere else."""
	h = (j[:, J['left_hip']] - j[:, J['right_hip']]).mean(axis=0)
	a = np.arctan2(h[2], h[0])
	c, s = np.cos(a), np.sin(a)
	return j @ np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]]).T


def pitch(v) -> int:
	"""0 straight up, 90 forward, 180 down, -90 backward."""
	return int(round(np.degrees(np.arctan2(v[2], v[1]))))


def describe(clip: Path, metric: str) -> str:
	"""The poses at both ends of a rep: angles in the side plane, positions from the pelvis in cm."""
	est = pipeline.load_estimate(clip / 'gvhmr.npz')
	j, _ = skeleton.fk(est['local_q'], est['root_pos'], est['rest_joints'])
	j = facing(gaussian_filter1d(j, 1.5, axis=0))
	x = metrics.series(j, metric)
	far = 0.4 * np.ptp(np.percentile(x, (2, 98)))
	ends = {'low': find_peaks(-x, prominence=far, distance=15)[0], 'high': find_peaks(x, prominence=far, distance=15)[0]}
	out = [f"{clip.name}: {len(j)} frames, {metric} {x.min():.2f} to {x.max():.2f}, reps turn at {ends['low'].tolist()} and {ends['high'].tolist()}"]
	for name, frames in ends.items():
		for t in frames[:2]:
			p = {n: j[t, i] for n, i in J.items()}
			bone = lambda a, b: pitch(p[b] - p[a])
			cm = lambda n: ((p[n] - p['pelvis']) * 100).round().astype(int).tolist()
			out.append(f"  {name} at frame {t}: pelvis {p['pelvis'][1] * 100:.0f} cm high")
			out.append(f"    trunk  pelvis>spine1 {bone('pelvis', 'spine1')}  spine1>spine3 {bone('spine1', 'spine3')}  spine3>neck {bone('spine3', 'neck')}  neck>head {bone('neck', 'head')}")
			for s in ('left', 'right'):
				out.append(f"    {s:5}  thigh {bone(f'{s}_hip', f'{s}_knee')}  shin {bone(f'{s}_knee', f'{s}_ankle')}  upper arm {bone(f'{s}_shoulder', f'{s}_elbow')}  forearm {bone(f'{s}_elbow', f'{s}_wrist')}"
					f"  | wrist {cm(f'{s}_wrist')}  elbow {cm(f'{s}_elbow')}  shoulder {cm(f'{s}_shoulder')}  ankle {cm(f'{s}_ankle')}")
	return '\n'.join(out)
