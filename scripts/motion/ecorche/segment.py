"""Split the ecorche into muscles, from the flat colours of its texture.

    python segment.py   # -> motion-assets/ecorche/build/regions.npz

Each face takes the palette colour under its centre; the printed letters and the soft
borders match no colour and are filled in from the faces around them. Faces of one
colour that touch form a region. Working on the surface rather than in the texture
joins muscles that a UV seam cuts in two, and tells apart distant muscles that share
a colour.
"""

from __future__ import annotations

from pathlib import Path

import cv2
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

ASSETS = Path(__file__).resolve().parents[3] / 'motion-assets' / 'ecorche'
BUILD = ASSETS / 'build'
MIN_FACES = 150


def load_obj(path: Path):
	"""Vertices, UVs, triangles and their UV indices (ZBrush writes plain v/vt/f lines)."""
	v, vt, f = [], [], []
	with open(path) as fh:
		for line in fh:
			if line.startswith('v '):
				v.append(line[2:])
			elif line.startswith('vt '):
				vt.append(line[3:])
			elif line.startswith('f '):
				f.append(line[2:].replace('/', ' '))
	v = np.array([x.split()[:3] for x in v], float)
	vt = np.array([x.split()[:2] for x in vt], float)
	f = np.array([x.split() for x in f], int).reshape(len(f), 3, -1)
	return v, vt, f[..., 0] - 1, f[..., 1] - 1


def palette(lab: np.ndarray) -> np.ndarray:
	"""The flat colours: peaks of a Lab histogram, merged when closer than the eye can tell."""
	q = np.round(lab / 2).astype(int)
	keys, counts = np.unique(q.reshape(-1, 3), axis=0, return_counts=True)
	peaks: list[np.ndarray] = []
	for i in np.argsort(-counts):
		if counts[i] < lab.shape[0] * 0.0006:
			break
		c = keys[i] * 2.0
		if all(np.linalg.norm(c - p) > 7 for p in peaks):
			peaks.append(c)
	return np.array(peaks)


def adjacency(f: np.ndarray) -> np.ndarray:
	"""Pairs of faces that share an edge."""
	e = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), axis=1)
	face = np.tile(np.arange(len(f)), 3)
	order = np.lexsort((e[:, 1], e[:, 0]))
	e, face = e[order], face[order]
	same = (e[1:] == e[:-1]).all(axis=1)
	return np.stack([face[:-1][same], face[1:][same]], axis=1)


def components(label: np.ndarray, pairs: np.ndarray) -> np.ndarray:
	same = pairs[label[pairs[:, 0]] == label[pairs[:, 1]]]
	n = len(label)
	return connected_components(coo_matrix((np.ones(len(same)), same.T), (n, n)), directed=False)[1]


def fill(label: np.ndarray, pairs: np.ndarray) -> np.ndarray:
	"""Give every unlabelled (-1) face its neighbours' most common label, growing inwards."""
	label = label.copy()
	k = label.max() + 1
	both = np.concatenate([pairs, pairs[:, ::-1]])
	while (label < 0).any():
		p = both[(label[both[:, 0]] < 0) & (label[both[:, 1]] >= 0)]
		if not len(p):
			break
		key, cnt = np.unique(p[:, 0] * k + label[p[:, 1]], return_counts=True)
		face, lab = key // k, key % k
		order = np.lexsort((-cnt, face))
		first = np.unique(face[order], return_index=True)[1]
		label[face[order][first]] = lab[order][first]
	return label


def main() -> None:
	BUILD.mkdir(exist_ok=True)
	v, vt, f, ft = load_obj(ASSETS / 'male_ecorche.OBJ')
	img = cv2.imread(str(ASSETS / 'diffuse.jpeg')).astype(np.float32) / 255
	lab = cv2.cvtColor(cv2.bilateralFilter(img, 7, 0.05, 5), cv2.COLOR_BGR2LAB)
	h, w = lab.shape[:2]
	pal = palette(lab[::4, ::4].reshape(-1, 3))

	uv = vt[ft].mean(axis=1)
	px = np.clip((uv[:, 0] * w).astype(int), 0, w - 1)
	py = np.clip(((1 - uv[:, 1]) * h).astype(int), 0, h - 1)
	d = np.linalg.norm(lab[py, px][:, None] - pal[None], axis=-1)
	label = np.where(d.min(axis=1) < 5, d.argmin(axis=1), -1)

	pairs = adjacency(f)
	for _ in range(2):  # drop specks (letters, blends), refill, look again
		comp = components(label, pairs)
		size = np.bincount(comp)
		label = fill(np.where(size[comp] < MIN_FACES, -1, label), pairs)
	comp = components(label, pairs)

	tri = v[f]
	area = np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1) / 2
	centre = tri.mean(axis=1)
	a = np.bincount(comp, area)
	c = np.stack([np.bincount(comp, area * centre[:, i]) / a for i in range(3)], axis=1)
	colour = np.zeros(len(a), int)
	colour[comp] = label
	np.savez_compressed(BUILD / 'regions.npz', v=v, vt=vt, f=f, ft=ft, pairs=pairs, region=comp, centre=c,
		area=a, colour=colour, palette=pal)
	print(f'{len(pal)} colours, {len(a)} regions')


if __name__ == '__main__':
	main()
