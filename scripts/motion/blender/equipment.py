"""Gym equipment for the preview and the exported GLB, fitted to the motion.

The machines come from motion-assets/equipment/source/equipment.blend, without its
textures. They're drawn for nobody in particular, so each part is stretched along its
straight beams until the pads and handles are where the body needs them. The parts of
a machine are its separate shells, named by the lowest vertex index in each (PARTS).

The pack's barbells have octagonal plates and it has no pull-up rig, so those are
modelled here.

Coordinates: pack units (x, y, z) go in, clip metres (+Y up, body faces +Z) come out;
`v` from preview.py turns those into Blender's.
"""

from __future__ import annotations

import math

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

# Plain greys, no textures: (diffuse, metallic, roughness).
MATERIALS = {
	'frame': ((0.20, 0.21, 0.23), 0.3, 0.5),
	'pad': ((0.09, 0.09, 0.10), 0.0, 0.7),
	'steel': ((0.55, 0.57, 0.60), 0.9, 0.3),
	'rubber': ((0.06, 0.06, 0.065), 0.0, 0.6),
}

# Bench press, without its resting barbell (264, 324, 436) and the rack's feet (564..588).
BENCH_PAD, BENCH_FRAME, BENCH_FEET = (0,), (60,), (548, 556)
# "Bench press-dn", the decline press: its pad, for every sloped bench.
SLOPE_PAD = (540,)
# "Armpit", the lat pulldown.
LAT_SEAT, LAT_ROLLER, LAT_BAR = (66,), (36,), (0, 329, 689)
LAT_FRAME = (96, 128, 257, 946, 335, 365, 1054, 385, 471, 1160, 130, 819)
LAT_STACK = (148, 154, 160, 166, 172, 178, 184, 190)
LAT_LIFTED = (196, 202, 208, 214, 220, 299)  # the plates pinned to the cable
LAT_CABLE = (311,)
LAT_PULLEY = (385,)
# "Parallel", the dip station.
DIP_HANDLES = (134, 426)
DIP_PADS = (80, 372, 232)
# The upright knee-raise grips (72, 104, 364, 396) are left out: they'd be where the shoulders go.
DIP_FRAME = (0, 4, 12, 20, 188, 196, 198, 220, 262, 312, 480, 488, 490, 512)
DUMBBELL = (254,)  # on the "Dumbbell stand"


class Pack:
	"""The models of the equipment file, split into shells."""

	def __init__(self, path):
		with bpy.data.libraries.load(str(path)) as (src, dst):
			dst.objects = [n for n in src.objects if n in ('Bench press', 'Bench press-dn', 'Armpit', 'Parallel', 'Dumbbell stand')]
		self.models = {}
		for o in dst.objects:
			self.models[o.name] = self._shells(o)
			bpy.data.objects.remove(o)

	@staticmethod
	def _shells(o):
		me = o.data
		world = o.matrix_basis  # the objects have no parents
		co = np.array([world @ p.co for p in me.vertices])
		co -= [(co[:, 0].min() + co[:, 0].max()) / 2, (co[:, 1].min() + co[:, 1].max()) / 2, co[:, 2].min()]
		root = np.arange(len(co))

		def find(i):
			while root[i] != i:
				root[i] = root[root[i]]
				i = root[i]
			return i

		for e in me.edges:
			a, b = find(e.vertices[0]), find(e.vertices[1])
			root[max(a, b)] = min(a, b)
		owner = np.array([find(i) for i in range(len(co))])
		faces = {}
		for p in me.polygons:
			faces.setdefault(int(owner[p.vertices[0]]), []).append((tuple(p.vertices), p.use_smooth))
		return co, faces

	def take(self, model, parts):
		"""(points, faces) of some shells, reindexed."""
		co, faces = self.models[model]
		picked = [f for p in parts for f in faces[p]]
		ids = sorted({i for f, _ in picked for i in f})
		new = {i: k for k, i in enumerate(ids)}
		return co[ids].copy(), [(tuple(new[i] for i in f), s) for f, s in picked]


def remap(x, *pairs):
	"""Piecewise-linear map through (from, to) pairs, continuing with the end slopes."""
	a, b = (np.array(c, float) for c in zip(*sorted(pairs)))
	y = np.interp(x, a, b)
	y = np.where(x < a[0], b[0] + (x - a[0]) * (b[1] - b[0]) / (a[1] - a[0]), y)
	return np.where(x > a[-1], b[-1] + (x - a[-1]) * (b[-1] - b[-2]) / (a[-1] - a[-2]), y)


