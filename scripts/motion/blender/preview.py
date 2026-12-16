"""Headless Blender preview: mannequin + props from motion.npz, rendered per view, and motion.glb.

    blender -b --factory-startup -P preview.py -- --dir <clip dir> --spec <spec.json> [--size 720]

Writes <dir>/frames_<view>/####.png and <dir>/motion.glb. motion.py stitches the
frames into preview.mp4 and contact.png with ffmpeg.

The clip is +Y up and faces +Z (SMPL / glTF). Blender is +Z up, so a point
(x, y, z) becomes (x, -z, y): the body then faces -Y, Blender's "front".
Workbench, not EEVEE: a mannequin preview needs shape and contact, not lighting,
and Workbench renders headless anywhere without a GPU context.
"""

from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from equipment import Builder  # noqa: E402

C = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))  # clip (+Y up) -> Blender (+Z up)
C_INV = C.transposed()

# Capsule radius per bone (metres): a lean, athletic mannequin.
RADIUS = {
	'pelvis': 0.12, 'spine1': 0.125, 'spine2': 0.13, 'spine3': 0.125, 'neck': 0.05,
	'left_hip': 0.075, 'right_hip': 0.075, 'left_knee': 0.052, 'right_knee': 0.052,
	'left_ankle': 0.035, 'right_ankle': 0.035,
	'left_collar': 0.05, 'right_collar': 0.05, 'left_shoulder': 0.047, 'right_shoulder': 0.047,
	'left_elbow': 0.037, 'right_elbow': 0.037,
}
PRIMARY_CHILD = {
	'pelvis': 'spine1', 'spine1': 'spine2', 'spine2': 'spine3', 'spine3': 'neck',
	'neck': 'head', 'left_hip': 'left_knee', 'right_hip': 'right_knee',
	'left_knee': 'left_ankle', 'right_knee': 'right_ankle',
	'left_ankle': 'left_foot', 'right_ankle': 'right_foot',
	'left_collar': 'left_shoulder', 'right_collar': 'right_shoulder',
	'left_shoulder': 'left_elbow', 'right_shoulder': 'right_elbow',
	'left_elbow': 'left_wrist', 'right_elbow': 'right_wrist',
}


def v(p) -> Vector:
	return C @ Vector((float(p[0]), float(p[1]), float(p[2])))


def args():
	argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
	ap = argparse.ArgumentParser()
	ap.add_argument('--dir', required=True)
	ap.add_argument('--spec', required=True)
	ap.add_argument('--size', type=int, default=720)
	ap.add_argument('--no-render', action='store_true')
	ap.add_argument('--body', help='skinned character (body.blend) to use instead of the capsule mannequin')
	ap.add_argument('--equipment', help='equipment.blend to build machines from, instead of plain shapes')
	ap.add_argument('--no-glb', action='store_true', help='skip motion.glb')
	ap.add_argument('--studio', help='save a scene for the final render here, instead of rendering previews')
	ap.add_argument('--samples', type=int, default=64, help='studio: light samples per pixel')
	ap.add_argument('--step', type=int, default=1, help='render every n-th frame')
	return ap.parse_args(argv)


def material(name, rgb, metallic=0.0, roughness=0.5):
	m = bpy.data.materials.new(name)
	m.diffuse_color = (*rgb, 1.0)
	m.metallic = metallic
	m.roughness = roughness
	return m


def reset_scene():
	bpy.ops.wm.read_factory_settings(use_empty=True)


def build_armature(names, parents, rest, tails=None):
	arm_data = bpy.data.armatures.new('Skeleton')
	arm = bpy.data.objects.new('Skeleton', arm_data)
	bpy.context.scene.collection.objects.link(arm)
	bpy.context.view_layer.objects.active = arm
	bpy.ops.object.mode_set(mode='EDIT')
	idx = {n: i for i, n in enumerate(names)}
	for i, n in enumerate(names):
		b = arm_data.edit_bones.new(n)
		b.head = v(rest[i])
		if tails is not None:
			b.tail = v(tails[i])
		elif n in PRIMARY_CHILD:
			b.tail = v(rest[idx[PRIMARY_CHILD[n]]])
		elif n == 'head':
			b.tail = b.head + Vector((0, 0, 0.12))
		elif n.endswith('_foot'):
			b.tail = b.head + Vector((0, -0.06, 0))
		else:  # wrists: continue the forearm
			p = rest[parents[i]]
			d = (v(rest[i]) - v(p)).normalized()
			b.tail = b.head + d * 0.08
	for i, n in enumerate(names):
		if parents[i] >= 0:
			arm_data.edit_bones[n].parent = arm_data.edit_bones[names[parents[i]]]
	bpy.ops.object.mode_set(mode='OBJECT')
	return arm


GLUTE_FLAT = 0.8  # how far towards the flat shape at full bend
GLUTE_ROUNDS = 40  # then smooth the fold of the thigh
GLUTE_PULL = 0.5
HIP_SOFT = 0.14, 0.30  # metres from the hip joint within which the skin gives way fully, and up to where
HIP_ROUNDS = 200
DELT_REACH = 0.16  # metres from the middle of the deltoid to where nothing moves


def relax_glutes(obj):
	"""Standing, a glute is bunched up behind the hip. Bent, it is stretched between sacrum and thigh and
	lies flat: skin.py made that shape. On top, smooth the posed surface, the more the hip bends. Videos only, like the shape correction."""
	for s in ('left', 'right'):
		if f'glute_{s}' in obj.vertex_groups:
			m = obj.modifiers.new(f'Glute {s}', 'SMOOTH')
			m.vertex_group = f'glute_{s}'
			m.iterations = GLUTE_ROUNDS
			m.factor = 0.0


