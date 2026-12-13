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
	return ap.parse_args(argv)


def material(name, rgb, metallic=0.0, roughness=0.5):
	m = bpy.data.materials.new(name)
	m.diffuse_color = (*rgb, 1.0)
	m.metallic = metallic
	m.roughness = roughness
	return m


def reset_scene():
	bpy.ops.wm.read_factory_settings(use_empty=True)


def build_armature(names, parents, rest):
	arm_data = bpy.data.armatures.new('Skeleton')
	arm = bpy.data.objects.new('Skeleton', arm_data)
	bpy.context.scene.collection.objects.link(arm)
	bpy.context.view_layer.objects.active = arm
	bpy.ops.object.mode_set(mode='EDIT')
	idx = {n: i for i, n in enumerate(names)}
	for i, n in enumerate(names):
		b = arm_data.edit_bones.new(n)
		b.head = v(rest[i])
		if n in PRIMARY_CHILD:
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
	shading.color_type = 'MATERIAL'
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


def frame_bounds(joints, placed):
	pts = [v(p) for p in joints.reshape(-1, 3)]
	for p in placed:
		pos = np.asarray(p['pos'])
		pts += [v(x) for x in (pos.reshape(-1, 3) if pos.ndim > 1 else [pos])]
		if p['type'] == 'cable':
			pts.append(v(p['pulley']))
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

	reset_scene()
	mats = {
		'body': material('body', (0.72, 0.74, 0.78)),
		'metal': material('metal', (0.25, 0.27, 0.3), 0.8, 0.3),
		'plate': material('plate', (0.12, 0.12, 0.13)),
		'pad': material('pad', (0.18, 0.2, 0.24)),
		'floor': material('floor', (0.88, 0.89, 0.9)),
	}
	arm = build_armature(names, parents, rest)
	body = build_mannequin(arm, names, rest, mats['body'])
	animate(arm, names, local_q, root_pos, rest)
	prop_objs = build_props(placed, mats, T)

	floor = box('Floor', (8, 8, 0.01), mats['floor'])
	floor.location = (0, 0, -0.005)

	# Skeleton-only animation + mannequin + props: the input to phase 2's retarget.
	bpy.ops.object.select_all(action='DESELECT')
	for o in [arm, body, *prop_objs]:
		o.select_set(True)
	bpy.context.view_layer.objects.active = arm
	bpy.ops.export_scene.gltf(filepath=str(out / 'motion.glb'), export_format='GLB', use_selection=True,
		export_animations=True, export_yup=True)

	if a.no_render:
		return
	setup_render(a.size)
	lo, hi = frame_bounds(joints, placed)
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
