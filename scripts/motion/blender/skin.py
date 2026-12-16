"""Reduce the ecorche for the web, skin it to the character skeleton, and bake its detail.

    blender -b --factory-startup -P skin.py -- --src male_ecorche.OBJ --bones bones.npz --muscles muscles.npz --out build/ [--tris 50000] [--bake 2048]

Writes <out>/body.blend (object "Body": skinned mesh, UVs) and <out>/normal.png.
"""

import argparse
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.kdtree import KDTree

# No cap on bones per vertex: lats and armpits follow six or more, and dropping the smallest tears
# neighbouring vertices apart. The glTF exporter keeps the strongest four for web viewers.
MIN_WEIGHT = 0.002
# Half the width of the bending zone in metres: in the crook, and on the outside of the joint.
ELBOW, KNEE = (0.022, 0.045), (0.028, 0.065)
GROIN = 0.045


def smooth(x):
	x = np.clip(x, 0, 1)
	return x * x * (3 - 2 * x)


def load_body(path, metres, floor):
	bpy.ops.wm.obj_import(filepath=str(path))  # +Y up, facing +Z -> Blender's +Z up, facing -Y
	obj = bpy.context.selected_objects[0]
	bpy.context.view_layer.objects.active = obj
	bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
	me = obj.data
	co = np.empty(len(me.vertices) * 3, np.float32)
	me.vertices.foreach_get('co', co)
	co = co.reshape(-1, 3)
	co[:, 2] -= floor
	me.vertices.foreach_set('co', (co * metres).ravel())
	for p in me.polygons:
		p.use_smooth = True
	me.update()
	return obj


def neighbour_mean(x, i, j, degree):
	return np.stack([np.bincount(i, x[j, k], len(x)) for k in range(x.shape[1])], axis=1) / degree


def graph(me):
	e = np.empty(len(me.edges) * 2, np.int32)
	me.edges.foreach_get('vertices', e)
	e = e.reshape(-1, 2)
	i, j = np.concatenate([e, e[:, ::-1]]).T
	return i, j, np.maximum(np.bincount(i, minlength=len(me.vertices)), 1)[:, None]


def coordinates(me):
	co = np.empty(len(me.vertices) * 3, np.float32)
	me.vertices.foreach_get('co', co)
	return co.reshape(-1, 3).astype(float)


# Blender axes, metres, for the 1.85 m body.
HEAD_CENTRE = np.array([0.0, -0.022, 1.745])


