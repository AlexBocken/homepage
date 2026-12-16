"""Render one frame as plain data for an icon: which part each pixel shows, and how deep it lies.

    blender -b --factory-startup -P icon.py -- job.json

job.json (written by lib/icons.py): dir, spec, body, equipment, out, frame, view and the ICONS options.
Writes <out>-part.png and <out>-depth.png, the same once more with the hands a step closer
(<out>-hands-*.png), and <out>.json. lib/icons.py draws the icon from these.

An icon is read at 56 px, so the body loses its fine relief here, and equipment is exaggerated.
"""

import json
import runpy
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

SIZE = 1024
HANDS = 0.14  # metres towards the camera: invisible from there, but it puts the grip in front of the bar
# Part numbers, shared with lib/icons.py.
HEAD, TORSO, LEFT_ARM, RIGHT_ARM, LEFT_LEG, RIGHT_LEG, BAR, PLATES, OTHER = 1, 2, 3, 4, 5, 6, 8, 9, 10


def part_of(bone: str) -> int:
	right = not bone.startswith('left')
	if bone in ('head', 'neck'):
		return HEAD
	if bone.startswith(('pelvis', 'spine')) or bone.endswith('_collar'):
		return TORSO
	if bone.endswith(('_hip', '_knee', '_ankle', '_foot')):
		return LEFT_LEG + right
	return LEFT_ARM + right


def vertices(mesh) -> np.ndarray:
	return np.array([v.co for v in mesh.vertices])


def move(mesh, co) -> None:
	mesh.vertices.foreach_set('co', co.astype('f').ravel())
	mesh.update()


def smoothstep(x):
	x = np.clip(x, 0, 1)
	return x * x * (3 - 2 * x)


class Figure:
	"""The posed body, smoothed until only its big shapes are left."""

	def __init__(self, body, job):
		groups = [g.name for g in body.vertex_groups]
		me = body.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
		co = vertices(me)
		n = len(co)
		part, hand = np.zeros((n, 8)), np.zeros(n)
		for v in body.data.vertices:
			for g in v.groups:
				name = groups[g.group]
				if name in ('soft', 'glute_left', 'glute_right'):
					continue
				part[v.index, part_of(name)] += g.weight
				if any(k in name for k in ('wrist', 'thumb', 'index', 'middle', 'ring', 'little')):
					hand[v.index] += g.weight
		hand = np.clip(hand, 0, 1)[:, None]
		e = np.array([x.vertices[:] for x in me.edges])
		i, j = np.concatenate([e, e[:, ::-1]]).T
		degree = np.maximum(np.bincount(i, minlength=n), 1)[:, None]

		def mean(x):
			y = np.zeros_like(x)
			np.add.at(y, i, x[j])
			return y / degree

		for k in range(26):
			co += 0.6 * (mean(co) - co) * (1 - hand * (k > 3))
		for _ in range(6):
			part = mean(part)
		faces = [tuple(p.vertices) for p in me.polygons]
		self.mesh = bpy.data.meshes.new('icon')
		self.mesh.from_pydata(co.tolist(), [], faces)
		normal = np.array([v.normal for v in self.mesh.vertices])
		for _ in range(8):
			normal = mean(normal)
		normal /= np.linalg.norm(normal, axis=1, keepdims=True) + 1e-9
		arms = np.clip(part[:, LEFT_ARM:RIGHT_ARM + 1].sum(1, keepdims=True), 0, 1)
		co += (0.004 + 0.012 * arms) * normal
		if 'traps' in job:
			co[:, 2] += job['traps'] * self.traps(co, part, mean)
		self.co, self.hand = co, np.clip(hand * 2, 0, 1)
		move(self.mesh, co)
		self.label = label = part.argmax(1)
		at = self.mesh.attributes.new('part', 'FLOAT', 'FACE')
		at.data.foreach_set('value', np.array([np.bincount(label[list(f)], minlength=8).argmax() for f in faces], float))
		self.obj = bpy.data.objects.new('Icon', self.mesh)
		bpy.context.scene.collection.objects.link(self.obj)

	@staticmethod
	def traps(co, part, mean):
		"""The slope from neck to shoulder: how much each point of it rises."""
		bones = bpy.data.objects['Skeleton'].pose.bones
		neck = np.array(bones['neck'].head)
		shoulder = (bones['left_shoulder'].head[2] + bones['right_shoulder'].head[2]) / 2
		x = np.abs(co[:, 0] - neck[0])
		f = np.clip(1 - (x - 0.05) / 0.15, 0, 1) * smoothstep((x - 0.035) / 0.04) * smoothstep((co[:, 2] - shoulder + 0.07) / 0.09)
		f *= np.exp(-(((co[:, 1] - neck[1] - 0.01) / 0.09) ** 2)) * np.clip(1 - part[:, HEAD], 0, 1)
		for _ in range(3):
			f = mean(f[:, None])[:, 0]
		return f


