"""Name the regions from segment.py as the site's muscle groups (src/lib/data/muscleMap.ts).

    python muscles.py   # -> build/muscles.npz (per face and vertex) and build/muscles.png

muscles.png is an index map in the model's UVs: the grey value is 10 x (index in GROUPS),
0 is bone, tendon, hands, feet and face. A viewer lights a group by comparing the value.
"""

from __future__ import annotations

import cv2
import numpy as np

from segment import BUILD

GROUPS = ['none', 'neck', 'traps', 'anterior deltoids', 'lateral deltoids', 'rear deltoids', 'rotator cuff', 'pectorals',
	'serratus', 'biceps', 'brachioradialis', 'triceps', 'forearms', 'lats', 'erector spinae', 'abdominals', 'obliques',
	'hip flexors', 'glutes', 'quadriceps', 'adductors', 'hamstrings', 'calves', 'nape', 'deep nape']
G = {g: i for i, g in enumerate(GROUPS)}
MAP_SIZE = 2048

# Centres of the regions in each group (|x|, y, z; model units). Sides are mirror images.
# The sartorius, at (0.090, 0.787, 0.070), stays plain: the site's data counts it as quadriceps, which it isn't.
SEEDS = {
	'neck': [(0, 1.699, 0.041), (0.080, 1.643, 0.024)],
	'deep nape': [(0, 1.685, -0.045), (0, 1.665, -0.055)],  # splenius and semispinalis, beside the trapezius
	'traps': [(0, 1.615, -0.067)],
	'lateral deltoids': [(0.239, 1.561, -0.009)],  # all three heads; split below
	'rotator cuff': [(0.118, 1.521, -0.120), (0.172, 1.515, -0.113)],
	'pectorals': [(0, 1.507, 0.119)],
	'serratus': [(0.186, 1.388, 0.039)],
	'lats': [(0.186, 1.356, -0.038), (0.163, 1.475, -0.119)],  # with the biceps; split below
	'biceps': [(0.239, 1.397, -0.009), (0.330, 1.271, -0.009)],
	'triceps': [(0.297, 1.399, -0.056), (0.350, 1.362, -0.058)],
	'brachioradialis': [(0.402, 1.279, 0.037)],
	'erector spinae': [(0.026, 1.212, -0.074)],
	'abdominals': [(0, 1.111, 0.156), (0.046, 1.228, 0.160), (0.046, 1.307, 0.158), (0.047, 1.383, 0.155)],
	'obliques': [(0.146, 1.263, 0.077)],
	'hip flexors': [(0.176, 1.032, 0.058), (0.083, 1.022, 0.117)],
	'glutes': [(0, 1.028, -0.074)],
	'quadriceps': [(0.149, 0.830, 0.121), (0.103, 0.635, 0.073), (0.194, 0.797, 0.087), (0.207, 0.760, -0.013)],  # the last: the vastus lateralis behind the iliotibial tract
	'adductors': [(0, 0.766, 0.004), (0, 0.865, 0.075), (0, 0.864, -0.031), (0.053, 0.927, 0.112)],
	'hamstrings': [(0.170, 0.731, -0.054), (0.086, 0.788, -0.067), (0.065, 0.706, -0.048), (0.118, 0.633, -0.069)],
	'calves': [(0.159, 0.424, -0.097), (0.214, 0.343, -0.014), (0.141, 0.269, -0.059), (0.226, 0.277, -0.040),
		(0.223, 0.309, -0.088), (0.231, 0.422, -0.049), (0.155, 0.204, -0.056)],
}
BONE, TENDON = 2, 0  # palette order: the two most common non-muscle colours
SHOULDER, ELBOW, WRIST = (np.array(p) for p in ((0.215, 1.585, -0.012), (0.380, 1.287, -0.012), (0.510, 1.058, 0.057)))


def along(p, a, b):
	"""Position along the bone a -> b (0..1) and distance from its line."""
	d = b - a
	t = (p - a) @ d / (d @ d)
	return t, np.linalg.norm(p - a - t[:, None] * d, axis=1)


def main() -> None:
	d = dict(np.load(BUILD / 'regions.npz'))
	c = d['centre'].copy()
	c[:, 0] = np.abs(c[:, 0])
	group = np.zeros(len(c), int)
	for name, seeds in SEEDS.items():
		for s in seeds:
			near = np.linalg.norm(c - s, axis=1) < 0.012
			near &= d['area'] > 7e-4
			if not near.any():
				raise SystemExit(f'no region for {name} at {s}')
			group[near] = G[name]
	t, r = along(c, ELBOW, WRIST)
	muscle = ~np.isin(d['colour'], (BONE, TENDON))
	group[(group == 0) & muscle & (t > 0.03) & (t < 1) & (r < 0.07)] = G['forearms']

	face = group[d['region']]
	p = d['v'][d['f']].mean(axis=1)
	p[:, 0] = np.abs(p[:, 0])
	# The biceps touches the lat in the armpit and has its colour.
	t, r = along(p, SHOULDER, ELBOW)
	face[(face == G['lats']) & (t > 0.2) & (r < 0.1) & (p[:, 2] > -0.035)] = G['biceps']
	# The trapezius on the neck: it belongs to the back of the neck too (lib/muscles.py lights it for both).
	face[(face == G['traps']) & (p[:, 1] > 1.625)] = G['nape']
	# One painted deltoid, three heads.
	delt = face == G['lateral deltoids']
	face[delt & (p[:, 2] > 0.022)] = G['anterior deltoids']
	face[delt & (p[:, 2] < -0.048)] = G['rear deltoids']

	vertex = np.zeros(len(d['v']), int)
	vertex[d['f'].ravel()] = np.repeat(face, 3)

	# Index map: paint each face at 2x, let edges bleed outwards so filtering never reaches past a UV seam.
	size = MAP_SIZE * 2
	img = np.full((size, size), 255, np.uint8)
	uv = np.round(d['vt'][d['ft']] * [size, -size] * 16 + [0, size * 16]).astype(np.int32)
	for g in range(len(GROUPS)):
		for tri in uv[face == g]:
			cv2.fillConvexPoly(img, tri, g, shift=4)
	empty = img == 255
	_, near = cv2.distanceTransformWithLabels(empty.astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
	lut = np.zeros(near.max() + 1, np.uint8)
	lut[near[~empty]] = img[~empty]
	img = np.where(empty, lut[near], img)[::2, ::2]
	cv2.imwrite(str(BUILD / 'muscles.png'), img * 10)
	np.savez_compressed(BUILD / 'muscles.npz', face=face, vertex=vertex, v=d['v'], f=d['f'], names=np.array(GROUPS))
	area = np.bincount(face, minlength=len(GROUPS))
	print(', '.join(f'{g} {n}' for g, n in zip(GROUPS, area)))
	rest = [(i, round(float(d['area'][i]), 4), np.round(c[i], 3).tolist()) for i in np.argsort(-d['area'])
		if group[i] == 0 and muscle[i] and d['area'][i] > 8e-4 and c[i, 1] < 1.62 and c[i, 1] > 0.12 and not (c[i, 0] > 0.46 and c[i, 1] < 1.06)]
	print('unnamed muscle regions:', rest)


if __name__ == '__main__':
	main()
