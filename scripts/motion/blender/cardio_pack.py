"""Turns the downloaded spin bike, road bike, air bike and elliptical into one clean file in the look of our other machines.

    blender -b --factory-startup --disable-autoexec -P blender/cardio_pack.py

Reads motion-assets/equipment/unpacked/ and writes motion-assets/equipment/source/cardio.blend, both gitignored.
Textures, prints, cables, bolts and whatever can't be seen at our size are left out, the rest gets our four materials
by name and fewer faces. Everything is in metres, stands on the floor, faces -Y like the body, with the crank
axle at the origin of x and y, in the measures of lib/cardio.py.

Each object says in its property "moves" which moving part it belongs to ('' for the frame). Its origin is that
part's pivot, and it is drawn in the part's zero position: cranks up, pedals and rods level, levers with their lower arm
straight down. blender/equipment.py only has to turn them.
"""

from __future__ import annotations

import math
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np

HERE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(HERE))
from lib.cardio import MACHINES  # noqa: E402

EQUIPMENT = HERE.parents[1] / 'motion-assets' / 'equipment'
SOURCE, OUT = EQUIPMENT / 'unpacked', EQUIPMENT / 'source' / 'cardio.blend'


# ── reading the downloads ──────────────────────────────────────────────────


class Model:
	"""All meshes of a file with their modifiers applied, split into shells. A shell's name is its lowest vertex index."""

	def __init__(self, pattern: str):
		path = next(SOURCE.glob(pattern))
		if path.suffix == '.blend':
			bpy.ops.wm.open_mainfile(filepath=str(path), use_scripts=False)
		else:
			bpy.ops.wm.read_factory_settings(use_empty=True)
			bpy.ops.import_scene.fbx(filepath=str(path), use_anim=False)
		bpy.context.view_layer.update()
		graph = bpy.context.evaluated_depsgraph_get()
		self.meshes = {}
		for o in bpy.context.scene.objects:
			if o.type == 'MESH':
				e = o.evaluated_get(graph)
				me = e.to_mesh()
				m = np.array(o.matrix_world)
				co = np.array([v.co for v in me.vertices]) @ m[:3, :3].T + m[:3, 3]
				self.meshes[o.name] = co, [tuple(p.vertices) for p in me.polygons]
				e.to_mesh_clear()

	def take(self, name: str, *shells: int):
		"""(points, faces) of an object, or of some of its shells."""
		co, faces = self.meshes[name]
		if shells:
			owner = self._shells(co, faces)
			faces = [f for f in faces if owner[f[0]] in shells]
		ids = sorted({i for f in faces for i in f})
		new = {i: k for k, i in enumerate(ids)}
		return co[ids].copy(), [tuple(new[i] for i in f) for f in faces]

	@staticmethod
	def _shells(co, faces):
		# Points in the same place belong together: FBX splits them along sharp edges.
		_, same = np.unique(np.round(co / (1e-5 * np.ptp(co))).astype(np.int64), axis=0, return_inverse=True)
		root = np.arange(len(co))

		def find(i):
			while root[i] != i:
				root[i] = root[root[i]]
				i = root[i]
			return i

		first = {}
		for i, s in enumerate(same.ravel()):
			root[i] = first.setdefault(s, i)
		for f in faces:
			a = find(f[0])
			for i in f[1:]:
				b = find(i)
				root[max(a, b)], a = min(a, b), min(a, b)
		return np.array([find(i) for i in range(len(co))])


# ── shapes ─────────────────────────────────────────────────────────────────


def join(*parts):
	points, faces, n = [], [], 0
	for co, fs in parts:
		points.append(co)
		faces += [tuple(i + n for i in f) for f in fs]
		n += len(co)
	return np.concatenate(points), faces


def mirrored(part):
	co, faces = part
	return co * [-1, 1, 1], [f[::-1] for f in faces]


def turned(part, degrees: float, about=(0.0, 0.0)):
	"""Turned about an axis along x: up goes forward (to -y). about: (y, z)."""
	co, faces = part
	a = math.radians(degrees)
	y, z = co[:, 1] - about[0], co[:, 2] - about[1]
	return np.stack([co[:, 0], about[0] + y * math.cos(a) - z * math.sin(a), about[1] + y * math.sin(a) + z * math.cos(a)], axis=1), faces