def simplify_head(obj, out=None, finer=1.0):
	"""A plain mannequin head: the sculpted proportions without facial muscles, eyes, mouth and ears.

	The head is described by its radius in every direction from its centre. That radius, without the
	ears, is blurred, and the skin is relaxed onto the result. `finer`: how much shorter the edges of this mesh are
	than those of the reduced one; relaxing as far takes the square of that in rounds.
	"""
	me = obj.data
	bm = bmesh.new()
	bm.from_mesh(me)
	seen, loose = set(), []
	for v in bm.verts:
		if v in seen:
			continue
		stack, shell = [v], []
		seen.add(v)
		while stack:
			a = stack.pop()
			shell.append(a)
			for e in a.link_edges:
				n = e.other_vert(a)
				if n not in seen:
					seen.add(n)
					stack.append(n)
		if len(shell) < 1000 * finer ** 2:
			loose += shell
	bmesh.ops.delete(bm, geom=loose, context='VERTS')  # the eyeballs
	filled = bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0)['faces']
	uv = bm.loops.layers.uv.active
	for f in filled:
		for l in f.loops:
			near = next((k for k in l.vert.link_loops if k.face not in filled), None)
			if near:
				l[uv].uv = near[uv].uv
		f.smooth = True
	bmesh.ops.triangulate(bm, faces=filled)
	bm.to_mesh(me)
	bm.free()

	co = coordinates(me)
	mask = head_mask(co)
	head = mask > 0
	rel = co - HEAD_CENTRE
	r = np.linalg.norm(rel, axis=1)
	d = rel / r[:, None]
	ears = (np.abs(co[:, 0]) > 0.064) & (co[:, 2] > 1.67) & (co[:, 2] < 1.815) & (co[:, 1] > -0.060) & (co[:, 1] < 0.055)
	src = head & ~ears
	if finer > 1:  # as many as the reduced mesh has: they are compared each with each
		src &= np.random.default_rng(0).random(len(co)) < finer ** -2
	# In each direction only the outermost skin counts: not the inside of nostrils, lips and lids.
	near = d[src] @ d[src].T
	outer = r[src] > np.where(near > np.cos(np.radians(4)), r[src], 0).max(axis=1) - 0.006
	sd, sr = d[src][outer], r[src][outer]
	crowd = (sd @ sd.T > np.cos(np.radians(5))).sum(axis=1)  # the face has more points than the skull

	def radius(direction):
		w = np.exp((direction @ sd.T - 1) / np.radians(10.5) ** 2) / crowd
		return (w * sr).sum(axis=1) / w.sum(axis=1)

	def radii(direction):
		return np.concatenate([radius(part) for part in np.array_split(direction, len(direction) // 4000 + 1)])

	i, j, degree = graph(me)
	if finer > 1:  # only the head and what it hangs on, which keeps the many rounds short
		near = np.zeros(len(co), bool)
		near[head] = near[j[head[i]]] = True
		keep = near[i] & near[j]
		i, j = i[keep], j[keep]
	x = co.copy()
	every = round(8 * finer ** 2)
	for k in range(20 * every):
		mean = neighbour_mean(x, i, j, degree)
		x[head] += 0.7 * (mean - x)[head]
		if k % every == every - 1:
			q = x[head] - HEAD_CENTRE
			q /= np.linalg.norm(q, axis=1, keepdims=True)
			x[head] = HEAD_CENTRE + q * radii(q)[:, None] * mask[head, None] + (x[head] - HEAD_CENTRE) * (1 - mask[head, None])
	for _ in range(round(6 * finer ** 2)):
		x[head] += 0.5 * (neighbour_mean(x, i, j, degree) - x)[head]
	co = co + (x - co) * mask[:, None]
	me.vertices.foreach_set('co', co.astype(np.float32).ravel())
	me.update()
	if not out:
		round_off(me)
		return
	# Its baked detail has to go too: ecorche/plain_head.py paints these triangles flat.
	layer = me.uv_layers.active.data
	tris = [[tuple(layer[l].uv) for l in p.loop_indices] for p in me.polygons if min(mask[list(p.vertices)]) > 0.3]
	np.savez_compressed(out / 'head_uv.npz', uv=np.array([t for t in tris if len(t) == 3], np.float32))


def head_mask(co):
	"""Everything above the line from the chin to the nape, easing in over 3 cm."""
	return smooth((co[:, 2] - (1.598 + (co[:, 1] + 0.10) * 0.50)) / 0.03)


def round_off(me):
	"""Close up, the insides of ears, nostrils and mouth still show on the plain head as pinholes and dimples: they are squashed into a few points.
	Cut those out, even out the mesh, and lay all of it on the same shape without them."""
	co = coordinates(me)
	some = np.nonzero(head_mask(co) > 0.05)[0]
	some = np.random.default_rng(1).choice(some, min(6000, len(some)), replace=False)
	d = co[some] - HEAD_CENTRE
	d = np.concatenate([d, d * [-1, 1, 1]])  # the same on both sides
	r = np.linalg.norm(d, axis=1)
	d /= r[:, None]
	crowd = (d @ d.T > np.cos(np.radians(5))).sum(axis=1)

	def radii(q):
		out = []
		for part in np.array_split(q, len(q) // 2000 + 1):
			w = np.exp((part @ d.T - 1) / np.radians(8) ** 2) / crowd
			out.append((w * r).sum(axis=1) / w.sum(axis=1))
		return np.concatenate(out)

	for cut in (False, True, True, True):
		bm = bmesh.new()
		bm.from_mesh(me)
		bm.verts.ensure_lookup_table()
		top = {bm.verts[k] for k in np.nonzero(head_mask(coordinates(me)) > 0.9)[0]}
		if cut:
			centre = Vector(HEAD_CENTRE)
			bad = {v for f in bm.faces if top.issuperset(f.verts) and (f.calc_area() < 1e-9 or f.normal.dot((f.calc_center_median() - centre).normalized()) < 0.5) for v in f.verts}
			bmesh.ops.delete(bm, geom=list(bad), context='VERTS')
			rim = [e for e in bm.edges if e.is_boundary and all(v in top for v in e.verts)]
			made = bmesh.ops.triangulate(bm, faces=bmesh.ops.holes_fill(bm, edges=rim, sides=0)['faces'])['faces']
			bmesh.ops.recalc_face_normals(bm, faces=list({f for m in made for v in m.verts for f in v.link_faces}))
			for f in made:
				f.smooth = True
		else:
			bmesh.ops.remove_doubles(bm, verts=list(top), dist=0.0006)
		bm.to_mesh(me)
		bm.free()
		co = coordinates(me)
		mask = head_mask(co)
		whole = mask > 0.5
		i, j, degree = graph(me)
		keep = whole[i]
		i, j = i[keep], j[keep]
		for _ in range(5):
			for _ in range(60):
				co[whole] += (0.7 * mask[:, None] * (neighbour_mean(co, i, j, degree) - co))[whole]
			q = co[whole] - HEAD_CENTRE
			far = np.linalg.norm(q, axis=1, keepdims=True)
			q /= far
			share = smooth(2 * mask[whole, None] - 1)
			co[whole] = HEAD_CENTRE + q * (share * radii(q)[:, None] + (1 - share) * far)
		me.vertices.foreach_set('co', co.astype(np.float32).ravel())
		me.update()


def glute_groups(obj, muscle):
	"""A flat shape and a soft-rimmed vertex group for each glute: preview.py uses them where a hip bends."""
	me = obj.data
	co = coordinates(me)
	i, j, degree = graph(me)
	share = (muscle == 'glutes').astype(float)[:, None]
	for _ in range(6):  # a little past the muscle, over the fold of the thigh
		share = np.maximum(share, 0.97 * neighbour_mean(share, i, j, degree))
	share = (share > 0.1).astype(float)
	for _ in range(14):
		share = neighbour_mean(share, i, j, degree)
	# The flat shape: towards the surface that spans the muscle from its rim, like a drum skin. Both the
	# distance and the direction are blurred, so the fine relief moves along without being bent or torn.
	x = co.copy()
	inside = share[:, 0] > 0.35
	for _ in range(2500):
		x[inside] = neighbour_mean(x, i, j, degree)[inside]
	normal = np.array([v.normal[:] for v in me.vertices])
	for _ in range(60):
		normal = neighbour_mean(normal, i, j, degree)
	normal /= np.maximum(np.linalg.norm(normal, axis=1, keepdims=True), 1e-9)
	depth = np.clip(((co - x) * normal).sum(axis=1, keepdims=True), 0, None)
	for _ in range(60):
		depth = neighbour_mean(depth, i, j, degree)
	print('SKIN glutes sink by up to %.1f cm' % (depth.max() * 100))
	obj.shape_key_add(name='Basis')
	for s, side in (('left', 1), ('right', -1)):
		g = obj.vertex_groups.new(name=f'glute_{s}')
		half = smooth(0.5 + side * co[:, 0] / 0.03)
		w = share[:, 0] * half
		flat = co - depth * normal * half[:, None]
		obj.shape_key_add(name=f'flat_{s}').data.foreach_set('co', flat.astype(np.float32).ravel())
		for v in np.nonzero(w > 0.01)[0]:
			g.add([int(v)], float(w[v]), 'REPLACE')


def build_armature(b):
	data = bpy.data.armatures.new('Skeleton')
	arm = bpy.data.objects.new('Skeleton', data)
	bpy.context.scene.collection.objects.link(arm)
	bpy.context.view_layer.objects.active = arm
	bpy.ops.object.mode_set(mode='EDIT')
	v = lambda p: Vector((p[0], -p[2], p[1]))
	names = [str(n) for n in b['names']]
	for n, h, t in zip(names, b['rest_joints'], b['tails']):
		e = data.edit_bones.new(n)
		e.head, e.tail = v(h), v(t)
		e.use_deform = not n.endswith(('_0', '_half', '_full'))
	for n, p in zip(names, b['parents']):
		if p >= 0:
			data.edit_bones[n].parent = data.edit_bones[names[p]]
	bpy.ops.object.mode_set(mode='OBJECT')
	return arm, names


def weights(obj, names):
	W = np.zeros((len(obj.data.vertices), len(names)), np.float32)
	col = {g.index: names.index(g.name) for g in obj.vertex_groups if g.name in names}
	for vert in obj.data.vertices:
		for g in vert.groups:
			if g.group in col:
				W[vert.index, col[g.group]] = g.weight
	return W


# Muscles of the trunk that an arm never pulls along, and those of the arm the trunk never holds back.
STAYS = ('serratus', 'obliques', 'abdominals', 'erector spinae', 'glutes')
LIMB = ('biceps', 'triceps', 'brachioradialis', 'forearms')
HEADS = ('anterior deltoids', 'lateral deltoids', 'rear deltoids')


def anatomy(W, co, b, names, muscle):
	"""Correct the automatic weights with what each muscle is attached to.

	In the A-pose the arm hangs close to the ribs, so distance alone ties them together.
	"""
	W = W.copy()
	is_arm = np.array([n.split('_', 1)[-1].startswith(('shoulder', 'elbow', 'wrist', 'thumb', 'index', 'middle', 'ring', 'little')) for n in names])
	spine = np.array([n.startswith(('pelvis', 'spine', 'neck')) for n in names])
	W[np.ix_(np.isin(muscle, STAYS), is_arm)] = 0
	W[np.ix_(np.isin(muscle, LIMB), ~is_arm)] = 0
	W[np.ix_(np.isin(muscle, HEADS), spine)] *= 0.3
	# Pecs, lats and cuff cross the joint: the arm's hold fades with distance from where they insert.
	far = np.full(len(co), 1e9)
	for s in ('left', 'right'):
		k = names.index(f'{s}_shoulder')
		a, d = b['rest_joints'][k], 0.35 * (b['tails'][k] - b['rest_joints'][k])
		t = np.clip((co - a) @ d / (d @ d), 0, 1)
		far = np.minimum(far, np.linalg.norm(co - a - t[:, None] * d, axis=1))
	cross = np.isin(muscle, ('pectorals', 'lats', 'rotator cuff', 'traps'))
	W[np.ix_(cross, is_arm)] *= (1 - smooth((far[cross] - 0.03) / 0.24))[:, None]
	empty = W.sum(axis=1) < 1e-4
	W[empty, names.index('spine3')] = 1
	return W / W.sum(axis=1, keepdims=True)


def relax(W, edges, names, rounds=60):
	"""Diffuse the weights along the surface. Automatic weights are ragged where skin
	folds (the armpits), which shows as torn muscle as soon as the arm goes up. The
	hands are left alone: fingers are too thin to share weights."""
	hand = [i for i, n in enumerate(names) if n.endswith(('_wrist', '_1', '_2', '_3'))]
	fixed = W[:, hand].sum(axis=1)
	# The trunk and shoulders get all rounds, the limbs progressively fewer.
	trunk = [i for i, n in enumerate(names) if n.startswith(('pelvis', 'spine')) or n.endswith(('_collar', '_shoulder', '_hip'))]
	amount = (0.15 + 0.85 * smooth(W[:, trunk].sum(axis=1) * 1.5)) * (1 - smooth(fixed * 3))
	i, j = np.concatenate([edges, edges[:, ::-1]]).T
	degree = np.bincount(i, minlength=len(W))[:, None]
	for _ in range(rounds):
		mean = np.zeros_like(W)
		np.add.at(mean, i, W[j])
		W = W + (0.6 * amount[:, None]) * (mean / np.maximum(degree, 1) - W)
	return W / W.sum(axis=1, keepdims=True)


def bend_joints(W, co, b, names):
	"""Where one half of a limb ends and the other begins, at elbows and knees. Automatic weights fade over a
	hand's width, so a bent joint collapses to a thin point. In the crook the border is a sharp crease, and both
	muscle bellies keep their thickness and meet there. On the outside it is wide, with the half-way helper in
	the middle, which keeps elbow and kneecap round."""
	unit = lambda x: x / np.linalg.norm(x)
	at = lambda n: b['rest_joints'][names.index(n)]
	for s in ('left', 'right'):
		for upper, joint, end, (crease, outside) in (('shoulder', 'elbow', 'wrist', ELBOW), ('hip', 'knee', 'ankle', KNEE)):
			up, low, mid = (names.index(f'{s}_{n}') for n in (upper, joint, f'{joint}_half'))
			S, E, H = (at(f'{s}_{n}') for n in (upper, joint, end))
			u, f = unit(E - S), unit(H - E)
			across = unit(u + f)
			if joint == 'elbow':
				crook = unit(f - u)
			else:  # sculpted nearly straight: the hollow of the knee is simply behind
				crook = np.array([0.0, 0.0, -1.0])
				crook = unit(crook - (crook @ across) * across)
			d = co - E
			reach = crease + (outside - crease) * smooth(0.5 - (d @ crook) / 0.05)
			k = np.clip(0.5 + d @ across / (2 * reach), 0, 1)
			total = W[:, up] + W[:, low]
			W[:, up] = total * np.clip(1 - 2 * k, 0, 1)
			W[:, mid] = total * (1 - np.abs(2 * k - 1))
			W[:, low] = total * np.clip(2 * k - 1, 0, 1)


def crease_hips(W, co, b, names):
	"""Where the thigh ends and the belly begins: along the groin, from the hip bone down to the pubis.
	Automatic weights let the thigh hold the waist too, which caves in when the leg comes up. Behind, the
	glutes do cross the joint: there the automatic weights stay, up to the top of the hip bone."""
	hips = [names.index(f'{s}_hip') for s in ('left', 'right')]
	trunk = [i for i, n in enumerate(names) if n.startswith(('pelvis', 'spine'))]
	H = b['rest_joints'][hips[0]]
	x, y, z = np.abs(co[:, 0]), co[:, 1] - H[1], co[:, 2] - H[2]
	hold, rest = W[:, hips].sum(axis=1), W[:, trunk].sum(axis=1)
	# Below this line is thigh. It levels off at the hip bone.
	line = np.interp(x, (0.0, 0.02, 0.13, 0.2), (-0.045, -0.04, 0.075, 0.085))
	# Only the groin itself creases. Round the outside of the hip the skin stretches over a wide area.
	front = smooth((z - 0.01) / 0.07) * (1 - smooth((x - 0.09) / 0.07))
	crisp = smooth(0.5 + (line - y) / (2 * GROIN))
	soft = hold * (1 - smooth((y - 0.03) / 0.27))
	total = hold + rest
	new = total * crisp * front + np.minimum(soft, total) * (1 - front)
	# Between the legs both thighs and the pelvis share the skin; a crease there would push it out.
	between = (1 - smooth((x - 0.015) / 0.045)) * smooth((0.0 - y) / 0.05)
	new = new * (1 - between) + np.minimum(hold, total) * between
	near = (np.abs(y) < 0.4) & (total > 1e-4)
	# Vertices that only one of the two held get the other's share from the nearest bone.
	side = np.where(co[:, 0] >= 0, 0, 1)
	for k in np.nonzero(near)[0]:
		if hold[k] > 1e-4:
			W[k, hips] *= new[k] / hold[k]
		else:
			W[k, hips[side[k]]] = new[k]
		if rest[k] > 1e-4:
			W[k, trunk] *= (total[k] - new[k]) / rest[k]
		else:
			W[k, names.index('pelvis')] += total[k] - new[k]


def spread_twist(W, co, b, names):
	"""Hand the near ends of the upper arm and forearm to their twist helpers."""
	i = names.index
	head, tail = b['rest_joints'], b['tails']
	for s in ('left', 'right'):
		def along(n):
			a, d = head[i(n)], tail[i(n)] - head[i(n)]
			return (co - a) @ d / (d @ d)
		S = W[:, i(f'{s}_shoulder')].copy()
		t = along(f'{s}_shoulder')
		# 0: no twist, 1: half, 2: all of it. The upper arm turns as a whole, biceps included; the
		# deltoid takes up the difference.
		k = 2 * smooth((t + 0.02) / 0.75)
		W[:, i(f'{s}_shoulder_0')] = S * np.clip(1 - k, 0, 1)
		W[:, i(f'{s}_shoulder_half')] = S * (1 - np.abs(1 - k))
		W[:, i(f'{s}_shoulder')] = S * np.clip(k - 1, 0, 1)
		E = W[:, i(f'{s}_elbow')].copy()
		k = 2 * smooth((along(f'{s}_elbow') - 0.1) / 0.9)
		W[:, i(f'{s}_elbow_0')] = E * np.clip(1 - k, 0, 1)
		W[:, i(f'{s}_elbow')] = E * (1 - np.abs(1 - k))
		W[:, i(f'{s}_elbow_full')] = E * np.clip(k - 1, 0, 1)


def store(obj, W, names):
	W = np.where(W < MIN_WEIGHT, 0, W)
	W = W / np.maximum(W.sum(axis=1, keepdims=True), 1e-9)
	obj.vertex_groups.clear()
	groups = [obj.vertex_groups.new(name=n) for n in names]
	for v, j in zip(*np.nonzero(W)):
		groups[j].add([int(v)], float(W[v, j]), 'REPLACE')
	# Where preview.py restores the sculpted shape after bending. Not the hands and feet (a fist would
	# shrink) nor the head (nothing bends there).
	rigid = [i for i, n in enumerate(names) if n.endswith(('_wrist', '_elbow_full', '_1', '_2', '_3', '_foot', '_ankle')) or n == 'head']
	soft = 1 - smooth(W[:, rigid].sum(axis=1) * 2)
	# Full strength on the trunk and around shoulders and hips; elbows and knees would shrink to a point.
	limb = [i for i, n in enumerate(names) if n.endswith(('_elbow', '_elbow_0', '_elbow_half', '_knee', '_knee_half'))]
	soft *= 1 - 0.85 * smooth(W[:, limb].sum(axis=1) * 3)
	group = obj.vertex_groups.new(name='soft')
	for v in np.nonzero(soft > 0.01)[0]:
		group.add([int(v)], float(soft[v]), 'REPLACE')


def bake(hi, lo, size, path):
	scene = bpy.context.scene
	scene.render.engine = 'CYCLES'
	scene.cycles.samples = 1
	scene.render.bake.use_selected_to_active = True
	scene.render.bake.cage_extrusion = 0.0025
	scene.render.bake.max_ray_distance = 0.006
	scene.render.bake.margin = 8
	img = bpy.data.images.new('normal', size, size, is_data=True)
	mat = bpy.data.materials.new('bake')
	mat.use_nodes = True
	node = mat.node_tree.nodes.new('ShaderNodeTexImage')
	node.image = img
	mat.node_tree.nodes.active = node
	lo.data.materials.clear()
	lo.data.materials.append(mat)
	bpy.ops.object.select_all(action='DESELECT')
	hi.select_set(True)
	lo.select_set(True)
	bpy.context.view_layer.objects.active = lo
	bpy.ops.object.bake(type='NORMAL')
	img.filepath_raw = str(path)
	img.file_format = 'PNG'
	img.save()
	lo.data.materials.clear()


def main():
	ap = argparse.ArgumentParser()
	ap.add_argument('--src', required=True)
	ap.add_argument('--bones', required=True)
	ap.add_argument('--muscles', required=True)
	ap.add_argument('--out', required=True)
	ap.add_argument('--tris', type=int, default=50000)
	ap.add_argument('--bake', type=int, default=0, help='normal map size; 0 skips the bake')
	a = ap.parse_args(sys.argv[sys.argv.index('--') + 1:])
	out = Path(a.out)
	b = dict(np.load(a.bones))
	bpy.ops.wm.read_factory_settings(use_empty=True)
	hi = load_body(a.src, float(b['metres']), float(b['floor']))
	lo = hi.copy()
	lo.data = hi.data.copy()
	lo.name = 'Body'
	bpy.context.scene.collection.objects.link(lo)
	bpy.ops.object.select_all(action='DESELECT')
	lo.select_set(True)
	bpy.context.view_layer.objects.active = lo
	mod = lo.modifiers.new('Decimate', 'DECIMATE')
	mod.ratio = a.tris / len(lo.data.polygons)
	bpy.ops.object.modifier_apply(modifier=mod.name)
	print('SKIN tris', len(lo.data.polygons), 'verts', len(lo.data.vertices))
	if a.bake:
		bake(hi, lo, a.bake, out / 'normal.png')
	bpy.data.objects.remove(hi)
	simplify_head(lo, out)

	arm, names = build_armature(b)
	bpy.ops.object.select_all(action='DESELECT')
	lo.select_set(True)
	arm.select_set(True)
	bpy.context.view_layer.objects.active = arm
	bpy.ops.object.parent_set(type='ARMATURE_AUTO')
	W = weights(lo, names)
	co = np.array([(v.co.x, v.co.z, -v.co.y) for v in lo.data.vertices])
	missing = W.sum(axis=1) < 1e-4
	print('SKIN verts without heat weights:', int(missing.sum()))
	if missing.any():
		# Loose shells (the eyes) and the odd stray vertex: copy the nearest skinned vertex.
		ok = np.nonzero(~missing)[0]
		tree = KDTree(len(ok))
		for k in ok:
			tree.insert(co[k], int(k))
		tree.balance()
		for k in np.nonzero(missing)[0]:
			W[k] = W[tree.find(co[k])[1]]
	W /= W.sum(axis=1, keepdims=True)
	m = np.load(a.muscles)
	src = (m['v'] - [0, float(b['floor']), 0]) * float(b['metres'])
	tree = KDTree(len(src))
	for k, p in enumerate(src):
		tree.insert(p, k)
	tree.balance()
	muscle = m['names'][m['vertex'][[tree.find(p)[1] for p in co]]]
	edges = np.array([e.vertices[:] for e in lo.data.edges])
	W = relax(anatomy(W, co, b, names, muscle), edges, names, 80)
	W = relax(anatomy(W, co, b, names, muscle), edges, names, 60)
	crease_hips(W, co, b, names)
	bend_joints(W, co, b, names)
	spread_twist(W, co, b, names)
	store(lo, W, names)
	glute_groups(lo, muscle)
	lo.modifiers.clear()
	lo.parent = None
	bpy.data.objects.remove(arm)
	bpy.data.orphans_purge(do_recursive=True)
	bpy.ops.wm.save_as_mainfile(filepath=str(out / 'body.blend'))


if __name__ == '__main__':
	main()
