"""The final look: the figure alone in empty space, lit as if it stood in a white studio.

A white floor and white surroundings light the body, the light bouncing up from the floor
included, but the camera sees neither: the background is transparent. Soft lights from
behind draw an edge around dark parts, which would vanish on a black page otherwise.

The scene is saved as a .blend and rendered by render.py on the GPU host.
"""

from __future__ import annotations

import bpy
from mathutils import Vector

# Direction from the subject to the camera (Blender axes; the body faces -Y).
HERO = {'front': (0.80, -1.0, 0.22), 'back': (0.80, 1.0, 0.28)}
# Where the usual angle hides the muscles at work, or puts the machine in front of them.
ANGLES = {
	'bench-press-barbell': (1.0, -0.62, 0.95),
	'bench-press-close-grip-barbell': (1.0, -0.62, 0.95),
	'bench-press-dumbbell': (1.0, -0.62, 0.95),
	'tricep-dip': (1.0, 0.55, 0.15),
	'cable-curl': (1.0, -0.30, 0.15),
	'chest-dip': (1.0, -0.42, 0.10),
	'plank': (1.0, -0.55, 0.10),
	'calf-raise-standing': (1.0, 0.16, 0.08),
	'side-push-neck-stretch': (0.42, -1.0, 0.10),
	'neck-circle-stretch': (0.42, -1.0, 0.14),
	'side-lunge-stretch': (0.40, -1.0, 0.14),
	'shoulder-stretch-behind-back': (0.42, 1.0, 0.14),
	'back-pec-stretch': (1.0, -0.55, 0.12),
	'lying-lower-back-stretch': (1.0, 0.18, 0.30),
	'kneeling-toe-up-hamstring-stretch': (1.0, -0.22, 0.16),
	'elbows-back-stretch': (0.90, -0.80, 0.12),
	'calf-stretch-wall': (1.0, 0.42, 0.14),
	'elbow-flexor-stretch': (0.90, -0.80, 0.16),
	'cow-stretch': (1.0, -0.25, 0.22),
	'butterfly-yoga-pose': (0.45, -1.0, 0.30),
	'seated-single-leg-hamstring-stretch': (1.0, -0.30, 0.26),
	'concentration-curl-dumbbell': (0.35, -1.0, 0.18),
	'preacher-curl-barbell': (1.0, -0.62, 0.22),
	'cable-crunch': (1.0, 0.30, 0.14),
	't-bar-row': (1.0, -0.45, 0.22),
	'hyperextension': (1.0, -0.35, 0.16),
	'kettlebell-swing': (1.0, -0.55, 0.12),
	'chest-fly-machine': (0.70, -1.0, 0.20),
	'chest-press-machine': (1.0, -0.80, 0.18),
	'hip-abduction-machine': (0.65, -1.0, 0.30),
	'lever-seated-calf-raise': (1.0, -0.45, 0.18),
	'hack-squat-machine': (1.0, -0.40, 0.18),
	'rowing-machine': (1.0, -0.35, 0.20),
	'thoracic-bridge': (1.0, -0.35, 0.20),
	'seated-shoulder-flexor-stretch-bent-knee': (1.0, -0.25, 0.18),
	'crunch': (1.0, -0.02, 0.40),
	'glute-bridge': (1.0, -0.35, 0.16),
	'chest-fly-dumbbell': (0.80, -0.90, 0.75),
	'overhead-tricep-extension-dumbbell': (0.85, 0.80, 0.12),
	'kickback-dumbbell': (1.0, 0.42, 0.22),
	'wide-hand-push-up': (0.75, -1.0, 0.16),
	'close-grip-push-up': (1.0, -0.62, 0.10),
	'diamond-push-up': (0.80, -0.95, 0.16),
	'leg-extension-machine': (1.0, -0.62, 0.20),
	'leg-curl-machine': (1.0, 0.55, 0.30),
	'leg-press-machine': (1.0, 0.42, 0.22),
	'tricep-pushdown-cable': (1.0, 0.28, 0.14),
	'face-pull-cable': (1.0, 0.62, 0.14),
	'seated-row-cable': (1.0, 0.60, 0.22),
	'dumbbell-row': (1.0, 0.55, 0.42),
	'reverse-fly-dumbbell': (0.80, 0.90, 0.75),
	'hanging-leg-raise': (1.0, -0.62, 0.06),
	'russian-twist': (0.62, -1.0, 0.32),
	'push-up': (1.0, -0.62, 0.08),
	'incline-bench-press-barbell': (1.0, -0.80, 0.45),
	'skullcrusher-dumbbell': (1.0, -0.55, 0.45),
	'flat-leg-raise': (1.0, -0.50, 0.35),
	'lateral-raise-dumbbell': (0.40, -1.0, 0.18),
	'front-raise-dumbbell': (1.0, -0.70, 0.20),
	'upright-row-barbell': (0.50, -1.0, 0.18),
	'hip-thrust-barbell': (0.62, -1.0, 0.10),
	'decline-crunch': (1.0, -0.40, 0.45),
	'bulgarian-split-squat-dumbbell': (1.0, -0.62, 0.22),
	'incline-row-dumbbell': (1.0, 0.75, 0.50),
	'lat-pulldown-cable': (0.80, 1.0, 0.30),
	'bent-over-row-barbell': (0.85, 0.75, 0.60),
}


