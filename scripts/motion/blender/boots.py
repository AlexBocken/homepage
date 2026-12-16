"""Turns the downloaded scan of a hiking boot into a light pair in the look of our equipment, fitted to the body's feet.

    blender -b --factory-startup --disable-autoexec -P blender/boots.py

Reads motion-assets/equipment/unpacked/boots/ and writes motion-assets/equipment/source/boots.blend, both gitignored.

The scan is one right boot of 500,000 triangles in one piece (not a pair), 53 units long, lying on its side. The left boot is
its mirror image. Its texture only serves to tell sole, textile and laces apart; then it is dropped, logos included.
The pair is saved where the feet are in the body's sculpted pose, with a vertex group per bone (lib/character.py), so
the body's own armature moves it. The measures other code needs are in lib/soles.py.
"""

from __future__ import annotations

import math
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(HERE))
from lib.soles import BOOT_SOLE as SOLE  # noqa: E402

EQUIPMENT = HERE.parents[1] / 'motion-assets' / 'equipment'
SOURCE, OUT = EQUIPMENT / 'unpacked' / 'boots', EQUIPMENT / 'source' / 'boots.blend'
FACES = 18000  # per boot
LENGTH = 0.310  # of the sole: EU 43 to 44, for a foot of 27.3 cm
PITCH = 6.64  # degrees the scan is tipped against the ground it would stand on
# In the pose the body was sculpted in, in Blender's axes (it faces -Y): where the left boot's heel goes, which way its foot
# points, and how far the shaft is bent inwards to stand around the shin.
HEEL = np.array([0.163, 0.1315])
SHAFT = -0.010
TOES_OUT = 15.0
SKEW = 8.0  # degrees the scanned sole is turned against the scan's own axis
MATERIALS = ('frame', 'rubber', 'boot_textile', 'boot_laces')  # by the labels of `parts`; blender/equipment.py colours them
UPPER, TREAD, TEXTILE, LACES = range(4)
# Embossed or printed names on the scan: (y, z) boxes on its outer side.
LOGOS = (((-2.6, 5.2), (2.2, 7.0)), ((-0.6, 4.9), (-2.4, 1.6)))


def read():
	"""Points with toes to -Y and the sole down, in the scan's units, triangles, and the texture's colour per triangle."""
	bpy.ops.wm.read_factory_settings(use_empty=True)
	bpy.ops.import_scene.fbx(filepath=str(SOURCE / 'source' / 'Lowa.fbx'), use_anim=False, use_custom_props=False)
	o = next(o for o in bpy.context.scene.objects if o.type == 'MESH')
	me = o.data
	co, f, uv = np.empty(3 * len(me.vertices)), np.empty(len(me.loops), int), np.empty(2 * len(me.loops))
	me.vertices.foreach_get('co', co)
	me.loops.foreach_get('vertex_index', f)
	me.uv_layers[0].data.foreach_get('uv', uv)
	m = np.array(o.matrix_world)
	co = co.reshape(-1, 3) @ m[:3, :3].T + m[:3, 3]
	co = np.stack([co[:, 2], -co[:, 1], co[:, 0]], axis=1)
	a = math.radians(PITCH)
	co = co @ np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]]).T
	img = bpy.data.images.load(str(SOURCE / 'textures' / 'c.jpg'))
	img.colorspace_settings.name = 'Non-Color'
	w, h = img.size
	px = np.empty(w * h * 4, np.float32)
	img.pixels.foreach_get(px)
	at = uv.reshape(-1, 3, 2).mean(axis=1)
	colour = px.reshape(h, w, 4)[np.clip((at[:, 1] * h).astype(int), 0, h - 1), np.clip((at[:, 0] * w).astype(int), 0, w - 1), :3]
	return co, f.reshape(-1, 3), colour


def edges(f):
	return np.unique(np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), axis=1), axis=0)


def mean(x, e):
	"""The average of every point's neighbours."""
	i, j = np.concatenate([e, e[:, ::-1]]).T
	degree = np.maximum(np.bincount(i, minlength=len(x)), 1)[:, None]
	return np.stack([np.bincount(i, x[j, k], len(x)) for k in range(x.shape[1])], axis=1) / degree