def key_glutes(obj, joints, names, flatten=GLUTE_FLAT):
	"""Drive it from the angle between trunk and thigh, frame by frame."""
	at = {n: joints[:, i] for i, n in enumerate(names)}
	trunk = at['spine1'] - at['pelvis']
	for s in ('left', 'right'):
		m = obj.modifiers.get(f'Glute {s}')
		if not m:
			continue
		flat = obj.data.shape_keys.key_blocks[f'flat_{s}']
		flat.slider_min = -2.0  # below zero it gets fuller than standing: somebody sits on it
		pull = GLUTE_PULL * min(max(flatten / GLUTE_FLAT, 0.3), 1.0)  # smoothing takes volume away
		thigh = at[f'{s}_knee'] - at[f'{s}_hip']
		cos = (trunk * thigh).sum(1) / np.linalg.norm(trunk, axis=1) / np.linalg.norm(thigh, axis=1)
		x = np.clip((160 - np.degrees(np.arccos(np.clip(cos, -1, 1)))) / 80, 0, 1)
		for t, f in enumerate(x * x * (3 - 2 * x)):
			flat.value = flatten * float(f)
			flat.keyframe_insert('value', frame=t + 1)
			m.factor = pull * float(f)
			m.keyframe_insert('factor', frame=t + 1)


def soften_hips(obj, skeleton, joints, names, amount):
	"""Bent far, the top of a thigh turns with it like a block, stands out past the pelvis and covers the glute. Let the skin round the hip give way instead:
	it is relaxed over the posed body, keeping its relief, the more the hip bends."""
	at = {n: joints[:, i] for i, n in enumerate(names)}
	trunk = at['spine1'] - at['pelvis']
	near, far = HIP_SOFT
	armature = next(i for i, m in enumerate(obj.modifiers) if m.type == 'ARMATURE')
	for s in ('left', 'right'):
		hip = obj.matrix_world.inverted() @ (skeleton.matrix_world @ skeleton.data.bones[f'{s}_hip'].head_local)
		g = obj.vertex_groups.new(name=f'hip_{s}')
		for p in obj.data.vertices:
			x = min(max((far - (p.co - hip).length) / (far - near), 0.0), 1.0)
			if x:
				g.add([p.index], x * x * (3 - 2 * x), 'REPLACE')
		m = obj.modifiers.new(f'Hip {s}', 'CORRECTIVE_SMOOTH')
		m.vertex_group, m.rest_source, m.smooth_type, m.iterations = g.name, 'ORCO', 'LENGTH_WEIGHTED', HIP_ROUNDS
		obj.modifiers.move(len(obj.modifiers) - 1, armature + 1)
		thigh = at[f'{s}_knee'] - at[f'{s}_hip']
		cos = (trunk * thigh).sum(1) / np.linalg.norm(trunk, axis=1) / np.linalg.norm(thigh, axis=1)
		x = np.clip((140 - np.degrees(np.arccos(np.clip(cos, -1, 1)))) / 70, 0, 1)
		for t, f in enumerate(x * x * (3 - 2 * x)):
			m.factor = amount * float(f)
			m.keyframe_insert('factor', frame=t + 1)


def fill_delts(obj, skeleton, folder: Path, joints, names, metres: float):
	"""Arms overhead bunch the deltoids up on top of the shoulder, but skinning flattens them: push them out again as the arm rises past level."""
	mesh = obj.data
	index = bpy.data.images.load(str(folder / 'muscles.png'))
	index.colorspace_settings.name = 'Non-Color'
	w, h = index.size
	px = np.empty(w * h * 4, np.float32)
	index.pixels.foreach_get(px)
	bpy.data.images.remove(index)
	group = np.round(px.reshape(h, w, 4)[..., 0] * 25.5).astype(int)
	uv = np.empty(len(mesh.loops) * 2, np.float32)
	mesh.uv_layers.active.data.foreach_get('uv', uv)
	uv = uv.reshape(-1, 2) % 1
	at_vertex = np.empty(len(mesh.loops), int)
	mesh.loops.foreach_get('vertex_index', at_vertex)
	n = len(mesh.vertices)
	weight = np.zeros(n)
	weight[at_vertex] = np.isin(group[(uv[:, 1] * (h - 1)).astype(int), (uv[:, 0] * (w - 1)).astype(int)], [i for i, g in enumerate(GROUPS) if 'deltoids' in g])
	co = np.array([p.co for p in mesh.vertices])
	at = {k: joints[:, i] for i, k in enumerate(names)}
	trunk = at['neck'] - at['spine1']
	for s, sign in (('left', 1), ('right', -1)):
		mid = co[(weight > 0) & (co[:, 0] * sign > 0)].mean(0)
		# By distance from the muscle, not its outline, and away from the joint, not along the normals: each muscle is
		# a surface of its own, and anything less smooth tears their edges apart.
		near = np.clip(1 - np.linalg.norm(co - mid, axis=1) / DELT_REACH, 0, 1)
		out = co - np.array(skeleton.data.bones[f'{s}_shoulder'].head_local)
		out /= np.linalg.norm(out, axis=1, keepdims=True) + 0.02
		full = obj.shape_key_add(name=f'full_{s}', from_mix=False)
		full.data.foreach_set('co', (co + out * (metres * near ** 2 * (3 - 2 * near))[:, None]).ravel())
		arm = at[f'{s}_elbow'] - at[f'{s}_shoulder']
		cos = (trunk * arm).sum(1) / np.linalg.norm(trunk, axis=1) / np.linalg.norm(arm, axis=1)
		up = np.clip((np.degrees(np.arccos(np.clip(-cos, -1, 1))) - 80) / 80, 0, 1)
		for t, f in enumerate(up * up * (3 - 2 * up)):
			full.value = float(f)
			full.keyframe_insert('value', frame=t + 1)


