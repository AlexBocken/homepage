"""Render scenes saved by studio.py on the GPU host.

    blender -b --factory-startup -P render.py -- <dir> [--frames squat-barbell:1,squat-barbell:40]

Renders every <dir>/*.blend to <dir>/<name>/####.png (RGBA). Start several of these on one directory and they
share the frames: each takes the next one nobody has begun. The GPU needs a fraction of a second per frame and
would otherwise wait for one process to pose the body, build the scene and write the PNG.
"""

import argparse
import sys
import time
from pathlib import Path

import bpy

ap = argparse.ArgumentParser()
ap.add_argument('dir')
ap.add_argument('--frames', help='only these, as scene:frame, comma separated')
ap.add_argument('--report', action='store_true', help='print the pace; for one of several processes')
a = ap.parse_args(sys.argv[sys.argv.index('--') + 1:])

for blend in sorted(Path(a.dir).expanduser().glob('*.blend')):
	bpy.ops.wm.open_mainfile(filepath=str(blend))
	prefs = bpy.context.preferences.addons['cycles'].preferences
	prefs.compute_device_type = 'OPTIX'
	prefs.get_devices()
	for d in prefs.devices:
		d.use = d.type == 'OPTIX'
	if not any(d.use for d in prefs.devices):
		sys.exit('RENDER no OptiX device')
	scene = bpy.context.scene
	scene.cycles.device = 'GPU'
	scene.cycles.denoiser = 'OPTIX'
	scene.render.use_persistent_data = True
	out = blend.with_suffix('')
	start = time.time()
	only = [int(x.split(':')[1]) for x in a.frames.split(',') if x.split(':')[0] == blend.stem] if a.frames else []
	if a.frames:
		for f in only:
			scene.frame_set(f)
			scene.render.filepath = str(out / f'{f:04d}.png')
			bpy.ops.render.render(write_still=True)
	else:
		scene.render.filepath = str(out / '####')
		scene.render.use_placeholder, scene.render.use_overwrite = True, False
		bpy.ops.render.render(animation=True)
	n = len(only) if a.frames else scene.frame_end
	if a.report:
		print(f'RENDER {blend.stem}: {n} frames, {(time.time() - start) / n:.2f} s each', flush=True)