def lathe(profile, at, segs=64):
	"""(x, radius) points spun about an axis along x through at = (x, y, z). Every corner is a hard edge."""
	points, faces = [], []
	for x, r in profile:
		points += [(at[0] + x, at[1] + r * math.cos(w), at[2] + r * math.sin(w)) for w in np.linspace(0, 2 * math.pi, segs, endpoint=False)]
	for i in range(len(profile) - 1):
		faces += [(i * segs + k, i * segs + (k + 1) % segs, (i + 1) * segs + (k + 1) % segs, (i + 1) * segs + k) for k in range(segs)]
	return np.array(points), faces


def tube(a, b, r, segs=20):
	"""A closed round piece between two points."""
	a, b = np.array(a, float), np.array(b, float)
	d = (b - a) / np.linalg.norm(b - a)
	u = np.cross(d, (0, 0, 1.0) if abs(d[2]) < 0.9 else (1.0, 0, 0))
	u /= np.linalg.norm(u)
	w = np.cross(d, u)
	ring = [r * (math.cos(k) * u + math.sin(k) * w) for k in np.linspace(0, 2 * math.pi, segs, endpoint=False)]
	faces = [(k, (k + 1) % segs, segs + (k + 1) % segs, segs + k) for k in range(segs)] + [tuple(range(segs))[::-1], tuple(range(segs, 2 * segs))]
	return np.array([a + q for q in ring] + [b + q for q in ring]), faces


def both(cover):
	"""A profile for both faces of a disc from one half of it, given from the hub outwards."""
	return [(-x, r) for x, r in cover] + cover[::-1]


def belt(r_front, r_back, back, thick, width, x):
	"""A flat band round two wheels: the chain. The front wheel's axle is at the origin, the back one's at (y, z)."""
	y, z = back
	far, way = math.hypot(y, z), math.atan2(z, y)
	lean = math.acos((r_front - r_back) / far)
	line = [(r_front * math.cos(w), r_front * math.sin(w)) for w in np.linspace(way + lean, way + 2 * math.pi - lean, 40)]
	line += [(y + r_back * math.cos(w), z + r_back * math.sin(w)) for w in np.linspace(way - lean, way + lean, 24)]
	line = np.array(line)
	ahead = np.roll(line, -1, axis=0) - np.roll(line, 1, axis=0)
	out = np.stack([ahead[:, 1], -ahead[:, 0]], axis=1) / np.linalg.norm(ahead, axis=1)[:, None]
	rings = [(x + sx * width / 2, *(q + sr * thick / 2 * o)) for q, o in zip(line, out) for sx, sr in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
	n = len(line)
	return np.array(rings), [(4 * i + k, 4 * i + (k + 1) % 4, 4 * ((i + 1) % n) + (k + 1) % 4, 4 * ((i + 1) % n) + k) for i in range(n) for k in range(4)]


# ── writing ────────────────────────────────────────────────────────────────

PIECES: list[dict] = []


def put(name, part, mat, faces=None, moves='', pivot=(0.0, 0.0), spokes=False, soft=0):
	"""name: what icons and contacts call it. faces: at most so many. pivot: (y, z) of the moving part it belongs to.
	soft: how often to round it off, for what is drawn with eight-sided tubes; edges above 70 degrees stay."""
	co, fs = part
	PIECES.append({'name': name, 'co': co - [0, *pivot], 'faces': fs, 'mat': mat, 'most': faces, 'moves': moves, 'pivot': pivot, 'spokes': spokes, 'soft': soft})


def pair(name, left, mat, faces=None, moves='', pivot=(0.0, 0.0), soft=0):
	"""The left piece and its mirror image."""
	for side, part in (('left', left), ('right', mirrored(left))):
		put(f'{name}_{side}', part, mat, faces, f'{moves}_{side}' if moves else '', pivot, soft=soft)


def write():
	bpy.ops.wm.read_factory_settings(use_empty=True)
	scene = bpy.context.scene
	mats = {m: bpy.data.materials.new(m) for m in ('frame', 'pad', 'steel', 'rubber')}
	count = {}
	for p in PIECES:
		me = bpy.data.meshes.new(p['name'])
		me.from_pydata(p['co'].tolist(), [], p['faces'])
		bm = bmesh.new()
		bm.from_mesh(me)
		bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-5)
		bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-5)
		if p['most'] and len(bm.faces) > p['most']:
			# Flat areas first, which costs nothing.
			bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(2), verts=bm.verts, edges=bm.edges)
			bmesh.ops.triangulate(bm, faces=bm.faces)
		if p['soft']:
			crease = bm.edges.layers.float.new('crease_edge')
			for e in bm.edges:
				e[crease] = float(len(e.link_faces) != 2 or e.calc_face_angle(0) > math.radians(70))
		bm.to_mesh(me)
		bm.free()
		o = bpy.data.objects.new(p['name'], me)
		scene.collection.objects.link(o)
		few = p['most'] and len(me.polygons) > p['most']
		if few or p['soft']:
			if few:
				m = o.modifiers.new('fewer', 'DECIMATE')
				m.ratio = p['most'] / len(me.polygons)
			else:
				m = o.modifiers.new('rounder', 'SUBSURF')
				m.levels = m.render_levels = p['soft']
			bpy.context.view_layer.update()
			less = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
			o.modifiers.clear()
			o.data = less
			less.name = p['name']
			me = less
		bm = bmesh.new()
		bm.from_mesh(me)
		bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
		for f in bm.faces:
			f.smooth = True
		for e in bm.edges:
			e.smooth = len(e.link_faces) == 2 and e.calc_face_angle(0) < math.radians(38)
		bm.to_mesh(me)
		bm.free()
		me.materials.clear()
		me.materials.append(mats[p['mat']])
		o['moves'], o['spokes'] = p['moves'], p['spokes']
		o.location = (0, *p['pivot'])
		machine = next(m for m in MACHINES if p['name'].startswith(m))
		count[machine] = count.get(machine, 0) + len(me.polygons)
		print(f"  {p['name']:34}{len(p['faces']):7} -> {len(me.polygons):6}  {p['mat']:7} {p['moves']}")
	bpy.context.view_layer.update()
	for m, n in count.items():
		co = np.concatenate([np.array([o.matrix_world @ v.co for v in o.data.vertices]) for o in scene.objects if o.name.startswith(m)])
		size = np.ptp(co, axis=0)
		print(f'{m}: {n} faces, {size[1]:.2f} m long, {size[0]:.2f} wide, {size[2]:.2f} high, lowest point {co[:, 2].min():.3f}')
	bpy.context.preferences.filepaths.save_version = 0  # no .blend1 next to it
	bpy.ops.wm.save_as_mainfile(filepath=str(OUT), compress=True)