def load_body(path, arm, mat):
	"""The skinned character from skin.py, bound to our armature."""
	with bpy.data.libraries.load(path) as (src, dst):
		dst.objects = ['Body']
	obj = dst.objects[0]
	bpy.context.scene.collection.objects.link(obj)
	obj.data.materials.clear()
	obj.data.materials.append(mat)
	for p in obj.data.polygons:
		p.material_index = 0
	across = obj.data.attributes.new('across', 'FLOAT', 'POINT')  # for body_material: the sculpted pose's x, left positive
	across.data.foreach_set('value', [p.co.x for p in obj.data.vertices])
	obj.modifiers.new('Armature', 'ARMATURE').object = arm
	# Bending crumples skin; this brings the sculpted surface back (delta mush). Videos only: glTF has no such thing.
	mush = obj.modifiers.new('Shape', 'CORRECTIVE_SMOOTH')
	mush.rest_source = 'ORCO'
	mush.smooth_type = 'LENGTH_WEIGHTED'
	mush.factor = 0.6
	mush.iterations = 40
	mush.vertex_group = 'soft'
	obj.parent = arm
	relax_glutes(obj)
	return obj


def fine_tie(body):
	"""Geometry nodes that put each vertex of the fine body back in its place on the skinned one (see fine.py), with less relief where the
	skin is squeezed together: in a groin or the crook of an elbow, muscles at their full height would come out through each other."""
	g = bpy.data.node_groups.new('Tie', 'GeometryNodeTree')
	for way in ('INPUT', 'OUTPUT'):
		g.interface.new_socket('Geometry', in_out=way, socket_type='NodeSocketGeometry')

	def node(kind, *inputs, **settings):
		n = g.nodes.new(kind)
		for k, x in settings.items():
			setattr(n, k, x)
		free = [s for s in n.inputs if s.enabled]
		for s, x in zip(free, inputs):
			if isinstance(x, bpy.types.NodeSocket):
				g.links.new(x, s)
			elif x is not None:
				s.default_value = x
		return next((s for s in n.outputs if s.enabled), None)

	def named(name, kind):
		return node('GeometryNodeInputNamedAttribute', name, data_type=kind)

	def maths(operation, *x):
		return node('ShaderNodeMath', *x, operation=operation)

	def vector(operation, *x):
		return node('ShaderNodeVectorMath', *x, operation=operation)

	def scale(v, f):
		n = g.nodes.new('ShaderNodeVectorMath')
		n.operation = 'SCALE'
		g.links.new(v, n.inputs[0])
		g.links.new(f, n.inputs['Scale'])
		return n.outputs['Vector']

	info = g.nodes.new('GeometryNodeObjectInfo')
	info.transform_space = 'RELATIVE'
	info.inputs['Object'].default_value = body
	posed = info.outputs['Geometry']
	parts = g.nodes.new('ShaderNodeSeparateXYZ')
	g.links.new(named('share', 'FLOAT_VECTOR'), parts.inputs[0])
	axes = g.nodes.new('ShaderNodeSeparateXYZ')
	g.links.new(named('relief', 'FLOAT_VECTOR'), axes.inputs[0])
	place, facing = g.nodes.new('GeometryNodeInputPosition').outputs[0], g.nodes.new('GeometryNodeInputNormal').outputs[0]
	area = maths('DIVIDE', node('GeometryNodeInputMeshFaceArea'), named('sculpted_area', 'FLOAT'))
	area = node('GeometryNodeBlurAttribute', area, 3, data_type='FLOAT')
	corners = [named(f'corner_{k}', 'INT') for k in range(3)]

	def sample(value, kind):
		return [node('GeometryNodeSampleIndex', posed, value, c, data_type=kind, domain='POINT') for c in corners]

	def blend(values):
		a, b, c = (scale(x, w) for x, w in zip(values, parts.outputs))
		return vector('ADD', vector('ADD', a, b), c)

	P = sample(place, 'FLOAT_VECTOR')
	n = vector('NORMALIZE', blend(sample(facing, 'FLOAT_VECTOR')))
	edge = vector('SUBTRACT', P[1], P[0])
	t = vector('NORMALIZE', vector('SUBTRACT', edge, scale(n, vector('DOT_PRODUCT', edge, n))))
	b = vector('CROSS_PRODUCT', n, t)
	squeezed = [maths('MULTIPLY', x, w) for x, w in zip(sample(area, 'FLOAT'), parts.outputs)]
	squeezed = maths('MINIMUM', maths('ADD', maths('ADD', *squeezed[:2]), squeezed[2]), 1.0)
	relief = [scale(x, w) for x, w in zip((t, b, n), axes.outputs)]
	relief = scale(vector('ADD', vector('ADD', *relief[:2]), relief[2]), squeezed)
	put = g.nodes.new('GeometryNodeSetPosition')
	g.links.new(g.nodes.new('NodeGroupInput').outputs[0], put.inputs['Geometry'])
	g.links.new(vector('ADD', blend(P), relief), put.inputs['Position'])
	g.links.new(put.outputs[0], g.nodes.new('NodeGroupOutput').inputs[0])
	return g


EDGE_ROUNDS = 12  # more wipes out the thin tendons between the abdominals


