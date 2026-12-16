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
BEHIND = 0.16  # from a pulley at hand height back to the tower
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

	def plates(self, n, s, start, count=1):
		"""45 cm bumper plates and a collar on one end (s = -1 or 1) of a sleeve along x, from `start` outwards."""
		def lathe(name, shift, points, mat, segs):
			return self.lathe(name, [q for x, r in points for q in [(s * (x - 0.690 + shift), r)] * 2], mat, segs)

		parts = []
		for k in range(count):
			x = start + k * 0.064
			# Rim, recessed face, raised hub.
			parts.append(lathe(f'{n}_plate', x, [(0.690, 0.026), (0.690, 0.060), (0.697, 0.066), (0.697, 0.165), (0.690, 0.178),
				(0.690, 0.217), (0.698, 0.225), (0.744, 0.225), (0.752, 0.217), (0.752, 0.178), (0.745, 0.165),
				(0.745, 0.066), (0.752, 0.060), (0.752, 0.026)], 'rubber', 72))
			parts.append(lathe(f'{n}_hub', x, [(0.689, 0.026), (0.689, 0.048), (0.753, 0.048), (0.753, 0.026)], 'steel', 32))
		parts.append(lathe(f'{n}_collar', start + (count - 1) * 0.064, [(0.756, 0.026), (0.756, 0.038), (0.792, 0.038), (0.792, 0.026)], 'frame', 32))
		return parts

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
			# Centred where preview.py keeps plates.
			parts += self.plates(n, s, 0.690)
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
			return (long, up, c[2] + y * 0.37) if across else (c[0] + y * 0.37, up, long)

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

	def stack(self, pz, top, facing=-1):
		"""A weight stack between two posts. facing: -1 towards a body behind it, 1 towards one in front."""
		def fit(x, y, z):
			return y * 0.36, remap(z, (0, 0), (2.62, 1.05 if top > 1.6 else 0.62), (5.54, top - 0.02), (5.75, top + 0.07)), pz + facing * (x + 0.92) * 0.42

		posts = self._cut(self.pack.take('Armpit', (96,)), ((-0.86, 0, 0), (1, 0, 0)))
		self.mesh('tower', np.stack(fit(*posts[0].T), axis=-1), posts[1], 'frame')
		self.part('tower_rods', 'Armpit', (257, 946, 130, 819), fit, 'steel')
		self.part('tower_stack', 'Armpit', LAT_STACK, fit, 'steel')
		self.part('tower_wheel', 'Armpit', (335,), fit, 'steel')
		return fit

	def hoist(self, fit, top, pulled):
		"""The plates pinned to the cable, raised by what is pulled out."""
		pulled = np.asarray(pulled) + 0.01
		self.lift([self.part('tower_lifted', 'Armpit', LAT_LIFTED, fit, 'steel')], pulled)
		x, y, z = self._point(fit, -1.18, 0.0, 2.64)
		self.cable('tower_hoist', (x, top, z), [(x, y + d, z) for d in pulled])

	def pad(self, name, centre, along, length, width, thick=0.055):
		"""A cushion in the plane x = const, its long side along a direction."""
		a, c = np.asarray(along, float), np.asarray(centre, float)
		self.tube(name, c - a * length / 2, c + a * length / 2, width, thick, 'pad', 0.018)

	def leg_machine(self, p):
		"""Leg extension (sitting) or leg curl (lying): pads for the body, a weight stack and an arm that
		turns about the knees. The arm is on the far side, where it hides nothing."""
		knee, pelvis, chest, roller = (np.asarray(p[k], float) for k in ('knee', 'pelvis', 'chest', 'roller'))
		sitting = p['mode'] == 'extension'
		top = pelvis[1] - p['pad_gap']
		z0, z1 = pelvis[2], knee[2]
		if sitting:
			front = z1 - 0.115
			self.beam('leg_seat', (-0.20, top - 0.06, z0 - 0.19), (0.20, top, front), 'pad', 0.02)
			up = chest - pelvis
			up = up * [0, 1, 1] / np.linalg.norm(up[1:])
			back = np.array([0.0, up[2], -up[1]])
			self.pad('leg_back', (pelvis * [0, 1, 1]) + 0.36 * up + 0.175 * back, up, 0.62, 0.34)
			behind = pelvis * [0, 1, 1] + 0.30 * up + 0.22 * back
			post = behind[2] - 0.03
			self.tube('leg_back_post', (0, 0.04, post - 0.04), behind, 0.06, 0.05)
			pz, facing = post - 0.16, -1
			lo, hi = z0 - 0.12, front - 0.06
		else:
			front, far = z1 + 0.10, chest[2] + 0.13
			self.beam('leg_bench', (-0.21, top - 0.06, front), (0.21, top, far), 'pad', 0.02)
			lo, hi = front + 0.06, far - 0.10
			pz, facing = far + 0.62, -1
		# The frame under the pads, down to a rail along the floor.
		self.beam('leg_rail', (-0.035, top - 0.12, lo), (0.035, top - 0.06, hi))
		for z in (lo + 0.05, hi - 0.05):
			self.tube('leg_post', (0, 0.03, z), (0, top - 0.10, z), 0.06, 0.06)
			self.beam('leg_foot', (-0.27, 0.0, z - 0.035), (0.27, 0.05, z + 0.035))
		self.tube('leg_base', (0, 0.03, min(lo, pz)), (0, 0.03, max(hi, pz)), 0.06, 0.05)
		# The arm: an axle through the knees, a lever, a roller across the shins.
		x = -0.255
		self.beam('leg_arm_mount', (x - 0.03, top - 0.12, min(z1, hi) - 0.03), (0.03, top - 0.07, min(z1, hi) + 0.03)) if sitting else \
			self.beam('leg_arm_mount', (x - 0.03, top - 0.12, lo - 0.02), (0.03, top - 0.07, lo + 0.04))
		mount = (top - 0.095, min(z1, hi) if sitting else lo + 0.01)
		self.tube('leg_arm_stay', (x, mount[0], mount[1]), (x, knee[1], z1), 0.03, 0.06)
		axle = np.array([x, knee[1], z1])
		hub = self.lathe('leg_arm_hub', [(-0.03, 0.0), (-0.03, 0.045), (0.03, 0.045), (0.03, 0.0)], 'steel', 28)
		hub.location = self.v(axle)
		end = roller.copy()
		end[:, 0] = x
		self.strand('leg_arm_lever', axle, end, 0.02, 'frame')
		self.strand('leg_arm_axle', end, roller * [0, 1, 1] + [0.19, 0, 0], 0.012, 'steel')
		drum = self.lathe('leg_arm_roller', [(-0.18, 0.0), (-0.18, 0.044), (-0.17, 0.052), (0.17, 0.052), (0.18, 0.044), (0.18, 0.0)], 'pad', 36)
		for t in range(self.T):
			self.key(drum, t + 1, self.v(roller[t] * [0, 1, 1]))
		for side, at in zip(('left', 'right'), np.asarray(p['palms'])):
			s = math.copysign(1.0, at[0])
			self.rod(f'leg_grip_{side}', at + [0, 0, -0.075], at + [0, 0, 0.075], 0.015, 'rubber', 20)
			self.rod(f'leg_grip_arm_{side}', at + [0, 0, -0.07], (s * 0.03, top - 0.09, at[2] - 0.07), 0.011, 'frame')
		turn = np.unwrap(np.arctan2(roller[:, 1] - knee[1], roller[:, 2] - knee[2]))
		high = 1.45
		self.hoist(self.stack(pz, high, facing), high, 0.22 * np.abs(turn - turn[0]))

	def leg_press(self, p):
		"""The sled press: a reclined seat, rails at 45 degrees and a loaded sled that moves with the feet."""
		d, sole, pelvis, chest = (np.asarray(p[k], float) for k in ('along', 'sole', 'pelvis', 'chest'))
		flat = np.array([0.0, -d[2], d[1]])  # along the foot plate, towards the heels
		up = chest - pelvis
		up = up * [0, 1, 1] / np.linalg.norm(up[1:])
		back = np.array([0.0, up[2], -up[1]])
		if back[1] > 0:
			back = -back
		hip = pelvis * [0, 1, 1]
		self.pad('press_back', hip + 0.38 * up + 0.150 * back, up, 0.80, 0.40)
		self.pad('press_seat', hip + [0, -0.150, 0.055], (0, 0.30, 0.95), 0.24, 0.40)
		mid = sole.mean(axis=0) * [0, 1, 1]
		s = (sole - mid) @ d
		under = mid + 0.16 * flat  # the rails run below the foot plate
		low, high = under + d * (s.min() - 0.42), under + d * (s.max() + 0.62)
		low = low + d * max(0.0, (0.07 - low[1]) / d[1])
		for x in (-0.36, 0.36):
			self.tube('press_rail', low + [x, 0, 0], high + [x, 0, 0], 0.05, 0.07)
			self.tube('press_stand', (x, 0.03, high[2] + 0.06), high + [x, 0, 0], 0.055, 0.055)
			self.tube('press_base', (x, 0.03, hip[2] - 0.30), (x, 0.03, high[2] + 0.10), 0.055, 0.055)
			self.tube('press_low', (x, 0.03, low[2]), low + [x, 0, 0], 0.05, 0.05)
		for z in (hip[2] - 0.27, high[2] + 0.06):
			self.beam('press_cross', (-0.38, 0.0, z - 0.03), (0.38, 0.055, z + 0.03))
		self.beam('press_top', (-0.38, high[1] - 0.03, high[2] - 0.03), (0.38, high[1] + 0.03, high[2] + 0.03))
		spine = hip + 0.40 * up + 0.22 * back
		self.tube('press_back_rail', spine - 0.34 * up, spine + 0.34 * up, 0.06, 0.05)
		self.tube('press_back_post', (0, 0.03, (spine + 0.22 * up)[2]), spine + 0.22 * up, 0.06, 0.06)
		self.tube('press_seat_post', (0, 0.03, hip[2] + 0.05), (0, hip[1] - 0.18, hip[2] + 0.05), 0.06, 0.06)
		self.tube('press_base_mid', (0, 0.03, hip[2] - 0.30), (0, 0.03, hip[2] + 0.10), 0.06, 0.05)
		self.beam('press_cross_seat', (-0.38, 0.0, hip[2] + 0.02), (0.38, 0.055, hip[2] + 0.08))
		self.beam('press_cross_back', (-0.38, 0.0, (spine + 0.22 * up)[2] - 0.03), (0.38, 0.055, (spine + 0.22 * up)[2] + 0.03))
		for side, at in zip(('left', 'right'), np.asarray(p['palms'])):
			self.rod(f'press_grip_{side}', at + [0, 0, -0.075], at + [0, 0, 0.075], 0.015, 'rubber', 20)
			self.rod(f'press_grip_arm_{side}', at + [0, 0, 0.06], (math.copysign(0.36, at[0]), 0.05, at[2] + 0.10), 0.012, 'frame')
		# What moves: the foot plate, its carriage and the weights, which sit far enough up to leave the feet in view.
		sled = [self.tube('sled_plate', mid + 0.014 * d - 0.24 * flat, mid + 0.014 * d + 0.17 * flat, 0.56, 0.028, 'pad')]
		for x in (-0.36, 0.36):
			sled.append(self.tube('sled_runner', under + [x, 0, 0] + d * 0.0, under + [x, 0, 0] + d * 0.36, 0.085, 0.10))
		sled.append(self.tube('sled_cross', under + d * 0.04 - 0.02 * flat, under + d * 0.10 - 0.02 * flat, 0.72, 0.05))
		sled.append(self.tube('sled_arm', under + d * 0.07, mid + 0.03 * d - 0.14 * flat, 0.10, 0.05))
		hub = under + d * 0.30 - 0.02 * flat
		sled.append(self.rod('sled_horn', hub - [0.66, 0, 0], hub + [0.66, 0, 0], 0.025, 'steel', 32))
		for side in (-1, 1):
			for o in self.plates('sled_weight', side, 0.425, 2):
				o.data.transform(Matrix.Translation(self.v(hub)))
				sled.append(o)
		for o in sled:
			for t in range(self.T):
				self.key(o, t + 1, self.v(d * s[t]))

	def tower(self, p):
		"""A weight-stack tower in front of the body, its pulley at any height, with a grip on the cable."""
		_, py, pz = p['pulley']
		top = 2.05
		high = py > top - 0.1  # straight off the upper wheel
		if high:
			top = py

		# A pulley at the height of the hands hangs on a bar in front of the weights, which need the room
		# behind it to go up and down.
		front = 0.5 <= py and not high
		behind = pz + (BEHIND if front else 0.0)
		fit = self.stack(behind, top)

		def wheel(name, y, z):
			"""A copy of the tower's upper wheel with its middle at (y, z)."""
			def at(*p):
				x, h, d = fit(*p)
				return x, h - (top + 0.015) + y, d - (behind + 0.03) + z
			self.part(name, 'Armpit', (335,), at, 'steel')

		if front:
			# The cable comes in under the wheel and turns up, to a spool that sticks out at the top, and over it
			# and the tower's own wheel down to the weights.
			r, run, up = 0.035, pz + 0.035, top + 0.015
			wheel('low_wheel', py + r, pz)
			wheel('low_spool', up, run + r)
			line = lambda name, p, q: self.rod(name, p, q, 0.003, 'steel', 8)
			line('tower_run', (0, py + r, run), (0, up, run))
			line('tower_run', (0, up + r, run + r), (0, up + r, behind + 0.03))
			line('tower_run', (0, up + r, behind + 0.03), (0, top, behind + 0.11))
			for x in (-0.034, 0.034):
				self.beam('low_fork', (x - 0.006, py - 0.085, pz - 0.022), (x + 0.006, py + r + 0.02, pz + 0.022), 'frame', 0.003)
				self.beam('low_arm', (x - 0.008, up - 0.02, run), (x + 0.008, up + 0.02, behind + 0.06), 'frame', 0.004)
			self.beam('low_bar', (-0.40, py - 0.125, pz - 0.025), (0.40, py - 0.075, pz + 0.025))
			for x in (-0.385, 0.385):  # from the bar back to the tower's posts
				self.beam('low_bracket', (x - 0.025, py - 0.125, pz - 0.025), (x + 0.025, py - 0.075, behind + 0.07))
			self.beam('low_tie', (-0.40, 0.0, behind + 0.04), (0.40, 0.05, behind + 0.10))
		elif not high:
			wheel('low_wheel', py + 0.015, pz + 0.03)
			self.beam('low_mount', (-0.04, 0.02, pz + 0.03), (0.04, py + 0.02, pz + 0.16))
			self.rod('tower_run', (0, py, pz - 0.03), (0, top, pz - 0.03), 0.003, 'steel', 8)
		path = {'bar': self.straight_bar, 'rope': self.rope, 'row': self.row_handle}[p.get('grip', 'bar')](p)
		out = np.linalg.norm(path - p['pulley'], axis=1)
		self.hoist(fit, top, out - out.min())
		self.cable('tower_cable', p['pulley'], path)

	def straight_bar(self, p):
		n, half, path = p['name'], p['length'] / 2, np.asarray(p['pos'])
		bar = self.lathe(n, [(-half, 0.0), (-half, 0.02), (-half, 0.02), (-half + 0.03, 0.02), (-half + 0.03, 0.02), (-half + 0.03, 0.014),
			(-half + 0.03, 0.014), (half - 0.03, 0.014), (half - 0.03, 0.014), (half - 0.03, 0.02), (half - 0.03, 0.02), (half, 0.02),
			(half, 0.02), (half, 0.0)], 'steel', 24)
		for t in range(self.T):
			self.key(bar, t + 1, self.v(path[t]), self.along_x(self.v(p['axis'][t])))
		return path

	def rope(self, p):
		"""Two strands from a ring on the cable, through the hands to a knob at each end."""
		n, hands = p['name'], np.asarray(p['palms'])
		middle = hands.mean(axis=0)
		spread = np.linalg.norm(hands[0] - hands[1], axis=1) / 2
		to = np.asarray(p['pulley']) - middle
		ring = middle + to / np.linalg.norm(to, axis=1, keepdims=True) * np.sqrt(np.maximum(0.27**2 - spread**2, 0.1**2))[:, None]
		for side, hand in zip(('left', 'right'), hands):
			d = hand - ring
			d /= np.linalg.norm(d, axis=1, keepdims=True)
			self.strand(f'{n}_{side}_rope', ring, hand + 0.055 * d, 0.0135, 'rubber')
			knob = self.lathe(f'{n}_{side}_knob', [(-0.02, 0.0), (-0.02, 0.018), (-0.012, 0.026), (0.016, 0.026), (0.022, 0.02), (0.022, 0.0)], 'rubber', 20)
			for t in range(self.T):
				self.key(knob, t + 1, self.v(hand[t] + 0.065 * d[t]), self.along_x(self.v(d[t])))
		eye = self.lathe(f'{n}_ring', [(-0.022, 0.0), (-0.022, 0.018), (0.022, 0.018), (0.022, 0.0)], 'steel', 16)
		for t in range(self.T):
			self.key(eye, t + 1, self.v(ring[t]), self.along_x(self.v(to[t])))
		return ring

	def row_handle(self, p):
		"""Two short grips close together, palms facing, joined in front of the knuckles."""
		n, hands, up = p['name'], np.asarray(p['palms']), np.asarray(p['thumbs'])
		middle = hands.mean(axis=0)
		to = np.asarray(p['pulley']) - middle
		to /= np.linalg.norm(to, axis=1, keepdims=True)
		eye = middle + 0.15 * to
		for side, hand, u in zip(('left', 'right'), hands, up):
			u = u / np.linalg.norm(u, axis=1, keepdims=True)
			self.strand(f'{n}_{side}_handle', hand - 0.062 * u, hand + 0.062 * u, 0.015, 'rubber')
			for k, end in enumerate((-0.058, 0.058)):
				self.strand(f'{n}_{side}_handle_arm{k}', hand + end * u, eye, 0.007, 'steel')
		return eye

	def strand(self, name, a, b, r, mat):
		"""A round piece between two moving points."""
		a, b = (np.broadcast_to(np.asarray(x, float), (self.T, 3)) for x in (a, b))
		o = self.lathe(name, [(-0.5, 0.0), (-0.5, r), (-0.5, r), (0.5, r), (0.5, r), (0.5, 0.0)], mat, 16)
		for t in range(self.T):
			d = self.v(b[t]) - self.v(a[t])
			self.key(o, t + 1, (self.v(a[t]) + self.v(b[t])) / 2, self.along_x(d), (d.length, 1, 1))

	def row_bench(self, p, tower):
		"""The seat of the cable row, its rail towards the tower and a plate per foot."""
		top, z = p['top_y'], p['pos'][2]
		a, b = (z + e for e in p['ends'])
		end = tower['pulley'][2] + BEHIND + 0.07 if tower else b + 0.6  # into the bar between the tower's feet
		self.beam('row_seat', (-0.15, top - 0.055, a), (0.15, top, b), 'pad', 0.018)
		self.tube('row_rail', (0, top - 0.09, a + 0.06), (0, top - 0.09, b - 0.04), 0.06, 0.06)
		for x in (a + 0.10, b - 0.10):
			self.tube('row_leg', (0, 0.03, x), (0, top - 0.07, x), 0.055, 0.055)
		self.beam('row_foot', (-0.24, 0.0, a + 0.07), (0.24, 0.05, a + 0.13))
		self.tube('row_base', (0, 0.03, a + 0.10), (0, 0.03, end), 0.055, 0.05)
		s = p['slope']
		along, normal = np.array([0.0, math.sin(s), math.cos(s)]), np.array([0.0, math.cos(s), -math.sin(s)])
		for side, at in zip(('left', 'right'), np.asarray(p['soles'])):
			c = at - 0.012 * normal
			self.tube(f'row_plate_{side}', c - 0.15 * along, c + 0.15 * along, 0.13, 0.022, 'pad')
		middle = np.mean(p['soles'], axis=0) - 0.035 * normal
		self.rod('row_axle', middle - [0.16, 0, 0], middle + [0.16, 0, 0], 0.014, 'steel')
		self.tube('row_post', (0, 0.04, middle[2]), middle, 0.05, 0.05)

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
		half = 0.78
		# The posts stand in front and arms carry the bar, so nothing hides the body from the side. Legs that
		# come up in front need the posts behind.
		d = -1 if p.get('posts') == 'behind' else 1
		ahead = lambda a, b: sorted((z + d * a, z + d * b))  # depth from the bar towards the posts
		post = 0.62
		self.rod('rig_bar', (x - half, y, z), (x + half, y, z), 0.015, 'steel', 24)

		def beam(name, x0, x1, y0, y1, a, b):
			lo, hi = ahead(a, b)
			self.beam(name, (x0, y0, lo), (x1, y1, hi))

		for s in (-1, 1):
			c = x + s * half
			beam('rig_post', c - 0.035, c + 0.035, 0.05, y + 0.035, post - 0.035, post + 0.035)
			beam('rig_arm', c - 0.03, c + 0.03, y - 0.035, y + 0.035, -0.04, post)
			self.rod('rig_stay', (c, y - 0.02, z + d * 0.12), (c, y - 0.42, z + d * post), 0.018, 'frame')
			beam('rig_foot', c - 0.04, c + 0.04, 0.0, 0.06, -0.35, post + 0.30)
			self.rod('rig_brace', (c, 0.04, z + d * (post - 0.42)), (c, 0.50, z + d * post), 0.018, 'frame')
		beam('rig_tie', x - half, x + half, 0.005, 0.055, post + 0.22, post + 0.30)
		beam('rig_top', x - half, x + half, y - 0.035, y + 0.025, post - 0.03, post + 0.03)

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
		for p in kinds.get('wall', []):
			w, z, d = p['width'] / 2, p['pos'][2], -p['facing'] * 0.05
			self.beam('wall', (-w, 0.0, min(z, z + d)), (w, p['height'], max(z, z + d)), 'frame', 0.006)
		for p in kinds.get('post', []):
			x, _, z = p['pos']
			self.rod('post', (x, 0.04, z), (x, p['height'], z), 0.019, 'steel', 28)
			self.beam('post_foot', (x - 0.20, 0.0, z - 0.03), (x + 0.20, 0.05, z + 0.03))
			self.beam('post_foot', (x - 0.03, 0.0, z - 0.03), (x + 0.03, 0.05, z + 0.32))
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
			self.tower(p)
		for p in kinds.get('leg_machine', []):
			self.leg_machine(p)
		for p in kinds.get('leg_press', []):
			self.leg_press(p)
		for p in kinds.get('row_bench', []):
			self.row_bench(p, next(iter(kinds.get('cable_bar', [])), None))
		for bar, seat in zip(kinds.get('lat_bar', []), kinds.get('seat', [])):
			self.lat_machine(bar, seat)
		return self.objects