def parts(co, f, colour):
	"""What each triangle belongs to, from its colour and place."""
	# The colour of weave, dirt and highlights evened out; less so for the thin laces.
	e = edges(f)
	at = np.stack([np.bincount(f.ravel(), np.repeat(colour[:, k], 3), len(co)) for k in range(3)], axis=1) / np.bincount(f.ravel(), minlength=len(co))[:, None]
	near = at
	for k in range(24):
		at = mean(at, e)
		if k == 1:
			near = at
	c = co[f].mean(axis=1)
	y, z = c[:, 1], c[:, 2] - co[:, 2].min()
	r, g, b = at[f].mean(axis=1).T
	label = np.full(len(f), UPPER)
	label[(b - r > 0.015) & (z > 8)] = TEXTILE
	label[(z > 26) & (b - r > -0.02)] = TEXTILE
	# Laces: dark cords over the tongue, in front of a line that leans back with the shaft.
	front = (y < np.interp(z, [13, 17, 22, 30, 40], [-13, -8, -4, -4.5, -5])) & (y > -27) & (z > 12.5) & ((z > 21) | ((c[:, 0] > 7.5) & (c[:, 0] < 17)))
	label[front & (near[f].mean(axis=1).max(axis=1) < 0.35)] = LACES
	label[(r - b > 0.08) & (r > 1.10 * g) & (z < np.interp(y, [-36, -30, -20, 10, 14, 18], [9, 6, 3.5, 3.5, 7, 7]))] = TREAD
	label[z < 1.5] = TREAD
	return label


def smooth_out(co, f, where, rounds=600):
	"""Iron the surface inside `where` flat; its rim stays."""
	e = edges(f)
	e = e[where[e].any(axis=1)]
	for _ in range(rounds):
		co = np.where(where[:, None], mean(co, e), co)
	return co


def mesh(name, co, faces):
	me = bpy.data.meshes.new(name)
	me.from_pydata(co.tolist(), [], [tuple(int(i) for i in f) for f in faces])
	return me


def decimate(co, f, faces):
	me = mesh('scan', co, f)
	o = bpy.data.objects.new('scan', me)
	bpy.context.scene.collection.objects.link(o)
	m = o.modifiers.new('fewer', 'DECIMATE')
	m.ratio = faces / len(f)
	m.use_collapse_triangulate = True
	e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
	co, f = np.array([v.co for v in e.vertices]), np.array([p.vertices[:] for p in e.polygons])
	bpy.data.objects.remove(o)
	return co, f


def seen(co, f, deep=10.5):
	"""Triangles that aren't deep inside. The lining stays down to `deep` below the opening; from there everything goes that
	hardly sees out and hangs together with the insole. (The scan has holes between lining and laces, so neither test does alone.)"""
	c = co[f].mean(axis=1)
	z = c[:, 2] - co[:, 2].min()
	rim = np.interp(c[:, 1], [-12, 0, 15], [35, 32, 26])  # the opening, which falls towards the heel
	tree = BVHTree.FromPolygons([Vector(p) for p in co], f.tolist())
	n = np.cross(co[f[:, 1]] - co[f[:, 0]], co[f[:, 2]] - co[f[:, 0]])
	n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
	dirs = np.random.default_rng(1).normal(size=(48, 3))
	dirs /= np.linalg.norm(dirs, axis=1, keepdims=True)
	low = [i for i in np.flatnonzero((z < rim - deep) & (z > 4))
		if sum(d @ n[i] > 0.05 and tree.ray_cast(Vector(c[i] + 0.01 * n[i]), Vector(d))[0] is None for d in dirs) < 7]
	low = np.array(low)
	start = tree.ray_cast(Vector((10.2, 5.0, co[:, 2].min() + 20)), Vector((0, 0, -1)))[2]
	group = np.arange(len(co))
	e = edges(f[low])
	while True:
		m = np.minimum(group[e[:, 0]], group[e[:, 1]])
		new = group.copy()
		np.minimum.at(new, e.T, np.stack([m, m]))
		if (new == group).all():
			break
		group = new
	inside = np.zeros(len(f), bool)
	inside[low] = group[f[low, 0]] == group[f[start, 0]]
	return ~inside


def largest(co, f, close=True):
	"""The biggest piece, its holes filled."""
	bm = bmesh.new()
	bm.from_mesh(mesh('cut', co, f))
	todo, pieces = set(bm.faces), []
	while todo:
		piece, edge = set(), [todo.pop()]
		while edge:
			x = edge.pop()
			piece.add(x)
			for q in x.edges:
				for y in q.link_faces:
					if y in todo:
						todo.remove(y)
						edge.append(y)
		pieces.append(piece)
	pieces.sort(key=len)
	bmesh.ops.delete(bm, geom=[x for p in pieces[:-1] for x in p], context='FACES')
	if close:
		bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0)
		bmesh.ops.triangulate(bm, faces=bm.faces[:])
	bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
	bm.verts.index_update()
	out = np.array([v.co for v in bm.verts]), np.array([[v.index for v in x.verts] for x in bm.faces])
	bm.free()
	return out