def paint_fine_body(me, tree, worked: dict):
	"""The muscles' colours from the mesh itself. How much of its surroundings is at work, for every vertex, is a smooth field; where it
	passes a half is the muscle's edge, which the shader finds between the vertices: no steps, however close the camera."""
	from skin import graph, neighbour_mean
	muscle = np.empty(len(me.vertices), np.int32)
	me.attributes['muscle'].data.foreach_get('value', muscle)
	main = np.isin(muscle, indices(worked['target']))
	field = np.stack([main, np.isin(muscle, indices(worked['secondary'])) & ~main], axis=1).astype(float)
	i, j, degree = graph(me)
	for _ in range(EDGE_ROUNDS):
		field = (field + neighbour_mean(field, i, j, degree)) / 2
	both = field.sum(axis=1)
	field = {'at_work': both, 'main_share': field[:, 0] / np.maximum(both, 1e-6)}
	old = tree.nodes['Muscles'].outputs['Color']
	colour = None
	for name, plain, full in (('main_share', SECONDARY, TARGET), ('at_work', BODY, None)):
		me.attributes.new(name, 'FLOAT', 'POINT').data.foreach_set('value', field[name].astype(np.float32))
		value = tree.nodes.new('ShaderNodeAttribute')
		value.attribute_name = name
		edge = tree.nodes.new('ShaderNodeMapRange')
		edge.inputs['From Min'].default_value, edge.inputs['From Max'].default_value = 0.44, 0.56
		tree.links.new(value.outputs['Fac'], edge.inputs['Value'])
		mix = tree.nodes.new('ShaderNodeMix')
		mix.data_type = 'RGBA'
		a, b = (next(s for s in mix.inputs if s.name == n and s.type == 'RGBA') for n in 'AB')
		a.default_value = linear(plain)
		if full is None:
			tree.links.new(colour, b)
		else:
			b.default_value = linear(full)
		tree.links.new(edge.outputs['Result'], mix.inputs['Factor'])
		colour = next(s for s in mix.outputs if s.type == 'RGBA')
	for link in list(old.links):
		tree.links.new(colour, link.to_socket)


def lay_fine_body(body, path: Path, worked: dict):
	"""The original's detail (fine.py) on the skinned body, which does all the bending and is no longer seen itself. Videos only.
	Nothing may smooth it afterwards: the muscles are surfaces of their own, and their edges would come apart."""
	with bpy.data.libraries.load(str(path)) as (src, dst):
		dst.objects = ['Fine']
	fine = dst.objects[0]
	bpy.context.scene.collection.objects.link(fine)
	mat = body.data.materials[0].copy()  # without the baked relief: here it is real
	bsdf = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
	for link in list(bsdf.inputs['Normal'].links):
		mat.node_tree.links.remove(link)
	paint_fine_body(fine.data, mat.node_tree, worked)
	fine.data.materials.clear()
	fine.data.materials.append(mat)
	co = np.empty(len(fine.data.vertices) * 3, np.float32)
	fine.data.vertices.foreach_get('co', co)
	fine.data.attributes.new('across', 'FLOAT', 'POINT').data.foreach_set('value', co[::3].copy())
	area = np.empty(len(body.data.polygons), np.float32)
	body.data.polygons.foreach_get('area', area)
	body.data.attributes.new('sculpted_area', 'FLOAT', 'FACE').data.foreach_set('value', np.maximum(area, 1e-9))
	fine.matrix_world = body.matrix_world
	fine.modifiers.new('Tie', 'NODES').node_group = fine_tie(body)
	for k in ('camera', 'shadow', 'diffuse', 'glossy', 'transmission', 'volume_scatter'):
		setattr(body, f'visible_{k}', False)


# Must match ecorche/muscles.py, which writes 10 x the index into muscles.png.
GROUPS = ['none', 'neck', 'traps', 'anterior deltoids', 'lateral deltoids', 'rear deltoids', 'rotator cuff', 'pectorals',
	'serratus', 'biceps', 'brachioradialis', 'triceps', 'forearms', 'lats', 'erector spinae', 'abdominals', 'obliques',
	'hip flexors', 'glutes', 'quadriceps', 'adductors', 'hamstrings', 'calves', 'nape', 'deep nape']


def srgb(code: str) -> np.ndarray:
	return np.array([int(code[i:i + 2], 16) for i in (1, 3, 5)]) / 255


# The site's blue (--nord10, as in MuscleMap.svelte) on unglazed plaster. These are paint colours, chosen
# so that the target reads as that blue once lit: lighting makes a surface darker and greyer than its paint.
# The secondary muscles are a lighter blue, not a mix with the body, which reads as one more shadow.
BODY = srgb('#d5d1c9')
TARGET = srgb('#5680b3')
SECONDARY = srgb('#a6c0da')


def indices(names) -> list[int]:
	names = [*names, 'nape'] if 'traps' in names else names  # the trapezius goes on up the neck
	return [GROUPS.index(n) for n in names]


def linear(colour: np.ndarray) -> tuple:
	"""For a node: images are stored as sRGB and converted on use, plain values aren't."""
	return (*np.where(colour <= 0.04045, colour / 12.92, ((colour + 0.055) / 1.055) ** 2.4), 1)


