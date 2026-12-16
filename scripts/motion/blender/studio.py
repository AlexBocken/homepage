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
	'swimming': (1.0, -0.12, 0.16),
	'rowing-outdoor': (1.0, -0.28, 0.24),
	'farmers-walk': (0.80, -1.0, 0.12),
	'walking-lunge': (1.0, -0.45, 0.12),
	'hiking': (1.0, -0.42, 0.13),
	'walking': (1.0, -0.50, 0.12),
	'stair-up': (1.0, -0.25, 0.14),
	'stair-climber': (1.0, 0.30, 0.16),
	'lever-stepper': (1.0, -0.35, 0.14),
	'walking-on-treadmill': (1.0, -0.30, 0.14),
	'walking-on-incline-treadmill': (1.0, -0.22, 0.14),
	'running': (1.0, -0.45, 0.10),
	'run-on-treadmill': (1.0, -0.30, 0.14),
	'side-lunge': (0.30, -1.0, 0.14),
	'step-up-on-chair': (1.0, -0.45, 0.16),
	'jumping-jack': (0.35, -1.0, 0.10),
	'mountain-climber': (1.0, -0.45, 0.14),
	'clean-and-press-barbell': (0.70, -1.0, 0.16),
	'burpee': (1.0, -0.50, 0.14),
	'jump-squat': (0.80, -1.0, 0.12),
	'jump-rope': (0.80, -1.0, 0.10),
	'single-leg-squat': (1.0, -0.60, 0.12),
	'v-up': (1.0, -0.40, 0.16),
	'ab-wheel-rollout': (1.0, -0.55, 0.18),
	'nordic-hamstring-curl': (1.0, -0.45, 0.16),
	'pike-push-up': (1.0, -0.45, 0.12),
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
	'incline-bench-press-dumbbell': (1.0, -0.80, 0.45),
	'decline-bench-press-barbell': (1.0, 0.60, 0.80),
	'skullcrusher-barbell': (1.0, -0.55, 0.45),
	'arnold-press': (0.50, -1.0, 0.14),
	'lateral-raise-cable': (0.40, -1.0, 0.16),
	'split-squat': (1.0, -0.50, 0.12),
	'sumo-squat': (0.45, -1.0, 0.12),
	'wide-grip-pull-up': (0.50, 1.0, 0.20),
	'chin-ups-neutral': (0.80, 1.0, 0.22),
	'hammer-curl-cable': (1.0, -0.42, 0.32),
	'palms-in-incline-bench-press': (1.0, -0.80, 0.45),
	'dumbbell-incline-one-arm-hammer-press': (0.80, -1.0, 0.40),
	'dumbbell-decline-one-arm-hammer-press': (1.0, 0.60, 0.80),
	'dumbbell-side-bend': (0.40, -1.0, 0.12),
	'l-pull-up': (0.90, 1.0, 0.16),
	'commando-pull-up': (0.70, 1.0, 0.18),
	'single-leg-squat-with-support': (1.0, -0.60, 0.12),
	'alternate-lying-floor-leg-raise': (1.0, -0.50, 0.35),
	'lying-scissor-kick': (1.0, -0.40, 0.28),
	'front-plank-with-leg-lift': (1.0, -0.40, 0.10),
	'front-plank-toe-tap': (0.80, -1.0, 0.22),
	'shoulder-tap-push-up': (0.75, -1.0, 0.10),
	'triceps-press': (1.0, 0.32, 0.16),
	'bench-dip-on-floor': (1.0, -0.36, 0.14),
	'bodyweight-single-leg-deadlift': (1.0, 0.45, 0.14),
	'suspended-row': (0.85, 1.0, 0.12),
	'sissy-squat': (1.0, -0.75, 0.12),
	'elbow-up-and-down-dynamic-plank': (1.0, -0.55, 0.10),
	'calf-raise-machine': (0.75, 1.0, 0.10),
	'barbell-standing-calf-raise': (0.80, 1.0, 0.12),
	'one-leg-floor-calf-raise': (0.80, 1.0, 0.12),
	'dumbbell-single-leg-calf-raise': (-0.32, 1.0, 0.12),
	'seated-calf-raise-barbell': (1.0, 0.35, 0.12),
	'dumbbell-stiff-leg-deadlift': (1.0, 0.70, 0.20),
	'cross-body-hammer-curl': (0.30, -1.0, 0.12),
	'incline-push-up': (0.90, -1.0, 0.10),
	'decline-push-up': (0.90, -1.0, 0.06),
	'elevated-push-up': (0.90, -1.0, 0.10),
	'flutter-kicks': (1.0, -0.35, 0.25),
	'donkey-calf-raise': (1.0, 0.50, 0.12),
	'push-up-on-forearms': (1.0, -0.62, 0.10),
	'cobra-push-up': (1.0, -0.62, 0.22),
	'pike-to-cobra-push-up': (1.0, -0.50, 0.16),
	'kneeling-push-up-to-child-pose': (1.0, -0.45, 0.12),
	'kneeling-rotational-push-up': (0.55, -1.0, 0.14),
	'sliding-floor-bridge-curl-towel': (1.0, -0.40, 0.14),
	'walking-high-knees-lunge': (1.0, -0.62, 0.12),
	'squat-thrust': (1.0, -0.55, 0.12),
	'dumbbell-burpee': (0.85, -1.0, 0.12),
	'dumbbell-clean-and-press': (0.60, -1.0, 0.12),
	'cycling-indoor': (1.0, -0.45, 0.14),
	'cycling-outdoor': (1.0, -0.42, 0.12),
	'assault-bike-run': (1.0, -0.62, 0.14),
	'elliptical': (1.0, -0.50, 0.12),
	'wall-sit': (1.0, -0.62, 0.12),
	'downward-facing-dog': (1.0, 0.40, 0.14),
	'bridge-pose-setu-bandhasana': (1.0, -0.30, 0.14),
	'l-sit-on-floor': (1.0, -0.40, 0.08),
	'lying-leg-raise-and-hold': (1.0, -0.50, 0.28),
	'calf-stretch-rope': (1.0, -0.40, 0.18),
	'seated-straight-leg-calf-stretch': (1.0, -0.30, 0.18),
	'neck-side-stretch': (0.42, -1.0, 0.10),
	'forward-flexion-neck-stretch': (1.0, 0.85, 0.22),
	'front-and-back-neck-stretch': (1.0, -0.55, 0.10),
	'rotating-neck-stretch': (0.30, -1.0, 0.10),
	'side-wrist-pull-stretch': (-0.90, -0.80, 0.16),
	'seated-shoulder-flexor-stretch': (-0.70, -1.0, 0.18),
	'calves-stretch': (-1.0, 0.45, 0.12),
	'peroneals-stretch': (0.70, -1.0, 0.22),
	'supination-bar-suspension-stretch': (1.0, 0.60, 0.14),
	'circles-arm': (0.50, -1.0, 0.12),
	'circles-knee-stretch': (-1.0, -0.75, 0.12),
	'front-toe-touching': (1.0, -0.40, 0.10),
	'side-toe-touching': (0.22, -1.0, 0.10),
	'standing-arms-flinging': (1.0, -0.42, 0.10),
	'seated-flexion-extension-neck': (1.0, -0.62, 0.12),
	'wrist-circles': (0.45, -1.0, 0.42),
	'wrist-flexion-articulations': (1.0, -0.62, 0.24),
	'wrist-extension-articulations': (1.0, -0.62, 0.24),
	'forearm-supination-articulations': (0.80, -1.0, 0.24),
	'one-arm-wrist-curl': (1.0, -0.62, 0.24),
	'one-arm-reverse-wrist-curl': (1.0, -0.62, 0.24),
	'feet-ankles-stretch': (1.0, -0.62, 0.22),
	'feet-ankles-rotation-stretch': (0.95, -1.0, 0.12),
	'ankle-plantar-flexion-articulations': (1.0, 0.80, 0.12),
	'ankle-dorsal-flexion-articulations': (1.0, -0.30, 0.10),
	'triceps-dips-floor': (1.0, 0.62, 0.16),
	'single-leg-deadlift-arm-extended': (-1.0, 0.45, 0.14),
	'alternate-punching': (1.0, -0.62, 0.10),
	'left-hook-boxing': (0.75, -1.0, 0.12),
	'right-hook-boxing': (-0.80, -1.0, 0.14),
	'right-cross-boxing': (-1.0, -0.75, 0.10),
	'butt-kicks': (1.0, 0.30, 0.08),
	'clap-push-up': (1.0, -0.62, 0.08),
	'handstand-push-up': (1.0, 0.35, 0.06),
	'superman-row-towel': (0.85, -0.75, 0.55),
	'jump-split': (1.0, -0.40, 0.08),
	'jump-split-dumbbell': (1.0, -0.40, 0.08),
	'jumping-pistol-squat': (-0.85, -0.75, 0.14),
	'quick-feet': (1.0, 0.40, 0.10),
}