# ── the four machines ──────────────────────────────────────────────────────


def spin_bike():
	m, name = MACHINES['spin_bike'], 'spin_bike'
	model = Model('spin-bike/source/*.blend')
	# 0.165 m per unit; narrower than drawn, which would put the pedals 31 cm apart.
	size, narrow, middle, axle, floor = 0.165, 0.88, 0.0315, 0.5668, 0.099

	def get(*parts):
		co, faces = join(*(model.take(p) if isinstance(p, str) else model.take(*p) for p in parts))
		return (co - [middle, axle, floor]) * [size * narrow, size, size], faces

	def raised(part, by, above=-9.0, back=0.0):
		"""Post and what sits on it pulled out; `above` this height."""
		co, faces = part
		co[co[:, 2] > above] += [0, back, by]
		return co, faces

	put(f'{name}_frame', get('Gövde'), 'frame')
	put(f'{name}_collars', get('Gövde.kapak'), 'rubber')
	put(f'{name}_fender', get('Gövde1', 'Gövde2'), 'frame')
	put(f'{name}_housing', get('Gövde.kapak.001'), 'rubber', 4000)
	put(f'{name}_feet', get('Ayak'), 'frame')
	put(f'{name}_foot_caps', get('Ayak1'), 'rubber')
	put(f'{name}_flywheel', get('Tekerlek.dış', 'Tekerlek.iç'), 'steel')
	put(f'{name}_pulley', get('Kasnak1', 'Kasnak3'), 'steel')
	put(f'{name}_pulley_disc', get('Kasnak2'), 'frame', None, 'crank_right', (0.0, m['axle']))
	put(f'{name}_knobs', get(('Cylinder.037', 3981, 416, 7546), ('Metal', 716, 496, 15745)), 'rubber', 1500)
	# Saddle and handlebar on their posts.
	seat = get('Sele')
	seat[0][:, 1] = (seat[0][:, 1] - seat[0][:, 1].max()) * 0.80 + seat[0][:, 1].max()  # 35 cm long as drawn
	up = m['saddle'][0] - float(seat[0][:, 2].max())
	back = -m['saddle'][1] - float(seat[0][:, 1].min() + seat[0][:, 1].max()) / 2
	print(f'spin bike: saddle raised by {up:.3f} and moved back by {back:.3f}')
	put(f'{name}_saddle', raised(seat, up, back=back), 'pad', 1400)
	put(f'{name}_saddle_clamp', raised(get(('Sele.siyah.metal', 15280, 1552, 110, 0, 1492), ('Metal', 15333)), up, back=back), 'steel', 1600)
	put(f'{name}_saddle_slide', raised(get(('Gövde.iç', 0), 'Gövde.iç.kapak'), up, back=back), 'frame')
	post = get(('Gövde.iç', 72))
	put(f'{name}_saddle_post', raised(post, up, float(post[0][:, 2].mean()), back), 'steel')
	bar = get('Gidon1')
	tilt = m['grip'][0] / (1.4215 * size * narrow)
	lift = 0.100
	for part in (bar,):
		part[0][:, 0] *= tilt
	put(f'{name}_handlebar', raised(bar, lift), 'rubber', 3600)
	put(f'{name}_handlebar_mount', raised(get('Gidon3', 'Gidon4'), lift), 'frame', 1400)
	put(f'{name}_console', raised(get(('Gidon2', 0)), lift), 'pad', 900)
	post = get(('Gövde.iç', 100))
	put(f'{name}_handlebar_post', raised(post, lift, float(post[0][:, 2].mean())), 'steel')
	# The right crank stands straight up, its pedal level.
	z = m['axle']
	crank = get('Pedal1.sağ', 'Pedal2.sağ', 'Pedal.metal.sağ')
	pin = (3.3512 - floor) * size
	co = crank[0]
	co[:, 2] = np.where(co[:, 2] > z + 0.04, co[:, 2] + z + m['crank'] - pin, co[:, 2])  # from 20 to 17 cm
	pair(f'{name}_crank', mirrored(crank), 'steel', None, 'crank', (0.0, z))
	pedal = get('Pedal3.sağ')
	pedal[0][:] += [0, 0, z + m['crank'] - pin]
	pair(f'{name}_pedal', mirrored(pedal), 'rubber', None, 'pedal', (0.0, z + m['crank']))