def body_material(folder: Path, worked: dict):
	"""Neutral skin with the worked muscles coloured in, and the baked detail."""
	index = bpy.data.images.load(str(folder / 'muscles.png'))
	index.colorspace_settings.name = 'Non-Color'
	w, h = index.size
	px = np.empty(w * h * 4, np.float32)
	index.pixels.foreach_get(px)
	group = np.round(px.reshape(h, w, 4)[..., 0] * 25.5).astype(int)
	rgb = np.empty((h, w, 3), np.float32)
	rgb[:] = BODY
	for names, colour in ((worked['secondary'], SECONDARY), (worked['target'], TARGET)):
		rgb[np.isin(group, indices(names))] = colour
	for axis in (0, 1):  # soften the borders by a pixel or two
		for _ in range(2):
			rgb = (np.roll(rgb, 1, axis) + 2 * rgb + np.roll(rgb, -1, axis)) / 4
	img = bpy.data.images.new('muscles', w, h)
	img.pixels.foreach_set(np.dstack([rgb, np.ones((h, w), np.float32)]).ravel())
	img.pack()
	bpy.data.images.remove(index)
	m = bpy.data.materials.new('body')
	m.use_nodes = True
	t = m.node_tree
	bsdf = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')
	bsdf.inputs['Roughness'].default_value = 0.55
	detail = folder / 'normal.png'
	if detail.exists():
		n = t.nodes.new('ShaderNodeTexImage')
		n.image = bpy.data.images.load(str(detail))
		n.image.colorspace_settings.name = 'Non-Color'
		k = t.nodes.new('ShaderNodeNormalMap')
		t.links.new(n.outputs['Color'], k.inputs['Color'])
		t.links.new(k.outputs['Normal'], bsdf.inputs['Normal'])
	c = t.nodes.new('ShaderNodeTexImage')
	c.image, c.name = img, 'Muscles'
	colour = c.outputs['Color']
	if worked.get('side'):
		# Only one side works: past the body's midline it stays plain. load_body stores how far across a point is.
		across = t.nodes.new('ShaderNodeAttribute')
		across.attribute_name = 'across'
		edge = t.nodes.new('ShaderNodeMapRange')
		sign = 1 if worked['side'] == 'left' else -1
		edge.inputs['From Min'].default_value, edge.inputs['From Max'].default_value = -0.002 * sign, 0.002 * sign
		t.links.new(across.outputs['Fac'], edge.inputs['Value'])
		mix = t.nodes.new('ShaderNodeMix')
		mix.data_type = 'RGBA'
		socket = lambda sockets, name: next(s for s in sockets if s.name == name and s.type == 'RGBA')
		socket(mix.inputs, 'A').default_value = linear(BODY)
		t.links.new(colour, socket(mix.inputs, 'B'))
		t.links.new(edge.outputs['Result'], mix.inputs['Factor'])
		colour = socket(mix.outputs, 'Result')
	t.links.new(colour, bsdf.inputs['Base Color'])
	t.nodes.active = c
	return m


def add_capsule(bm, a: Vector, b: Vector, r: float, segs=16):
	"""Cylinder + end spheres from a to b; returns the new vertices."""
	before = set(bm.verts)
	d = b - a
	length = d.length
	rot = d.to_track_quat('Z', 'Y').to_matrix().to_4x4() if length > 1e-6 else Matrix.Identity(4)
	mid = (a + b) / 2
	if length > 1e-6:
		bmesh.ops.create_cone(bm, cap_ends=False, segments=segs, radius1=r, radius2=r, depth=length,
			matrix=Matrix.Translation(mid) @ rot)
	for p in (a, b):
		bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=segs // 2, radius=r, matrix=Matrix.Translation(p))
	return [x for x in bm.verts if x not in before]


def add_sphere(bm, p: Vector, r: float, scale=(1, 1, 1)):
	before = set(bm.verts)
	bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=12, radius=r,
		matrix=Matrix.Translation(p) @ Matrix.Diagonal((*scale, 1)))
	return [x for x in bm.verts if x not in before]


def build_mannequin(arm, names, rest, mat):
	idx = {n: i for i, n in enumerate(names)}
	bm = bmesh.new()
	groups: dict[str, list] = {}
	for n, r in RADIUS.items():
		a, b = v(rest[idx[n]]), v(rest[idx[PRIMARY_CHILD[n]]])
		groups[n] = add_capsule(bm, a, b, r)
	h = v(rest[idx['head']])
	groups['head'] = add_sphere(bm, h + Vector((0, -0.01, 0.04)), 0.105, (0.85, 1.0, 1.15))
	for s in ('left', 'right'):
		ank, ft = v(rest[idx[f'{s}_ankle']]), v(rest[idx[f'{s}_foot']])
		groups[f'{s}_foot'] = add_capsule(bm, ank, ft + Vector((0, -0.04, -0.01)), 0.04)
		w = v(rest[idx[f'{s}_wrist']])
		e = v(rest[idx[f'{s}_elbow']])
		groups[f'{s}_wrist'] = add_sphere(bm, w + (w - e).normalized() * 0.05, 0.045, (1.0, 0.7, 1.0))
	# Vertex -> group, captured before the bmesh is written (indices are stable after).
	bm.verts.index_update()
	assign = {n: [x.index for x in vs] for n, vs in groups.items()}
	mesh = bpy.data.meshes.new('Mannequin')
	bm.to_mesh(mesh)
	bm.free()
	obj = bpy.data.objects.new('Mannequin', mesh)
	bpy.context.scene.collection.objects.link(obj)
	obj.data.materials.append(mat)
	for poly in mesh.polygons:
		poly.use_smooth = True
	for n, ids in assign.items():
		vg = obj.vertex_groups.new(name=n)
		vg.add(ids, 1.0, 'REPLACE')
	mod = obj.modifiers.new('Armature', 'ARMATURE')
	mod.object = arm
	obj.parent = arm
	return obj