def relabel(co, f, scan, scan_f, label, rounds=2):
	"""The labels of the nearest scanned triangles, by majority, then without lone ones."""
	tree = BVHTree.FromPolygons([Vector(p) for p in scan], scan_f.tolist())
	c = co[f]
	votes = np.zeros((len(f), 4))
	for w in ((1, 1, 1), (4, 1, 1), (1, 4, 1), (1, 1, 4)):
		at = np.einsum('k,nkj->nj', np.array(w) / sum(w), c)
		for i, p in enumerate(at):
			votes[i, label[tree.find_nearest(Vector(p))[2]]] += 1
	edge = {}
	for i, t in enumerate(f):
		for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])):
			edge.setdefault((min(a, b), max(a, b)), []).append(i)
	pairs = np.array([p for p in edge.values() if len(p) == 2])
	i, j = np.concatenate([pairs, pairs[:, ::-1]]).T
	for _ in range(rounds):
		near = np.stack([np.bincount(i, votes[j, k], len(f)) for k in range(4)], axis=1)
		votes = 0.5 * votes + near / 3
	return votes.argmax(axis=1)


def step(x):
	x = np.clip(x, 0, 1)
	return x * x * (3 - 2 * x)


def lining(co, f, kind):
	"""The inside of the shaft is textile: there the surface faces the shin."""
	c = co[f].mean(axis=1)
	n = np.cross(co[f[:, 1]] - co[f[:, 0]], co[f[:, 2]] - co[f[:, 0]])
	to = np.array([0.178, 0.066]) - c[:, :2]
	inward = (n[:, :2] * to).sum(1) > 0.3 * np.linalg.norm(n, axis=1) * np.linalg.norm(to, axis=1)
	return np.where(inward & (c[:, 2] > 0.04) & (np.linalg.norm(to, axis=1) < 0.075) & (kind != LACES), TEXTILE, kind)


def place(co):
	"""Right boot of the scan -> left boot of the body: metres, true size, in the pose the body was sculpted in."""
	low = co[:, 2] < co[:, 2].min() + 8  # the sole; the loop at the heel sticks out further
	size = LENGTH / np.ptp(co[low, 1])
	heel = co[low & (co[:, 1] > co[low, 1].max() - 3)]
	out = (co - [heel[:, 0].mean(), co[low, 1].max(), co[:, 2].min()]) * [-size, size, size]
	a = math.radians(TOES_OUT + SKEW)
	turn = np.array([[math.cos(a), -math.sin(a)], [math.sin(a), math.cos(a)]])
	out[:, :2] = out[:, :2] @ turn.T + HEEL
	out[:, 2] -= SOLE
	out[:, 0] += SHAFT * step((out[:, 2] - 0.03) / 0.08)
	return out


def weights(co):
	"""Per bone: toes ahead of the ball, the foot, and the shin from the ankle up."""
	a = math.radians(TOES_OUT)
	ball = np.array([0.21499567, -0.05657781])  # the head of the bone left_foot
	ahead = (co[:, :2] - ball) @ np.array([math.sin(a), -math.cos(a)])
	toes = step((ahead + 0.048) / 0.055) * step((0.10 - co[:, 2]) / 0.03)
	shin = step((co[:, 2] - 0.055) / 0.085)
	return {'left_foot': toes, 'left_knee': (1 - toes) * shin, 'left_ankle': (1 - toes) * (1 - shin)}


def save(co, f, label):
	objs = []
	for side, sx in (('left', 1), ('right', -1)):
		me = mesh(f'boot_{side}', co * [sx, 1, 1], f if sx > 0 else f[:, ::-1])
		for name in MATERIALS:
			me.materials.append(bpy.data.materials.get(name) or bpy.data.materials.new(name))
		me.polygons.foreach_set('material_index', label)
		me.polygons.foreach_set('use_smooth', [True] * len(f))
		o = bpy.data.objects.new(f'boot_{side}', me)
		for bone, w in weights(co).items():
			g = o.vertex_groups.new(name=bone.replace('left', side))
			for i in np.flatnonzero(w > 1e-3):
				g.add([int(i)], float(w[i]), 'REPLACE')
		objs.append(o)
	OUT.parent.mkdir(exist_ok=True)
	bpy.data.libraries.write(str(OUT), set(objs), compress=True)


def main():
	co, f, colour = read()
	label = parts(co, f, colour)
	y, z = co[:, 1], co[:, 2]
	for (y0, y1), (z0, z1) in LOGOS:
		co = smooth_out(co, f, (co[:, 0] < 6) & (y > y0) & (y < y1) & (z > z0) & (z < z1))
	less, g = decimate(co, f, 60000)
	less, g = largest(less, g[seen(less, g)])
	less, g = decimate(less, g, FACES)
	less, g = largest(less, g, close=False)
	kind = relabel(less, g, co, f, label)
	boot = place(less)
	g = g[:, ::-1]  # it is mirrored
	kind = lining(boot, g, kind)
	save(boot, g, kind)
	print(f'boots: {len(g)} faces each, {np.bincount(kind)} of {MATERIALS}, {boot.min(0).round(3)} to {boot.max(0).round(3)} m -> {OUT}')


if __name__ == '__main__':
	main()
