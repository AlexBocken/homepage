"""Draws the water that lib/water.py has worked out: surface, foam, spray and bubbles, and for a swimmer the panes of the tank.

No lamp shades it and it throws no light: every colour is worked out from the slope of the water and the way to the camera, as lamps and sky would give it. So
it has no noise, however fine it is. What the picture needs of every frame is packed into the file: the shapes as shape keys, foam and slopes on one sheet.
"""

from __future__ import annotations

from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

DEEP, SHALLOW = (0.030, 0.205, 0.300), (0.085, 0.400, 0.480)  # looking down into it, and through a thin crest
LOW_SKY, HIGH_SKY, BANK = (0.34, 0.57, 0.69), (0.78, 0.93, 1.00), (0.085, 0.240, 0.320)  # what it mirrors: the sky, and what stands low around the water
LAMPS = ((0.55, -0.25, 0.80), (-0.55, 0.45, 0.70))  # where the bright spots come from
FOAM, FOAM_SHADE = (3.20, 3.30, 3.35), (0.80, 0.98, 1.05)  # brighter than 1, since the picture's film turns 1 to a light grey
SPRAY_DARK = (0.34, 0.54, 0.64)


class Shade:
	"""Short names for the nodes of one material."""

	def __init__(self, name: str):
		self.material = bpy.data.materials.new(name)
		self.material.use_nodes = True
		self.material.diffuse_color = (0.30, 0.58, 0.72, 0.3)
		self.tree = self.material.node_tree
		self.tree.nodes.clear()

	def new(self, kind: str, **settings):
		n = self.tree.nodes.new('ShaderNode' + kind)
		for k, v in settings.items():
			setattr(n, k, v)
		return n

	def put(self, value, socket):
		if isinstance(value, bpy.types.NodeSocket):
			self.tree.links.new(value, socket)
		else:
			socket.default_value = value

	def math(self, operation, *values):
		n = self.new('Math', operation=operation)
		for q, socket in zip(values, n.inputs):
			self.put(q, socket)
		return n.outputs[0]

	def times(self, *values):
		out = values[0]
		for q in values[1:]:
			out = self.math('MULTIPLY', out, q)
		return out

	def plus(self, *values):
		out = values[0]
		for q in values[1:]:
			out = self.math('ADD', out, q)
		return out

	def ramp(self, value, start, end, low=0.0, high=1.0, kind='SMOOTHSTEP'):
		n = self.new('MapRange', interpolation_type=kind)
		for q, socket in zip((value, start, end, low, high), n.inputs):
			self.put(q, socket)
		return n.outputs[0]

	def vector(self, operation, *values):
		n = self.new('VectorMath', operation=operation)
		for q, socket in zip(values, n.inputs):
			self.put(q, socket)
		return n.outputs['Value'] if operation == 'DOT_PRODUCT' else n.outputs[0]

	def scaled(self, vector, factor):
		n = self.new('VectorMath', operation='SCALE')
		self.put(vector, n.inputs[0])
		self.put(factor, n.inputs['Scale'])
		return n.outputs[0]

	def blend(self, share, a, b):
		n = self.new('Mix', data_type='RGBA')
		self.put(share, n.inputs['Factor'])
		for q, socket in zip((a, b), [s for s in n.inputs if s.type == 'RGBA']):
			self.put(q if isinstance(q, bpy.types.NodeSocket) else (*q, 1), socket)
		return next(s for s in n.outputs if s.type == 'RGBA')

	def keyed(self, values):
		n = self.new('Value')
		for t, q in enumerate(values):
			n.outputs[0].default_value = float(q)
			n.outputs[0].keyframe_insert('default_value', frame=t + 1)
		return n.outputs[0]

	def done(self, colour, solid):
		glow, mix, out = self.new('Emission'), self.new('MixShader'), self.new('OutputMaterial')
		self.put(colour if isinstance(colour, bpy.types.NodeSocket) else (*colour, 1), glow.inputs['Color'])
		self.put(solid, mix.inputs[0])
		self.put(self.new('BsdfTransparent').outputs[0], mix.inputs[1])
		self.put(glow.outputs[0], mix.inputs[2])
		self.put(mix.outputs[0], out.inputs[0])
		return self.material