def animate(arm, names, local_q, root_pos, rest):
	"""Key every bone. SMPL rest frames are world-aligned, Blender's are not:
	basis = M^-1 * R * M, with M the bone's rest orientation (see the plan)."""
	T = len(local_q)
	pbones = [arm.pose.bones[n] for n in names]
	rest_m = [arm.data.bones[n].matrix_local.to_3x3() for n in names]
	rest_inv = [m.inverted() for m in rest_m]
	for pb in pbones:
		pb.rotation_mode = 'QUATERNION'
	root_rest = v(rest[0])
	for t in range(T):
		for i, pb in enumerate(pbones):
			x, y, z, w = local_q[t, i]
			r = C @ Quaternion((w, x, y, z)).to_matrix() @ C_INV
			pb.rotation_quaternion = (rest_inv[i] @ r @ rest_m[i]).to_quaternion()
			pb.keyframe_insert('rotation_quaternion', frame=t + 1)
		pbones[0].location = rest_inv[0] @ (v(root_pos[t]) - root_rest)
		pbones[0].keyframe_insert('location', frame=t + 1)
	scene = bpy.context.scene
	scene.frame_start, scene.frame_end = 1, T


def cylinder(name, r, depth, mat, verts=24):
	mesh = bpy.data.meshes.new(name)
	bm = bmesh.new()
	bmesh.ops.create_cone(bm, cap_ends=True, segments=verts, radius1=r, radius2=r, depth=depth)
	bm.to_mesh(mesh)
	bm.free()
	obj = bpy.data.objects.new(name, mesh)
	bpy.context.scene.collection.objects.link(obj)
	obj.data.materials.append(mat)
	return obj


def box(name, size, mat):
	mesh = bpy.data.meshes.new(name)
	bm = bmesh.new()
	bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Diagonal((*size, 1)))
	bm.to_mesh(mesh)
	bm.free()
	obj = bpy.data.objects.new(name, mesh)
	bpy.context.scene.collection.objects.link(obj)
	obj.data.materials.append(mat)
	return obj


def empty(name):
	e = bpy.data.objects.new(name, None)
	bpy.context.scene.collection.objects.link(e)
	return e


def along_x(axis: Vector) -> Quaternion:
	return Vector((1, 0, 0)).rotation_difference(axis.normalized())


def key_transform(obj, t, loc, rot=None, scale=None):
	obj.location = loc
	obj.keyframe_insert('location', frame=t)
	if rot is not None:
		obj.rotation_mode = 'QUATERNION'
		obj.rotation_quaternion = rot
		obj.keyframe_insert('rotation_quaternion', frame=t)
	if scale is not None:
		obj.scale = scale
		obj.keyframe_insert('scale', frame=t)


def build_props(placed, mats, T):
	objs = []
	for p in placed:
		if p['type'] in ('barbell', 'bar'):
			root = empty(p['name'])
			bar = cylinder(p['name'] + '_bar', 0.014, p['length'], mats['metal'])
			bar.rotation_euler = (0, math.pi / 2, 0)  # cylinder along X
			bar.parent = root
			objs += [root, bar]
			if p['type'] == 'barbell':
				for sx in (-1, 1):
					plate = cylinder(p['name'] + '_plate', 0.225, 0.045, mats['plate'], 48)
					plate.rotation_euler = (0, math.pi / 2, 0)
					plate.location = (sx * 0.72, 0, 0)
					plate.parent = root
					objs.append(plate)
			if p['follow']:
				for t in range(T):
					key_transform(root, t + 1, v(p['pos'][t]), along_x(v(p['axis'][t])))
			else:
				root.location = v(p['pos'])
				root.rotation_mode = 'QUATERNION'
				root.rotation_quaternion = along_x(v(p['axis']))
		elif p['type'] == 'bench':
			top = p['top_y']
			d = v(p['dir'])
			yaw = math.atan2(d.y, d.x)
			c = v(p['pos'])
			pad = box(p['name'] + '_pad', (p['length'], p['width'], 0.08), mats['pad'])
			pad.location = (c.x, c.y, top - 0.04)
			pad.rotation_euler = (0, 0, yaw)
			leg = box(p['name'] + '_frame', (p['length'] * 0.8, 0.08, max(top - 0.08, 0.05)), mats['metal'])
			leg.location = (c.x, c.y, (top - 0.08) / 2)
			leg.rotation_euler = (0, 0, yaw)
			objs += [pad, leg]
		elif p['type'] == 'dumbbell':
			root = empty(p['name'])
			handle = cylinder(p['name'] + '_handle', 0.015, 0.16, mats['metal'])
			heads = [cylinder(p['name'] + '_head', 0.055, 0.09, mats['plate'], 32) for _ in range(2)]
			for part, off in ((handle, 0.0), (heads[0], -0.12), (heads[1], 0.12)):
				part.rotation_euler = (0, math.pi / 2, 0)
				part.location = (off, 0, 0)
				part.parent = root
			for t in range(T):
				key_transform(root, t + 1, v(p['pos'][t]), along_x(v(p['axis'])))
			objs += [root, handle, *heads]
		elif p['type'] == 'parallel_bars':
			c = v(p['pos'])
			for sx in (-1, 1):
				x = c.x + sx * p['half_width']
				rail = cylinder(p['name'] + '_rail', 0.02, p['length'], mats['metal'])
				rail.location = (x, c.y, c.z)
				rail.rotation_euler = (math.pi / 2, 0, 0)
				objs.append(rail)
				for sy in (-1, 1):
					post = cylinder(p['name'] + '_post', 0.02, c.z, mats['metal'])
					post.location = (x, c.y + sy * p['length'] / 2, c.z / 2)
					objs.append(post)
		elif p['type'] == 'lat_bar':
			pul = v(p['pulley'])
			root = empty(p['name'])
			bar = cylinder(p['name'] + '_bar', 0.014, p['length'], mats['metal'])
			bar.rotation_euler = (0, math.pi / 2, 0)
			bar.parent = root
			wheel = cylinder(p['name'] + '_pulley', 0.06, 0.03, mats['metal'])
			wheel.location = pul
			wheel.rotation_euler = (0, math.pi / 2, 0)
			cable = cylinder(p['name'] + '_cable', 0.004, 1.0, mats['metal'], 8)
			for t in range(T):
				h = v(p['pos'][t])
				key_transform(root, t + 1, h, along_x(v(p['axis'][t])))
				d = h - pul
				key_transform(cable, t + 1, (h + pul) / 2, Vector((0, 0, 1)).rotation_difference(d.normalized()),
					(1, 1, d.length))
			objs += [root, bar, wheel, cable]
		elif p['type'] == 'seat':
			c, top = v(p['pos']), p['top_y']
			pad = box(p['name'] + '_pad', (0.36, 0.36, 0.07), mats['pad'])
			pad.location = (c.x, c.y - 0.04, top - 0.035)
			leg = box(p['name'] + '_frame', (0.07, 0.07, top - 0.07), mats['metal'])
			leg.location = (c.x, c.y - 0.04, (top - 0.07) / 2)
			r = v(p['roller'])
			roller = cylinder(p['name'] + '_roller', 0.05, 0.5, mats['pad'])
			roller.rotation_euler = (0, math.pi / 2, 0)
			roller.location = r
			objs += [pad, leg, roller]
		elif p['type'] == 'cable':
			pul = v(p['pulley'])
			wheel = cylinder(p['name'] + '_pulley', 0.06, 0.03, mats['metal'])
			wheel.location = pul
			wheel.rotation_euler = (0, math.pi / 2, 0)
			post = box(p['name'] + '_post', (0.12, 0.12, pul.z + 0.1), mats['metal'])
			post.location = (pul.x + math.copysign(0.12, pul.x), pul.y, (pul.z + 0.1) / 2)
			handle = cylinder(p['name'] + '_handle', 0.018, 0.14, mats['plate'])
			handle.rotation_euler = (0, math.pi / 2, 0)  # grip runs left-right
			cable = cylinder(p['name'] + '_cable', 0.004, 1.0, mats['metal'], 8)
			for t in range(T):
				h = v(p['pos'][t])
				key_transform(handle, t + 1, h)
				d = h - pul
				key_transform(cable, t + 1, (h + pul) / 2, Vector((0, 0, 1)).rotation_difference(d.normalized()),
					(1, 1, d.length))
			objs += [wheel, post, handle, cable]
	return objs