class Builder:
	def __init__(self, v, key_transform, along_x, frames: int, pack_path=None):
		self.v, self.key, self.along_x, self.T = v, key_transform, along_x, frames
		self.pack = Pack(pack_path) if pack_path else None
		self.mats = {}
		for name, (rgb, metal, rough) in MATERIALS.items():
			m = bpy.data.materials.new('equipment_' + name)
			m.use_nodes = True
			bsdf = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
			bsdf.inputs['Base Color'].default_value = (*rgb, 1)
			bsdf.inputs['Metallic'].default_value = metal
			bsdf.inputs['Roughness'].default_value = rough
			m.diffuse_color, m.metallic, m.roughness = (*rgb, 1), metal, rough
			self.mats[name] = m
		self.objects = []

	# ── building blocks ──────────────────────────────────────────────────────

	def mesh(self, name, points, faces, mat):
		"""points in clip metres; faces as (indices, smooth)."""
		me = bpy.data.meshes.new(name)
		me.from_pydata([self.v(p) for p in points], [], [f for f, _ in faces])
		me.polygons.foreach_set('use_smooth', [s for _, s in faces])
		bm = bmesh.new()
		bm.from_mesh(me)
		bmesh.ops.recalc_face_normals(bm, faces=bm.faces)  # the fitting may mirror a part
		bm.to_mesh(me)
		bm.free()
		return self.add(name, me, mat)

	def add(self, name, me, mat):
		me.materials.append(self.mats[mat])
		o = bpy.data.objects.new(name, me)
		bpy.context.scene.collection.objects.link(o)
		self.objects.append(o)
		return o

	def part(self, name, model, parts, fit, mat):
		co, faces = self.pack.take(model, parts)
		return self.mesh(name, np.stack(fit(*co.T), axis=-1), faces, mat)

	def empty(self, name):
		e = bpy.data.objects.new(name, None)
		bpy.context.scene.collection.objects.link(e)
		self.objects.append(e)
		return e

	def lathe(self, name, profile, mat, segs=48):
		"""Spin (x, radius) points around the X axis. A repeated point makes a hard edge."""
		points, faces = [], []
		for x, r in profile:
			for k in range(segs):
				a = 2 * math.pi * k / segs
				points.append((x, r * math.cos(a), r * math.sin(a)))
		for i in range(len(profile) - 1):
			if profile[i] == profile[i + 1]:
				continue
			for k in range(segs):
				n = (k + 1) % segs
				faces.append(((i * segs + k, i * segs + n, (i + 1) * segs + n, (i + 1) * segs + k), True))
		return self.mesh(name, points, faces, mat)

	def rod(self, name, a, b, r, mat, segs=12):
		a, b = self.v(a), self.v(b)
		me = bpy.data.meshes.new(name)
		bm = bmesh.new()
		bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r, radius2=r, depth=(b - a).length,
			matrix=Matrix.Translation((a + b) / 2) @ (b - a).to_track_quat('Z', 'Y').to_matrix().to_4x4())
		for f in bm.faces:
			f.smooth = len(f.verts) == 4
		bm.to_mesh(me)
		bm.free()
		return self.add(name, me, mat)

	def beam(self, name, lo, hi, mat='frame', bevel=0.006):
		"""A box between two corners (clip coordinates) with softened edges."""
		lo, hi = np.minimum(lo, hi), np.maximum(lo, hi)
		me = bpy.data.meshes.new(name)
		bm = bmesh.new()
		size = hi - lo
		bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation(self.v((lo + hi) / 2)) @ Matrix.Diagonal((size[0], size[2], size[1], 1)))
		bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(bevel, 0.3 * float(np.min(size))), segments=2, profile=0.5, affect='EDGES')
		bm.to_mesh(me)
		bm.free()
		return self.add(name, me, mat)

	def cable(self, name, start, path):
		"""A thin cable from a fixed point to a moving one."""
		me = bpy.data.meshes.new(name)
		bm = bmesh.new()
		bmesh.ops.create_cone(bm, cap_ends=True, segments=8, radius1=0.003, radius2=0.003, depth=1)
		bm.to_mesh(me)
		bm.free()
		o = self.add(name, me, 'steel')
		a = self.v(start)
		for t in range(self.T):
			b = self.v(path[t])
			d = b - a
			self.key(o, t + 1, (a + b) / 2, Vector((0, 0, 1)).rotation_difference(d.normalized()), (1, 1, d.length))

	def lift(self, objs, pulled):
		"""Raise weight plates by the length of cable pulled out, frame by frame (metres)."""
		for o in objs:
			for t in range(self.T):
				self.key(o, t + 1, Vector((0, 0, float(pulled[t]))))

	# ── equipment ────────────────────────────────────────────────────────────

	def barbell(self, p):
		"""A 2.2 m Olympic bar with one 45 cm plate and a collar per side."""
		n = p['name']
		half = p['length'] / 2
		root = self.empty(n)
		parts = [self.lathe(f'{n}_shaft', [(-0.66, 0.014), (0.66, 0.014)], 'steel', 24)]
		for s in (-1, 1):
			def at(points):
				out = []
				for x, r in points:
					out += [(s * x, r)] * 2
				return out
			parts.append(self.lathe(f'{n}_sleeve', at([(0.655, 0.0), (0.655, 0.036), (0.685, 0.036), (0.685, 0.025),
				(half - 0.004, 0.025), (half, 0.021), (half, 0.0)]), 'steel', 32))
			# Rim, recessed face, raised hub: the profile of a bumper plate. Centred where preview.py keeps plates.
			parts.append(self.lathe(f'{n}_plate', at([(0.690, 0.026), (0.690, 0.060), (0.697, 0.066), (0.697, 0.165), (0.690, 0.178),
				(0.690, 0.217), (0.698, 0.225), (0.744, 0.225), (0.752, 0.217), (0.752, 0.178), (0.745, 0.165),
				(0.745, 0.066), (0.752, 0.060), (0.752, 0.026)]), 'rubber', 72))
			parts.append(self.lathe(f'{n}_hub', at([(0.689, 0.026), (0.689, 0.048), (0.753, 0.048), (0.753, 0.026)]), 'steel', 32))
			parts.append(self.lathe(f'{n}_collar', at([(0.756, 0.026), (0.756, 0.038), (0.792, 0.038), (0.792, 0.026)]), 'frame', 32))
		for o in parts:
			o.parent = root
		for t in range(self.T):
			self.key(root, t + 1, self.v(p['pos'][t]), self.along_x(self.v(p['axis'][t])))

	def bench(self, p):
		"""The press bench without its rack: the uprights would stand between the camera and the lifter."""
		c, top = p['pos'], p['top_y']
		across = abs(p['dir'][0]) > abs(p['dir'][2])
		head = 1.0 if p['dir'][0 if across else 2] >= 0 else -1.0
		middle = c[0] if across else c[2]
		reach = p['length'] / 2

		def fit(x, y, z):
			up = remap(z, (0, 0), (1.33, top - 0.055), (1.48, top))
			long = remap(x, (-1.43, middle + head * reach), (1.95, middle - head * (reach - 0.02)))
			if across:  # the crossbar under the pad would reach the shin
				y = np.where(z > 0.9, np.clip(y, -0.4, 0.4), y)
			return (long, up, c[2] + y * 0.37) if across else (y * 0.37, up, long)

		self.part('bench_pad', 'Bench press', BENCH_PAD, fit, 'pad')
		self.part('bench_feet', 'Bench press', BENCH_FEET, fit, 'frame')
		spine = self._cut(self.pack.take('Bench press', BENCH_FRAME), ((0, 0.62, 0), (0, 1, 0)), ((0, -0.62, 0), (0, -1, 0)), ((-1.3, 0, 0), (-1, 0, 0)))
		self.mesh('bench_frame', np.stack(fit(*spine[0].T), axis=-1), spine[1], 'frame')
		# The rack was also the head end's leg: stand it on a copy of the foot end's.
		leg = self._cut(self.pack.take('Bench press', BENCH_FRAME), ((1.58, 0, 0), (-1, 0, 0)), ((0, 0, 1.2), (0, 0, 1)))
		for points, faces in (leg, self.pack.take('Bench press', BENCH_FEET)):
			points = points * [-1, 1, 1] + [0.62, 0, 0]
			self.mesh('bench_head_leg', np.stack(fit(*points.T), axis=-1), faces, 'frame')

	def tube(self, name, a, b, w, h, mat='frame', bevel=0.006):
		"""A square tube between two points in the plane x = const, w wide and h high."""
		a, b = np.array(a, float), np.array(b, float)
		d = b - a
		n = np.linalg.norm(d)
		d /= n
		up = np.array([0.0, d[2], -d[1]])
		turn = np.stack([[1.0, 0.0, 0.0], up, d], axis=1)
		me = bpy.data.meshes.new(name)
		bm = bmesh.new()
		bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Diagonal((w, h, n, 1)))
		bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(bevel, 0.3 * min(w, h)), segments=2, profile=0.5, affect='EDGES')
		for p in bm.verts:
			p.co = self.v(turn @ np.array(p.co) + (a + b) / 2)
		bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
		bm.to_mesh(me)
		bm.free()
		return self.add(name, me, mat)

	def sloped_bench(self, p):
		"""A pad on a slope that rises towards +z, on two legs, with leg rollers if it has any."""
		at, along, normal = (np.array(p[k], float) for k in ('pos', 'along', 'normal'))
		low, high = p['ends']
		co, faces = self.pack.take('Bench press-dn', SLOPE_PAD)
		# Lay the pack's pad flat: its own slope is 16 degrees.
		c = co - co.mean(axis=0)
		axes = np.linalg.eigh(c.T @ c)[1]
		long, thick = axes[:, 2] * np.sign(axes[0, 2]), axes[:, 0] * np.sign(axes[2, 0])
		l, t = c @ long, c @ thick
		l = remap(l, (l.min(), low), (l.min() + 0.2, low + 0.074), (l.max() - 0.2, high - 0.074), (l.max(), high))
		t = (t - t.max()) * 0.055 / np.ptp(t)
		self.mesh('slope_pad', np.stack([c[:, 1] * p['width'] / np.ptp(c[:, 1]), *(at + l[:, None] * along + t[:, None] * normal)[:, 1:].T], axis=1), faces, 'pad')
		if 'seat' in p:
			top, (near, far) = p['seat']
			self.beam('slope_seat', (-0.15, top - 0.06, near), (0.15, top, far), 'pad', 0.015)
			self.tube('slope_seat_leg', (0, 0.03, (near + far) / 2 + 0.05), (0, top - 0.05, (near + far) / 2 + 0.05), 0.055, 0.055)
			self.beam('slope_seat_foot', (-0.2, 0.0, (near + far) / 2 + 0.02), (0.2, 0.05, (near + far) / 2 + 0.08))
		under = at - 0.082 * normal
		on = lambda d: under + d * along
		self.tube('slope_spine', on(low + 0.10), on(high - 0.04), 0.055, 0.055)
		feet = []
		for d in (low + 0.16, high - 0.10):
			x = on(d)
			self.tube('slope_leg', (0, 0.03, x[2]), x, 0.055, 0.055)
			self.beam('slope_foot', (-0.24, 0.0, x[2] - 0.03), (0.24, 0.05, x[2] + 0.03))
			feet.append(x[2])
		self.tube('slope_base', (0, 0.03, feet[0]), (0, 0.03, feet[1]), 0.05, 0.045)
		if p['rollers']:
			knee, ankle = (np.array(r, float) for r in p['rollers'])
			# One post between the shins carries both rollers.
			start = on(high - 0.06)
			self.tube('roller_arm', start, knee, 0.045, 0.045)
			self.tube('roller_post', knee, ankle, 0.04, 0.04)
			for name, r in (('knee', knee), ('ankle', ankle)):
				self.rod(f'{name}_axle', r - [0.27, 0, 0], r + [0.27, 0, 0], 0.011, 'steel')
				for s in (-1, 1):
					ends = sorted((s * 0.045, s * 0.255))
					profile = [(ends[0], 0.0), (ends[0], 0.040), (ends[0] + 0.008, 0.048), (ends[1] - 0.008, 0.048), (ends[1], 0.040), (ends[1], 0.0)]
					o = self.lathe(f'{name}_roller', profile, 'pad', 40)
					o.location = self.v(r)

	def lat_machine(self, bar, seat):
		"""The pulldown: sits under the body, its roller on the thighs, its pulley above the bar."""
		pulley, roller = bar['pulley'], seat['roller']
		pelvis, top = seat['pos'][2], seat['top_y']
		path = np.asarray(bar['pos'])

		def height(z):
			return remap(z, (0, 0), (1.47, top - 0.06), (1.63, top), (1.94, roller[1] - 0.035), (2.31, roller[1] + 0.10),
				(5.33, pulley[1]), (5.75, pulley[1] + 0.17))

		def fit(x, y, z):
			low = remap(x, (0.155, roller[2]), (0.935, pelvis))
			at_mast = roller[2] + 0.12
			high = remap(x, (-0.1, at_mast), (1.02, pulley[2]))
			return -y * 0.4, height(z), np.where((z > 4.6) & (x > -0.1), high, low)

		self.part('lat_seat', 'Armpit', LAT_SEAT, fit, 'pad')
		self.part('lat_roller', 'Armpit', LAT_ROLLER, fit, 'pad')
		self.part('lat_frame', 'Armpit', LAT_FRAME, fit, 'frame')
		self.part('lat_stack', 'Armpit', LAT_STACK, fit, 'steel')
		# Only the run along the top: its ends hang to the plates and the bar, which move.
		self.part('lat_run', 'Armpit', LAT_CABLE, lambda x, y, z: fit(x, y, np.maximum(z, 5.5)), 'steel')
		lifted = self.part('lat_lifted', 'Armpit', LAT_LIFTED, fit, 'steel')
		out = np.linalg.norm(path - pulley, axis=1)
		pulled = out - out.min() + 0.01
		self.lift([lifted], pulled)
		x, y, z = self._point(fit, -1.18, 0.0, 2.64)
		self.cable('lat_hoist', self._point(fit, -1.18, 0.0, 5.6), [(x, y + d, z) for d in pulled])
		# The bar hangs from its middle; 4.865 is the height of its straight part.
		handle = self.part('lat_bar', 'Armpit', LAT_BAR,
			lambda x, y, z: (y * 0.42, (z - 4.865) * 0.36, -(x - 1.025) * 0.36), 'steel')
		for t in range(self.T):
			self.key(handle, t + 1, self.v(path[t]))
		self.cable('lat_cable', pulley, path)

	def dip_station(self, p):
		"""The dip station, faced from the front so the bent legs hang clear of the frame."""
		h, half = p['pos'][1], p['half_width']

		def across(y):
			a = np.abs(y)
			return np.sign(y) * remap(a, (0, 0), (0.82, half - 0.071), (0.99, half), (1.20, half + 0.088))

		def fit(x, y, z):
			return across(y), remap(z, (0, 0), (3.57, h), (4.91, h + 0.42)), p['pos'][2] - (x - 1.33) * 0.46

		def grip(x, y, z):
			# Slimmer than the pack's, so fingers close around it.
			thin = np.sign(y) * (half + (np.abs(y) - 0.99) * 0.25)
			return thin, remap(z, (3.50, h - 0.0175), (3.64, h + 0.0175), (4.04, h + 0.148)), p['pos'][2] - (x - 1.33) * 0.46

		self.part('dip_frame', 'Parallel', DIP_FRAME, fit, 'frame')
		self.part('dip_pads', 'Parallel', DIP_PADS, fit, 'pad')
		self.part('dip_handles', 'Parallel', DIP_HANDLES, grip, 'steel')

	def dumbbell(self, p):
		co, faces = self.pack.take('Dumbbell stand', DUMBBELL)
		co = co - (co.min(axis=0) + co.max(axis=0)) / 2
		axis = np.linalg.eigh(co.T @ co)[1]  # it lies tilted on its rack
		co = co @ axis[:, ::-1]
		co *= 0.32 / np.ptp(co[:, 0])
		# Slim the handle to 34 mm; the heads keep their size.
		r = np.hypot(co[:, 1], co[:, 2])
		inner = np.abs(co[:, 0]) < 0.075
		if inner.any():
			co[inner, 1:] *= 0.017 / max(r[inner].max(), 1e-6)
		o = self.mesh(p['name'], co, faces, 'rubber')
		for t in range(self.T):
			self.key(o, t + 1, self.v(p['pos'][t]), self.along_x(self.v(p['axis'][t])))

	def cable_station(self, cables):
		"""One weight-stack tower per side, joined overhead, with a grip on each cable."""
		for c in cables:
			px, py, pz = c['pulley']
			s = math.copysign(1.0, px)
			name = c['name']

			def fit(x, y, z):
				return px - s * (x + 0.92) * 0.42, remap(z, (0, 0), (2.62, 1.05), (5.54, py - 0.02), (5.75, py + 0.07)), pz + y * 0.36

			# The rear half of the pulldown's frame: its posts, without mast, arm and seat.
			posts = self._cut(self.pack.take('Armpit', (96,)), ((-0.86, 0, 0), (1, 0, 0)))
			self.mesh(f'{name}_tower', np.stack(fit(*posts[0].T), axis=-1), posts[1], 'frame')
			self.part(f'{name}_rods', 'Armpit', (257, 946, 130, 819), fit, 'steel')
			self.part(f'{name}_stack', 'Armpit', LAT_STACK, fit, 'steel')
			self.part(f'{name}_wheel', 'Armpit', (335,), fit, 'steel')
			lifted = self.part(f'{name}_lifted', 'Armpit', LAT_LIFTED, fit, 'steel')
			path = np.asarray(c['pos'])
			out = np.linalg.norm(path - c['pulley'], axis=1)
			pulled = out - out.min() + 0.01
			self.lift([lifted], pulled)
			x, y, z = self._point(fit, -1.18, 0.0, 2.64)
			self.cable(f'{name}_hoist', (x, py, z), [(x, y + d, z) for d in pulled])
			# Carries the top beam, from the tower's own crossmember.
			self.beam(f'{name}_riser', (px + s * 0.10, py - 0.10, pz - 0.04), (px + s * 0.18, py + 0.09, pz + 0.04))
			handle = self.lathe(f'{name}_handle', [(-0.065, 0.0), (-0.065, 0.016), (0.065, 0.016), (0.065, 0.0)], 'rubber', 20)
			for t in range(self.T):
				self.key(handle, t + 1, self.v(path[t]), self.along_x(self.v((0, 0, 1))))
			self.cable(f'{name}_cable', c['pulley'], path)
		if len(cables) == 2:
			(ax, y, z), (bx, _, _) = (c['pulley'] for c in cables)
			self.beam('crossover_top', (min(ax, bx) - 0.18, y + 0.07, z - 0.04), (max(ax, bx) + 0.18, y + 0.15, z + 0.04))

	def low_pulley(self, p):
		"""A weight-stack tower in front of the body, with a straight bar on its low pulley."""
		_, py, pz = p['pulley']
		high = 2.05

		def fit(x, y, z):
			return y * 0.36, remap(z, (0, 0), (2.62, 1.05), (5.54, high - 0.02), (5.75, high + 0.07)), pz - (x + 0.92) * 0.42

		posts = self._cut(self.pack.take('Armpit', (96,)), ((-0.86, 0, 0), (1, 0, 0)))
		self.mesh('tower', np.stack(fit(*posts[0].T), axis=-1), posts[1], 'frame')
		self.part('tower_rods', 'Armpit', (257, 946, 130, 819), fit, 'steel')
		self.part('tower_stack', 'Armpit', LAT_STACK, fit, 'steel')
		self.part('tower_wheel', 'Armpit', (335,), fit, 'steel')

		def lowered(x, y, z):
			x, h, d = fit(x, y, z)
			return x, h - high + py, d

		self.part('low_wheel', 'Armpit', (335,), lowered, 'steel')
		self.beam('low_mount', (-0.04, 0.02, pz + 0.03), (0.04, py + 0.02, pz + 0.16))
		lifted = self.part('tower_lifted', 'Armpit', LAT_LIFTED, fit, 'steel')
		path = np.asarray(p['pos'])
		out = np.linalg.norm(path - p['pulley'], axis=1)
		pulled = out - out.min() + 0.01
		self.lift([lifted], pulled)
		x, y, z = self._point(fit, -1.18, 0.0, 2.64)
		self.cable('tower_hoist', (x, high, z), [(x, y + d, z) for d in pulled])
		self.rod('tower_run', (0, py, pz - 0.03), (0, high, pz - 0.03), 0.003, 'steel', 8)
		n, half = p['name'], p['length'] / 2
		bar = self.lathe(n, [(-half, 0.0), (-half, 0.02), (-half, 0.02), (-half + 0.03, 0.02), (-half + 0.03, 0.02), (-half + 0.03, 0.014),
			(-half + 0.03, 0.014), (half - 0.03, 0.014), (half - 0.03, 0.014), (half - 0.03, 0.02), (half - 0.03, 0.02), (half, 0.02),
			(half, 0.02), (half, 0.0)], 'steel', 24)
		for t in range(self.T):
			self.key(bar, t + 1, self.v(path[t]), self.along_x(self.v(p['axis'][t])))
		self.cable('tower_cable', p['pulley'], path)

	@staticmethod
	def _point(fit, x, y, z):
		return tuple(float(c[0]) for c in fit(*(np.array([k]) for k in (x, y, z))))

	@staticmethod
	def _cut(shell, *planes):
		"""Cut a shell by (point, normal) planes, dropping what lies on the normal's side."""
		co, faces = shell
		me = bpy.data.meshes.new('cut')
		me.from_pydata([tuple(p) for p in co], [], [f for f, _ in faces])
		bm = bmesh.new()
		bm.from_mesh(me)
		for point, normal in planes:
			cut = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=point, plane_no=normal, clear_outer=True)
			bmesh.ops.holes_fill(bm, edges=[e for e in cut['geom_cut'] if isinstance(e, bmesh.types.BMEdge)])
		bm.verts.index_update()
		points = np.array([p.co for p in bm.verts])
		polys = [(tuple(p.index for p in f.verts), False) for f in bm.faces]
		bm.free()
		bpy.data.meshes.remove(me)
		return points, polys

	def pull_up_rig(self, p):
		x, y, z = p['pos']
		half, post = 0.78, z + 0.62
		self.rod('rig_bar', (x - half, y, z), (x + half, y, z), 0.015, 'steel', 24)
		for s in (-1, 1):
			c = x + s * half
			# The posts stand in front and arms carry the bar, so nothing hides the body from the side.
			self.beam('rig_post', (c - 0.035, 0.05, post - 0.035), (c + 0.035, y + 0.035, post + 0.035))
			self.beam('rig_arm', (c - 0.03, y - 0.035, z - 0.04), (c + 0.03, y + 0.035, post))
			self.rod('rig_stay', (c, y - 0.02, z + 0.12), (c, y - 0.42, post), 0.018, 'frame')
			self.beam('rig_foot', (c - 0.04, 0.0, z - 0.35), (c + 0.04, 0.06, post + 0.30))
			self.rod('rig_brace', (c, 0.04, post - 0.42), (c, 0.50, post), 0.018, 'frame')
		self.beam('rig_tie', (x - half, 0.005, post + 0.22), (x + half, 0.055, post + 0.30))
		self.beam('rig_top', (x - half, y - 0.035, post - 0.03), (x + half, y + 0.025, post + 0.03))

	def build(self, placed):
		"""Everything in props.json. Returns the objects, or the props it can't build without the pack."""
		kinds = {}
		for p in placed:
			kinds.setdefault(p['type'], []).append(p)
		for p in kinds.get('barbell', []):
			self.barbell(p)
		for p in kinds.get('bar', []):
			self.pull_up_rig(p)
		for p in kinds.get('bench', []):
			self.bench(p)
		for p in kinds.get('step', []):
			z, w, top = p['pos'][2], p['width'] / 2, p['top_y']
			self.beam('step', (-w, 0.0, z - 0.005), (w, top - 0.012, z + 0.30), 'frame', 0.012)
			self.beam('step_top', (-w, top - 0.02, z - 0.010), (w, top, z + 0.305), 'pad', 0.006)
		for p in kinds.get('mat', []):
			w = p['width'] / 2
			self.beam('mat', (-w, 0.0, p['pos'][2] + p['ends'][0]), (w, 0.012, p['pos'][2] + p['ends'][1]), 'pad', 0.005)
		for p in kinds.get('sloped_bench', []):
			self.sloped_bench(p)
		for p in kinds.get('parallel_bars', []):
			self.dip_station(p)
		for p in kinds.get('dumbbell', []):
			self.dumbbell(p)
		if kinds.get('cable'):
			self.cable_station(kinds['cable'])
		for p in kinds.get('cable_bar', []):
			self.low_pulley(p)
		for bar, seat in zip(kinds.get('lat_bar', []), kinds.get('seat', [])):
			self.lat_machine(bar, seat)
		return self.objects