# Extra distance for hands that reach out of the picture: it is framed by the joints, not the fingers.
ROOM = {'cow-stretch': 0.08, 'downward-facing-dog': 0.19, 'triceps-dips-floor': 0.05, 'swimming': 0.20, 'rowing-outdoor': 0.27}
# Small joints: the camera goes close to these, with so many metres around them (and around a dumbbell), and the body fades out at the rim of the picture.
CLOSE = {
	'wrist-circles': (('left_elbow', 'right_elbow', 'left_wrist', 'right_wrist'), 0.09),
	'wrist-flexion-articulations': (('left_elbow', 'left_wrist'), 0.12),
	'wrist-extension-articulations': (('left_elbow', 'left_wrist'), 0.12),
	'forearm-supination-articulations': (('left_elbow', 'left_wrist'), 0.12),
	'one-arm-wrist-curl': (('left_elbow', 'left_wrist', 'left_knee'), 0.12),
	'one-arm-reverse-wrist-curl': (('left_elbow', 'left_wrist', 'left_knee'), 0.12),
	'feet-ankles-stretch': (('left_knee', 'right_knee', 'left_foot', 'right_foot'), 0.11),
	'feet-ankles-rotation-stretch': (('left_knee', 'left_foot', 'right_foot'), 0.14),
	'ankle-plantar-flexion-articulations': (('left_knee', 'right_knee', 'left_foot', 'right_foot'), 0.10),
	'ankle-dorsal-flexion-articulations': (('left_knee', 'right_knee', 'left_foot', 'right_foot'), 0.10),
	'forward-flexion-neck-stretch': (('head', 'left_elbow', 'right_elbow'), 0.20),
	'front-and-back-neck-stretch': (('head', 'left_elbow', 'right_elbow'), 0.20),
}
FADE = 0.16  # of the picture's half width
# Only these sides of the picture fade, where the rest of body and mat is in it; that mat end is kept in the frame.
FADES = {'feet-ankles-stretch': ('right',), 'feet-ankles-rotation-stretch': ('right', 'top'), 'rowing-outdoor': ('left', 'right'), 'swimming': ('left', 'right')}  # boat and water end together