def setup_render(size):
	scene = bpy.context.scene
	scene.render.engine = 'BLENDER_WORKBENCH'
	shading = scene.display.shading
	shading.light = 'STUDIO'
	shading.color_type = 'TEXTURE'  # falls back to the material colour where there is none
	shading.show_shadows = True
	shading.show_cavity = True
	shading.cavity_type = 'BOTH'
	scene.display.shadow_focus = 0.4
	scene.render.resolution_x = size
	scene.render.resolution_y = size
	scene.render.film_transparent = False
	scene.render.image_settings.file_format = 'PNG'
	scene.render.fps = 30
	world = bpy.data.worlds.new('World')
	world.color = (0.93, 0.94, 0.95)
	scene.world = world
	scene.display_settings.display_device = 'sRGB'


VIEW_DIRS = {
	# Direction from the subject to the camera, in Blender coordinates (body faces -Y).
	'front': Vector((0, -1, 0)),
	'back': Vector((0, 1, 0)),
	'side': Vector((1, 0, 0)),  # the body's left side
	'oblique45': Vector((1, -1, 0)).normalized(),
	'top': Vector((0, -0.2, 1)).normalized(),
}


def frame_bounds(joints, placed, objs=()):
	# Joints sit inside the body: leave room for the flesh around them and the top of the head.
	pad = Vector((0.1, 0.1, 0.16))
	pts = [q for p in joints.reshape(-1, 3) for q in (v(p) - pad, v(p) + pad)]
	for p in placed:
		pos = np.asarray(p['pos'])
		pts += [v(x) for x in (pos.reshape(-1, 3) if pos.ndim > 1 else [pos])]
		if p['type'] == 'barbell':
			r = Vector((0.76, 0.23, 0.23))
			pts += [v(x) + k * r for x in pos.reshape(-1, 3) for k in (-1, 1)]
		if 'pulley' in p:
			pts.append(v(p['pulley']))
	bpy.context.view_layer.update()
	pts += [o.matrix_world @ Vector(c) for o in objs if o.type == 'MESH' for c in o.bound_box]
	lo = Vector((min(p.x for p in pts), min(p.y for p in pts), 0.0))
	hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
	return lo, hi


def add_camera(view, lo, hi):
	center = (lo + hi) / 2
	extent = max((hi - lo).length, 1.0)
	d = VIEW_DIRS[view]
	cam_data = bpy.data.cameras.new(view)
	cam_data.type = 'ORTHO'
	cam_data.ortho_scale = extent * 1.05
	cam = bpy.data.objects.new('cam_' + view, cam_data)
	bpy.context.scene.collection.objects.link(cam)
	cam.location = center + d * 8 + Vector((0, 0, 0.6 if view != 'top' else 0))
	cam.rotation_euler = (center - cam.location).to_track_quat('-Z', 'Y').to_euler()
	return cam