def leave_only(figure, parts: list[int]) -> None:
	"""A lone limb: the faces of everything else go, its points stay for move()."""
	import bmesh
	bm = bmesh.new()
	bm.from_mesh(figure.mesh)
	part = bm.faces.layers.float['part']
	bmesh.ops.delete(bm, geom=[f for f in bm.faces if round(f[part]) not in parts], context='FACES_ONLY')
	bm.to_mesh(figure.mesh)
	bm.free()


def equipment_part(name: str) -> int:
	if any(k in name for k in ('plate', 'hub', 'collar')):
		return PLATES
	return BAR if 'shaft' in name or 'sleeve' in name or name == 'rig_bar' else OTHER


def exaggerate(o, job) -> None:
	"""Thicker bars, closer plates, bigger dumbbells, cables one can see."""
	name, me = o.name.split('.')[0], o.data
	co = vertices(me)
	bar = job.get('bar', 1.8)
	if equipment_part(name) in (BAR, PLATES) and o.parent and name != 'rig_bar':  # a barbell, along x around its middle
		if 'shaft' in name:
			co[:, 1:] *= bar
		elif 'hub' in name or 'collar' in name:
			co[:, 1:] *= job.get('plate', 1)
		elif 'sleeve' in name:
			co[:, 1:] *= 1 + (bar - 1) * 0.35
		elif 'plate' in name:
			middle = np.sign(co[:, 0]) * 0.721
			co[:, 0] = middle + (co[:, 0] - middle) * job.get('thick', 1)
			co[:, 1:] *= job.get('plate', 1)
		if 'plates_at' in job:
			x, at = np.abs(co[:, 0]), job['plates_at']
			end = np.where(x > 0.8, job['end'], 1) if 'sleeve' in name else 1
			co[:, 0] = np.sign(co[:, 0]) * np.where(x > 0.655, at + (x - 0.655) * end, x * at / 0.655)
	elif name.startswith('dumbbell'):
		co *= job.get('dumbbell', 1.5)
	elif name.endswith(('_cable', '_hoist')):
		co[:, :2] *= job.get('cable', 4)
	elif any(k in name for k in ('lat_bar', 'handle', 'cable_bar')):
		me.update()
		co += np.array([v.normal for v in me.vertices]) * job.get('grow', 0.014)
		if 'cable_bar' in name:
			co[:, 0] *= job.get('shorten', 1)
	elif name in ('rope', 'wheel_axle', 'towel') or name.startswith(('rings_', 'oar_', 'air_bike_lever', 'elliptical_lever', 'elliptical_rod', 'elliptical_mast', 'road_bike_tape', 'road_bike_frame', 'road_bike_fork', 'road_bike_crank')):
		me.update()
		co += np.array([v.normal for v in me.vertices]) * job.get('grow', 0.014)
	elif name.startswith('wheel_'):
		co *= job.get('wheel', 1)
	elif name == 'rig_bar':
		middle = co.mean(axis=0)
		co[:, 1:] = middle[1:] + (co[:, 1:] - middle[1:]) * bar
		co[:, 0] = middle[0] + (co[:, 0] - middle[0]) * job.get('rig_width', 0.85)
	else:
		return
	move(me, co)


def turn_bench(objs, length: float) -> None:
	"""A bench standing across, turned to show its long side. Its near end stays where its front edge was."""
	parts = [o for o in objs if o.name.startswith('bench_')]
	everything = np.concatenate([vertices(o.data) for o in parts])
	pad = vertices(next(o for o in parts if o.name.startswith('bench_pad')).data)
	across = (everything[:, 0].min() + everything[:, 0].max()) / 2
	front, middle = pad[:, 1].min(), (pad[:, 1].min() + pad[:, 1].max()) / 2
	for o in parts:
		co = vertices(o.data)
		move(o.data, np.stack([across + co[:, 1] - middle, front + (co[:, 0] - pad[:, 0].min()) * length, co[:, 2]], axis=1))


def emission(socket_from) -> bpy.types.Material:
	m = bpy.data.materials.new('data')
	m.use_nodes = True
	t = m.node_tree
	t.nodes.clear()
	em, out = t.nodes.new('ShaderNodeEmission'), t.nodes.new('ShaderNodeOutputMaterial')
	t.links.new(em.outputs[0], out.inputs[0])
	socket_from(t, em.inputs[0])
	return m


def part_material(part):
	def constant(_, socket):
		socket.default_value = (part / 16,) * 3 + (1,)

	def attribute(t, socket):
		a, d = t.nodes.new('ShaderNodeAttribute'), t.nodes.new('ShaderNodeMath')
		a.attribute_name, d.operation, d.inputs[1].default_value = 'part', 'DIVIDE', 16
		t.links.new(a.outputs['Fac'], d.inputs[0])
		t.links.new(d.outputs[0], socket)

	return emission(attribute if part is None else constant)


