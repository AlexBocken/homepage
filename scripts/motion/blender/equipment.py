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
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector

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
# As in lib/choreo.py: the lever of the seated calf raise.
CALF_LEVER = (0.038, 1.02, 0.655, 0.098, 0.081)
DUMBBELL = (254,)  # on the "Dumbbell stand"
# The boots are graphite and rubber like the machines; lining, collar and laces differ just enough to be told apart.
BOOTS = {'boot_textile': ((0.10, 0.105, 0.115), 0.0, 0.85), 'boot_laces': ((0.42, 0.43, 0.46), 0.0, 0.7)}


class Pack:
	"""The models of the equipment file, split into shells."""

	def __init__(self, path):
		with bpy.data.libraries.load(str(path)) as (src, dst):
			dst.objects = [n for n in src.objects if n in ('Bench press', 'Bench press-dn', 'Armpit', 'Parallel', 'Dumbbell stand', 'Butterfly', 'Treadmill')]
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
	def __init__(self, v, key_transform, along_x, frames: int, pack_path=None, plain=False):
		"""plain: without what an icon doesn't show and takes long to build."""
		self.plain = plain
		self.v, self.key, self.along_x, self.T = v, key_transform, along_x, frames
		self.pack = Pack(pack_path) if pack_path else None
		self.mats = {}
		self.paint(MATERIALS)
		self.objects = []
		self.source = pack_path
		self.spokes = []  # of the road bike's wheels, for smear()
		self.ropes = []  # (rope, its turn per frame, its radius), for smear()
		self.sheer = False  # something fades out: smear() lets light through more layers of it

	def paint(self, materials):
		for name, (rgb, metal, rough) in materials.items():
			m = bpy.data.materials.new('equipment_' + name)
			m.use_nodes = True
			bsdf = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
			bsdf.inputs['Base Color'].default_value = (*rgb, 1)
			bsdf.inputs['Metallic'].default_value = metal
			bsdf.inputs['Roughness'].default_value = rough
			m.diffuse_color, m.metallic, m.roughness = (*rgb, 1), metal, rough
			self.mats[name] = m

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
		"""A thin cable from a point, fixed or moving, to a moving one."""
		me = bpy.data.meshes.new(name)
		bm = bmesh.new()
		bmesh.ops.create_cone(bm, cap_ends=True, segments=8, radius1=0.003, radius2=0.003, depth=1)
		bm.to_mesh(me)
		bm.free()
		o = self.add(name, me, 'steel')
		start = np.broadcast_to(np.asarray(start, float), (self.T, 3))
		for t in range(self.T):
			a, b = self.v(start[t]), self.v(path[t])
			d = b - a
			self.key(o, t + 1, (a + b) / 2, Vector((0, 0, 1)).rotation_difference(d.normalized()), (1, 1, d.length))

	def lift(self, objs, pulled):
		"""Raise weight plates by the length of cable pulled out, frame by frame (metres)."""
		for o in objs:
			for t in range(self.T):
				self.key(o, t + 1, Vector((0, 0, float(pulled[t]))))

	# ── equipment ────────────────────────────────────────────────────────────

	def plates(self, n, s, start, count=1, radius=0.225):
		"""Bumper plates and a collar on one end (s = -1 or 1) of a sleeve along x, from `start` outwards. 45 cm across,
		or smaller with the same hub."""
		size = lambda r: r if r < 0.07 else 0.07 + (r - 0.07) * (radius - 0.07) / 0.155

		def lathe(name, shift, points, mat, segs):
			return self.lathe(name, [q for x, r in points for q in [(s * (x - 0.690 + shift), r)] * 2], mat, segs)

		parts = []
		for k in range(count):
			x = start + k * 0.064
			# Rim, recessed face, raised hub.
			parts.append(lathe(f'{n}_plate', x, [(0.690, 0.026), (0.690, 0.060), (0.697, 0.066), (0.697, size(0.165)), (0.690, size(0.178)),
				(0.690, size(0.217)), (0.698, size(0.225)), (0.744, size(0.225)), (0.752, size(0.217)), (0.752, size(0.178)), (0.745, size(0.165)),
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
			parts += self.plates(n, s, 0.690, radius=p.get('plate_radius', 0.225))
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

	def run(self, name, line, w, h, ends=(None, None), mat='frame', bevel=0.006):
		"""One square tube along a line with corners in a plane x = const, w wide and h high, its corners mitred without a gap.
		ends: the direction a cut end faces, where it isn't square to the tube; an end that lies inside another tube is cut along that one."""
		q = np.array(line, float)
		d = np.diff(q, axis=0)
		d /= np.linalg.norm(d, axis=1, keepdims=True)
		up = np.stack([0 * d[:, 0], d[:, 2], -d[:, 1]], axis=1)
		a, b, c = w / 2, h / 2, min(bevel, 0.3 * min(w, h))
		shape = [(sx * (a - c * i), sy * (b - c * k)) for sx, sy, turns in ((1, 1, ((0, 1), (0.29, 0.29), (1, 0))), (-1, 1, ((1, 0), (0.29, 0.29), (0, 1))),
			(-1, -1, ((0, 1), (0.29, 0.29), (1, 0))), (1, -1, ((1, 0), (0.29, 0.29), (0, 1)))) for i, k in turns]
		points = []
		for i, at in enumerate(q):
			k = min(i, len(d) - 1)
			cut = d[i - 1] + d[i] if 0 < i < len(d) else np.array(ends[0 if i == 0 else 1] or d[k], float)
			for x, y in shape:
				off = np.array([x, 0, 0]) + y * up[k]
				points.append(at + off - d[k] * (cut @ off) / (cut @ d[k]))
		m = len(shape)
		faces = [((i * m + k, i * m + (k + 1) % m, (i + 1) * m + (k + 1) % m, (i + 1) * m + k), False) for i in range(len(q) - 1) for k in range(m)]
		return self.mesh(name, points, faces + [(tuple(range(m)), False), (tuple(range((len(q) - 1) * m, len(q) * m)), False)], mat)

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
		# Round pads over the thighs, in place of the model's six-sided ones.
		co = np.stack(fit(*self.pack.take('Armpit', LAT_ROLLER)[0].T), axis=-1)
		(wide, y, z), low = (co.max(axis=0) + co.min(axis=0)) / 2 * [0, 1, 1] + [co[:, 0].max(), 0, 0], co[:, 1].min()
		r = y - low
		for s in (-1, 1):
			o = self.lathe('lat_roller', [(s * x, q) for x, q in ((0.045, 0.0), (0.045, r - 0.010), (0.055, r), (wide - 0.010, r), (wide, r - 0.010), (wide, 0.0)) for _ in (0, 1)], 'pad', 40)
			o.location = self.v((0, y, z))
		self.rod('lat_roller_axle', (-wide - 0.015, y, z), (wide + 0.015, y, z), 0.012, 'steel', 20)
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
		size = p.get('length', 0.32)  # a lighter one is shorter
		co *= size / np.ptp(co[:, 0])
		# Slim the handle to 34 mm; the heads keep their size.
		r = np.hypot(co[:, 1], co[:, 2])
		inner = np.abs(co[:, 0]) < 0.075 * size / 0.32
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
			self.cable(f'{name}_cable', c['pulley'], self.stirrup(c))  # the handle turns with the hand
		if len(cables) == 2:
			(ax, y, z), (bx, _, _) = (c['pulley'] for c in cables)
			self.beam('crossover_top', (min(ax, bx) - 0.18, y + 0.07, z - 0.04), (max(ax, bx) + 0.18, y + 0.15, z + 0.04))

	def stack(self, pz, top, facing=-1, beside=None):
		"""A weight stack between two posts. facing: -1 towards a body behind it, 1 towards one in front. beside: at this x, to the
		right of a body, its posts one behind the other."""
		def fit(x, y, z):
			if beside is not None:
				_, up, out = turned(x, y, z)
				return beside - (out - pz) * facing, up, pz + y * 0.36
			return turned(x, y, z)

		def turned(x, y, z):
			return y * 0.36, remap(z, (0, 0), (2.62, 1.05 if top > 1.6 else 0.62), (5.54, top - 0.02), (5.75, top + 0.07)), pz + facing * (x + 0.92) * 0.42

		posts = self._cut(self.pack.take('Armpit', (96,)), ((-0.86, 0, 0), (1, 0, 0)))
		self.mesh('tower', np.stack(fit(*posts[0].T), axis=-1), posts[1], 'frame')
		self.part('tower_rods', 'Armpit', (257, 946, 130, 819), fit, 'steel')
		self.part('tower_stack', 'Armpit', LAT_STACK, fit, 'steel')
		if beside is None:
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
		turns about the knees. The arm is on the far side, where it hides nothing, and so are the weights: their cable runs over two
		pulleys on top and down to a wheel that turns with the arm."""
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
			self.pad('leg_back', (pelvis * [0, 1, 1]) + 0.36 * up + 0.157 * back, up, 0.62, 0.34)
			behind = pelvis * [0, 1, 1] + 0.30 * up + 0.22 * back
			post = behind[2] - 0.03
			self.tube('leg_back_post', (0, 0.04, post - 0.04), behind - 0.05 * back, 0.06, 0.05)  # up into the pad
			lo, hi = z0 - 0.12, front - 0.06
		else:
			front, far = z1 + 0.10, chest[2] + 0.13
			self.beam('leg_bench', (-0.21, top - 0.06, front), (0.21, top, far), 'pad', 0.02)
			lo, hi = front + 0.06, far - 0.10
		# The frame under the pads, down to a rail along the floor.
		self.beam('leg_rail', (-0.035, top - 0.12, lo), (0.035, top - 0.06, hi))
		for z in (lo + 0.05, hi - 0.05):
			self.tube('leg_post', (0, 0.03, z), (0, top - 0.10, z), 0.06, 0.06)
			self.beam('leg_foot', (-0.27, 0.0, z - 0.035), (0.27, 0.05, z + 0.035))
		self.tube('leg_base', (0, 0.03, min(lo, post - 0.07) if sitting else lo), (0, 0.03, hi), 0.06, 0.05)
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
		end[:, 0] = x_arm = x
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
		# The weights. Where the cable comes down, the wheel's rim goes down too as the weight is raised.
		wheel, r, thin, way = 0.15, 0.040, 0.003, -1 if sitting else 1
		high, tall, beside = 1.40, 1.48, -0.68
		down = z1 + way * wheel
		pz = down + way * 0.47
		fit = self.stack(pz, high, -1, beside)
		self.hoist(fit, tall, wheel * np.abs(turn - turn[0]))
		cx = self._point(fit, -1.18, 0.0, 2.64)[0]
		for z in (pz - way * r, down + way * r):
			self.sheave('tower_sheave', tall, z, r, cx)
		self.rod('tower_run', (cx, tall + r, pz - way * r), (cx, tall + r, down + way * r), thin, 'steel', 8)
		self.rod('tower_run', (cx, tall, down), (cx, knee[1], down), thin, 'steel', 8)
		for a, b, z in ((np.pi / 2, 0 if way > 0 else np.pi, pz - way * r), (np.pi / 2, np.pi if way > 0 else 0, down + way * r)):
			self.cord('tower_run', [(cx, tall + r * math.sin(q), z + r * math.cos(q)) for q in np.linspace(a, b, 10)], thin)
		for x in (cx - 0.027, cx + 0.027):
			self.beam('tower_arm', (x - 0.005, tall - 0.020, down + way * (r - 0.02)), (x + 0.005, tall + 0.018, pz), 'frame', 0.003)
		for z in (pz - way * 0.33, pz - way * 0.10):
			self.beam('tower_arm_foot', (beside, high - 0.06, z - 0.02), (cx + 0.032, tall - 0.012, z + 0.02), 'frame', 0.004)
		# The wheel on the arm's axle, its bearing on a post of its own, and what ties both to the bench.
		self.sheave('leg_wheel', knee[1], z1, wheel, cx)
		self.cord('tower_run', [(cx, knee[1] + wheel * math.sin(q), z1 + wheel * math.cos(q)) for q in (np.linspace(0, -1.2 * np.pi, 40) if way > 0 else np.linspace(np.pi, 2.2 * np.pi, 40))], thin)
		self.rod('leg_wheel_axle', (cx - 0.04, knee[1], z1), (x_arm, knee[1], z1), 0.016, 'steel', 24)
		stand = cx + 0.075
		self.beam('leg_wheel_post', (stand - 0.025, 0.03, z1 - 0.03), (stand + 0.025, knee[1] + 0.035, z1 + 0.03))
		self.beam('leg_wheel_foot', (stand - 0.03, 0.0, min(z1 - way * 0.05, pz - way * 0.36)), (stand + 0.03, 0.05, max(z1 - way * 0.05, pz - way * 0.36)))
		at = hi - 0.05 if sitting else lo + 0.05
		self.beam('leg_foot', (stand, 0.0, at - 0.035), (0, 0.05, at + 0.035))
		self.beam('leg_foot', (beside, 0.0, pz - way * 0.36 - 0.035), (stand + 0.03, 0.05, pz - way * 0.36 + 0.035))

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
			# Up from the floor and on along the slope in one piece; its upper end is inside the upright.
			self.run('press_rail', [(x, 0.03, low[2]), low + [x, 0, 0], high + [x, 0, 0]], 0.05, 0.06, (None, (0, 0, 1)))
			self.beam('press_stand', (x - 0.0275, 0.03, high[2] - 0.0275), (x + 0.0275, high[1] + 0.045, high[2] + 0.0275))
			self.tube('press_base', (x, 0.03, hip[2] - 0.30), (x, 0.03, high[2] + 0.0275), 0.055, 0.055)
		for z in (hip[2] - 0.27, high[2]):
			self.beam('press_cross', (-0.38, 0.0, z - 0.03), (0.38, 0.055, z + 0.03))
		self.beam('press_top', (-0.38, high[1] - 0.02, high[2] - 0.025), (0.38, high[1] + 0.04, high[2] + 0.025))
		spine = hip + 0.40 * up + 0.200 * back
		self.tube('press_back_rail', spine - 0.34 * up, spine + 0.34 * up, 0.06, 0.05)
		self.run('press_back_post', [(0, 0.03, (spine + 0.22 * up)[2]), spine + 0.22 * up], 0.055, 0.06, (None, tuple(-back)))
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
		if 'turn' in p:  # built in front of the body like the others, then turned about the vertical
			a, shift = math.radians(p['turn']), np.array([0.0, 0.0, p['shift']])
			back = np.array([[math.cos(a), 0, -math.sin(a)], [0, 1, 0], [math.sin(a), 0, math.cos(a)]])
			first = len(self.objects)
			self.tower({k: x for k, x in p.items() if k not in ('turn', 'shift')} | {'ratio': 0.5, 'pulley': back @ (np.asarray(p['pulley']) - shift),
				'pos': (np.asarray(p['pos']) - shift) @ back.T, 'axis': np.asarray(p['axis']) @ back.T})
			made, root = self.objects[first:], self.empty('turned')
			root.location, root.rotation_euler = self.v(shift), (0, 0, a)
			for o in made:
				o.parent = o.parent or root
			return
		_, py, pz = p['pulley']
		start = p['pulley']
		top = 2.05
		high = py > top - 0.1  # straight off the upper wheel
		if high:
			top = py

		# A pulley at the height of the hands hangs on a bar in front of the weights, which need the room
		# behind it to go up and down.
		front = 0.5 <= py and not high
		behind = pz + (BEHIND if front else 0.0 if high else 0.13)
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
			start = self.low_pulley(p, behind, top)
		path = {'bar': self.straight_bar, 'rope': self.rope, 'row': self.row_handle, 'stirrup': self.stirrup, 'low_rope': self.low_rope}[p.get('grip', 'bar')](p)
		out = np.linalg.norm(path - p['pulley'], axis=1)
		# Beside the body the cable runs twice as far as the weights, as on a cable station: a raised arm pulls out a metre.
		self.hoist(fit, top, (out - out.min()) * p.get('ratio', 1.0))
		if callable(start):
			start = start(path)
		self.cable('tower_cable', start, path)

	def sheave(self, name, y, z, r, x=0.0):
		"""A grooved pulley in a plane x = const; r: where the cable lies in it."""
		rim = [(-0.013, 0.0), (-0.013, r + 0.008), (-0.008, r + 0.008), (0.0, r - 0.002), (0.008, r + 0.008), (0.013, r + 0.008), (0.013, 0.0)]
		o = self.lathe(name, [q for q in rim for _ in (0, 1)], 'steel', 40)
		o.location = self.v((x, y, z))
		pin = self.rod(name + '_pin', (-0.032, 0, 0), (0.032, 0, 0), 0.009, 'frame', 20)
		pin.location = self.v((x, y, z))

	def low_pulley(self, p, behind, top):
		"""A pulley near the floor: the cable comes in under it, runs up in front of the weights, over a second one at the
		top and over the tower's own wheel down to the plates. Returns where the cable leaves the lower one towards the hands."""
		_, py, pz = p['pulley']
		r, thin = 0.040, 0.003
		run, up = pz + r, top + 0.015
		self.sheave('low_wheel', py, pz, r)
		self.sheave('low_spool', up, run + r, r)
		line = lambda a, b: self.rod('tower_run', a, b, thin, 'steel', 8)
		line((0, py, run), (0, up, run))
		line((0, up + r, run + r), (0, up + r, behind + 0.03))
		line((0, up + r, behind + 0.03), (0, top, behind + 0.11))
		over = np.linspace(np.pi, np.pi / 2, 10)
		self.cord('tower_run', [(0, up + r * math.sin(x), run + r + r * math.cos(x)) for x in over], thin)
		# Held by a fork on a foot that is bolted between the tower's posts, and by an arm from its top beam.
		self.beam('low_tie', (-0.40, 0.0, behind + 0.04), (0.40, 0.05, behind + 0.10))
		self.beam('low_foot', (-0.034, 0.005, pz - 0.03), (0.034, 0.045, behind + 0.06))
		for x in (-0.027, 0.027):
			self.beam('low_fork', (x - 0.005, 0.03, pz - 0.022), (x + 0.005, py + 0.022, pz + 0.022), 'frame', 0.003)
			self.beam('low_arm', (x - 0.005, up - 0.022, run + r - 0.02), (x + 0.005, up + 0.018, behind + 0.06), 'frame', 0.003)

		def leaves(path):
			way = np.asarray(path) - (0, py, pz)
			far = np.hypot(way[:, 1], way[:, 2])
			# The tangent on the underside of the pulley, frame by frame.
			a = np.arctan2(way[:, 1], way[:, 2]) + np.arccos(np.clip(r / far, -1, 1))
			self.cord('tower_run', [(0, py + r * math.sin(x), pz + r * math.cos(x)) for x in np.linspace(float(np.mean(a)), 2 * np.pi, 24)], thin)
			return np.stack([np.zeros(len(a)), py + r * np.sin(a), pz + r * np.cos(a)], axis=1)

		return leaves

	def cord(self, name, points, radius, mat='steel', segs=8):
		"""A thin round line through points in a plane x = const."""
		pts = np.asarray(points, float)
		d = np.gradient(pts, axis=0)
		d /= np.linalg.norm(d, axis=1, keepdims=True)
		w = np.linspace(0, 2 * np.pi, segs, endpoint=False)
		side = np.stack([np.zeros(len(d)), -d[:, 2], d[:, 1]], axis=1)
		rings = np.concatenate([q + radius * (np.cos(w)[:, None] * n + np.sin(w)[:, None] * np.array([1.0, 0, 0])) for q, n in zip(pts, side)])
		faces = [((i * segs + k, i * segs + (k + 1) % segs, (i + 1) * segs + (k + 1) % segs, (i + 1) * segs + k), True) for i in range(len(pts) - 1) for k in range(segs)]
		return self.mesh(name, rings, faces, mat)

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
		ring = middle + to / np.linalg.norm(to, axis=1, keepdims=True) * np.sqrt(np.maximum(p.get('strand', 0.27)**2 - spread**2, 0.1**2))[:, None]
		# It is soft: through the fist it follows the hand, and bends towards the ring above it.
		for k, (side, hand) in enumerate(zip(('left', 'right'), hands)):
			u = np.asarray(p['thumbs'][k])
			u = u * np.sign(np.sum(u * (ring - hand), axis=1).sum())  # the same end is up all the way, or the rope would flip over in the hand
			above = hand + 0.048 * u
			self.strand(f'{n}_{side}_rope', ring, above, 0.0135, 'rubber')
			self.strand(f'{n}_{side}_rope_grip', above, hand - 0.055 * u, 0.0135, 'rubber')
			bend = self.lathe(f'{n}_{side}_rope_bend', [(0.0135 * math.cos(i * math.pi / 8), 0.0135 * math.sin(i * math.pi / 8)) for i in range(9)], 'rubber', 16)
			knob = self.lathe(f'{n}_{side}_knob', [(-0.02, 0.0), (-0.02, 0.018), (-0.012, 0.026), (0.016, 0.026), (0.022, 0.02), (0.022, 0.0)], 'rubber', 20)
			for t in range(self.T):
				self.key(bend, t + 1, self.v(above[t]))
				self.key(knob, t + 1, self.v(hand[t] - 0.065 * u[t]), self.along_x(self.v(-u[t])))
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

	def stirrup(self, p):
		"""A handle for one hand: a grip along the thumb and two arms to an eye in front of the knuckles."""
		n, hand, u = p['name'], np.asarray(p['pos']), np.asarray(p['axis'])
		to = np.asarray(p['pulley']) - hand
		to -= np.sum(to * u, axis=1, keepdims=True) * u
		to /= np.linalg.norm(to, axis=1, keepdims=True)
		if 'fore' in p:
			# Pulled back along the forearm, its arms lie against the wrist instead of going through it: at least 40 degrees from the bone.
			back = -np.asarray(p['fore'])
			back -= np.sum(back * u, axis=1, keepdims=True) * u
			back /= np.linalg.norm(back, axis=1, keepdims=True)
			off = np.cross(u, back)
			turn = np.arctan2(np.sum(to * off, axis=1), np.sum(to * back, axis=1))
			side = np.sign(np.median(turn))
			turn = side * np.maximum(side * turn, math.radians(40))[:, None]
			to = np.cos(turn) * back + np.sin(turn) * off
		eye = hand + 0.15 * to
		self.strand(f'{n}_handle', hand - 0.062 * u, hand + 0.062 * u, 0.015, 'rubber')
		for k, end in enumerate((-0.058, 0.058)):
			self.strand(f'{n}_handle_arm{k}', hand + end * u, eye, 0.006, 'steel')
		return eye

	def low_rope(self, p):
		"""A rope pulled from below: each strand comes into the fist at the little finger, runs along the thumb's way and ends in a knob."""
		n, hands, up = p['name'], np.asarray(p['palms']), np.asarray(p['thumbs'])
		up = up / np.linalg.norm(up, axis=2, keepdims=True)
		under = hands - 0.050 * up
		middle = under.mean(axis=0)
		spread = np.linalg.norm(under[0] - under[1], axis=1) / 2
		to = np.asarray(p['pulley']) - middle
		to /= np.linalg.norm(to, axis=1, keepdims=True)
		ring = middle + to * np.sqrt(p.get('strand', 0.27)**2 - spread**2)[:, None]
		for side, low, hand, u in zip(('left', 'right'), under, hands, up):
			self.strand(f'{n}_{side}_rope', ring, low, 0.0135, 'rubber')
			self.strand(f'{n}_{side}_rope_grip', low, hand + 0.060 * u, 0.0135, 'rubber')
			bend = self.lathe(f'{n}_{side}_rope_bend', [(0.0135 * math.cos(k * math.pi / 8), 0.0135 * math.sin(k * math.pi / 8)) for k in range(9)], 'rubber', 16)
			knob = self.lathe(f'{n}_{side}_knob', [(-0.02, 0.0), (-0.02, 0.018), (-0.012, 0.026), (0.016, 0.026), (0.022, 0.02), (0.022, 0.0)], 'rubber', 20)
			for t in range(self.T):
				self.key(bend, t + 1, self.v(low[t]))
				self.key(knob, t + 1, self.v(hand[t] + 0.070 * u[t]), self.along_x(self.v(u[t])))
		eye = self.lathe(f'{n}_ring', [(-0.022, 0.0), (-0.022, 0.018), (0.022, 0.018), (0.022, 0.0)], 'steel', 16)
		for t in range(self.T):
			self.key(eye, t + 1, self.v(ring[t]), self.along_x(self.v(to[t])))
		return ring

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
		if p['axis'][2] > 0.5:  # the bar runs fore and aft: built as usual, then turned, with the posts at the right hand side
			first = len(self.objects)
			self.pull_up_rig(p | {'pos': [0.0, y, 0.0], 'axis': [1.0, 0.0, 0.0]})
			made, root = self.objects[first:], self.empty('rig_turned')
			root.location, root.rotation_euler = self.v((x, 0.0, z)), (0, 0, -math.pi / 2)
			for o in made:
				o.parent = root
			return
		if p.get('low'):  # about knee high, between two short uprights
			self.rod('rig_bar', (x - 0.55, y, z), (x + 0.55, y, z), 0.015, 'steel', 24)
			for c in (x - 0.55, x + 0.55):
				self.beam('rig_post', (c - 0.03, 0.04, z - 0.03), (c + 0.03, y + 0.04, z + 0.03))
				self.beam('rig_foot', (c - 0.035, 0.0, z - 0.28), (c + 0.035, 0.05, z + 0.28))
			self.beam('rig_tie', (x - 0.55, 0.005, z + 0.18), (x + 0.55, 0.045, z + 0.24))
			return
		if 'handles' in p:  # two grips running back from the bar, which is in front of the hands
			z += 0.20
			for hx, hy, hz in p['handles']:
				self.rod('rig_handle', (hx, hy, hz - 0.085), (hx, hy, z), 0.016, 'steel', 24)
				self.rod('rig_handle_end', (hx, hy, hz - 0.089), (hx, hy, hz - 0.080), 0.019, 'rubber', 24)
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

	def preacher(self, p):
		"""A seat and, on a post in front of it, the sloping pad for the upper arms."""
		sh, el = np.asarray(p['shoulder']), np.asarray(p['elbow'])
		along = (el - sh) * [0, 1, 1]
		along /= np.linalg.norm(along)
		normal = np.array([0.0, along[2], -along[1]])  # up and forward, out of the pad
		face = el * [0, 1, 1] - p['gap'] * normal
		thick = 0.06
		lo, hi = face + 0.07 * along, face - 0.16 * along
		c = (lo + hi) / 2 - thick / 2 * normal
		self.pad('preacher_pad', c, along, float(np.linalg.norm(hi - lo)), 0.62, thick)
		c = c - (thick / 2 + 0.010) * normal
		c = c + 0.06 * along
		self.tube('preacher_back', c - 0.07 * along, c + 0.07 * along, 0.30, 0.03)
		_, top, z = p['seat']
		self.beam('preacher_seat', (-0.18, top - 0.06, z - 0.17), (0.18, top, z + 0.15), 'pad', 0.02)
		self.tube('preacher_seat_post', (0, 0.04, z), (0, top - 0.05, z), 0.06, 0.06)
		post = c[2] - 0.02
		self.tube('preacher_post', (0, 0.04, post), (0, c[1], post), 0.07, 0.07)
		self.tube('preacher_base', (0, 0.03, z - 0.12), (0, 0.03, post + 0.12), 0.06, 0.05)
		for x in (z - 0.12, post + 0.12):
			self.beam('preacher_foot', (-0.19, 0.0, x - 0.03), (0.19, 0.05, x + 0.03))

	def hyper_bench(self, p):
		"""A 45 degree back extension bench."""
		hip, ankle = np.asarray(p['hip']) * [0, 1, 1], np.asarray(p['ankle']) * [0, 1, 1]
		d = (ankle - hip) / np.linalg.norm(ankle - hip)
		n = np.array([0.0, d[2], -d[1]])  # out of the front of the legs
		thick = 0.07
		c = hip + 0.17 * d + (p['gap'] + thick / 2) * n
		for x in (-0.10, 0.10):
			self.pad('hyper_pad', c + [x, 0, 0], d, 0.26, 0.17, thick)
		back = c + (thick / 2 + 0.025) * n + 0.03 * d
		self.beam('hyper_plate', (-0.17, back[1] - 0.02, back[2] - 0.03), (0.17, back[1] + 0.02, back[2] + 0.03))
		sole = ankle + 0.095 * d
		rail = [back + 0.02 * n, sole + (p['gap'] + thick + 0.04) * n + 0.05 * d]
		self.tube('hyper_rail', rail[0] - 0.05 * d, rail[1], 0.07, 0.06)
		# The plate under the feet, square to the legs, and two rollers behind the ankles.
		self.tube('hyper_step', sole - 0.07 * n, sole + 0.30 * n, 0.46, 0.02)
		roll = ankle - 0.10 * d - 0.095 * n
		self.rod('hyper_axle', roll - [0.25, 0, 0], roll + [0.25, 0, 0], 0.012, 'steel')
		for x in (-0.15, 0.15):
			self.rod('hyper_roller', roll + [x - 0.085, 0, 0], roll + [x + 0.085, 0, 0], 0.045, 'pad', 28)
		for x in (-0.25, 0.25):  # past the outside of the legs
			self.tube('hyper_arm', roll + [x, 0, 0], sole + [x, 0, 0] + 0.02 * n, 0.025, 0.025)
		front, rear = rail[0], rail[1]
		self.tube('hyper_post', (0, 0.04, front[2]), front, 0.06, 0.06)
		self.tube('hyper_base', (0, 0.03, front[2] + 0.10), (0, 0.03, rear[2] - 0.12), 0.06, 0.05)
		self.tube('hyper_rear', (0, 0.04, rear[2]), rear, 0.06, 0.06)
		for z in (front[2] + 0.10, rear[2] - 0.12):
			self.beam('hyper_foot', (-0.30, 0.0, z - 0.03), (0.30, 0.05, z + 0.03))

	def landmine(self, p):
		"""An Olympic bar with its far end in a pivot on the floor, two plates and a close handle."""
		n, pivot, length = p['name'], np.asarray(p['pivot']), 2.2
		sleeve = length - 0.445
		palms = np.asarray(p['palms'])
		middle = palms.mean(axis=0)
		to = middle - pivot
		lift = 0.045  # the grips stand this far over the bar
		dist = np.linalg.norm(to, axis=1)
		angle = np.arctan2(to[:, 1], to[:, 2]) - np.arcsin(lift / dist)
		dirs = np.stack([np.zeros(self.T), np.sin(angle), np.cos(angle)], axis=1)
		root = self.empty(n)
		twice = lambda points: [q for q in points for _ in (0, 1)]
		parts = [self.lathe(f'{n}_shaft', twice([(0.10, 0.0), (0.10, 0.014), (sleeve + 0.005, 0.014)]), 'steel', 24),
			self.lathe(f'{n}_sleeve', twice([(sleeve, 0.0), (sleeve, 0.036), (sleeve + 0.03, 0.036), (sleeve + 0.03, 0.025), (length, 0.025), (length, 0.0)]), 'steel', 32),
			self.lathe(f'{n}_socket', twice([(0.0, 0.0), (0.0, 0.032), (0.22, 0.032), (0.22, 0.0)]), 'frame', 32)]
		parts += self.plates(n, 1, sleeve + 0.035, 2, radius=0.165)  # 45 cm ones would hit the chest and head at the top
		for o in parts:
			o.parent = root
		for t in range(self.T):
			self.key(root, t + 1, self.v(pivot), self.along_x(self.v(dirs[t])))
		self.beam('landmine_foot', (-0.17, 0.0, pivot[2] - 0.17), (0.17, 0.018, pivot[2] + 0.17))
		for x in (-0.048, 0.048):
			self.beam('landmine_fork', (x - 0.008, 0.01, pivot[2] - 0.035), (x + 0.008, pivot[1] + 0.04, pivot[2] + 0.035), 'frame', 0.003)
		self.rod('landmine_pin', pivot - [0.065, 0, 0], pivot + [0.065, 0, 0], 0.010, 'steel')
		on_bar = pivot + np.sqrt(dist**2 - lift**2)[:, None] * dirs
		for side, hand in zip(('left', 'right'), palms):
			self.strand(f'{n}_{side}_handle', hand - 0.062 * dirs, hand + 0.062 * dirs, 0.015, 'rubber')
			for k, end in enumerate((-0.058, 0.058)):
				self.strand(f'{n}_{side}_handle_arm{k}', hand + end * dirs, on_bar + end * dirs, 0.008, 'steel')

	def bent(self, name, points, radius, mat, segs=16):
		"""A round tube along a curve in the plane z = 0."""
		pts = np.array(points, float)
		tang = np.gradient(pts, axis=0)
		tang /= np.linalg.norm(tang, axis=1, keepdims=True)
		rings = []
		for q, d in zip(pts, tang):
			u = np.cross(d, (0, 0, 1.0))
			rings += [q + radius * (math.cos(w) * u + math.sin(w) * np.array([0, 0, 1.0])) for w in np.linspace(0, 2 * math.pi, segs, endpoint=False)]
		faces = [((i * segs + k, i * segs + (k + 1) % segs, (i + 1) * segs + (k + 1) % segs, (i + 1) * segs + k), True) for i in range(len(pts) - 1) for k in range(segs)]
		return self.mesh(name, np.array(rings), faces, mat)

	def strap(self, p):
		"""A flat strap from one hand round the sole, under the ball of the foot, to the other; its ends hang from the fists.

		One band in one piece, shaped anew for every frame: beside the foot it bends from the sole's way into the pull."""
		wide, thin, half = 0.034, 0.004, 0.055
		unit = lambda q: q / np.linalg.norm(q, axis=-1, keepdims=True)
		ball, toes, palms, thumbs = (np.asarray(p[k], float) for k in ('pos', 'toes', 'palms', 'thumbs'))
		sole = np.stack([0 * toes[:, 0], -toes[:, 2], toes[:, 1]], axis=1)

		def ribbon(line, up):
			"""The corners along a middle line, four to a point; the width stands square to the line, towards up."""
			step = unit(np.diff(line, axis=0))
			way = unit(np.concatenate([step[:1], step[:-1] + step[1:], step[-1:]]))
			w = unit(up - (way @ up)[:, None] * way)
			out = np.cross(way, w) * thin / 2
			return np.stack([line + s * out + q * w * wide / 2 for s, q in ((1, 1), (1, -1), (-1, -1), (-1, 1))], axis=1).reshape(-1, 3)

		# Under the sole from side to side, as (across, away from the foot).
		a = np.linspace(0, np.pi, 121)
		under = np.stack([half * np.sign(np.cos(a)) * np.abs(np.cos(a)) ** 0.45, 0.037 * np.sin(a) ** 0.45], axis=1)
		u = np.linspace(0, 1, 24)[:, None]

		def line(t):
			x = np.array([1.0, 0, 0])
			middle = ball[t] + under[:, :1] * x + under[:, 1:] * sole[t]
			bends = []
			for k, s in enumerate((1, -1)):
				edge = ball[t] + s * half * x
				corner = edge - 0.030 * sole[t]
				bends.append((1 - u) ** 2 * edge + 2 * u * (1 - u) * corner + u ** 2 * (corner + 0.030 * unit(palms[k][t] - corner)))
			loop = np.concatenate([bends[0][::-1], middle[1:-1], bends[1]])
			far = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(loop, axis=0), axis=1))])
			even = np.stack([np.interp(np.linspace(0, far[-1], 90), far, c) for c in loop.T], axis=1)
			return np.concatenate([palms[0][t][None], even, palms[1][t][None]])

		self.shaped('strap', [ribbon(line(t), toes[t]) for t in range(self.T)], 'frame')
		for k in (0, 1):
			tails = []
			for t in range(self.T):
				down = unit(-thumbs[k][t] * [0.2, 1, 0.2])
				tails.append(ribbon(palms[k][t] + np.array([[0], [0.06], [0.12]]) * down, np.array([1.0, 0, 0.3])))
			self.shaped('strap_end', tails, 'frame')

	def shaped(self, name, frames, mat, faces=None):
		"""Something that changes its shape: its points in clip metres for every frame. Without faces, a band of four corners to a point."""
		n = len(frames[0]) // 4
		band = [((4 * i + k, 4 * i + (k + 1) % 4, 4 * i + 4 + (k + 1) % 4, 4 * i + 4 + k), False) for i in range(n - 1) for k in range(4)]
		band += [((3, 2, 1, 0), False), ((4 * n - 4, 4 * n - 3, 4 * n - 2, 4 * n - 1), False)]
		o = self.mesh(name, frames[0], faces or band, mat)
		way = np.array([self.v(q) for q in np.eye(3)])
		o.shape_key_add(name='rest')
		for t, points in enumerate(frames):
			key = o.shape_key_add(name=f'frame_{t + 1}')
			key.data.foreach_set('co', (np.asarray(points) @ way).astype(np.float32).ravel())
			for at, value in ((t, 0.0), (t + 1, 1.0), (t + 2, 0.0)):
				key.value = value
				key.keyframe_insert('value', frame=at)
		return o

	def ab_wheel(self, p):
		"""A wheel with a grip on each side, turning as it rolls."""
		pos, half, r = np.asarray(p['pos']), p['half'], 0.098
		twice = lambda q: [c for c in q for _ in (0, 1)]
		pieces = [self.lathe('wheel_tyre', twice([(-0.022, r - 0.022), (-0.026, r - 0.006), (-0.016, r), (0.016, r), (0.026, r - 0.006), (0.022, r - 0.022), (-0.022, r - 0.022)]), 'rubber', 64),
			self.lathe('wheel_disc', twice([(-0.012, 0.0), (-0.012, r - 0.015), (0.012, r - 0.015), (0.012, 0.0)]), 'frame', 64),
			self.lathe('wheel_hub', twice([(-0.03, 0.0), (-0.03, 0.028), (0.03, 0.028), (0.03, 0.0)]), 'steel', 32),
			self.rod('wheel_axle', (-half - 0.06, 0, 0), (half + 0.06, 0, 0), 0.008, 'steel', 20)]
		for s in (-1, 1):
			pieces.append(self.rod('wheel_handle', (s * (half - 0.062), 0, 0), (s * (half + 0.062), 0, 0), 0.016, 'rubber', 24))
		for o in pieces:
			for t in range(self.T):
				self.key(o, t + 1, self.v(pos[t]), Quaternion((1, 0, 0), float((pos[t, 2] - pos[0, 2]) / r)))

	def ankle_bar(self, p):
		ankle, knee = np.asarray(p['pos']), np.asarray(p['knee'])
		y, z = ankle[1] + 0.122, ankle[2] + 0.012
		self.rod('anchor_roller', (-0.25, y, z), (0.25, y, z), 0.048, 'pad', 32)
		self.rod('anchor_bar', (-0.36, y, z), (0.36, y, z), 0.014, 'steel', 20)
		for x in (-0.34, 0.34):
			self.beam('anchor_post', (x - 0.025, 0.0, z - 0.025), (x + 0.025, y + 0.06, z + 0.025))
			self.beam('anchor_foot', (x - 0.03, 0.0, z - 0.28), (x + 0.03, 0.045, z + 0.28))
		self.beam('anchor_cross', (-0.36, 0.0, z - 0.28), (0.36, 0.045, z - 0.22))

	def rings(self, p):
		"""Gym rings on straps over the bar of the pull-up rig. Each strap keeps its length and swings about the bar."""
		bar, r = np.asarray(p['bar']), 0.104
		self.pull_up_rig({'pos': p['bar'], 'axis': [1.0, 0.0, 0.0]})
		for side, hand in zip(('left', 'right'), np.asarray(p['palms'])):
			top = np.array([hand[:, 0].mean(), bar[1], bar[2]])
			way = hand - top
			long = float(np.linalg.norm(way, axis=1).mean())
			# Built hanging straight down from the bar.
			a = np.linspace(0, 2 * math.pi, 65)
			ring = self.bent(f'rings_{side}_ring', np.stack([r * np.sin(a), r * np.cos(a), 0 * a], axis=1), 0.015, 'rubber', 16)
			ring.data.transform(Matrix.Rotation(math.pi / 2, 4, 'Z') @ Matrix.Identity(4))
			ring.data.transform(Matrix.Translation(self.v((0, r - long, 0))))
			# The webbing lies flat against the side of the ring and is wound round the bar.
			end = 2 * r - long
			pieces = [ring, self.beam(f'rings_{side}_strap', (-0.003, end + 0.012, -0.016), (0.003, 0.0, 0.016), 'pad', 0.001),
				self.rod(f'rings_{side}_strap_round', (-0.019, 0, 0), (0.019, 0, 0), 0.019, 'pad', 24),
				self.beam(f'rings_{side}_buckle', (-0.011, -0.36, -0.021), (0.011, -0.30, 0.021), 'steel', 0.003)]
			for s in (-1, 1):
				pieces.append(self.beam(f'rings_{side}_strap_side', (s * 0.016 - 0.0015, end - 0.018, -0.015), (s * 0.016 + 0.0015, end + 0.012, 0.015), 'pad', 0.0005))
			for o in pieces:
				for t in range(self.T):
					d = self.v(way[t])
					self.key(o, t + 1, self.v(top), Quaternion((1, 0, 0), math.atan2(d.y, -d.z)))

	def jump_rope(self, p):
		"""A rope that swings round through the hands."""
		pos, palms = np.asarray(p['pos']), np.asarray(p['palms'])
		half = float(np.abs(palms[0][:, 0]).mean()) + 0.10
		deep = float(pos[p['under'], 1]) - 0.018  # just off the floor
		a = np.linspace(0, np.pi, 61)
		# Wide in the swing: it leaves the handles outwards and hangs round. The wrists lead, the middle trails by 16 degrees.
		far = deep * np.maximum(np.sin(a), 0) ** 0.72
		ahead = np.radians(16) * (1 - np.sin(a))
		rope = self.bent('rope', np.stack([half * np.cos(a) * (1 + 0.16 * np.sin(a) ** 2), -far * np.cos(ahead), -far * np.sin(ahead)], axis=1), self.ROPE, 'rubber', 10)
		turn = 2 * np.pi * p['turns'] * (np.arange(self.T) - p['under']) / self.T
		for t in range(self.T):
			# Over the head from behind, down in front and under the feet to the back.
			self.key(rope, t + 1, self.v(pos[t]), Quaternion((1, 0, 0), float(turn[t])))
		self.ropes.append((rope, float(turn[1] - turn[0]), deep))
		for k, s in enumerate((1, -1)):
			self.moving(self.rod('rope_handle', (-0.06 * s, 0, 0), (0.10 * s, 0, 0), 0.014, 'frame', 20), palms[k])

	ROPE = 0.0065  # radius; a little thicker than a real one, to be seen at all

	def smear(self):
		"""For the final look: a clear line for the turning rope, with a short faint trail that takes the edge off the steps.

		Cycles' motion blur would spread the thin rope over so wide an arc that it almost vanishes. So faint copies of the
		rope fill the way it came since the last frame. More than a hint of it looks like a ribbon of smoke."""
		for rope, step, radius in self.ropes:
			apart = 0.7 * self.ROPE / radius
			turn = np.arange(-round(step / apart), 4) * apart  # from the tail to the rope itself
			weight = 0.05 * np.exp(-0.5 * (turn / (0.45 * step)) ** 2) * (turn < 0) + 4.0 * np.exp(-0.5 * (turn / (0.8 * apart)) ** 2)
			co = np.array([q.co for q in rope.data.vertices])
			faces = np.array([q.vertices for q in rope.data.polygons])
			c, s = np.cos(turn)[:, None], np.sin(turn)[:, None]
			points = np.stack([np.broadcast_to(co[:, 0], (len(turn), len(co))), c * co[:, 1] - s * co[:, 2], s * co[:, 1] + c * co[:, 2]], axis=-1)
			me = bpy.data.meshes.new('rope_streak')
			me.from_pydata(points.reshape(-1, 3).tolist(), [], (faces[None] + len(co) * np.arange(len(turn))[:, None, None]).reshape(-1, 4).tolist())
			me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
			me.attributes.new('dense', 'FLOAT', 'POINT').data.foreach_set('value', np.repeat(weight, len(co)))
			me.materials.append(self._streak())
			o = bpy.data.objects.new('rope_streak', me)
			bpy.context.scene.collection.objects.link(o)
			o.parent = rope
			# No light from it and no shadow: both would flicker over the body.
			o.visible_shadow = o.visible_diffuse = o.visible_glossy = o.visible_transmission = False
			rope.hide_render = True
			# The line of sight crosses many copies.
			cycles = bpy.context.scene.cycles
			cycles.transparent_max_bounces = cycles.min_transparent_bounces = 256
		for spokes in self.spokes:
			self._haze(spokes)
		if self.sheer:
			cycles = bpy.context.scene.cycles
			cycles.transparent_max_bounces = 64
			cycles.use_adaptive_sampling = False  # it judges noise by brightness alone and leaves dark things grainy where they fade
			# Every layer behind another is noise there: the sides that the camera can't see go.
			camera = bpy.context.scene.camera.location
			for o in self.objects:
				if o.type == 'MESH' and o.data.materials[0].name.endswith('_fading'):
					bm = bmesh.new()
					bm.from_mesh(o.data)
					bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.dot(camera - o.matrix_world @ f.calc_center_median()) <= 0], context='FACES_ONLY')
					bm.to_mesh(o.data)
					bm.free()

	def _haze(self, spokes):
		"""Spokes at 30 km/h are a soft grey haze, thicker towards the hub. Drawn one by one they would strobe. What is left of the turning
		is a faint unevenness with three waves, which moves on by less than a quarter of a wave per frame and so reads as turning forward."""
		rings, segs = np.linspace(0.022, 0.2985, 24), 144
		a = np.linspace(0, 2 * np.pi, segs, endpoint=False)
		r, w = (x.ravel() for x in np.meshgrid(rings, a, indexing='ij'))
		# A narrow cone on each side, as the spokes stand.
		points, faces, dense = [], [], []
		for side in (-1, 1):
			first = len(points)
			points += np.stack([side * 0.026 * (1 - r / 0.3), r * np.cos(w), r * np.sin(w)], axis=1).tolist()
			faces += [(first + i * segs + k, first + i * segs + (k + 1) % segs, first + (i + 1) * segs + (k + 1) % segs, first + (i + 1) * segs + k) for i in range(len(rings) - 1) for k in range(segs)]
			dense.append(np.clip(12 * 0.0026 * 2.0 / (2 * np.pi * r), 0, 0.5) * (1 + 0.35 * np.cos(3 * w + 0.5 * side)))
		me = bpy.data.meshes.new('spoke_haze')
		me.from_pydata(points, [], faces)
		me.attributes.new('dense', 'FLOAT', 'POINT').data.foreach_set('value', np.concatenate(dense))
		m = bpy.data.materials.new('spoke_haze')
		m.use_nodes = True
		t = m.node_tree
		t.nodes.clear()
		dense, grey, glass, mix, out = (t.nodes.new('ShaderNode' + n) for n in ('Attribute', 'Emission', 'BsdfTransparent', 'MixShader', 'OutputMaterial'))
		dense.attribute_name = 'dense'
		grey.inputs['Color'].default_value = (0.22, 0.226, 0.238, 1)
		for x, y in ((dense.outputs['Fac'], mix.inputs[0]), (glass.outputs[0], mix.inputs[1]), (grey.outputs[0], mix.inputs[2]), (mix.outputs[0], out.inputs[0])):
			t.links.new(x, y)
		me.materials.append(m)
		o = bpy.data.objects.new('spoke_haze', me)
		bpy.context.scene.collection.objects.link(o)
		o.parent = spokes
		o.visible_shadow = o.visible_diffuse = o.visible_glossy = o.visible_transmission = False
		spokes.hide_render = True
		cycles = bpy.context.scene.cycles
		cycles.transparent_max_bounces = cycles.min_transparent_bounces = 256

	def _streak(self):
		"""See-through by how much rope lies along the line of sight. One grey that stands out from a white page and a black
		one, without shading, so that it has no noise."""
		m = bpy.data.materials.new('rope_streak')
		m.use_nodes = True
		t = m.node_tree
		t.nodes.clear()

		def node(kind, operation=None):
			n = t.nodes.new('ShaderNode' + kind)
			if operation:
				n.operation = operation
			return n

		dense, geo = node('Attribute'), node('NewGeometry')
		dense.attribute_name = 'dense'
		facing, size = node('VectorMath', 'DOT_PRODUCT'), node('Math', 'ABSOLUTE')
		depth, gain, clear = node('Math', 'MULTIPLY'), node('Math', 'MULTIPLY'), node('Math', 'POWER')
		gain.inputs[1].default_value = 0.40
		clear.inputs[0].default_value = math.exp(-1)
		grey, glass, mix, out = node('Emission'), node('BsdfTransparent'), node('MixShader'), node('OutputMaterial')
		grey.inputs['Color'].default_value = (0.22, 0.226, 0.238, 1)
		for a, b in ((geo.outputs['Normal'], facing.inputs[0]), (geo.outputs['Incoming'], facing.inputs[1]), (facing.outputs['Value'], size.inputs[0]),
				(size.outputs[0], depth.inputs[0]), (dense.outputs['Fac'], depth.inputs[1]), (depth.outputs[0], gain.inputs[0]), (gain.outputs[0], clear.inputs[1]),
				(clear.outputs[0], mix.inputs[0]), (grey.outputs[0], mix.inputs[1]), (glass.outputs[0], mix.inputs[2]), (mix.outputs[0], out.inputs[0])):
			t.links.new(a, b)
		return m

	def kettlebell(self, p):
		"""A cast bell with a flat bottom and a thick handle, hanging away from the shoulders."""
		n, pos, down = p['name'], np.asarray(p['pos']), np.asarray(p['down'])
		r, c = 0.098, 0.165
		a = np.linspace(np.pi, 0.36, 22)
		body = [(c + r * math.cos(x), r * math.sin(x)) for x in a]
		body += [(body[-1][0], body[-1][1])] * 2 + [(body[-1][0] + 0.004, 0.0)]
		parts = [self.lathe(f'{n}_bell', body, 'rubber', 48)]
		# The handle: across through the hands, then down into the bell on both sides.
		line = [(0.0, x) for x in np.linspace(-0.060, 0.060, 5)]
		side = [(0.004, 0.071), (0.013, 0.081), (0.030, 0.087), (0.060, 0.082), (0.105, 0.064)]
		line = [(q, -x) for q, x in reversed(side)] + line + side
		handle = self.bent(f'{n}_handle', [(q, x, 0.0) for q, x in line], 0.0165, 'steel')
		import mathutils
		for t in range(self.T):
			# Local x hangs down, local z (the clip's y, as the handle is drawn) lies across the body.
			x = self.v(down[t]).normalized()
			z = self.v((1.0, 0.0, 0.0))
			z = (z - x * z.dot(x)).normalized()
			rot = mathutils.Matrix((x, z.cross(x), z)).transposed().to_quaternion()
			for o in (parts[0], handle):
				self.key(o, t + 1, self.v(pos[t]), rot)

	# ── machines around the body ─────────────────────────────────────────────

	def moving(self, o, path, dirs=None):
		"""A piece built around the origin, carried along a path; dirs: where its x side points."""
		for t in range(self.T):
			if dirs is None:
				self.key(o, t + 1, self.v(path[t]))
			else:
				self.key(o, t + 1, self.v(path[t]), self.along_x(self.v(dirs[t])))
		return o

	def seat(self, p, length=0.36, front=0.17, back=True, post=True):
		"""A seat under the pelvis and a back pad along the spine. Returns the seat's height and the back pad's middle."""
		pelvis, chest = p['pelvis'].mean(axis=0) * [0, 1, 1], p['chest'].mean(axis=0) * [0, 1, 1]
		top, z = float(pelvis[1] - p['gap']), float(pelvis[2])
		self.beam('seat_pad', (-0.20, top - 0.06, z + front - length), (0.20, top, z + front), 'pad', 0.02)
		self.beam('seat_plate', (-0.14, top - 0.085, z + front - length + 0.05), (0.14, top - 0.055, z + front - 0.05))
		if post:
			self.tube('seat_post', (0, 0.03, z), (0, top - 0.07, z), 0.07, 0.07)
		up = (chest - pelvis) / np.linalg.norm(chest - pelvis)
		behind = np.array([0.0, up[2], -up[1]])
		middle = pelvis + 0.36 * up + 0.157 * behind
		if back:
			self.pad('back_pad', middle, up, 0.64, 0.34)
		return top, middle + 0.03 * behind

	def deck_frame(self, p):
		"""The tower, seat and back pad of the pack's pec deck, fitted to the body."""
		pelvis = p['pelvis'].mean(axis=0)
		top, middle = self.seat(p, post=False)
		high = 1.98
		wall = middle[2] - 0.03  # the mast, right behind the pad

		def fit(x, y, z):
			return -y * 0.36, remap(z, (0, 0), (1.47, top - 0.06), (2.62, 1.0), (5.75, high)), remap(x, (-1.48, wall - 0.62), (0.43, wall), (0.8, wall + 0.10), (1.6, pelvis[2] + 0.12))

		self.part('deck_frame', 'Butterfly', (60, 92), fit, 'frame')
		self.part('deck_stack', 'Butterfly', (104, 110, 116, 122, 128, 134, 140), fit, 'steel')
		self.part('deck_rods', 'Butterfly', (98, 891), fit, 'steel')
		self.part('deck_wheels', 'Butterfly', (255, 1048), fit, 'steel')
		self.lifted = self.part('deck_lifted', 'Butterfly', (146, 152, 158, 164, 170, 221, 227, 387), fit, 'steel')
		self.back_of_deck = self._point(fit, -1.395, 0.0, 2.65)
		return top, wall, high

	def raise_deck(self, high, pulled):
		pulled = np.asarray(pulled) - np.min(pulled) + 0.01
		self.lift([self.lifted], pulled)
		x, y, z = self.back_of_deck
		self.cable('deck_hoist', (x, high - 0.06, z), [(x, y + d, z) for d in pulled])

	def pec_deck(self, p):
		"""A pec deck: each arm turns about an upright axle above the shoulder and ends in an upright handle."""
		_, wall, high = self.deck_frame(p)
		palms = p['palms']
		turned, wide = None, 0.0
		for k, side in enumerate(('left', 'right')):
			xz = palms[k][:, [0, 2]]
			# The handle goes round in a circle: its middle is the axle.
			m = np.column_stack([2 * xz, np.ones(len(xz))])
			cx, cz, c = np.linalg.lstsq(m, (xz**2).sum(axis=1), rcond=None)[0]
			y = float(palms[k][:, 1].mean())
			axle = np.array([cx, high - 0.10, cz])
			self.beam(f'deck_boom_{side}', (cx - 0.035, high - 0.06, wall - 0.04), (cx + 0.035, high, cz + 0.05))
			wide = max(wide, abs(cx))
			self.rod(f'deck_axle_{side}', axle + [0, 0.06, 0], axle - [0, 0.10, 0], 0.032, 'steel', 28)
			out = (palms[k] - axle) * [1, 0, 1]
			r = np.linalg.norm(out, axis=1)
			d = out / r[:, None]
			r = float(r.mean())
			low = y - axle[1]
			# Drawn with the axle at the origin and the arm along x, outwards, then turned.
			s = 1 if k == 0 else -1
			# One tube, bent twice.
			arm = [self.rail('deck_arm', [(0, -0.05, 0), (s * (r - 0.12), -0.06, 0), (s * (r + 0.055), -0.24, 0), (s * (r + 0.055), low - 0.13, 0)], 0.022, 'frame', 24)]
			for h in (-0.10, 0.10):
				arm.append(self.tube_free('deck_arm_link', (s * (r + 0.055), low + h, 0), (s * r, low + h, 0), 0.010))
			arm.append(self.tube_free('deck_handle', (s * r, low - 0.11, 0), (s * r, low + 0.11, 0), 0.016, 'rubber'))
			for o in arm:
				self.moving(o, np.tile(axle, (self.T, 1)), s * d)
			turned = np.unwrap(np.arctan2(out[:, 2], np.abs(out[:, 0]) * np.sign(out[:, 0]) * (1 if k == 0 else -1)))
		self.beam('deck_boom_cross', (-wide - 0.035, high - 0.061, wall - 0.045), (wide + 0.035, high + 0.001, wall + 0.03))  # from one boom to the other, over the mast
		self.raise_deck(high, 0.20 * np.abs(turned - turned[0]))

	def tube_free(self, name, a, b, r, mat='frame'):
		"""A round tube with rounded ends between any two points."""
		o = self.rod(name, a, b, r, mat, 24)
		return o

	def chest_press(self, p):
		"""A chest press: two arms hang from an axle over the body and swing forward."""
		_, wall, high = self.deck_frame(p)
		palms = p['palms']
		path = palms.mean(axis=0) * [0, 1, 1]
		m = np.column_stack([2 * path[:, 1:], np.ones(self.T)])
		cy, cz, _ = np.linalg.lstsq(m, (path[:, 1:] ** 2).sum(axis=1), rcond=None)[0]
		x = float(np.abs(palms[0][:, 0]).mean())
		wide = x + 0.135
		for s in (-1, 1):
			self.beam('press_boom', (s * 0.16 - 0.03, cy - 0.03, wall - 0.04), (s * 0.16 + 0.03, cy + 0.03, cz + 0.04))
		self.beam('press_boom_cross', (-0.19, cy - 0.031, wall - 0.045), (0.19, cy + 0.031, wall + 0.06))  # what the booms are fixed to
		self.rod('press_axle', (-wide - 0.03, cy, cz), (wide + 0.03, cy, cz), 0.024, 'steel', 28)
		axle = np.array([0.0, cy, cz])
		for k, s in enumerate((1, -1)):
			hang = palms[k] * [0, 1, 1] + [s * wide, 0, 0]
			self.strand('press_arm', np.tile(axle + [s * wide, 0, 0], (self.T, 1)), hang + (hang - axle - [s * wide, 0, 0]) * 0.03, 0.024, 'frame')
			self.strand('press_arm_link', hang, palms[k] + [s * 0.06, 0, 0], 0.014, 'frame')
			self.strand('press_handle', palms[k] - [s * 0.065, 0, 0], palms[k] + [s * 0.065, 0, 0], 0.017, 'rubber')
		self.raise_deck(high, 0.75 * np.abs(path[:, 2] - path[0, 2]))

	def abduction(self, p):
		"""A hip abduction machine: the pads lie outside the knees on arms that turn under the hips."""
		top, middle = self.seat(p)
		z = float(p['pelvis'][:, 2].mean())
		self.tube('back_post', (0, 0.04, middle[2] - 0.05), middle, 0.06, 0.06)
		self.tube('abd_base', (0, 0.03, middle[2] - 0.30), (0, 0.03, z + 0.22), 0.07, 0.05)
		for at in (z + 0.19, middle[2] - 0.25):
			self.beam('abd_foot', (-0.30, 0.0, at - 0.03), (0.30, 0.05, at + 0.03))
		turn = None
		for k, s in enumerate((1, -1)):
			hip, knee, ankle = p['hips'][k], p['knees'][k], p['ankles'][k]
			d = (knee - hip) * [1, 0, 1]
			d /= np.linalg.norm(d, axis=1, keepdims=True)
			side = np.stack([d[:, 2], np.zeros(self.T), -d[:, 0]], axis=1) * s  # away from the other leg
			pivot = np.tile(np.array([s * 0.10, top - 0.13, z + 0.02]), (self.T, 1))
			pad = self.beam('abd_pad', (-0.13, -0.075, -0.028), (0.13, 0.075, 0.028), 'pad', 0.016)
			at = knee - 0.02 * d + 0.102 * side
			self.moving(pad, at, d)
			low = at * [1, 0, 1] + [0, top - 0.13, 0] + 0.05 * side
			self.strand('abd_arm', pivot, low, 0.024, 'frame')
			self.strand('abd_riser', low, at + 0.035 * side, 0.018, 'frame')
			# A rest under each foot, on the same arm.
			rest = ankle * [1, 0, 1] + [0, float(ankle[:, 1].mean()) - 0.098, 0] + 0.09 * d
			self.strand('abd_rest_arm', low, rest + 0.13 * side, 0.014, 'frame')
			self.strand('abd_rest', rest - 0.07 * side, rest + 0.13 * side, 0.016, 'rubber')
			turn = np.arctan2(d[:, 0] * s, d[:, 2])
			self.rod('abd_hub', (s * 0.10, top - 0.18, z + 0.02), (s * 0.10, top - 0.08, z + 0.02), 0.04, 'steel', 28)
			grip = p['palms'][k].mean(axis=0)
			self.rod('abd_grip', grip - [0, 0, 0.075], grip + [0, 0, 0.075], 0.015, 'rubber', 20)
			self.rod('abd_grip_arm', grip - [0, 0, 0.07], (s * 0.10, top - 0.07, grip[2] - 0.07), 0.011, 'frame')
		pz = middle[2] - 0.22
		self.hoist(self.stack(pz, 1.40, -1), 1.40, 0.30 * np.abs(turn - turn[0]))

	def calf_raise(self, p):
		"""A seated calf raise: a bar for the feet and a loaded lever with a pad on the knees."""
		top, _ = self.seat(p, back=False)
		z = float(p['pelvis'][:, 2].mean())
		ball, knee = p['foot'].mean(axis=0), p['knees'].mean(axis=0)
		step = float(ball[1]) - 0.032
		self.rod('calf_step', (-0.24, step - 0.022, ball[2] + 0.005), (0.24, step - 0.022, ball[2] + 0.005), 0.022, 'rubber', 28)
		self.tube('calf_step_post', (0, 0.03, ball[2] + 0.005), (0, step - 0.03, ball[2] + 0.005), 0.05, 0.05)
		up, ahead, reach, _, high = CALF_LEVER
		pivot = p['pelvis'].mean(axis=0) * [0, 1, 1] + [0, up, ahead]
		self.tube('calf_mast', (0, 0.03, pivot[2]), pivot + [0, 0.03, 0], 0.06, 0.06)
		self.tube('calf_base', (0, 0.03, z - 0.14), (0, 0.03, pivot[2] + 0.10), 0.07, 0.05)
		for at in (z - 0.12, pivot[2] + 0.08):
			self.beam('calf_foot', (-0.28, 0.0, at - 0.03), (0.28, 0.05, at + 0.03))
		self.rod('calf_axle', pivot - [0.05, 0, 0], pivot + [0.05, 0, 0], 0.022, 'steel', 24)
		# One rigid piece: lever, pad, weights and grips, drawn level with the axle at the origin, then turned about it.
		lever = [self.tube('calf_lever', (0, 0, 0.03), (0, 0, -reach), 0.05, 0.05),
			self.beam('calf_pad', (-0.22, -0.035, -reach - 0.065), (0.22, 0.035, -reach + 0.065), 'pad', 0.02),
			self.rod('calf_horn', (-0.24, 0, -0.30), (0.24, 0, -0.30), 0.025, 'steel', 28)]
		for s in (-1, 1):
			for o in self.plates('calf_weight', s, 0.045, 1):
				o.data.transform(Matrix.Translation(self.v((0, 0, -0.30))))
				lever.append(o)
			x = abs(float(p['palms'][0][:, 0].mean()))
			lever.append(self.rod('calf_grip', (s * (x - 0.06), high, -reach), (s * (x + 0.06), high, -reach), 0.015, 'rubber', 20))
			lever.append(self.rod('calf_grip_arm', (s * (x - 0.065), high, -reach), (s * (x - 0.065), 0.02, -reach), 0.011, 'frame'))
		hand = p['palms'].mean(axis=0) - pivot
		turn = np.arctan2(hand[:, 1], -hand[:, 2]) - math.atan2(high, reach)
		for o in lever:
			for t in range(self.T):
				self.key(o, t + 1, self.v(pivot), Quaternion((1, 0, 0), float(turn[t])))

	def calf_stand(self, p):
		"""A standing calf raise: shoulder pads on a carriage that slides up two posts and takes the weights along on a rod."""
		sh, ball = p['shoulder'], p['foot'].mean(axis=0)
		home, rise = sh.mean(axis=0) * [0, 1, 1], sh[:, 1] - sh[:, 1].mean()
		pz, top = float(ball[2]) + 0.46, float(sh[:, 1].max()) + 0.36

		def fit(x, y, z):
			return y * 0.36, remap(z, (0, 0), (2.62, 1.05), (5.54, top - 0.02), (5.75, top + 0.07)), pz - (x + 0.92) * 0.42

		post = 0.30
		for x in (-post, post):
			self.tube('stand_post', (x, 0.03, pz), (x, top, pz), 0.06, 0.06)
			self.tube('stand_base', (x, 0.03, float(ball[2]) + 0.02), (x, 0.03, pz + 0.34), 0.06, 0.055)
		self.beam('stand_top', (-post - 0.03, top - 0.03, pz - 0.03), (post + 0.03, top + 0.03, pz + 0.03))
		for z in (pz, pz + 0.32):
			self.beam('stand_cross', (-post - 0.03, 0.0, z - 0.03), (post + 0.03, 0.055, z + 0.03))
		self.part('stand_stack', 'Armpit', LAT_STACK, fit, 'steel')
		_, low, back = self._point(fit, -1.18, 0.0, 2.64)
		for x in (-0.13, 0.13):
			self.rod('stand_rod', (x, 0.05, back), (x, top, back), 0.010, 'steel', 20)
		self.beam('stand_tie', (-0.17, top - 0.02, pz), (0.17, top + 0.02, back + 0.03))
		moves = [self.part('stand_lifted', 'Armpit', LAT_LIFTED, fit, 'steel')]
		# The carriage, drawn at the middle of its way.
		y = home[1] + 0.147
		moves.append(self.beam('carriage_beam', (-post - 0.045, y - 0.03, pz - 0.095), (post + 0.045, y + 0.03, pz - 0.035)))
		moves.append(self.rod('carriage_rod', (0, low - 0.02, back), (0, y + 0.03, back), 0.013, 'steel', 20))
		moves.append(self.beam('carriage_link', (-0.03, y - 0.02, pz - 0.05), (0.03, y + 0.03, back + 0.025)))
		for x in (-post, post):
			moves.append(self.beam('carriage_sleeve', (x - 0.045, y - 0.09, pz - 0.045), (x + 0.045, y + 0.09, pz + 0.045)))
		for k, x in enumerate((0.186, -0.186)):
			moves.append(self.tube('carriage_pad', (x, home[1] + 0.092, home[2] - 0.10), (x, home[1] + 0.092, home[2] + 0.09), 0.13, 0.07, 'pad', 0.02))
			moves.append(self.tube('carriage_arm', (x, y, home[2] - 0.08), (x, y, pz - 0.06), 0.05, 0.04))
			palm = p['palms'][k].mean(axis=0)
			moves.append(self.rod('carriage_grip', palm - [0.065, 0, 0], palm + [0.065, 0, 0], 0.015, 'rubber', 20))
			inner = palm - [math.copysign(0.062, x), 0, 0]
			moves.append(self.rod('carriage_grip_arm', inner, (inner[0], y, inner[2]), 0.011, 'frame'))
		for o in moves:
			for t in range(self.T):
				self.key(o, t + 1, self.v((0.0, float(rise[t]), 0.0)))

	def hack_squat(self, p):
		"""A sled on rails at 45 degrees with a back pad and shoulder pads, and a plate for the feet."""
		hip, chest, shoulder = p['hip'] * [0, 1, 1], p['chest'] * [0, 1, 1], p['shoulder'] * [0, 1, 1]
		d = np.array([0.0, math.sin(math.pi / 4), -math.cos(math.pi / 4)])
		n = np.array([0.0, -d[2], d[1]]) * -1  # behind the back, under the sled
		s = (hip - hip.mean(axis=0)) @ d
		home = hip.mean(axis=0)
		track = home + 0.235 * n
		low, high = track + d * (0.03 - track[1]) / d[1], track + d * (s.max() + 0.85)  # up from the floor
		ball, ankle = p['foot'].mean(axis=0) * [0, 1, 1], p['ankle'].mean(axis=0) * [0, 1, 1]
		for x in (-0.30, 0.30):
			# The rail ends inside the tube along the floor and inside the upright, cut along both.
			self.run('hack_rail', [low + [x, 0, 0], high + [x, 0, 0]], 0.05, 0.06, ((0, 1, 0), (0, 0, -1)))
			self.beam('hack_stand', (x - 0.0275, 0.03, high[2] - 0.0275), (x + 0.0275, high[1] + 0.045, high[2] + 0.0275))
			self.tube('hack_base', (x, 0.03, high[2] - 0.0275), (x, 0.03, ball[2] + 0.16), 0.055, 0.05)
		self.beam('hack_top', (-0.32, high[1] - 0.02, high[2] - 0.025), (0.32, high[1] + 0.04, high[2] + 0.025))
		for z in (high[2], ball[2] + 0.13):
			self.beam('hack_cross', (-0.33, 0.0, z - 0.03), (0.33, 0.055, z + 0.03))
		# The plate under the soles, held from the floor.
		along = ball - ankle
		along = np.array([0.0, 0.5446, 0.8387])  # 33 degrees, as the feet
		under = np.array([0.0, -along[2], along[1]])
		sole = ankle + 0.092 * under
		self.tube('hack_plate', sole - 0.13 * along, sole + 0.30 * along, 0.62, 0.028, 'pad')
		for x in (-0.24, 0.24):
			self.tube('hack_plate_leg', (x, 0.04, (sole + 0.24 * along)[2] + 0.03), sole + 0.24 * along + [x, 0, 0], 0.05, 0.05)
			self.tube('hack_plate_leg', (x, 0.04, (sole - 0.08 * along)[2]), sole - 0.08 * along + [x, 0, 0] + 0.02 * under, 0.05, 0.05)
		# What slides.
		up = (chest - hip).mean(axis=0)
		up /= np.linalg.norm(up)
		back = np.array([0.0, up[2], -up[1]])
		sled = []
		mid = home + 0.34 * up + 0.150 * back
		self.pad('sled_back', mid, up, 0.78, 0.36)
		sled.append(self.objects[-1])
		top = shoulder.mean(axis=0) - hip.mean(axis=0) + home
		for x in (-0.155, 0.155):
			sled.append(self.tube('sled_shoulder', top + 0.105 * up + 0.09 * back + [x, 0, 0], top + 0.105 * up - 0.085 * back + [x, 0, 0], 0.13, 0.07, 'pad', 0.02))
			sled.append(self.tube('sled_shoulder_arm', top + 0.16 * up + 0.16 * back + [x, 0, 0], top + 0.155 * up - 0.10 * back + [x, 0, 0], 0.05, 0.03))
		sled.append(self.tube('sled_spine', track + d * 0.02, track + d * 0.72, 0.10, 0.05))
		for k in (0.08, 0.60):
			sled.append(self.tube('sled_cross', track + d * (k - 0.03), track + d * (k + 0.03), 0.66, 0.05))
		hub = track + d * 0.34 + 0.02 * n
		sled.append(self.rod('sled_horn', hub - [0.60, 0, 0], hub + [0.60, 0, 0], 0.025, 'steel', 32))
		for side in (-1, 1):
			for o in self.plates('sled_weight', side, 0.36, 2):
				o.data.transform(Matrix.Translation(self.v(hub)))
				sled.append(o)
		for k, side in enumerate((1, -1)):
			palm = (p['palms'][k] - hip).mean(axis=0) + home
			sled.append(self.rod('sled_grip', palm - [0.065, 0, 0], palm + [0.065, 0, 0], 0.015, 'rubber', 20))
			end = top + 0.155 * up - 0.09 * back + [side * 0.155, 0, 0]
			sled.append(self.rod('sled_grip_arm', palm, end, 0.012, 'frame'))
		for o in sled:
			for t in range(self.T):
				self.key(o, t + 1, self.v(d * s[t]))

	def cardio(self, p):
		"""A bike or the elliptical from cardio.blend (blender/cardio_pack.py). Its parts are drawn around their pivots."""
		path = Path(self.source).with_name('cardio.blend')
		if not path.exists():
			raise FileNotFoundError(f'{path} is missing: run blender/cardio_pack.py')
		with bpy.data.libraries.load(str(path)) as (src, dst):
			dst.objects = [n for n in src.objects if n.startswith(str(p['mode']))]
		root = self.empty('cardio')  # the road bike sways about the line its wheels stand on
		root.rotation_mode = 'XYZ'
		if np.ptp(p['sway']):
			for t in range(self.T):
				root.rotation_euler = (0, math.radians(p['sway'][t]), 0)
				root.keyframe_insert('rotation_euler', frame=t + 1)
		for o in dst.objects:
			mat = o.data.materials[0].name.split('.')[0]
			o.data.materials[0] = self.mats[mat]
			bpy.context.scene.collection.objects.link(o)
			self.objects.append(o)
			o.parent = root
			if o['moves']:
				track = p['tracks'][o['moves']]
				o.rotation_mode = 'XYZ'
				o.location = self.v(track['pos'][0])
				for t in range(self.T):
					o.location = self.v(track['pos'][t])
					o.rotation_euler = (float(track['turn'][t]), 0, 0)
					o.keyframe_insert('location', frame=t + 1)
					o.keyframe_insert('rotation_euler', frame=t + 1)
			if o['spokes']:
				self.spokes.append(o)

	def boots(self, p):
		"""A pair of hiking boots from boots.blend (blender/boots.py), on the body's own skeleton: the foot's bones carry sole and
		upper, with a bend at the ball, and the shaft goes along with the shin."""
		path = Path(self.source).with_name('boots.blend')
		if not path.exists():
			raise FileNotFoundError(f'{path} is missing: run blender/boots.py')
		with bpy.data.libraries.load(str(path)) as (src, dst):
			dst.objects = list(src.objects)
		self.paint(BOOTS)
		for o in dst.objects:
			for slot, mat in enumerate(o.data.materials):
				o.data.materials[slot] = self.mats[mat.name.split('.')[0]]
			bpy.context.scene.collection.objects.link(o)
			self.objects.append(o)
			o.modifiers.new('Armature', 'ARMATURE').object = o.parent = bpy.data.objects['Skeleton']
		if 'Body' in bpy.data.objects:
			self._shrink_feet(bpy.data.objects['Body'].data)

	@staticmethod
	def _shrink_feet(me):
		"""Inside the boots the feet get thin, so that no skin comes through them however they bend. Below the collar it starts gently: the
		shin still fills the opening. The mesh is in the pose the boots were fitted in."""
		co = np.empty(3 * len(me.vertices), np.float32)
		me.vertices.foreach_get('co', co)
		co = co.reshape(-1, 3).astype(float)
		at = co * [1, 1, 1]
		at[:, 0] = np.abs(at[:, 0])
		collar = np.interp(at[:, 1], [0.02, 0.06, 0.12], [0.165, 0.150, 0.125])
		x = np.clip((collar - at[:, 2]) / 0.05, 0, 1) * (at[:, 2] < 0.2)
		# Towards a line from the shin through the ankle to the ball of the foot and the toes.
		line = np.array([(0.178, 0.066, 0.20), (0.180, 0.060, 0.08), (0.213, -0.055, 0.025), (0.232, -0.125, 0.018)])
		best, target = np.full(len(co), 9.0), at.copy()
		for a, b in zip(line[:-1], line[1:]):
			s = np.clip((at - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)[:, None]
			q = a + s * (b - a)
			d = np.linalg.norm(at - q, axis=1)
			target = np.where((d < best)[:, None], q, target)
			best = np.minimum(best, d)
		move = (0.6 * x * x * (3 - 2 * x))[:, None] * (target - at)
		move[:, 0] *= np.sign(co[:, 0])
		me.vertices.foreach_set('co', (co + move).astype('f').ravel())
		for key in me.shape_keys.key_blocks if me.shape_keys else ():
			shape = np.empty(co.size, np.float32)
			key.data.foreach_get('co', shape)
			key.data.foreach_set('co', shape + move.astype('f').ravel())
		me.update()

	def stairs(self, p):
		"""Solid steps that come down towards the feet, always the same picture after one step. A flight fades out above and below;
		the machine has steps of its own."""
		(_, y, z), tread, rise, w = p['pos'], p['tread'], p['rise'], p['width'] / 2
		if p['mode'] == 'climber':
			return self.climber(p)
		slope = np.array([0.0, rise, tread]) / math.hypot(rise, tread)
		below, above = 4, 4
		# One solid flight, cut in steps above and even below, and a tread on every step.
		line = []
		for q in range(-below, above + 1):
			lo, hi = z + q * tread, y + q * rise - 0.012
			line += [(hi - rise, lo), (hi, lo)]
		line.append((hi, lo + tread))
		under = 0.10
		outline = line + [(line[-1][0] - under, line[-1][1]), (line[0][0] - under, line[0][1])]  # parallel to the way it moves, or it would jump with every step
		n = len(outline)
		points = [(x, u, d) for x in (-w, w) for u, d in outline]
		body = self.mesh('stairs_flight', points, [(tuple(range(n)), False), (tuple(range(2 * n - 1, n - 1, -1)), False)] + [((i, (i + 1) % n, n + (i + 1) % n, n + i), False) for i in range(n)], 'frame')
		# Under the treads it is open: where the stairs fade out, every layer more is noise.
		bm = bmesh.new()
		bm.from_mesh(body.data)
		bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z > 0.99], context='FACES_ONLY')
		bm.to_mesh(body.data)
		bm.free()
		moving = [(body, False)]
		for q in range(-below, above + 1):
			lo, hi = z + q * tread, y + q * rise
			moving.append((self.beam('stairs_tread', (-w - 0.004, hi - 0.022, lo - 0.014), (w + 0.004, hi, lo + tread - 0.002), 'pad', 0.006), -2 <= q <= 1))
		for o, framed in moving:
			for t, share in enumerate(p['share']):
				self.key(o, t + 1, self.v((0.0, -share * rise, -share * tread)))
			o.data.materials[0] = self._fading(o.data.materials[0], self.v((0, y + 0.01, 0.18)), self.v(slope), 0.88, 0.42)
			if not framed:
				o['fades'] = True

	def climber(self, p):
		"""Steps on an endless chain, as on an escalator: down the slope, round a drum near the floor, where each of them tips over, and
		back up inside. Closed sides down to the floor, a housing in front that the steps come out of, and rails at the hands."""
		(_, y, z), tread, rise, w = p['pos'], p['tread'], p['rise'], p['width'] / 2
		long = math.hypot(rise, tread)
		e, n = np.array([0.0, rise, tread]) / long, np.array([0.0, tread, -rise]) / long  # up the slope, and out of it
		r, level = 0.13, -1.55 * long  # of the drum; how far down a step stays level: the rear foot has left it by then
		first = np.array([0.0, y - rise, z]) + e * long / 2  # the middle of a step's foot line, which the chain carries
		drum = first + e * level - n * r
		far = level - math.pi * r
		for q in range(math.floor(far / long) - 1, 3):
			wedge = [first * 0 - e * long / 2, e * long / 2 + [0, -0.012, 0], -e * long / 2 + [0, rise - 0.012, 0]]
			inside = '_inside' if q * long < level - 1.5 * r else ''  # when the loop starts
			body = self.mesh(f'climb{inside}_step', [c + [x, 0, 0] for x in (-w, w) for c in wedge], [((0, 1, 2), False), ((3, 5, 4), False), ((0, 2, 5, 3), False), ((2, 1, 4, 5), False), ((1, 0, 3, 4), False)], 'frame')
			corner = -e * long / 2 + [0, rise, 0]
			board = self.beam(f'climb{inside}_tread', corner + [-w - 0.004, -0.022, -0.014], corner + [w + 0.004, 0.0, tread - 0.002], 'pad', 0.006)
			for o in (body, board):
				o['fades'] = True
				for t, share in enumerate(p['share']):
					at = (q - share) * long
					a = min(max(level - at, 0.0) / r, math.pi)
					where = first + e * at if at > level else drum + r * (n * math.cos(a) - e * math.sin(a)) + e * max(far - at, 0.0)
					self.key(o, t + 1, self.v(where), Quaternion((1, 0, 0), -a))
		out, front = w + 0.035, z + 0.37
		self.rod('climb_drum', drum - [w, 0, 0], drum + [w, 0, 0], r - 0.012, 'rubber', 48)
		# The sides follow the chain a little below the edges of the steps, round the drum and straight down to the floor.
		edge = r + rise * tread / long - 0.030
		bend = [drum + edge * (n * math.cos(a) - e * math.sin(a)) for a in np.linspace(0, math.atan2(n[1], -n[2]), 14)]
		top = bend[0] + e * ((front + 0.06 - bend[0][2]) / e[2])
		rear = float(bend[-1][2])
		outline = [top, *bend, np.array([0, 0.0, rear]), np.array([0, 0.0, front + 0.06])]
		m = len(outline)
		for s in (-1, 1):
			points = [c + [x, 0, 0] for x in (s * out - 0.025, s * out + 0.025) for c in outline]
			self._soften(self.mesh('climb_side' if s > 0 else 'climb_far_side', points, [(tuple(range(m)), False), (tuple(range(2 * m - 1, m - 1, -1)), False)] + [((i, (i + 1) % m, m + (i + 1) % m, m + i), 0 < i < m - 3) for i in range(m)], 'frame'))
		self.beam('climb_back', (-out, 0.0, rear + 0.002), (out, 0.12, rear + 0.020), 'frame', 0.004)  # what the steps go down behind
		self.beam('climb_housing', (-out - 0.04, 0.0, front), (out + 0.04, y + 0.50, front + 0.38), 'frame', 0.03)
		self.beam('climb_base', (-out - 0.035, 0.0, rear - 0.012), (out + 0.035, 0.045, front + 0.1), 'frame', 0.008)
		hand = np.abs(p['palms']).mean(axis=0)
		for s in (-1, 1):
			x, h, d = s * hand[0], hand[1], hand[2]
			self.rail('climb_rail', [(x - s * 0.10, h + 0.10, front + 0.16), (x - s * 0.10, h + 0.06, d + 0.18), *self.handlebar(s, hand)], 0.018)
		self.tube('climb_mast', (0, y + 0.45, front + 0.20), (0, hand[1] + 0.16, front + 0.12), 0.16, 0.07)
		self.beam('climb_bridge', (-hand[0], hand[1] + 0.075, front + 0.13), (hand[0], hand[1] + 0.125, front + 0.19))
		self.tube('climb_screen', (0, hand[1] + 0.12, front + 0.17), (0, hand[1] + 0.38, front + 0.10), 0.36, 0.045, 'pad', 0.01)

	@staticmethod
	def handlebar(s, hand):
		"""The end of a rail, turned outwards through the hand, so that a forearm comes square to it (RAIL in lib/choreo.py)."""
		way, at = np.array([-0.87 * s, 0.10, 0.48]), hand * [s, 1, 1]
		return [at + 0.12 * way, at - 0.11 * way, at - 0.11 * way + [0.02 * s, -0.035, -0.055]]

	def rail(self, name, line, radius, mat='steel', segs=16):
		"""A bent tube through points in space, its corners rounded."""
		line = np.array(line, float)
		path = [line[0]]
		for a, b, c in zip(line[:-2], line[1:-1], line[2:]):
			cut = min(0.07, 0.45 * np.linalg.norm(b - a), 0.45 * np.linalg.norm(c - b))
			p0, p2 = b + cut * (a - b) / np.linalg.norm(a - b), b + cut * (c - b) / np.linalg.norm(c - b)
			path += [(1 - q) ** 2 * p0 + 2 * q * (1 - q) * b + q * q * p2 for q in np.linspace(0, 1, 7)]
		path = np.array(path + [line[-1]])
		d = np.gradient(path, axis=0)
		d /= np.linalg.norm(d, axis=1, keepdims=True)
		w = np.linspace(0, 2 * np.pi, segs, endpoint=False)
		rings, side = [], np.cross(d[0], (0.3, 0.5, 0.8))
		for q, e in zip(path, d):
			side = side - (side @ e) * e  # carried along without turning
			side /= np.linalg.norm(side)
			rings.append(q + radius * (np.cos(w)[:, None] * side + np.sin(w)[:, None] * np.cross(e, side)))
		n = len(path)
		faces = [((i * segs + k, i * segs + (k + 1) % segs, (i + 1) * segs + (k + 1) % segs, (i + 1) * segs + k), True) for i in range(n - 1) for k in range(segs)]
		faces += [(tuple(range(segs)), False), (tuple(range((n - 1) * segs, n * segs)), False)]
		return self.mesh(name, np.concatenate(rings), faces, mat)

	def stepper(self, p):
		"""Two pedals on arms that turn about one axle in front, a post with a console, and rails at the hands."""
		up, ahead = p['pivot']
		axle = np.array([0.0, up, ahead])
		hand = np.abs(np.asarray(p['palms'])).mean(axis=0)
		for k, s in enumerate((1, -1)):
			ball = np.asarray(p['balls'][k], float)
			x = float(ball[:, 0].mean())
			pin = ball * [0, 1, 1] + [x, -0.045, 0]
			pedal = [self.beam('step_pedal', (-0.07, 0.012, -0.21), (0.07, 0.045, 0.13), 'pad', 0.012), self.beam('step_plate', (-0.055, -0.012, -0.16), (0.055, 0.014, 0.09), 'steel', 0.005)]
			for o in pedal:
				self.moving(o, pin)
			# Two bars one above the other keep the pedal level, as in the real thing.
			for drop in (0.0, -0.075):
				start, to = axle + [x, drop, 0], pin + [0, drop - 0.035, -0.02]
				o = self.beam('step_arm', (0, -0.015, -0.015), (float(np.linalg.norm(to - start, axis=1).mean()), 0.015, 0.015), 'frame', 0.004)
				self.moving(o, np.broadcast_to(start, to.shape), to - start)
			hanger = self.beam('step_hanger', (-0.02, -0.13, -0.04), (0.02, 0.0, 0.01), 'frame', 0.004)
			self.moving(hanger, pin)
			self.rail('step_rail', [(s * 0.06, hand[1] + 0.06, ahead - 0.02), (s * (hand[0] - 0.10), hand[1] + 0.05, hand[2] + 0.19), *self.handlebar(s, hand)], 0.018)
		self.rod('step_axle', axle - [0.19, 0.045, 0], axle + [0.19, -0.045, 0], 0.022, 'steel', 24)
		self.beam('step_body', (-0.07, 0.04, ahead - 0.03), (0.07, up + 0.10, ahead + 0.13), 'frame', 0.02)
		self.tube('step_post', (0, up + 0.05, ahead + 0.05), (0, hand[1] + 0.10, ahead - 0.02), 0.07, 0.08)
		self.tube('step_console', (0, hand[1] + 0.06, ahead - 0.03), (0, hand[1] + 0.32, ahead + 0.07), 0.30, 0.045, 'pad', 0.01)
		self.beam('step_foot', (-0.30, 0.0, ahead + 0.02), (0.30, 0.05, ahead + 0.09))
		self.beam('step_base', (-0.035, 0.0, ahead - 1.15), (0.035, 0.05, ahead + 0.05))
		self.beam('step_foot', (-0.30, 0.0, ahead - 1.20), (0.30, 0.05, ahead - 1.13))

	def _fading(self, material, middle, along, half, soft):
		"""The same material, solid around a place and gone `half` away from it. It stays there when the thing moves."""
		name = material.name + '_fading'
		if name in bpy.data.materials:
			return bpy.data.materials[name]
		m = material.copy()
		m.name = name
		t = m.node_tree
		bsdf, end = (next(n for n in t.nodes if n.type == k) for k in ('BSDF_PRINCIPLED', 'OUTPUT_MATERIAL'))
		node = lambda kind, operation=None: [n := t.nodes.new('ShaderNode' + kind), operation and setattr(n, 'operation', operation)][0]
		at, off, dot, size, share, glass, mix = node('NewGeometry'), node('VectorMath', 'SUBTRACT'), node('VectorMath', 'DOT_PRODUCT'), node('Math', 'ABSOLUTE'), node('MapRange'), node('BsdfTransparent'), node('MixShader')
		off.inputs[1].default_value, dot.inputs[1].default_value = middle, along
		front, shown = node('Math', 'SUBTRACT'), node('Math', 'MULTIPLY')  # no far sides seen through the near ones
		front.inputs[0].default_value = 1.0
		share.interpolation_type = 'SMOOTHSTEP'
		self.sheer = True
		for k, value in enumerate((half - soft, half, 1.0, 0.0)):
			share.inputs[k + 1].default_value = value
		for q, r in ((at.outputs['Position'], off.inputs[0]), (off.outputs[0], dot.inputs[0]), (dot.outputs['Value'], size.inputs[0]), (size.outputs[0], share.inputs[0]),
				(at.outputs['Backfacing'], front.inputs[1]), (share.outputs[0], shown.inputs[0]), (front.outputs[0], shown.inputs[1]), (shown.outputs[0], mix.inputs[0]), (glass.outputs[0], mix.inputs[1]), (bsdf.outputs[0], mix.inputs[2]), (mix.outputs[0], end.inputs[0])):
			t.links.new(q, r)
		return m

	TREAD = dict(deck=(0,), rails=(4,), posts=(5, 123), screen=(74, 100))

	def treadmill(self, p):
		"""The pack's treadmill, the belt 1.5 m long and 51 cm wide. Uphill the deck is tipped and posts and rails are higher. The rails end
		well in front of the hips, so that they hide neither legs nor arms. Nothing on the belt shows that it runs."""
		a, floor, belt = p['slope'], p['pos'][1], 0.17
		along, normal = np.array([0, math.sin(a), math.cos(a)]), np.array([0, math.cos(a), -math.sin(a)])
		across = lambda y: np.sign(y) * remap(np.abs(y), (0, 0), (0.775, 0.262), (1.017, 0.385), (1.123, 0.43), (1.268, 0.475))

		def on_deck(x, up, ahead):
			q = np.array([0, floor, 0]) + np.multiply.outer(ahead, along) + np.multiply.outer(up - belt, normal)
			return x, q[..., 1], q[..., 2]

		deck = lambda x, y, z: on_deck(across(y), remap(z, (0, 0), (0.043, 0.02), (0.305, belt - 0.012), (0.347, belt + 0.012), (0.42, belt + 0.016), (0.593, belt + 0.085)),
			remap(-x, (-2.963, -1.02), (-2.826, -0.97), (1.889, 0.58), (2.2, 0.69), (2.963, 1.03)))
		lift = floor - belt + 0.06 * math.sin(a)
		ahead = lambda x: remap(-x, (0.174, 0.53), (1.305, 0.70), (2.2, 0.85), (2.72, 0.99))
		high = lambda z: remap(z, (0.113, 0.05), (0.50, 0.14), (2.38, 1.00 + lift), (2.78, 1.12 + lift), (3.36, 1.40 + lift))
		parts = [self.part('tread_deck', 'Treadmill', self.TREAD['deck'], deck, 'frame')]
		for name, mat in (('rails', 'frame'), ('posts', 'frame'), ('screen', 'pad')):
			parts.append(self.part(f'tread_{name}', 'Treadmill', self.TREAD[name], lambda x, y, z: (across(y), high(z), ahead(x)), mat))
		for o in parts:
			self._soften(o)
		# The belt, around its rollers at both ends.
		ends = [(-0.985, 0.60)]
		loop = [(belt, 0.60), (belt, -0.955)] + [(belt - 0.03 + 0.03 * math.cos(w), -0.955 - 0.03 * math.sin(w)) for w in np.linspace(0.3, math.pi, 8)] + [(belt - 0.06, 0.60)]
		points = [np.array(on_deck(x, np.float64(u), np.float64(z))) for x in (-0.255, 0.255) for u, z in loop]
		n = len(loop)
		faces = [((i, i + 1, n + i + 1, n + i), True) for i in range(n - 1)]
		self.mesh('tread_belt', np.array(points, float), faces, 'rubber')
		if a:  # what holds the front up
			for x in (-0.30, 0.30):
				top = np.array(on_deck(x, np.float64(0.04), np.float64(0.80)), float)
				self.beam('tread_lift', (x - 0.03, 0.02, 0.77), (x + 0.03, float(top[1]), 0.83), 'steel')
			self.beam('tread_base', (-0.40, 0.0, 0.70), (0.40, 0.05, 1.0))

	@staticmethod
	def _soften(o, width=0.006, sharp=0.35):
		"""Small bevels along the hard edges of a plain model."""
		bm = bmesh.new()
		bm.from_mesh(o.data)
		bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
		for f in bm.faces:
			f.smooth = False
		edges = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > sharp]
		made = bmesh.ops.bevel(bm, geom=edges, offset=width, segments=2, profile=0.5, affect='EDGES', clamp_overlap=True)
		for f in made['faces']:
			f.smooth = True
		bm.to_mesh(o.data)
		bm.free()

	def slope(self, p):
		"""A piece of plain rising ground that fades out on all sides, so that the trail goes on: with ends it is a ramp or a treadmill.
		Keep it a little above 0, where the studio's floor is: at the same height the two flicker through each other."""
		at, along, w = np.array(p['pos']), np.array(p['along']), p['width'] / 2
		far, across = np.linspace(*p['ends'], 72), np.linspace(-w, w, 32)
		e, x = (c.ravel() for c in np.meshgrid(far, across, indexing='ij'))
		points = at + e[:, None] * along + x[:, None] * [1, 0, 0]
		n = len(across)
		o = self.mesh('slope', points, [((i * n + k, i * n + k + 1, (i + 1) * n + k + 1, (i + 1) * n + k), True) for i in range(len(far) - 1) for k in range(n - 1)], 'frame')
		# An ellipse: solid in the middle, gone at the rim.
		middle, half = sum(p['ends']) / 2, (p['ends'][1] - p['ends'][0]) / 2
		out = np.clip((1 - np.hypot((e - middle) / half, x / w)) / 0.55, 0, 1)
		o.data.attributes.new('solid', 'FLOAT', 'POINT').data.foreach_set('value', out * out * (3 - 2 * out))
		m = self.mats['frame'].copy()
		m.name = 'equipment_ground'
		t = m.node_tree
		bsdf, end = (next(n for n in t.nodes if n.type == k) for k in ('BSDF_PRINCIPLED', 'OUTPUT_MATERIAL'))
		bsdf.inputs['Metallic'].default_value, bsdf.inputs['Roughness'].default_value = 0.0, 0.8
		solid, glass, mix = (t.nodes.new('ShaderNode' + k) for k in ('Attribute', 'BsdfTransparent', 'MixShader'))
		solid.attribute_name = 'solid'
		for q, r in ((solid.outputs['Fac'], mix.inputs[0]), (glass.outputs[0], mix.inputs[1]), (bsdf.outputs[0], mix.inputs[2]), (mix.outputs[0], end.inputs[0])):
			t.links.new(q, r)
		o.data.materials[0] = m
		o['fades'] = True  # the picture needn't make room for its rim

	spin_bike = road_bike = air_bike = elliptical = cardio

	def rower(self, p):
		"""A rowing machine: a seat on a rail, plates for the feet and a fan that the handle's chain runs into."""
		hip, ankle, ball = p['pelvis'] * [0, 1, 1], p['ankle'].mean(axis=0), p['foot'].mean(axis=0)
		hands = p['palms'].mean(axis=0) * [0, 1, 1]
		top = float(hip[:, 1].min()) - p['gap']
		rail = top - 0.085
		# The chain goes in ahead of where the hands get to, and the fan is in front of that.
		inlet = float(hands[:, 2].max()) + 0.17
		fan = np.array([0.0, 0.36, max(float(ball[2]) + 0.52, inlet + 0.20)])
		back = float(hip[:, 2].min()) - 0.32
		self.tube('row_rail', (0, rail, back), (0, rail - 0.02, fan[2] - 0.20), 0.07, 0.07)
		self.tube('row_rear', (0, 0.03, back + 0.10), (0, rail - 0.02, back + 0.14), 0.06, 0.06)
		self.beam('row_foot', (-0.24, 0.0, back + 0.07), (0.24, 0.05, back + 0.13))
		self.beam('row_foot', (-0.24, 0.0, fan[2] + 0.10), (0.24, 0.05, fan[2] + 0.17))
		self.beam('row_foot', (-0.20, 0.0, fan[2] - 0.34), (0.20, 0.05, fan[2] - 0.28))
		self.tube('row_front', (0, 0.03, fan[2] - 0.31), (0, rail - 0.03, fan[2] - 0.29), 0.06, 0.06)
		self.tube('row_base', (0, 0.03, fan[2] - 0.31), (0, 0.03, fan[2] + 0.14), 0.06, 0.05)
		# The fan is in a closed housing: one that stands still would look wrong. Stepped covers, the same all the way round.
		r = 0.27
		twice = lambda q: [c for c in q for _ in (0, 1)]
		cover = [(0.084, 0.0), (0.084, 0.062), (0.072, 0.070), (0.072, 0.115), (0.078, 0.121), (0.078, 0.170), (0.070, 0.177), (0.070, 0.222), (0.076, 0.228), (0.076, r - 0.012), (0.064, r)]
		housing = self.lathe('row_housing', twice([(-x, q) for x, q in cover] + cover[::-1]), 'rubber', 72)
		housing.location = self.v(fan)
		rim = self.lathe('row_rim', twice([(-0.045, r - 0.01), (-0.045, r + 0.006), (0.045, r + 0.006), (0.045, r - 0.01)]), 'frame', 72)
		rim.location = self.v(fan)
		hub = self.lathe('row_hub', twice([(-0.090, 0.0), (-0.090, 0.034), (0.090, 0.034), (0.090, 0.0)]), 'steel', 36)
		hub.location = self.v(fan)
		for x in (-0.095, 0.095):
			self.tube('row_mount', (x, 0.03, fan[2]), fan + [x, 0, 0], 0.02, 0.06)
		# Where the chain goes in, and the monitor over it.
		mouth = np.array([0.0, float(hands[:, 1].min()) - 0.06, inlet])
		self.tube('row_neck', (0, rail, inlet - 0.08), mouth - [0, 0.0, 0.0], 0.06, 0.06)
		self.beam('row_mouth', mouth - [0.04, 0.035, 0.05], mouth + [0.04, 0.035, 0.07])
		arm = [mouth + [0, 0, 0.02], mouth + [0, 0.32, 0.04], mouth + [0, 0.42, -0.12]]
		self.run('row_monitor_arm', arm, 0.035, 0.035)
		self.tube('row_monitor', arm[2] + [0, -0.07, -0.03], arm[2] + [0, 0.08, 0.0], 0.17, 0.03, 'pad')
		# Foot plates at the feet's slope.
		along = np.array([0.0, math.sin(math.radians(38)), math.cos(math.radians(38))])
		under = np.array([0.0, -along[2], along[1]])
		for x in (-1, 1):
			c = np.array([x * abs(float(p['ankles'][0][:, 0].mean())), ankle[1], ankle[2]]) + 0.101 * under
			self.tube('row_plate', c - 0.07 * along + [x * 0.02, 0, 0], c + 0.22 * along + [x * 0.02, 0, 0], 0.13, 0.022, 'pad')
		c = np.array([0.0, ankle[1], ankle[2]]) + 0.11 * under + 0.10 * along
		self.rod('row_axle', c - [0.17, 0, 0], c + [0.17, 0, 0], 0.014, 'steel')
		self.tube('row_plate_post', (0, rail - 0.02, c[2]), c, 0.05, 0.05)
		# What moves: the seat, the handle and its chain.
		seat = hip * [0, 0, 1] + [0, top - 0.03, 0]
		self.moving(self.beam('row_seat', (-0.17, -0.03, -0.13), (0.17, 0.03, 0.12), 'pad', 0.02), seat)
		self.moving(self.beam('row_carriage', (-0.06, -0.075, -0.09), (0.06, -0.025, 0.09)), seat)
		half = abs(float(p['palms'][0][:, 0].mean())) + 0.07
		bar = self.lathe('row_handle', twice([(-half, 0.0), (-half, 0.016), (half, 0.016), (half, 0.0)]), 'rubber', 24)
		self.moving(bar, hands)
		self.cable('row_chain', mouth - [0, 0, 0.04], hands)

	def scull(self, p):
		"""A single scull (measures in lib/sculling.py): a slim hull that runs out of the picture at bow and stern (studio.FADES), an open cockpit with a seat on rails
		and a stretcher for the feet, a rigger on each side and two oars. Everything but the oars hangs on one empty, which surges."""
		self.boat, self.sheer = p, True  # for the water
		water, seat, ankle = p['water'], p['seat'], np.array(p['ankle'])
		boat = self.empty('scull')
		for t, z in enumerate(p['surge']):
			self.key(boat, t + 1, self.v((0.0, 0.0, z)))
		first = len(self.objects)

		# The hull, a ring of points every few centimetres: round the keel from gunwale to gunwale, and back over the deck or along the cockpit's floor.
		rim, keel, floor = water + 0.095, water - 0.115, water - 0.085
		aft, fore = -0.80, 0.84  # of the cockpit
		z = np.unique(np.r_[np.linspace(-2.2, aft - 0.06, 22), np.linspace(aft - 0.06, aft, 4), np.linspace(aft, fore, 24), np.linspace(fore, fore + 0.06, 4), np.linspace(fore + 0.06, 2.4, 22)])
		under, over = np.radians(np.linspace(-90, 90, 19)), np.radians(np.linspace(88, -88, 15))
		rings = []
		for d in z:
			slim = 1 - (abs(d - 0.05) / 4.2) ** 2
			half = 0.180 * slim
			low = keel + 0.10 * (abs(d - 0.05) / 4.2) ** 1.6
			shut = 1 - np.clip((d - aft + 0.03) / 0.03, 0, 1) * np.clip((fore + 0.03 - d) / 0.03, 0, 1)
			rings += [(half * math.sin(w), rim - (rim - low) * math.cos(w) ** 0.75, d) for w in under]
			for w in over:  # inside, the cockpit follows the hull down to a level floor
				deck, well = rim + 0.035 * math.cos(w) ** 2, rim if abs(w) > 1.5 else max(floor, rim - 0.90 * (rim - low) * math.cos(w) ** 0.75)
				rings.append((0.95 * half * math.sin(w), shut * deck + (1 - shut) * well, d))
		n, m = len(under) + len(over), len(z)
		faces = [((i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k), k < len(under) - 1) for i in range(m - 1) for k in range(n)]
		faces += [(tuple(range(n)), False), (tuple(range((m - 1) * n, m * n)), False)]
		hull = self.mesh('scull_hull', np.array(rings), faces, 'frame')
		bm = bmesh.new()
		bm.from_mesh(hull.data)
		for e in bm.edges:  # gunwales and the cockpit's corners stay crisp
			e.smooth = e.calc_face_angle(0) < 0.6
		bm.to_mesh(hull.data)
		bm.free()
		hull['fades'] = True

		# What the seat runs on.
		rail = seat - 0.078
		self.beam('scull_deck', (-0.085, floor - 0.005, aft + 0.04), (0.085, rail - 0.022, 0.12), 'pad', 0.008)
		for x in (-0.06, 0.06):
			self.beam('scull_rail', (x - 0.008, rail - 0.026, aft + 0.06), (x + 0.008, rail - 0.006, 0.27), 'steel', 0.003)

		# The stretcher at the feet's slope, with a strap over each instep.
		along = np.array([0.0, math.sin(math.radians(38)), math.cos(math.radians(38))])
		below = np.array([0.0, -along[2], along[1]])
		for s in (-1, 1):
			c = ankle * [s, 1, 1] + 0.101 * below
			self.tube('scull_foot', c - 0.03 * along, c + 0.21 * along + [s * 0.008, 0, 0], 0.085, 0.018, 'pad')
		c = ankle * [0, 1, 1] + 0.118 * below
		for far in (0.02, 0.14):
			self.rod('scull_bar', c + far * along - [0.10, 0, 0], c + far * along + [0.10, 0, 0], 0.009, 'steel')

		# The riggers: two stays to the foot of the pin, and one to its head.
		for s, oar in zip((1, -1), p['oars']):
			lock = np.array(oar['lock'][0]) - [0, 0, p['surge'][0]]
			foot, head = lock - [0, 0.060, 0], lock + [0, 0.062, 0]
			for d in (-0.06, 0.60):
				self.rod('scull_stay', (s * 0.170, rim - 0.060, lock[2] + d), foot + [0, -0.004, 0], 0.011, 'steel', 20)
			self.rod('scull_stay', (s * 0.172, rim - 0.050, lock[2] + 0.60), head, 0.007, 'steel', 16)
			self.rod('scull_pin', foot - [0, 0.016, 0], head + [0, 0.010, 0], 0.0075, 'steel', 16)
			self.beam('scull_shoe', foot - [0.02, 0.018, 0.02], foot + [0.02, 0.004, 0.02], 'frame', 0.004)
		for o in self.objects[first:]:
			o.parent = boat

		saddle = [self.beam('scull_seat', (-0.135, seat - 0.030, -0.105), (0.135, seat, 0.105), 'pad', 0.013), self.beam('scull_carriage', (-0.075, seat - 0.052, -0.080), (0.075, seat - 0.028, 0.080), 'frame', 0.004)]
		for o in saddle:
			o.parent = boat
			for t, d in enumerate(p['slide']):
				self.key(o, t + 1, self.v((0.0, 0.0, d + 0.005)))

		for k, (s, oar) in enumerate(zip((1, -1), p['oars'])):
			self.oar(s, oar, p['inboard'], p['outboard'], p['blade'])

	def oar(self, s, p, inboard, outboard, blade):
		"""One oar, drawn from its lock outwards along x, its blade upright with the hollow side towards the stern. s: 1 on the left."""
		twice = lambda q: [c for c in q for _ in (0, 1)]
		grip = (-inboard - 0.060, -inboard + 0.075)
		shaft = [self.lathe('oar_grip', twice([(grip[0], 0.0), (grip[0], 0.014), (grip[0] + 0.006, 0.0175), (grip[1], 0.0175), (grip[1], 0.0)]), 'rubber', 28),
			self.lathe('oar_loom', [(grip[1], 0.0145), (grip[1] + 0.05, 0.0205), (0.10, 0.0205), (outboard - blade[0] / 2 + 0.02, 0.0125)], 'steel', 28),
			self.lathe('oar_ring', twice([(-0.115, 0.020), (-0.115, 0.0265), (0.085, 0.0265), (0.085, 0.020)]), 'rubber', 28),
			self.lathe('oar_button', twice([(-0.040, 0.026), (-0.040, 0.044), (-0.027, 0.044), (-0.027, 0.026)]), 'rubber', 32)]
		# The blade: from the shaft it widens quickly, mostly downwards, and ends nearly square. Hollow along its length.
		length, height = blade
		u, w = np.linspace(0, 1, 22), np.linspace(-1, 1, 11)
		wide = np.clip(u / 0.45, 0, 1)
		wide = wide * wide * (3 - 2 * wide) * (1 - 0.16 * np.clip((u - 0.90) / 0.10, 0, 1) ** 2)
		upper, lower = 0.012 + (0.40 * height - 0.012) * wide, 0.012 + (0.60 * height - 0.012) * wide
		points, thick = [], 0.0035
		for face in (1, -1):
			for i, q in enumerate(u):
				for c in w:
					hollow = 0.030 * (2 * q - 1) ** 2 - 0.016 + 0.010 * c * c * wide[i]
					points.append((outboard - length / 2 + length * q, (upper[i] if c > 0 else lower[i]) * c, s * (hollow + face * thick)))
		n, total = len(w), len(u) * len(w)
		faces = [((f * total + i * n + k, f * total + i * n + k + 1, f * total + (i + 1) * n + k + 1, f * total + (i + 1) * n + k), True) for f in (0, 1) for i in range(len(u) - 1) for k in range(n - 1)]
		edge = [k for k in range(n)] + [i * n + n - 1 for i in range(1, len(u))] + [(len(u) - 1) * n + k for k in range(n - 2, -1, -1)] + [i * n for i in range(len(u) - 2, 0, -1)]
		faces += [((a, b, b + total, a + total), False) for a, b in zip(edge, edge[1:] + edge[:1])]
		shaft.append(self.mesh('oar_blade', np.array(points), faces, 'steel'))
		# The gate goes round the sleeve and turns about the pin, but doesn't roll with the oar.
		gate = [self.beam('oar_gate', (-0.022, lo, a), (0.022, hi, b), 'frame', 0.004) for lo, hi, a, b in ((-0.040, 0.040, -0.041, -0.028), (-0.040, 0.040, 0.028, 0.041), (-0.041, -0.028, -0.041, 0.041), (0.028, 0.041, -0.041, 0.041))]

		turn = np.array([self.v(c) for c in np.eye(3)]).T  # clip axes to Blender's
		for parts, rolls in ((shaft, True), (gate, False)):
			before = None
			for t in range(self.T):
				a = np.array(p['along'][t])
				up = np.array([0.0, 1.0, 0.0]) - a[1] * a
				up /= np.linalg.norm(up)
				if rolls:  # the hollow side turns up
					hollow, f = s * np.cross(a, up), math.radians(86) * p['flat'][t]
					up = math.cos(f) * up - math.sin(f) * hollow
				q = Matrix((turn @ np.stack([a, up, np.cross(a, up)], axis=1) @ turn.T).tolist()).to_quaternion()
				if before and q.dot(before) < 0:
					q.negate()
				before = q
				for o in parts:
					self.key(o, t + 1, self.v(p['lock'][t]), q)

	def water_sign(self, near, far, y):
		"""Only for the icon, which can't show a faint sheet: a wave under the swimmer."""
		u = np.linspace(near * 0.55, far * 0.62, 90)
		line = y - 0.40 + 0.035 * np.sin(2 * np.pi * u / 0.46)
		sign = self.mesh('water_sign', [(0.3, h, d) for d, c in zip(u, line) for h in (c - 0.022, c + 0.022)], [((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2), False) for i in range(len(u) - 1)], 'frame')
		sign['fades'] = sign.hide_render = True

	def water(self, p):
		"""Water around a swimmer or a boat: worked out by lib/water.py, drawn by blender/water.py."""
		from water import Water

		self.water_sign(*p['ends'], p['pos'][1])
		if not self.plain:
			Water(self, p).draw()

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
		for p in kinds.get('machine', []):
			getattr(self, p['mode'])({k: np.asarray(x, float) if isinstance(x, list) else x for k, x in p.items()})
		for kind in ('boots', 'slope', 'treadmill', 'stairs', 'stepper', 'ab_wheel', 'ankle_bar', 'jump_rope', 'rings', 'preacher', 'hyper_bench', 'landmine', 'kettlebell', 'scull', 'water'):
			for p in kinds.get(kind, []):
				getattr(self, kind)(p)
		for p in kinds.get('box', []):
			z, w, top = p['pos'][2], p['width'] / 2, p['top_y']
			self.beam('box', (-w, 0.0, z), (w, top - 0.03, z + 0.46), 'frame', 0.010)
			self.beam('box_top', (-w - 0.005, top - 0.035, z - 0.005), (w + 0.005, top, z + 0.465), 'pad', 0.010)
		for p in kinds.get('towel', []):
			if 'half' in p:
				# Wrung like a rope, thin where the fists squeeze it, and fanned out a little past them.
				h, round_ = p['half'], 30
				along = np.concatenate([np.linspace(-h - 0.12, -h + 0.07, 20), np.linspace(-h + 0.07, h - 0.07, 60)[1:-1], np.linspace(h - 0.07, h + 0.12, 20)])
				thick = np.interp(np.abs(along), (0, h - 0.06, h - 0.035, h + 0.035, h + 0.07, h + 0.115, h + 0.12), (0.026, 0.024, 0.014, 0.014, 0.024, 0.034, 0.026))
				a = 2 * np.pi * np.arange(round_) / round_
				r = thick[:, None] * (1 + 0.13 * np.cos(3 * a[None] + 42 * along[:, None]))
				points = [(x, q * math.cos(b), q * math.sin(b)) for x, ring in zip(along, r) for q, b in zip(ring, a)]
				faces = [((i * round_ + k, i * round_ + (k + 1) % round_, (i + 1) * round_ + (k + 1) % round_, (i + 1) * round_ + k), True) for i in range(len(along) - 1) for k in range(round_)]
				faces += [(tuple(range(round_))[::-1], False), (tuple(range(len(points) - round_, len(points))), False)]
				self.paint({'cloth': ((0.42, 0.44, 0.47), 0.0, 0.95)})
				self.moving(self.mesh('towel', points, faces, 'cloth'), p['pos'], p['dirs'])
				continue
			w = p['width'] / 2
			self.moving(self.beam('towel', (-w, 0.0005, -0.09), (w, 0.010, 0.20), 'frame', 0.004), p['pos'])
		for p in kinds.get('blocks', []):
			for x, _, z in p['at']:  # a little further out than the hand, so that the chest fits between them
				lo, hi = sorted((math.copysign(abs(x) - 0.088, x), math.copysign(abs(x) + 0.105, x)))
				self.beam('block', (lo, 0.0, z - 0.14), (hi, p['top_y'] - 0.012, z + 0.14), 'frame', 0.010)
				self.beam('block_top', (lo - 0.002, p['top_y'] - 0.02, z - 0.142), (hi + 0.002, p['top_y'], z + 0.142), 'pad', 0.006)
		for p in kinds.get('wall', []):
			w, z, d = p['width'] / 2, p['pos'][2], -p['facing'] * 0.05
			self.beam('wall', (-w, 0.0, min(z, z + d)), (w, p['height'], max(z, z + d)), 'frame', 0.006)
		for p in kinds.get('strap', []):
			self.strap(p)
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