def export_glb(out, arm, body, prop_objs):
	"""Skeleton, skin, equipment and their motion, for a 3D viewer."""
	bpy.ops.object.select_all(action='DESELECT')
	for o in [arm, body, *prop_objs]:
		o.select_set(True)
	bpy.context.view_layer.objects.active = arm
	extra = [m for m in body.modifiers if m.type != 'ARMATURE']
	for m in extra:  # glTF can't hold them, and computing them for every frame takes minutes
		m.show_viewport = False
	bpy.ops.export_scene.gltf(filepath=str(out / 'motion.glb'), export_format='GLB', use_selection=True,
		export_animations=True, export_yup=True,
		# One clip for body and equipment together: as separate clips a viewer would play only one of them.
		export_animation_mode='SCENE', export_anim_scene_split_object=False)
	for m in extra:
		m.show_viewport = True


def main():
	a = args()
	out = Path(a.dir)
	spec = json.loads(Path(a.spec).read_text())
	d = np.load(out / 'motion.npz')
	names = [str(n) for n in d['names']]
	parents = [int(p) for p in d['parents']]
	rest, local_q, root_pos, joints = d['rest_joints'], d['local_q'], d['root_pos'], d['joints']
	placed = json.loads((out / 'props.json').read_text())
	T = len(local_q)
	tails = None
	if a.body:
		c = np.load(out / 'character.npz')
		names, parents = [str(n) for n in c['names']], [int(p) for p in c['parents']]
		rest, tails, local_q, root_pos = c['rest_joints'], c['tails'], c['local_q'], c['root_pos']

	reset_scene()
	mats = {
		'body': material('body', (0.72, 0.74, 0.78)),
		'metal': material('metal', (0.25, 0.27, 0.3), 0.8, 0.3),
		'plate': material('plate', (0.12, 0.12, 0.13)),
		'pad': material('pad', (0.18, 0.2, 0.24)),
		'floor': material('floor', (0.88, 0.89, 0.9)),
	}
	arm = build_armature(names, parents, rest, tails)
	if a.body:
		mats['body'] = body_material(Path(a.body).parent, json.loads((out / 'muscles.json').read_text()))
	body = load_body(a.body, arm, mats['body']) if a.body else build_mannequin(arm, names, rest, mats['body'])
	animate(arm, names, local_q, root_pos, rest)
	if a.body:
		key_glutes(body, joints, [str(n) for n in d['names']], json.loads((out / 'muscles.json').read_text()).get('glutes', GLUTE_FLAT))
		if soft := json.loads((out / 'muscles.json').read_text()).get('soft_hips', 0.0):
			soften_hips(body, arm, joints, [str(n) for n in d['names']], soft)
		if delts := json.loads((out / 'muscles.json').read_text()).get('delts', 0.0):
			fill_delts(body, arm, Path(a.body).parent, joints, [str(n) for n in d['names']], delts)
	if a.equipment:
		builder = Builder(v, key_transform, along_x, T, a.equipment, plain=a.no_render)
		prop_objs = builder.build(placed)
	else:
		prop_objs = build_props(placed, mats, T)

	floor = box('Floor', (8, 8, 0.01), mats['floor'])
	floor.location = (0, 0, -0.005)

	if not a.studio and not a.no_glb:
		export_glb(out, arm, body, prop_objs)

	if a.studio:
		import studio
		if a.body and (fine := Path(a.body).with_name('fine.blend')).exists():
			lay_fine_body(body, fine, json.loads((out / 'muscles.json').read_text()))
		points = [v(p) + k * Vector((0.1, 0.1, 0.14)) for p in joints[::4].reshape(-1, 3) for k in (-1, 1)]
		for t in range(1, T + 1, 8):
			bpy.context.scene.frame_set(t)
			bpy.context.view_layer.update()
			points += [o.matrix_world @ Vector(c) for o in prop_objs if o.type == 'MESH' and not o.find_armature() and not o.get('fades') for c in o.bound_box]
		if spec['slug'] in studio.CLOSE:
			near, room = studio.CLOSE[spec['slug']]
			named = [str(n) for n in d['names']]
			points = [v(p) + Vector(k) * room for n in near for p in joints[::4, named.index(n)] for k in ((1, 1, 1), (-1, -1, -1), (1, -1, -1), (-1, 1, 1))]
			for t in range(1, T + 1, 8):
				bpy.context.scene.frame_set(t)
				points += [o.matrix_world @ Vector(c) for o in prop_objs if o.name.startswith('dumbbell') for c in o.bound_box]
			if spec['slug'] in studio.FADES:  # the end of the mat past the feet, with a little air
				mat = [o.matrix_world @ Vector(c) for o in prop_objs if o.name.startswith('mat') for c in o.bound_box]
				end = min(q.y for q in mat)
				points += [q + Vector((0.03 if q.x > 0 else -0.03, -0.03, 0)) for q in mat if q.y < end + 1e-3]
		studio.setup(points, spec['slug'], 'back' if 'back' in spec.get('views', []) else 'front', a.size, a.samples, floor)
		if a.equipment:
			builder.smear()
		bpy.context.scene.render.fps = round(float(d['fps']))
		bpy.context.scene.frame_set(1)
		bpy.ops.file.pack_all()
		bpy.ops.wm.save_as_mainfile(filepath=a.studio, compress=True)
		return
	if a.no_render:
		return
	setup_render(a.size)
	bpy.context.scene.frame_step = a.step
	lo, hi = frame_bounds(joints, placed, prop_objs)
	for view in spec.get('views', ['side', 'front']):
		cam = add_camera(view, lo, hi)
		bpy.context.scene.camera = cam
		frames = out / f'frames_{view}'
		frames.mkdir(exist_ok=True)
		for f in frames.glob('*.png'):
			f.unlink()
		bpy.context.scene.render.filepath = str(frames / '####')
		bpy.ops.render.render(animation=True)


main()