def road_bike():
	m, name = MACHINES['road_bike'], 'road_bike'
	model = Model('road-bike/source/*.fbx')
	size, axle, floor = 0.70, -0.0655, -0.866

	def get(middle, *parts):
		"""middle: the part's own middle across; the parts are up to 1 cm off each other."""
		co, faces = join(*(model.take(p) if isinstance(p, str) else model.take(*p) for p in parts))
		return np.stack([co[:, 1] - middle, axle - co[:, 0], co[:, 2] - floor], axis=1) * size, faces

	put(f'{name}_frame', get(0.0145, 'Frame'), 'frame', 6000)
	put(f'{name}_fork', get(0.010, ('Various bike parts', 48712)), 'frame', 1500)
	put(f'{name}_brakes', get(0.005, ('Various bike parts', 24278, 43963)), 'steel')
	up, back = 0.0, 0.0
	seat = get(0.021, ('Seat', 0))
	up = m['saddle'][0] - float(seat[0][:, 2].max())
	back = -m['saddle'][1] - float(seat[0][:, 1].min() + seat[0][:, 1].max()) / 2
	print(f'road bike: saddle raised by {up:.3f} and moved back by {back:.3f}')
	seat[0][:] += [0, back, up]
	put(f'{name}_saddle', seat, 'pad')
	rails = get(0.021, ('Seat', 2091, 1675, 2219, 1517, 1346))
	rails[0][:] += [0, back, up]
	put(f'{name}_saddle_rails', rails, 'steel')
	post = get(0.018, ('Seat', 1224))
	high = post[0][:, 2] > post[0][:, 2].mean()
	post[0][high] += [0, back, up]
	put(f'{name}_saddle_post', post, 'steel')
	# The bar 3 cm higher, on spacers.
	lift = np.array([0, 0.0, m['grip'][1] - 0.936])
	for part, faces, mat, shells in (('tape', 5200, 'rubber', (15956, 5984)), ('hood', 1300, 'rubber', (770, 2567)), ('brake_lever', 900, 'steel', (230, 2027)), ('stem', 1400, 'frame', (28982, 26953))):
		piece = get(0.017, ('Steering wheel', *shells))
		piece[0][:] += lift
		put(f'{name}_{part}', piece, mat, faces)
	# The clamp around the bar, and the spacers down to the frame.
	bar, head = ((axle - 0.572) * size, (0.458 - floor) * size), ((axle - 0.4525) * size, (0.385 - floor) * size)
	put(f'{name}_stem_clamp', lathe([(-0.024, 0.0), (-0.024, 0.020), (0.024, 0.020), (0.024, 0.0)], (0, bar[0], bar[1] + lift[2]), 32), 'frame')
	put(f'{name}_spacers', tube((0, head[0] - 0.010, head[1] - 0.035), (0, head[0] + 0.012, head[1] + 0.030 + lift[2]), 0.0165, 32), 'frame')
	# Wheels: tyres 25 mm wide, drawn were 17. The spokes are apart, the final look shows them blurred.
	for k, (wheel, tyre, rim, hub) in enumerate((('Back Wheel', 15085, 17813, 17957), ('Front Wheel', 735, 7229, 3855))):
		r, depth = m['wheels'][k]
		where, at = ('rear', 'front')[k], (-depth, r)
		co, _ = get(0.010, (wheel, tyre))
		print(f'road bike: {where} wheel at {-(co[:, 1].min() + co[:, 1].max()) / 2:.4f}, {(co[:, 2].min() + co[:, 2].max()) / 2:.4f}, radius {np.ptp(co[:, 1]) / 2:.4f}')
		co, _ = get(0.010, (wheel, rim))
		far = np.hypot(co[:, 1] - at[0], co[:, 2] - at[1])
		print(f'road bike: rim from {far.min():.4f} to {far.max():.4f}, {np.ptp(co[:, 0]):.4f} wide')
		# Turned anew: any dent shows when they spin.
		w = np.linspace(0, 2 * math.pi, 17)
		put(f'{name}_tyre_{where}', lathe([(0.0125 * math.cos(q), r - 0.0135 + 0.0135 * math.sin(q)) for q in w], (0, *at), 128), 'rubber', None, f'wheel_{where}', at)
		put(f'{name}_rim_{where}', lathe([(-0.0085, r - 0.022), (-0.0085, r - 0.038), (-0.004, r - 0.044), (0.004, r - 0.044), (0.0085, r - 0.038), (0.0085, r - 0.022)], (0, *at), 128), 'steel', None, f'wheel_{where}', at)
		put(f'{name}_hub_{where}', lathe([(-0.050, 0.0), (-0.050, 0.009), (-0.030, 0.009), (-0.030, 0.021), (-0.026, 0.021), (-0.026, 0.012), (0.026, 0.012), (0.026, 0.021), (0.030, 0.021),
			(0.030, 0.009), (0.050, 0.009), (0.050, 0.0)], (0, *at), 24), 'steel', None, f'wheel_{where}', at)
		# 24 straight spokes, from one flange of the hub and the other to the rim.
		inner = r - 0.042
		spokes = []
		for n in range(24):
			w, lead = 2 * math.pi * n / 24, (0.35, -0.35)[n // 2 % 2]
			spokes.append(tube((0.028 * (-1) ** n, at[0] + 0.018 * math.cos(w + 4 * lead), at[1] + 0.018 * math.sin(w + 4 * lead)), (0, at[0] + inner * math.cos(w), at[1] + inner * math.sin(w)), 0.0013, 6))
		put(f'{name}_spokes_{where}', join(*spokes), 'steel', None, f'wheel_{where}', at, True)
	# Chain and sprockets: plain, so nothing flickers.
	r, depth = m['wheels'][0]
	line = -0.030
	put(f'{name}_chain', belt(0.0985, 0.034, (-depth, r - m['axle']), 0.007, 0.006, line), 'steel')
	PIECES[-1]['co'] += [0, 0, m['axle']]
	put(f'{name}_sprockets', lathe([(0.012, 0.0), (0.012, 0.050), (0.008, 0.050), (0.008, 0.044), (0.004, 0.044), (0.004, 0.038), (-0.002, 0.038), (-0.002, 0.030), (-0.006, 0.030), (-0.006, 0.0)], (line, -depth, r), 48), 'steel', None, 'wheel_rear', (-depth, r))
	# The cranks are level in the file, the right one in front. Both to the top.
	z, at = m['axle'], (0.0, m['axle'])
	for side, hub, shells, deck, pin, way in (('right', 0.005, (5764,), (7457, 8662, 8641), (0.1860, -0.4843), -90), ('left', 0.005, (2885,), (10241, 10233, 12198), (-0.3133, -0.4843), 90)):
		y, h = (axle - pin[0]) * size, (pin[1] - floor) * size
		long = math.hypot(y, h - z)
		arm, faces = turned(get(hub, ('Pedal system', *shells)), way + math.degrees(math.atan2(h - z, abs(y))) * (1 if side == 'right' else -1), at)
		arm[:, 2] = np.where(arm[:, 2] > z + 0.05, arm[:, 2] + m['crank'] - long, arm[:, 2])
		put(f'{name}_crank_{side}', (arm, faces), 'steel', 1300, f'crank_{side}', at)
		pedal, faces = get(hub, ('Pedal system', *deck))
		put(f'{name}_pedal_{side}', (pedal + [0, -y, z + m['crank'] - h], faces), 'rubber', 1500, f'pedal_{side}', (0.0, z + m['crank']))
	ring = turned(get(0.005, ('Pedal system', 2422, 427)), -90, at)
	put(f'{name}_chainring', ring, 'frame', 3600, 'crank_right', at)
	put(f'{name}_crank_axle', lathe([(-0.050, 0.0), (-0.050, 0.016), (0.050, 0.016), (0.050, 0.0)], (0, *at), 24), 'steel')


def air_bike():
	m, name = MACHINES['air_bike'], 'air_bike'
	model = Model('muskonge/inner/*/ASSET.FBX')
	# As drawn it is a small one for the home, 1.13 m long, but with its pedals 35 cm apart.
	size, narrow, axle = 1.1, 0.85, 0.0138

	def get(*shells, obj='ASSET'):
		co, faces = model.take(obj, *shells)
		return (co - [0, axle, -0.0007]) * [size * narrow, size, size], faces

	put(f'{name}_frame', get(24880, 93393, 93369, 95136), 'frame')
	put(f'{name}_feet', get(80496, 98027), 'frame', 1400)
	put(f'{name}_guard', get(20014, 21209, 100833), 'frame')
	put(f'{name}_lever_axle', get(25664), 'steel', 600)
	put(f'{name}_crank_axle', get(18463), 'steel')
	# The fan: the model's perforated covers flicker at our size. Closed ones with steps, as on the rowing machine.
	at, r = (0, (-0.359 - axle) * size, 0.332 * size), 0.2270 * size
	put(f'{name}_fan', lathe(both([(0.034, 0.0), (0.034, 0.050), (0.028, 0.056), (0.028, 0.096), (0.033, 0.101), (0.033, 0.145), (0.027, 0.151), (0.027, 0.190), (0.031, 0.195), (0.031, r - 0.012), (0.022, r)]), at, 80), 'rubber')
	put(f'{name}_fan_rim', lathe([(-0.022, r - 0.01), (-0.022, r + 0.005), (0.022, r + 0.005), (0.022, r - 0.01)], at, 80), 'frame')
	put(f'{name}_fan_hub', lathe(both([(0.060, 0.0), (0.060, 0.020), (0.034, 0.024)]), at, 32), 'steel')
	# The saddle on its post, which leans back.
	seat = get(95317)
	up = m['saddle'][0] - float(seat[0][:, 2].max())
	back = -m['saddle'][1] - float(seat[0][:, 1].min() + seat[0][:, 1].max()) / 2
	print(f'air bike: saddle raised by {up:.3f} and moved back by {back:.3f}')
	seat[0][:] += [0, back, up]
	put(f'{name}_saddle', seat, 'pad', 1500)
	post = get(10718)
	high = post[0][:, 2] > post[0][:, 2].mean()
	post[0][high] += [0, back, up]
	put(f'{name}_saddle_post', post, 'steel')
	console = get(22999)
	put(f'{name}_console', console, 'pad', 700)
	put(f'{name}_console_mount', get(0, 6143, 6084), 'frame')
	# Cranks and pedals: the left ones, straightened and mirrored.
	z, pin = m['axle'], ((0.0506 - axle) * size, (0.1587 + 0.0007) * size)
	bent = math.degrees(math.atan2(pin[0], z - pin[1]))
	crank = turned(get(94282), 180 - bent, (0, z))  # it hangs down and a little back
	far = float(math.hypot(pin[0], z - pin[1]))
	crank[0][:, 2] = np.where(crank[0][:, 2] > z + 0.05, crank[0][:, 2] + m['crank'] - far, crank[0][:, 2])
	pair(f'{name}_crank', crank, 'steel', None, 'crank', (0, z))
	pedal = get(88889, 13045)
	pedal[0][:] += [0, -pin[0], z + m['crank'] - pin[1]]
	pair(f'{name}_pedal', pedal, 'rubber', 900, 'pedal', (0, z + m['crank']))
	# Levers: drawn with the lower arm 2 degrees off.
	joint = (-m['joint'][1], m['joint'][0])
	lever = turned(get(12), math.degrees(math.atan2(0.0157, 0.4200)), joint)
	co, faces = lever
	grip = np.array([np.mean(co[list(f), 0]) > 0.115 for f in faces])
	co[:, 0] += np.maximum(co[:, 0] - 0.10, 0) * 0.12  # the grips keep their width
	for part, keep, mat, most in (('lever', ~grip, 'frame', 1200), ('lever_grip', grip, 'rubber', 700)):
		pair(f'{name}_{part}', (co, [f for f, k in zip(faces, keep) if k]), mat, most, 'lever', joint)
	# The rods between pedal and lever.
	x0, x1 = 0.1035, 0.0640
	pin = (0, z + m['crank'])
	rod = join(tube((x0, 0, pin[1]), (x0 - 0.006, -0.10, pin[1]), 0.011), tube((x0 - 0.006, -0.10, pin[1]), (x1, -0.20, pin[1]), 0.011), tube((x1, -0.20, pin[1]), (x1, -m['rod'], pin[1]), 0.011),
		tube((x0 - 0.015, 0, pin[1]), (x0 + 0.015, 0, pin[1]), 0.018), tube((x1 - 0.012, -m['rod'], pin[1]), (x1 + 0.024, -m['rod'], pin[1]), 0.017))
	pair(f'{name}_rod', rod, 'steel', None, 'rod', pin)


def elliptical():
	m, name = MACHINES['elliptical'], 'elliptical'
	model = Model('elliptical/source/*.fbx')
	# In thousandths of the file's unit. Narrower than drawn, or the feet would be 38 cm apart.
	size, narrow, axle, floor = 0.0185, 0.85, -12.684, -2.2

	def get(*parts):
		co, faces = join(*(model.take(p) if isinstance(p, str) else model.take(*p) for p in parts))
		return (co * 1000 - [0, axle, floor]) * [-size * narrow, -size, size], faces

	put(f'{name}_base', get('polySurface5', 'polySurface46', 'polySurface11', 'polySurface6'), 'frame', soft=1)
	put(f'{name}_foot_caps', get('polySurface7', 'polySurface8', 'polySurface9', 'polySurface10', 'polySurface12', 'polySurface13'), 'rubber', soft=1)
	put(f'{name}_housing', get('polySurface147'), 'frame', soft=1)
	put(f'{name}_housing_cover', get('polySurface144'), 'rubber', soft=1)
	put(f'{name}_mast', get('polySurface44', 'polySurface45', 'pCube36'), 'frame', soft=1)
	put(f'{name}_mast_cover', get('polySurface1', 'polySurface2'), 'rubber', soft=1)
	put(f'{name}_knob', get('pCylinder70'), 'rubber', soft=1)
	put(f'{name}_lever_axle', get('polySurface51'), 'steel', soft=1)
	put(f'{name}_handlebar', get('polySurface57', 'polySurface58', 'polySurface60'), 'rubber', 1200, soft=1)
	put(f'{name}_console', get('polySurface17', 'pCube38', 'pCube39', 'pPlane10', 'pPlane13'), 'pad', 900)
	z = m['axle']
	put(f'{name}_crank_axle', lathe(both([(0.095, 0.0), (0.095, 0.026), (0.072, 0.030)]), (0, 0, z), 32), 'steel')
	# One side of each, the other mirrored. The file's crank on -x after turning it round points up and 12 degrees back.
	pin = np.array([(-14.159 - axle) * -size, (20.065 - floor) * size])
	crank = mirrored(get('polySurface31'))
	crank = turned(crank, math.degrees(math.atan2(pin[0], pin[1] - z)), (0, z))
	far = math.hypot(pin[0], pin[1] - z)
	crank[0][:, 2] = np.where(crank[0][:, 2] > z + 0.06, crank[0][:, 2] + m['crank'] - far, crank[0][:, 2])
	crank = (crank[0][:], [f for f in crank[1]])
	crank[0][:, 0] = np.maximum(crank[0][:, 0], 0.0)  # its axle ends in the middle
	pair(f'{name}_crank', crank, 'steel', None, 'crank', (0, z), soft=1)
	# Rod and foot plate, from pin to joint: level in the zero position.
	joint_at = np.array([(25.1 - axle) * -size, (8.9 - floor) * size])
	slope = math.degrees(math.atan2(pin[1] - joint_at[1], pin[0] - joint_at[0]))
	long = float(np.hypot(*(pin - joint_at)))
	top = z + m['crank']
	for part, shells, mat in (('rod', (1217, 1037, 1276), 'frame'), ('plate', (528,), 'rubber')):
		co, faces = mirrored(get(('polySurface55', *shells)))
		co, faces = turned((co, faces), -slope, tuple(pin))
		co += [0, -pin[0], top - pin[1]]
		co[:, 1] *= np.where(co[:, 1] < -0.45, m['rod'] / long, 1.0)
		if part == 'plate':
			co += [-0.0162, -0.05, 0]  # nearer to the lever, where the path is flatter, and a little wider for a bare foot
			co[:, 0] *= 1.10
		pair(f'{name}_{part}', (co, faces), mat, None, 'rod', (0, top), soft=1)
		if part == 'plate':
			print(f'elliptical: plate from {-co[:, 1].max():.3f} to {-co[:, 1].min():.3f} ahead of the pin, {co[:, 2].min() - top:.3f} to {co[:, 2].max() - top:.3f} above it; rod {long:.3f}')
	pair(f'{name}_pin', tube((0.115, 0, top), (0.190, 0, top), 0.012), 'steel', None, 'rod', (0, top))
	# Levers: the upper part turned back by 4 degrees, nearer to the body.
	joint = (-m['joint'][1], m['joint'][0])
	model_joint = ((31.35 - axle) * -size, (41.445 - floor) * size)
	print(f'elliptical: lever joint in the file at {-model_joint[0]:.4f}, {model_joint[1]:.4f}')
	low = math.degrees(math.atan2(model_joint[0] - joint_at[0], model_joint[1] - joint_at[1]))
	lower = turned(mirrored(get(('left_staff1', 0))), low, model_joint)
	upper = turned(mirrored(get(('left_staff1', 11))), low - 4, model_joint)
	shift = np.array([0, joint[0] - model_joint[0], joint[1] - model_joint[1]])
	arm = lower[0] + shift
	arm[:, 2] = joint[1] + (arm[:, 2] - joint[1]) * np.where(arm[:, 2] < joint[1], m['arm'] / math.hypot(joint_at[0] - model_joint[0], joint_at[1] - model_joint[1]), 1)
	pair(f'{name}_lever', (arm, lower[1]), 'frame', None, 'lever', joint, soft=2)
	co = upper[0] + shift
	grip = np.array([np.mean(co[list(f), 2]) > joint[1] + 0.42 for f in upper[1]])
	pair(f'{name}_lever_top', (co, [f for f, k in zip(upper[1], grip) if not k]), 'frame', None, 'lever', joint, soft=2)
	pair(f'{name}_lever_grip', (co, [f for f, k in zip(upper[1], grip) if k]), 'rubber', None, 'lever', joint, soft=2)
	for q in np.arange(0.40, 0.90, 0.06):
		near = co[np.abs(co[:, 2] - joint[1] - q) < 0.03]
		if len(near):
			print(f'elliptical: lever at {q:.2f}: x {near[:, 0].mean():.3f}, depth {-(near[:, 1].mean() - joint[0]):.3f}')


for build in (spin_bike, road_bike, air_bike, elliptical):
	build()
write()