def _soft_rim(cam, data, sides=('left', 'right', 'bottom', 'top')):
	"""A pane right in front of the camera that only it sees: clear in the middle, and at the rim it takes away what is behind it."""
	d = 0.2
	w = d * data.sensor_width / data.lens / 2 * 1.02
	me = bpy.data.meshes.new('rim')
	me.from_pydata([(-w, -w, -d), (w, -w, -d), (w, w, -d), (-w, w, -d)], [], [(0, 1, 2, 3)])
	o = bpy.data.objects.new('rim', me)
	bpy.context.scene.collection.objects.link(o)
	o.parent = cam
	for kind in ('diffuse', 'glossy', 'transmission', 'volume_scatter', 'shadow'):
		setattr(o, f'visible_{kind}', False)
	m = bpy.data.materials.new('rim')
	m.use_nodes = True
	t = m.node_tree
	t.nodes.clear()
	new = lambda kind: t.nodes.new('ShaderNode' + kind)
	window, parts, mix, clear, gone, out = (new(k) for k in ('TexCoord', 'SeparateXYZ', 'MixShader', 'BsdfTransparent', 'Holdout', 'OutputMaterial'))
	t.links.new(window.outputs['Window'], parts.inputs[0])
	left = []
	for axis, side in ((0, 'left'), (0, 'right'), (1, 'bottom'), (1, 'top')):  # 0 at that rim, 1 away from it
		if side not in sides:
			continue
		ramp, far = new('MapRange'), side in ('right', 'top')
		ramp.interpolation_type = 'SMOOTHSTEP'
		ramp.inputs['From Min'].default_value, ramp.inputs['From Max'].default_value = 0.004, FADE / 2
		at = parts.outputs[axis]
		if far:
			edge = new('Math')
			edge.operation, edge.inputs[0].default_value = 'SUBTRACT', 1.0
			t.links.new(at, edge.inputs[1])
			at = edge.outputs[0]
		t.links.new(at, ramp.inputs['Value'])
		left.append(ramp.outputs['Result'])
	both = left[0]
	for other in left[1:]:
		times = new('Math')
		times.operation = 'MULTIPLY'
		t.links.new(both, times.inputs[0])
		t.links.new(other, times.inputs[1])
		both = times.outputs[0]
	t.links.new(both, mix.inputs[0])
	t.links.new(gone.outputs[0], mix.inputs[1])
	t.links.new(clear.outputs[0], mix.inputs[2])
	t.links.new(mix.outputs[0], out.inputs[0])
	me.materials.append(m)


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
	cam.location = at + view * (0.09 + ROOM.get(slug, 0.0)) * (at - centre).length
	if slug in CLOSE or slug in FADES:
		_soft_rim(cam, data, FADES.get(slug, ('left', 'right', 'bottom', 'top')))