def depth_material():
	def depth(t, socket):
		c, r = t.nodes.new('ShaderNodeCameraData'), t.nodes.new('ShaderNodeMapRange')
		r.inputs[1].default_value, r.inputs[2].default_value = 3, 9
		t.links.new(c.outputs['View Z Depth'], r.inputs[0])
		t.links.new(r.outputs[0], socket)

	return emission(depth)


def main():
	here = Path(__file__).resolve().parent
	job = json.loads(Path(sys.argv[sys.argv.index('--') + 1]).read_text())
	sys.argv = ['preview', '--', '--dir', job['dir'], '--spec', job['spec'], '--body', job['body'], '--equipment', job['equipment'], '--no-render', '--no-glb']
	runpy.run_path(str(here / 'preview.py'))
	scene = bpy.context.scene
	scene.frame_set(job['frame'])
	figure = Figure(bpy.data.objects['Body'], job)
	hide, keep = tuple(job.get('hide', ())), tuple(job.get('keep', ()))
	items = [(figure.obj, None)]
	for o in list(scene.objects):
		if o.type != 'MESH' or o is figure.obj:
			continue
		if o.name in ('Body', 'Floor') or (o.name.startswith(hide or ('\0',)) and not o.name.startswith(keep or ('\0',))):
			o.hide_render = True
			continue
		o.hide_render = False
		exaggerate(o, job)
		items.append((o, equipment_part(o.name.split('.')[0])))
	if 'bench_length' in job:
		turn_bench([o for o, _ in items], job['bench_length'])

	# An orthographic camera around what is to be seen.
	bpy.context.view_layer.update()
	graph = bpy.context.evaluated_depsgraph_get()  # boots are bent by the skeleton
	points = [vertices((o.evaluated_get(graph) if o.modifiers else o).data) @ np.array(o.matrix_world.to_3x3()).T + np.array(o.matrix_world.translation) for o, _ in items]
	if 'only' in job:
		leave_only(figure, job['only'])
		points[0] = points[0][np.isin(figure.label, job['only'])]
	seen = points[0] if job.get('fit') == 'body' else np.concatenate(points)
	cut = job.get('cut', -9)  # metres above the floor: an icon of the upper body ends here
	top = job.get('top', 9)  # and one of the legs begins here
	seen = seen[(seen[:, 2] > cut) & (seen[:, 2] < top)]
	ahead = job.get('ahead')  # metres in front of the middle: an icon of outstretched legs begins here
	if ahead is not None:
		seen = seen[-seen[:, 1] > ahead]
	d = Vector(job['view']).normalized()
	turn = (-d).to_track_quat('-Z', 'Y')
	right, up, towards = (np.array(v) for v in (turn @ Vector((1, 0, 0)), turn @ Vector((0, 1, 0)), d))
	u, w = seen @ right, seen @ up
	cu, cw = (u.min() + u.max()) / 2, (w.min() + w.max()) / 2
	scale = max(np.ptp(u), np.ptp(w)) * job.get('margin', 1.06)
	data = bpy.data.cameras.new('Icon')
	data.type, data.ortho_scale = 'ORTHO', scale
	camera = bpy.data.objects.new('Icon camera', data)
	scene.collection.objects.link(camera)
	scene.camera = camera
	camera.rotation_euler = turn.to_euler()
	camera.location = Vector(right * cu + up * cw + towards * (6 + float((seen @ towards).mean())))
	rows = []
	for height in (top, cut):  # as a share of the picture from above
		rim = points[0][np.abs(points[0][:, 2] - height) < 0.1]
		rows.append(float(0.5 - (np.append(rim.mean(axis=0)[:2], height) @ up - cw) / scale) if len(rim) else None)
	if ahead is not None:  # as a share from the left, and whether the front is to the right of it
		rim = points[0][np.abs(-points[0][:, 1] - ahead) < 0.1].mean(axis=0)
		rows += [float(0.5 + (np.array([rim[0], -ahead, rim[2]]) @ right - cu) / scale), bool(right[1] < 0)]
	Path(job['out'] + '.json').write_text(json.dumps(rows))

	scene.render.engine = 'CYCLES'
	c = scene.cycles
	c.device, c.use_denoising, c.max_bounces, c.samples, c.pixel_filter_type, c.filter_width = 'CPU', False, 0, 1, 'BOX', 0.01
	r = scene.render
	r.resolution_x = r.resolution_y = SIZE
	r.resolution_percentage, r.film_transparent = 100, True
	scene.view_settings.view_transform = 'Raw'
	r.image_settings.file_format, r.image_settings.color_mode, r.image_settings.color_depth = 'PNG', 'RGBA', '16'
	depth = depth_material()
	for step, tag in ((0, ''), (HANDS, '-hands')):
		move(figure.mesh, figure.co + step * figure.hand * towards)
		for kind in ('part', 'depth'):
			for o, part in items:
				o.data.materials.clear()
				o.data.materials.append(depth if kind == 'depth' else part_material(part))
				for p in o.data.polygons:
					p.material_index = 0
			r.filepath = f"{job['out']}{tag}-{kind}.png"
			bpy.ops.render.render(write_still=True)


main()
