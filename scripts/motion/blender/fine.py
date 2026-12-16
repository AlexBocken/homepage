"""The body in the detail of the original, to lie on the skinned one from skin.py.

    blender -b --factory-startup -P fine.py -- --src male_ecorche.OBJ --bones bones.npz --muscles muscles.npz --out build/

Writes <out>/fine.blend (object "Fine"): the same body, head and UVs with 13 times the triangles and no skeleton. The
skinned body goes on doing all the bending, whose corrections are tuned to it. Each vertex here knows its place on the
surface of that one (<out>/body.blend): a triangle (corner_0..2), the place in it (share) and how far it stands off
(relief). preview.py puts it back there once the body is posed. It also knows its muscle (muscle: the index in GROUPS of
ecorche/muscles.py), so the colours need no picture and their edges are sharp at any size.
"""

import argparse
import sys
import time
from pathlib import Path

import bpy
import numpy as np
from mathutils.bvhtree import BVHTree
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
import skin  # noqa: E402

REACH = 0.006  # as far as a better triangle than the nearest may be, in metres


def vectors(data, key, n):
	x = np.empty(n * 3, np.float32)
	data.foreach_get(key, x)
	return x.reshape(-1, 3).astype(float)


def unit(x):
	return x / np.maximum(np.linalg.norm(x, axis=1, keepdims=True), 1e-12)


def frame(P, N, share):
	"""A point on each triangle and the axes there: preview.py works them out the same way from the posed body."""
	at = (share[:, :, None] * P).sum(axis=1)
	n = unit((share[:, :, None] * N).sum(axis=1))
	edge = P[:, 1] - P[:, 0]
	t = unit(edge - n * (edge * n).sum(axis=1, keepdims=True))
	return at, t, np.cross(n, t), n


def find_places(fine, body):
	co, normal = (vectors(x, k, len(fine.vertices)) for x, k in ((fine.vertices, 'co'), (fine.vertex_normals, 'vector')))
	P, N = (vectors(x, k, len(body.vertices)) for x, k in ((body.vertices, 'co'), (body.vertex_normals, 'vector')))
	tris = np.array([p.vertices[:] for p in body.polygons])
	tree = BVHTree.FromPolygons([Vector(p) for p in P], [tuple(map(int, t)) for t in tris])
	face, hit = np.zeros(len(co), int), np.zeros((len(co), 3))
	turned = 0
	for k, (p, n) in enumerate(zip(co, normal)):
		where, facing, i, _ = tree.find_nearest(p)
		if facing.dot(n) < 0.5:  # perhaps the other side of a fold
			turned += 1
			where, _, i, _ = min(tree.find_nearest_range(p, REACH), key=lambda h: h[3] + 0.004 * (1 - h[1].dot(n)), default=(where, None, i, 0))
		face[k], hit[k] = i, where
	corner = tris[face]
	a, b, c = (P[corner[:, k]] for k in range(3))
	u, v, w = b - a, c - a, hit - a
	uu, uv, vv, wu, wv = ((x * y).sum(axis=1) for x, y in ((u, u), (u, v), (v, v), (w, u), (w, v)))
	det = np.maximum(uu * vv - uv * uv, 1e-20)
	s, t = (vv * wu - uv * wv) / det, (uu * wv - uv * wu) / det
	share = np.clip(np.stack([1 - s - t, s, t], axis=1), 0, 1)
	share /= share.sum(axis=1, keepdims=True)
	at, *axes = frame(P[corner], N[corner], share)
	relief = np.stack([((co - at) * x).sum(axis=1) for x in axes], axis=1)
	for k in range(3):
		fine.attributes.new(f'corner_{k}', 'INT', 'POINT').data.foreach_set('value', corner[:, k].astype(np.int32))
	for name, value in (('share', share), ('relief', relief)):
		fine.attributes.new(name, 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', value.astype(np.float32).ravel())
	print(f'FINE stands off by {1000 * np.percentile(np.abs(relief), 99):.1f} mm at most places; {turned} looked for a better triangle')


ap = argparse.ArgumentParser()
ap.add_argument('--src', required=True)
ap.add_argument('--bones', required=True)
ap.add_argument('--muscles', required=True)
ap.add_argument('--out', required=True)
a = ap.parse_args(sys.argv[sys.argv.index('--') + 1:])
b = np.load(a.bones)
bpy.ops.wm.read_factory_settings(use_empty=True)
start = time.time()
obj = skin.load_body(a.src, float(b['metres']), float(b['floor']))
obj.name = obj.data.name = 'Fine'
m = np.load(a.muscles)
co = (m['v'] - [0, float(b['floor']), 0]) * float(b['metres'])
if not np.allclose(vectors(obj.data.vertices, 'co', len(obj.data.vertices)), co[:, [0, 2, 1]] * [1, -1, 1], atol=1e-4):
	sys.exit('FINE muscles.npz belongs to another mesh: run segment.py and muscles.py again')
obj.data.attributes.new('muscle', 'INT', 'POINT').data.foreach_set('value', m['vertex'].astype(np.int32))
skin.simplify_head(obj, finer=(len(obj.data.polygons) / 50000) ** 0.5)
obj.data.materials.clear()
with bpy.data.libraries.load(str(Path(a.out) / 'body.blend')) as (src, dst):
	dst.objects = ['Body']
find_places(obj.data, dst.objects[0].data)
bpy.data.objects.remove(dst.objects[0])
print(f'FINE {len(obj.data.polygons)} triangles in {time.time() - start:.0f} s')
bpy.data.orphans_purge(do_recursive=True)
bpy.ops.wm.save_as_mainfile(filepath=str(Path(a.out) / 'fine.blend'), compress=True)