def _hide_from_camera(o):
	o.visible_camera = False


def _softbox(name, at, target, size, watts, color=(1, 1, 1)):
	data = bpy.data.lights.new(name, 'AREA')
	data.shape, data.size, data.energy, data.color = 'DISK', size, watts, color
	o = bpy.data.objects.new(name, data)
	bpy.context.scene.collection.objects.link(o)
	o.location = at
	o.rotation_euler = (target - at).to_track_quat('-Z', 'Y').to_euler()
	_hide_from_camera(o)


def setup(points, slug: str, side: str, size: int, samples: int, floor):
	"""points: what must stay in frame over the whole loop. side: 'front' or 'back'."""
	scene = bpy.context.scene
	scene.render.engine = 'CYCLES'
	scene.cycles.samples = samples
	scene.cycles.use_adaptive_sampling = True
	scene.cycles.use_denoising = True
	scene.cycles.max_bounces = 5
	scene.cycles.diffuse_bounces = 3
	scene.cycles.sample_clamp_indirect = 4.0  # no fireflies flickering through the loop
	scene.cycles.seed = 0  # the same noise every frame, so what is left of it stands still
	scene.render.resolution_x = scene.render.resolution_y = size
	scene.render.fps = 30
	scene.render.film_transparent = True
	scene.render.image_settings.file_format = 'PNG'
	scene.render.image_settings.color_mode = 'RGBA'
	scene.view_settings.view_transform = 'AgX'
	scene.view_settings.look = 'AgX - Punchy'

	world = bpy.data.worlds.new('Studio')
	world.use_nodes = True
	background = next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND')
	background.inputs['Color'].default_value = (1, 1, 1, 1)
	background.inputs['Strength'].default_value = 0.10
	scene.world = world

	white = bpy.data.materials.new('studio_floor')
	white.use_nodes = True
	bsdf = next(n for n in white.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
	bsdf.inputs['Base Color'].default_value = (0.8, 0.8, 0.8, 1)
	bsdf.inputs['Roughness'].default_value = 0.6
	floor.data.materials.clear()
	floor.data.materials.append(white)
	_hide_from_camera(floor)

	lo = Vector((min(p.x for p in points), min(p.y for p in points), min(p.z for p in points)))
	hi = Vector((max(p.x for p in points), max(p.y for p in points), max(p.z for p in points)))
	centre = (lo + hi) / 2
	view = Vector(ANGLES.get(slug, HERO[side])).normalized()
	right = Vector((0, 0, 1)).cross(view).normalized()
	up = Vector((0, 0, 1))
	_softbox('Key', centre + view * 2.6 - right * 2.2 + up * 2.4, centre, 1.1, 120)
	_softbox('Rim left', centre - view * 2.4 - right * 2.4 + up * 1.5, centre, 1.0, 130)
	_softbox('Rim right', centre - view * 2.4 + right * 2.4 + up * 1.5, centre, 1.0, 130)

	data = bpy.data.cameras.new('Hero')
	data.lens = 70
	cam = bpy.data.objects.new('Hero', data)
	scene.collection.objects.link(cam)
	cam.rotation_euler = (-view).to_track_quat('-Z', 'Y').to_euler()
	scene.camera = cam
	bpy.context.view_layer.update()
	at, _ = cam.camera_fit_coords(bpy.context.evaluated_depsgraph_get(), [c for p in points for c in p])
	cam.location = at + view * 0.09 * (at - centre).length