def _picture(name: str, pixels: np.ndarray):
	"""pixels: rows from v = 0 upwards, 8 bits."""
	if pixels.ndim == 2:
		pixels = np.stack([pixels] * 3 + [np.full(pixels.shape, 255, np.uint8)], -1)
	image = bpy.data.images.new(name, pixels.shape[1], pixels.shape[0], alpha=True, is_data=True)
	image.alpha_mode = 'CHANNEL_PACKED'
	image.pixels.foreach_set((pixels.astype(np.float32) / 255).ravel())
	image.update()
	image.pack()
	return image


class Water:
	def __init__(self, builder, p):
		self.b, self.p = builder, p
		self.d = dict(np.load(p['file']))
		self.y, (self.near, self.far), self.w = p['pos'][1], p['ends'], p['width'] / 2
		self.front, self.deep = p.get('front'), p.get('deep')
		self.T = len(self.d['high'])

	def fade(self, s: Shade, reach: float = 1.0):
		"""1 in the middle and 0 at the ends of the water."""
		here = s.new('SeparateXYZ')
		s.put(s.new('NewGeometry').outputs['Position'], here.inputs[0])
		half, middle = (self.far - self.near) / 2 * reach, (self.near + self.far) / 2
		along = s.math('ABSOLUTE', s.plus(here.outputs[1], middle))
		if self.front is not None:
			return s.ramp(along, 0.62 * half, half, 1.0, 0.0), here
		# Rounder than a box, fuller than an ellipse: the blades are near its corners.
		cube = lambda q, size: s.math('POWER', s.math('DIVIDE', q, size), 3.0)
		far = s.math('POWER', s.plus(cube(s.math('ABSOLUTE', here.outputs[0]), self.w), cube(along, half)), 1 / 3)
		return s.ramp(far, 0.55, 1.0, 1.0, 0.0), here

	def add(self, name, frames, faces, material):
		o = self.b.shaped(name, frames, 'frame', faces)
		o.data.materials[0] = material
		o['fades'] = True
		o.visible_shadow = o.visible_diffuse = o.visible_glossy = o.visible_transmission = False
		return o

	def surface(self):
		d, y = self.d, self.y
		x, z = d['x'], d['z']
		dx, dz, high = d['dx'].copy(), d['dz'], y + d['high']
		if self.front is not None:  # flat against the glass
			dx *= np.clip((x[-1] - x) / 0.12, 0, 1)[None, :, None]
		self.high, self.dz = high, dz
		n, m = len(x), len(z)
		gap = self.p['gap']
		open_ = lambda r, c: gap and abs((x[r] + x[r + 1]) / 2) < gap - 0.015 and abs((z[c] + z[c + 1]) / 2 - 0.02) < 0.93  # the cockpit, or the water would stand in it
		faces = [((r * m + c, r * m + c + 1, (r + 1) * m + c + 1, (r + 1) * m + c), True) for r in range(n - 1) for c in range(m - 1) if not open_(r, c)]
		frames = [np.stack([x[:, None] + dx[t], high[t], z[None] + dz[t]], -1).reshape(-1, 3) for t in range(self.T)]

		s = Shade('water_top')
		rows, columns = (int(q) for q in d['grid'])
		tall, wide = d['sheet'].shape[0] / rows, d['sheet'].shape[1] / columns
		place = s.new('SeparateXYZ')
		s.put(s.new('UVMap', uv_map='place').outputs[0], place.inputs[0])  # in the cells of one picture
		at = s.new('CombineXYZ')
		s.put(s.math('DIVIDE', s.plus(place.outputs[0], s.keyed([t % columns * wide for t in range(self.T)])), d['sheet'].shape[1]), at.inputs[0])
		s.put(s.math('DIVIDE', s.plus(place.outputs[1], s.keyed([t // columns * tall for t in range(self.T)])), d['sheet'].shape[0]), at.inputs[1])
		sheet = s.new('TexImage', image=_picture('water_sheet', d['sheet']), interpolation='Linear')
		s.put(at.outputs[0], sheet.inputs[0])
		parts = s.new('SeparateColor')
		s.put(sheet.outputs[0], parts.inputs[0])
		foam = parts.outputs[0]
		slope = lambda q: s.math('MULTIPLY', s.math('SUBTRACT', q, 0.5), 2 * float(d['steep']))
		up = s.new('CombineXYZ')
		s.put(s.math('MULTIPLY', slope(parts.outputs[1]), -1.0), up.inputs[0])
		s.put(slope(parts.outputs[2]), up.inputs[1])
		up.inputs[2].default_value = 1.0
		normal = s.vector('NORMALIZE', up.outputs[0])
		sight = s.new('NewGeometry').outputs['Incoming']
		facing = s.math('MAXIMUM', s.vector('DOT_PRODUCT', normal, sight), 0.03)
		mirror = s.plus(0.02, s.times(0.98, s.math('POWER', s.math('SUBTRACT', 1.0, facing), 5.0)))
		back = s.vector('SUBTRACT', s.scaled(normal, s.math('MULTIPLY', facing, 2.0)), sight)
		height = s.new('SeparateXYZ')
		s.put(back, height.inputs[0])
		sky = s.blend(s.ramp(height.outputs[2], 0.30, 0.85), LOW_SKY, HIGH_SKY)
		sky = s.blend(s.ramp(height.outputs[2], -0.05, 0.34), BANK, sky)
		spark = 0.0
		for lamp, size in zip(LAMPS, (0.014, 0.011)):
			spark = s.plus(spark, s.ramp(s.vector('DOT_PRODUCT', back, Vector(lamp).normalized()), 1 - size, 1 - 0.35 * size))
		spark = s.math('MINIMUM', spark, 1.0)
		ends, here = self.fade(s)
		crest = s.ramp(here.outputs[2], y - 0.005, y + 0.045)
		body = s.blend(crest, DEEP, SHALLOW)
		# What is seen of the water itself, and what is mirrored on it.
		clear = 0.40 if self.front is not None else 0.46
		mirrored = s.math('MINIMUM', s.times(mirror, 1.5), 0.80)
		solid = s.plus(s.times(s.math('SUBTRACT', 1.0, mirrored), clear), mirrored)
		colour = s.blend(s.math('DIVIDE', mirrored, solid), body, sky)
		colour = s.blend(s.times(spark, 0.85), colour, (2.6, 2.7, 2.7))
		solid = s.math('MAXIMUM', solid, s.times(spark, 0.80))

		# Foam covers as much as there is of it: thick foam all, thin foam only the threads of a lace that goes with the water.
		tile = d['tile']
		lace_at = s.new('CombineXYZ')
		s.put(s.math('DIVIDE', s.plus(s.math('MULTIPLY', place.outputs[0], float(d['cell'])), s.keyed(float(z[0]) - d['passed'])), float(tile[1])), lace_at.inputs[0])
		s.put(s.math('DIVIDE', s.math('MULTIPLY', place.outputs[1], float(d['cell'])), float(tile[0])), lace_at.inputs[1])
		lace = s.new('TexImage', image=_picture('water_lace', d['lace']), interpolation='Cubic')
		s.put(lace_at.outputs[0], lace.inputs[0])
		lace = s.math('MULTIPLY', lace.outputs[0], 1.0)
		over = s.math('SUBTRACT', s.plus(s.times(foam, 1.30), lace), 1.0)
		cover = s.times(s.ramp(over, -0.03, 0.22), s.ramp(foam, 0.02, 0.22))
		light = s.ramp(s.vector('DOT_PRODUCT', normal, Vector((0.45, -0.35, 0.82)).normalized()), 0.60, 0.98)
		light = s.times(light, s.ramp(over, -0.05, 0.55, 0.55, 1.0))
		white = s.blend(light, FOAM_SHADE, FOAM)
		colour = s.blend(s.times(cover, 0.95), colour, white)
		solid = s.plus(s.times(solid, s.math('SUBTRACT', 1.0, cover)), s.times(cover, 0.94))
		if self.front is not None:  # it thins out towards its far side
			ends = s.times(ends, s.ramp(here.outputs[0], -self.w, -0.35 * self.w))
		top = self.add('water_top', frames, faces, s.done(colour, s.times(solid, ends)))
		uv = top.data.uv_layers.new(name='place')
		index = np.empty(len(top.data.loops), int)
		top.data.loops.foreach_get('vertex_index', index)
		uv.data.foreach_set('uv', np.stack([2 * (index % m) + 0.5, 2 * (index // m) + 0.5], 1).astype(np.float32).ravel())

	def tank(self):
		"""Panes behind and before the swimmer, so that the muscles keep their colours, and the edge where the surface is cut."""
		d, y, z = self.d, self.y, self.d['z']
		m = len(z)
		band = [((c, c + 1, m + c + 1, m + c), True) for c in range(m - 1)]
		rim = self.high[:, -1]
		along = z[None] + self.dz[:, -1]
		far_rim = np.abs(d['x'] + 0.7).argmin()
		for name, at, high, way, reach, share in (('water_back', -0.7, self.high[:, far_rim], z[None] + self.dz[:, far_rim], 1.15, 0.30), ('water_front', self.front, rim, along, 1.0, 0.15)):
			s = Shade(name)
			ends, here = self.fade(s, reach)
			down = self.deep * reach
			solid = s.times(share, ends, s.ramp(here.outputs[2], y - down, y - 0.45 * down))
			colour = s.blend(s.ramp(here.outputs[2], y - 0.75 * down, y), DEEP, SHALLOW)
			low = np.full(m, y - down)
			self.add(name, [np.concatenate([np.stack([np.full(m, at), high[t], reach * way[t]], 1), np.stack([np.full(m, at), low, reach * way[t]], 1)]) for t in range(self.T)], band, s.done(colour, solid))
		s = Shade('water_edge')
		ends, _ = self.fade(s)
		share = s.new('Attribute', attribute_name='depth').outputs['Fac']
		colour = s.blend(share, (1.30, 1.60, 1.70), (0.10, 0.42, 0.55))
		thick = 0.010 + 0.020 * np.clip(d['foam_edge'], 0, 1)
		rows = lambda t: np.concatenate([np.stack([np.full(m, self.front + 0.002), rim[t] + 0.0015 - k * thick[t], along[t]], 1) for k in (0, 0.45, 1)])
		edge = self.add('water_edge', [rows(t) for t in range(self.T)], band + [(tuple(q + m for q in f), k) for f, k in band], s.done(colour, s.times(ends, s.ramp(share, 0.35, 1.0, 0.85, 0.0))))
		edge.data.attributes.new('depth', 'FLOAT', 'POINT').data.foreach_set('value', np.repeat([0.0, 0.45, 1.0], m).astype(np.float32))

	def specks(self, name, count, bright, dark, sight):
		"""Drops, threads, veils and bubbles as small soft pictures that face the camera, drawn out along their way as a shutter would."""
		right = Vector((0, 0, 1)).cross(sight).normalized()
		over = sight.cross(right).normalized()
		clip = lambda q: np.array([q[0], q[2], -q[1]])  # from Blender's axes to the clip's
		right, over = clip(right), clip(over)
		s = Shade(name)
		place = s.new('UVMap', uv_map='disc').outputs[0]
		r = s.new('VectorMath', operation='LENGTH')
		s.put(place, r.inputs[0])
		look = s.new('SeparateXYZ')
		s.put(s.new('UVMap', uv_map='look').outputs[0], look.inputs[0])
		ends, _ = self.fade(s)
		shape = s.ramp(r.outputs['Value'], 0.35, 1.0, 1.0, 0.0) if name == 'water_spray' else s.times(s.ramp(r.outputs['Value'], 0.80, 1.0, 1.0, 0.0), s.ramp(r.outputs['Value'], 0.2, 0.85, 0.30, 1.0))
		material = s.done(s.blend(look.outputs[0], dark, bright), s.times(shape, look.outputs[1], ends))
		corner = np.array([(-1, -1), (1, -1), (1, 1), (-1, 1)], np.float32)
		for k in range(count):
			at, way, size, solid, light = (self.d[f'{name[6:]}_{k}_{q}'] for q in ('at', 'way', 'size', 'solid', 'light'))
			first = int(self.d[f'{name[6:]}_{k}_first'])
			a, b = way @ right, way @ over
			fast = np.hypot(a, b) + 1e-6
			a, b = np.where(fast > 1e-4, a / fast, 1.0), np.where(fast > 1e-4, b / fast, 0.0)
			long = size + 0.5 * fast / 60  # half of what it passes while the shutter is open
			one = (a[..., None] * right + b[..., None] * over) * long[..., None]
			two = (-b[..., None] * right + a[..., None] * over) * size[..., None]
			frames = at[:, :, None] + corner[None, None, :, :1] * one[:, :, None] + corner[None, None, :, 1:] * two[:, :, None]
			frames = np.where((size > 0)[:, :, None, None], frames, at[:, :, None])
			n = at.shape[1]
			o = self.passing(f'{name}', first, frames.reshape(len(at), -1, 3), [(tuple(4 * q + c for c in range(4)), True) for q in range(n)], material)
			o.data.uv_layers.new(name='disc').data.foreach_set('uv', np.tile(corner, (n, 1)).ravel())
			# One share for a speck's whole life; it grows and goes by its size.
			most = solid.max(axis=0)
			o.data.uv_layers.new(name='look').data.foreach_set('uv', np.repeat(np.stack([light, most], 1), 4, axis=0).astype(np.float32).ravel())

	def passing(self, name, first, frames, faces, material):
		"""Something that is only there for some frames, which may go on into the next round of the loop; otherwise every speck is a point."""
		still = np.repeat(frames[0].reshape(-1, 4, 3).mean(axis=1), 4, axis=0)
		me = bpy.data.meshes.new(name)
		way = np.array([self.b.v(q) for q in np.eye(3)])
		me.from_pydata((still @ way).tolist(), [], [f for f, _ in faces])
		o = self.b.add(name, me, 'frame')
		me.materials[0] = material
		o.shape_key_add(name='rest')
		for k, points in enumerate(frames):
			if np.abs(points - still).max() < 1e-7:
				continue
			t = (first + k) % self.T
			key = o.shape_key_add(name=f'frame_{t + 1}')
			key.data.foreach_set('co', (points @ way).astype(np.float32).ravel())
			for f, value in ((t, 0.0), (t + 1, 1.0), (t + 2, 0.0)):
				key.value = value
				key.keyframe_insert('value', frame=f)
		o['fades'] = True
		o.visible_shadow = o.visible_diffuse = o.visible_glossy = o.visible_transmission = False
		return o

	def draw(self):
		import studio

		sight = Vector(studio.ANGLES[Path(self.p['file']).parent.name]).normalized()
		self.surface()
		if self.front is not None:
			self.tank()
			self.specks('water_bubbles', int(self.d['bubbles']), (1.70, 1.90, 2.00), (0.50, 0.78, 0.88), sight)
		self.specks('water_spray', int(self.d['spray']), (2.30, 2.40, 2.45), SPRAY_DARK, sight)
		bpy.context.scene.cycles.transparent_max_bounces = 128
