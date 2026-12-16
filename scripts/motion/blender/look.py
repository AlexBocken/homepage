"""Look at an authored loop while working on it: stills from any side, and how skin and equipment touch.

    blender -b --factory-startup -P look.py -- job.json

job.json (written by motion.py): dir, spec, body, equipment, out, size, shots [{view, frame, zoom}], contacts.
A shot's zoom is [x, height, half width] in metres on the picture, or null for the whole scene.
"""

import json
import runpy
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

VIEWS = {'front': (0, -1, 0), 'back': (0, 1, 0), 'side': (1, 0, 0), 'other': (-1, 0, 0), 'fq': (0.8, -1, 0.15), 'bq': (0.8, 1, 0.2), 'top': (0, -0.15, 1)}
HAND = ('wrist', 'thumb', 'index', 'middle', 'ring', 'little')


def points(o):
	if any(m.type == 'ARMATURE' for m in o.modifiers):  # worn, like boots
		o = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
	m = np.array(o.matrix_world)
	co = np.array([v.co for v in o.data.vertices])
	return co @ m[:3, :3].T + m[:3, 3]


def shoot(gear, shots, size, out):
	scene = bpy.context.scene
	for k, shot in enumerate(shots):
		scene.frame_set(shot['frame'])
		d = Vector(VIEWS[shot['view']]).normalized()
		turn = (-d).to_track_quat('-Z', 'Y')
		right, up = np.array(turn @ Vector((1, 0, 0))), np.array(turn @ Vector((0, 1, 0)))
		if shot.get('zoom'):
			x, h, half = shot['zoom']
			centre, scale = right * x + np.array([0, 0, h]), 2 * half
		else:
			body = bpy.data.objects['Body'].evaluated_get(bpy.context.evaluated_depsgraph_get()).data
			p = np.concatenate([np.array([v.co for v in body.vertices]), *(points(o) for o in gear)])
			u, w = p @ right, p @ up
			centre, scale = right * (u.min() + u.max()) / 2 + up * (w.min() + w.max()) / 2, max(np.ptp(u), np.ptp(w)) * 1.05
		data = bpy.data.cameras.new('look')
		data.type, data.ortho_scale = 'ORTHO', scale
		cam = bpy.data.objects.new('look', data)
		scene.collection.objects.link(cam)
		cam.rotation_euler, cam.location = turn.to_euler(), Vector(centre) + d * 6
		scene.camera = cam
		scene.render.filepath = f'{out}-{k:02d}.png'
		bpy.ops.render.render(write_still=True)


def contacts(gear, every=5):
	"""Per object the deepest point of skin in it, or else the smallest gap, over the loop (cm). Hands are left out: they hold things."""
	scene, body = bpy.context.scene, bpy.data.objects['Body']
	names = {g.index: g.name for g in body.vertex_groups}
	bone, hand = [], []
	for v in body.data.vertices:
		g = [(e.weight, names[e.group]) for e in v.groups if names[e.group] not in ('soft', 'glute_left', 'glute_right')]
		bone.append(max(g)[1])
		hand.append(sum(w for w, n in g if any(k in n for k in HAND)) > 0.2)
	skin = np.flatnonzero(~np.array(hand))
	worst, low = {}, (9.0, 0)
	for t in range(1, scene.frame_end + 1, every):
		scene.frame_set(t)
		me = body.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
		co = np.array([v.co for v in me.vertices])
		low = min(low, (float(co[:, 2].min()) * 100, t))
		for o in gear:
			g = points(o)
			near = skin[((co[skin] > g.min(0) - 0.06) & (co[skin] < g.max(0) + 0.06)).all(1)]
			if not len(near):
				continue
			tree = BVHTree.FromPolygons([Vector(p) for p in g], [tuple(p.vertices) for p in o.data.polygons])
			for i in near:
				at, normal, _, dist = tree.find_nearest(Vector(co[i]), 0.07)
				if at is None:
					continue
				gap = dist * (1 if (Vector(co[i]) - at).dot(normal) >= 0 else -1) * 100
				if gap < worst.get(o.name, (99,))[0]:
					worst[o.name] = (round(float(gap), 1), bone[i], t)
	print('CONTACT floor: lowest skin %.1f cm (frame %d)' % low)
	for name, (gap, where, t) in sorted(worst.items(), key=lambda x: x[1][0]):
		if gap < 2:
			print(f"CONTACT {name}: {where} {'sinks in %.1f' % -gap if gap < 0 else '%.1f away' % gap} cm (frame {t})")


def main():
	job = json.loads(Path(sys.argv[sys.argv.index('--') + 1]).read_text())
	sys.argv = ['preview', '--', '--dir', job['dir'], '--spec', job['spec'], '--body', job['body'], '--equipment', job['equipment'], '--no-render', '--no-glb']
	preview = runpy.run_path(str(Path(__file__).resolve().parent / 'preview.py'))
	gear = [o for o in bpy.context.scene.objects if o.type == 'MESH' and o.name not in ('Body', 'Floor')]
	if job['contacts']:
		contacts(gear)
	if job['shots']:
		preview['setup_render'](job['size'])
		shoot(gear, job['shots'], job['size'], job['out'])


main()
