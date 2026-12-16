"""Exercise motion pipeline. See README.md.

    pnpm motion <stage> <slug> [options]

Stages: ingest, extract, clean, qa, preview, all (= extract..preview), author, synth, check-specs.
Artefacts live in motion-assets/<slug>/ at the repository root (gitignored).
"""

from __future__ import annotations

import argparse
import filecmp
import hashlib
import json
import os
import re
import shlex
import shutil
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
REPO = HERE.parent.parent
ASSETS = REPO / 'motion-assets'
SITE = REPO / 'static' / 'fitness' / 'motion'  # what the exercise pages show
SITE_SIZE = 1080
EQUIPMENT = ASSETS / 'equipment' / 'source' / 'equipment.blend'
BODY = ASSETS / 'ecorche' / 'build' / 'body.blend'
sys.path.insert(0, str(HERE))

from lib import cardio, choreo, muscles, pipeline, spec as specs, synth  # noqa: E402


def load_env() -> None:
	"""MOTION_* settings from the repo's .env, unless already in the environment."""
	env = REPO / '.env'
	if not env.exists():
		return
	for line in env.read_text().splitlines():
		line = line.strip()
		if not line.startswith('MOTION_') or '=' not in line:
			continue
		k, v = line.split('=', 1)
		os.environ.setdefault(k.strip(), v.strip().strip('"\''))


def clip_dir(slug: str, base: Path = ASSETS) -> Path:
	d = base / slug
	d.mkdir(parents=True, exist_ok=True)
	return d


def run(cmd: list[str], quiet: bool = False, **kw) -> None:
	if not quiet:
		print('$', ' '.join(shlex.quote(c) for c in cmd), flush=True)
	subprocess.run(cmd, check=True, **kw)


def need(path: Path, hint: str) -> None:
	if not path.exists():
		sys.exit(f'missing {path.relative_to(REPO)}: {hint}')


def need_equipment(slug: str) -> None:
	"""The bikes and the elliptical have a file of their own; the other exercises do without it."""
	if any(p.get('mode') in cardio.MACHINES for p in specs.load(slug).get('props', [])):
		need(EQUIPMENT.with_name('cardio.blend'), f'{slug} uses it. Unpack the four models to motion-assets/equipment/unpacked/, then run: '
			'blender -b --factory-startup --disable-autoexec -P scripts/motion/blender/cardio_pack.py')
	if any(p['type'] == 'boots' for p in specs.load(slug).get('props', [])):
		need(EQUIPMENT.with_name('boots.blend'), f'{slug} wears it. Unpack the hiking boots to motion-assets/equipment/unpacked/boots/, then run: '
			'blender -b --factory-startup --disable-autoexec -P scripts/motion/blender/boots.py')


# ── stages ─────────────────────────────────────────────────────────────────


def ingest(slug: str, src: str | None, start: float | None, end: float | None, mirror: bool) -> None:
	d = clip_dir(slug)
	raw = d / 'raw.mp4'
	if src:
		shutil.copyfile(src, raw)
		(d / 'source.txt').write_text(Path(src).stem + '\n')  # which exercise it shows, for `status`
	need(raw, 'pass the filmed clip: pnpm motion ingest <slug> --src <file>')
	cmd = ['ffmpeg', '-y', '-v', 'error']
	if start is not None:
		cmd += ['-ss', str(start)]
	if end is not None:
		cmd += ['-to', str(end)]
	vf = ["scale='if(gt(iw,ih),min(1920,iw),-2)':'if(gt(iw,ih),-2,min(1920,ih))'", 'fps=30']
	if mirror:
		vf.insert(0, 'hflip')
	cmd += ['-i', str(raw), '-an', '-vf', ','.join(vf), '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p',
		str(d / 'input.mp4')]
	run(cmd)


def extract(slug: str) -> None:
	host = os.environ.get('MOTION_GPU_HOST')
	if not host:
		sys.exit('MOTION_GPU_HOST is not set (an ssh alias for the NVIDIA machine; see README.md)')
	remote = os.environ.get('MOTION_GPU_DIR') or '~/motion-gpu'
	d = clip_dir(slug)
	need(d / 'input.mp4', f'run: pnpm motion ingest {slug} --src <clip>')
	job = f'{remote}/jobs/{slug}'
	# What an interrupted run left behind would be taken for finished.
	run(['ssh', host, f'mkdir -p {job} && rm -rf {job}/gvhmr_out'])
	run(['rsync', '-a', str(HERE / 'remote' / 'extract.py'), f'{host}:{remote}/extract.py'])
	run(['rsync', '-a', str(d / 'input.mp4'), f'{host}:{job}/input.mp4'])
	run(['ssh', host, f'cd {remote} && ./venv/bin/python extract.py --job {job}'])
	run(['rsync', '-a', f'{host}:{job}/gvhmr.npz', str(d / 'gvhmr.npz')])
	# GVHMR's own overlay render, handy for checking the raw estimate.
	subprocess.run(['rsync', '-a', f'{host}:{job}/gvhmr_overlay.mp4', str(d / 'gvhmr_overlay.mp4')])


def clean(slug: str) -> None:
	d = clip_dir(slug)
	need(d / 'gvhmr.npz', f'run: pnpm motion extract {slug} (or synth for a test clip)')
	m = pipeline.run_clean(d, specs.load(slug))
	c = m['cut']
	print(f"{slug}: {c['kind']} frames {c['start']}..{c['end']} -> {c['frames']} frame loop "
		f"({len(c['reps'])} reps found)")


def qa(slug: str, d: Path | None = None) -> bool:
	d = d or clip_dir(slug)
	need(d / 'motion.npz', f'run: pnpm motion clean {slug}')
	r = pipeline.run_qa(d, specs.load(slug))
	marks = {'pass': 'ok  ', 'warn': 'WARN', 'fail': 'FAIL'}
	for c in r['checks']:
		bound = ' '.join(f'{k} {c[k]}' for k in ('min', 'max') if k in c)
		agg = f"[{c['agg']}]" if c.get('agg') and c['agg'] != 'value' else ''
		print(f"  {marks[c['status']]} {c['metric']}{agg} = {c['value']}  ({bound})  {c.get('why', '')}")
	print(f"{slug}: {r['verdict'].upper()}")
	return r['verdict'] != 'fail'


def blender_bin() -> str:
	return os.environ.get('MOTION_BLENDER', 'blender')


def preview(slug: str, size: int, d: Path | None = None, quiet: bool = False) -> None:
	d = d or clip_dir(slug)
	need(d / 'motion.npz', f'run: pnpm motion clean {slug}')
	if EQUIPMENT.exists():
		need_equipment(slug)
	spec_path = specs.SPECS / f'{slug}.json'
	cmd = [blender_bin(), '-b', '--factory-startup', '-P', str(HERE / 'blender' / 'preview.py'), '--',
		'--dir', str(d), '--spec', str(spec_path), '--size', str(size)]
	if BODY.exists() and (d / 'character.npz').exists():
		cmd += ['--body', str(BODY)]
	if EQUIPMENT.exists():
		cmd += ['--equipment', str(EQUIPMENT)]
	run(cmd, quiet, stdout=subprocess.DEVNULL)
	views = json.loads(spec_path.read_text()).get('views', ['side', 'front'])
	inputs = []
	for v in views:
		inputs += ['-framerate', f"{float(np.load(d / 'motion.npz')['fps']):g}", '-i', str(d / f'frames_{v}' / '%04d.png')]
	stack = f"{''.join(f'[{i}:v]' for i in range(len(views)))}hstack=inputs={len(views)}" if len(views) > 1 else '[0:v]null'
	frames = len(list((d / f'frames_{views[0]}').glob('*.png')))
	# Three passes of the loop, so a reviewer sees the seam twice.
	run(['ffmpeg', '-y', '-v', 'error', *inputs, '-filter_complex',
		f'{stack},loop=loop=2:size={frames}:start=0,format=yuv420p[v]', '-map', '[v]',
		'-c:v', 'libx264', '-crf', '20', '-movflags', '+faststart', str(d / 'preview.mp4')], quiet)
	step = max(1, frames // 8)
	run(['ffmpeg', '-y', '-v', 'error', *inputs, '-filter_complex',
		f"{stack},select='not(mod(n\\,{step}))',scale={320 * len(views)}:-1,tile=4x2[v]", '-map', '[v]',
		'-frames:v', '1', str(d / 'contact.png')], quiet)
	if not quiet:
		print(f'{slug}: {d.relative_to(REPO)}/preview.mp4, contact.png, motion.glb')


def author(slugs: list[str], size: int, render: bool) -> bool:
	"""Build hand-authored loops, check them like any other clip and render them."""
	base = ASSETS / 'authored'
	ok = True
	for slug in slugs:
		d = clip_dir(slug, base)
		spec = specs.load(slug)
		pipeline.run_author(d, slug, spec)
		r = pipeline.run_qa(d, spec)
		bad = [f"{c['metric']} = {c['value']}" for c in r['checks'] if c['status'] != 'pass']
		print(f"{r['verdict'].upper():5}{slug:32}{len(r['checks'])} checks  {', '.join(bad)}", flush=True)
		ok &= r['verdict'] != 'fail'
	if render:
		print('rendering...', flush=True)
		with ThreadPoolExecutor(4) as pool:
			list(pool.map(lambda s: preview(s, size, base / s, quiet=True), slugs))
		if len(slugs) > 1:
			overview(slugs, base)
		print('watch:', (base / 'overview.mp4' if len(slugs) > 1 else base / slugs[0] / 'preview.mp4').relative_to(REPO))
	return ok


def overview(slugs: list[str], base: Path, seconds: int = 14, cols: int = 5, cell: int = 360) -> None:
	"""Every loop side by side in one video, each in its spec's first view."""
	inputs, chains, layout = [], [], []
	for i, slug in enumerate(slugs):
		frames = base / slug / f"frames_{specs.load(slug).get('views', ['side'])[0]}"
		inputs += ['-framerate', '30', '-i', str(frames / '%04d.png')]
		chains.append(f"[{i}:v]loop=-1:size={len(list(frames.glob('*.png')))},scale={cell}:{cell},"
			f"drawtext=text='{slug}':x=8:y=8:fontsize=18[v{i}]")
		layout.append(f'{i % cols * cell}_{i // cols * cell}')
	stack = ''.join(f'[v{i}]' for i in range(len(slugs)))
	graph = ';'.join(chains) + f";{stack}xstack=inputs={len(slugs)}:layout={'|'.join(layout)}:fill=gray,format=yuv420p"
	run(['ffmpeg', '-y', '-v', 'error', *inputs, '-filter_complex', graph, '-t', str(seconds),
		'-c:v', 'libx264', '-crf', '20', '-movflags', '+faststart', str(base / 'overview.mp4')], quiet=True)


def page_colours() -> dict[str, str]:
	"""The site's page background per theme, from app.css, as ffmpeg colours."""
	css = (REPO / 'src' / 'app.css').read_text()
	m = re.search(r'--color-bg-primary:\s*light-dark\((#[0-9a-fA-F]{3,6}),\s*(#[0-9a-fA-F]{3,6})\)', css)
	if not m:
		sys.exit('no --color-bg-primary: light-dark(#..., #...) in src/app.css')
	full = [c if len(c) == 7 else '#' + ''.join(2 * x for x in c[1:]) for c in m.groups()]
	return {'light': '0x' + full[0][1:], 'dark': '0x' + full[1][1:]}


def label(slug: str, size: int) -> str:
	"""Filter that marks a loop nobody has reviewed yet, or '' when it needs no mark."""
	ex = choreo.EXERCISES[slug]
	if ex.reviewed:
		return ''
	return (f",drawtext=text='ARTIFICIAL MOTION - NEEDS REVIEW':x=(w-tw)/2:y=h*0.97-th:fontsize={size // 30}:fontcolor=white"
		f":box=1:boxcolor=0xBF616A:boxborderw={size // 70}")


# Blend in RGB, then convert and label as sRGB, so a browser shows exactly the page's colour.
TO_MP4 = 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,setparams=range=tv:color_primaries=bt709:color_trc=iec61966-2-1:colorspace=bt709'
MP4 = ['-c:v', 'libx264', '-preset', 'slow', '-crf', '19', '-movflags', '+faststart']


def render(slugs: list[str], size: int, samples: int) -> None:
	"""Final look: the authored loops on a transparent background, rendered with Cycles on the GPU host."""
	render_frames(slugs, size, samples, fetch=False)
	encode_remote(slugs, size)


# A folder of its own on the GPU host: two renders at once would clear each other's frames.
RUN = f'render-{os.getpid()}'


def gpu_dir(name: str) -> tuple[str, str]:
	host = os.environ.get('MOTION_GPU_HOST')
	if not host:
		sys.exit('MOTION_GPU_HOST is not set (an ssh alias for the NVIDIA machine; see README.md)')
	return host, f"{os.environ.get('MOTION_GPU_DIR') or '~/motion-gpu'}/{name}"


def proof(slugs: list[str]) -> None:
	"""The final look of two frames per loop, start and turnaround, on both page colours: to judge light and camera before a full render."""
	import cv2
	import numpy as np

	shown = {s: sorted({1, int(np.argmax(choreo.EXERCISES[s].tempo)) + 1} if not choreo.EXERCISES[s].alternate else {1, 43}) for s in slugs}
	folder = ASSETS / 'authored' / 'proof'
	render_frames(slugs, 720, 32, folder, shown)
	for s in slugs:
		rows = []
		for colour in page_colours().values():
			bg = np.array([int(colour[k:k + 2], 16) for k in (6, 4, 2)], float)
			img = [cv2.imread(str(folder / s / f'{f:04d}.png'), cv2.IMREAD_UNCHANGED).astype(float) for f in shown[s]]
			rows.append(np.hstack([i[..., :3] * i[..., 3:] / 255 + bg * (1 - i[..., 3:] / 255) for i in img]))
		cv2.imwrite(str(folder / f'{s}.jpg'), np.vstack(rows))
		shutil.rmtree(folder / s)
		print((folder / f'{s}.jpg').relative_to(REPO))


def build_scene(slug: str, size: int, samples: int, folder: Path) -> Path:
	loop, scene = ASSETS / 'authored' / slug, folder / f'{slug}.blend'
	need(loop / 'character.npz', f'run: pnpm motion author {slug}')
	scene.unlink(missing_ok=True)
	run([blender_bin(), '-b', '--factory-startup', '-P', str(HERE / 'blender' / 'preview.py'), '--',
		'--dir', str(loop), '--spec', str(specs.SPECS / f'{slug}.json'), '--body', str(BODY),
		'--equipment', str(EQUIPMENT), '--size', str(size), '--samples', str(samples),
		'--studio', str(scene)], quiet=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
	need(scene, 'Blender could not build the scene')
	return scene


def render_frames(slugs: list[str], size: int, samples: int, local: Path | None = None, only: dict[str, list[int]] | None = None, fetch: bool = True) -> None:
	host, remote = gpu_dir('proof' if only else RUN)
	for f in (BODY, EQUIPMENT):
		need(f, 'the studio render needs the character and the equipment (see README.md)')
	for s in slugs:
		need_equipment(s)
	base = ASSETS / 'authored'
	local = local or base / 'render'
	local.mkdir(parents=True, exist_ok=True)
	for s in slugs:
		shutil.rmtree(local / s, ignore_errors=True)

	with ThreadPoolExecutor(4) as pool:
		list(pool.map(lambda s: build_scene(s, size, samples, local), slugs))
	frames = '--frames ' + ','.join(f'{s}:{f}' for s, fs in only.items() for f in fs) if only else ''
	print(f'rendering on {host}...', flush=True)
	run(['ssh', host, f'rm -rf {remote} && mkdir -p {remote}'], quiet=True)
	run(['rsync', '-a', *(str(local / f'{s}.blend') for s in slugs), str(HERE / 'remote' / 'render.py'), f'{host}:{remote}/'], quiet=True)
	# Two processes keep the GPU busy, more are no faster; a proof is a few frames, which one does fastest.
	workers = 1 if only else int(os.environ.get('MOTION_RENDER_WORKERS') or 2)
	blender = 'blender -b --factory-startup -P render.py -- .'
	others = f'for i in $(seq 2 {workers}); do {blender} > worker-$i.log 2>&1 & done; '
	start = time.time()
	run(['ssh', host, f"cd {remote} && {{ {others}{blender} --report {frames} | grep --line-buffered '^RENDER'; wait; }}"], quiet=True)
	print(f'rendered in {time.time() - start:.0f} s by {workers} process{"es" if workers > 1 else ""}', flush=True)
	for s in slugs:
		(local / f'{s}.blend').unlink()
	if not fetch:
		return
	run(['rsync', '-a', '--exclude=*.blend', '--exclude=render.py', '--exclude=*.log', f'{host}:{remote}/', f'{local}/'], quiet=True)
	for s in slugs:
		# A process that died leaves an empty placeholder behind.
		wanted = only[s] if only else range(1, len(np.load(base / s / 'motion.npz')['root_pos']) + 1)
		bad = [f for f in wanted if not (p := local / s / f'{f:04d}.png').exists() or not p.stat().st_size]
		if bad:
			sys.exit(f'{s}: {len(bad)} frames are missing, from {bad[0]}; see worker-*.log in {host}:{remote}')


def video_commands(slug: str, size: int, frames: str, out: str) -> list[list[str]]:
	"""The ffmpeg calls that turn a loop's frames into its videos. The frames stay clean: the review label is only added here.
	Larger frames are scaled down to what the site shows, with the colours weighted by their opacity, or the edges would turn dark."""
	fit = ''
	if size > SITE_SIZE:
		size = SITE_SIZE
		fit = f',format=gbrap16,premultiply=inplace=1,scale={size}:{size}:flags=area,unpremultiply=inplace=1,format=gbrap'
	mark = label(slug, size)
	fps = f'{choreo.EXERCISES[slug].fps:g}'
	source = ['-framerate', fps, '-i', f'{frames}/%04d.png']
	calls = [['ffmpeg', '-nostdin', '-y', '-v', 'error', *source, '-vf', f'format=gbrap{fit},format=rgba{mark}', '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-crf', '28', '-b:v', '0',
		'-row-mt', '1', f'{out}/render.webm']]
	# Safari doesn't reliably show transparent WebM: the same frames on each theme's page colour.
	for theme, colour in page_colours().items():
		calls.append(['ffmpeg', '-nostdin', '-y', '-v', 'error', *source, '-filter_complex',
			f'color=c={colour}:s={size}x{size}:r={fps},format=gbrp[bg];[0:v]format=gbrap{fit}[fg];[bg][fg]overlay=shortest=1:format=gbrp{mark},{TO_MP4}[v]',
			'-map', '[v]', *MP4, f'{out}/render-{theme}.mp4'])
	return calls


def master_mp4_commands(slug: str, size: int, frames: str, out: str) -> list[list[str]]:
	"""The full-size loop on each theme's page colour, for the full-screen view in Safari."""
	fps = f'{choreo.EXERCISES[slug].fps:g}'
	return [['ffmpeg', '-nostdin', '-y', '-v', 'error', '-framerate', fps, '-i', f'{frames}/%04d.png', '-filter_complex',
		f'color=c={colour}:s={size}x{size}:r={fps},format=gbrp[bg];[0:v]format=gbrap[fg];[bg][fg]overlay=shortest=1:format=gbrp{label(slug, size)},{TO_MP4}[v]',
		'-map', '[v]', '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-movflags', '+faststart', f'{out}/render-4k-{theme}.mp4']
		for theme, colour in page_colours().items()]


def master_command(slug: str, size: int, frames: str, out: str) -> list[str]:
	"""The loop at the full size of its frames, transparent, for the full-screen view."""
	return ['ffmpeg', '-nostdin', '-y', '-v', 'error', '-framerate', f'{choreo.EXERCISES[slug].fps:g}', '-i', f'{frames}/%04d.png', '-vf', f'format=rgba{label(slug, size)}',
		'-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-crf', '22', '-b:v', '0', '-row-mt', '1', '-tile-columns', '2', f'{out}/render-4k.webm']


def encode_remote(slugs: list[str], size: int) -> None:
	"""Encode on the GPU host and fetch only the videos: a loop is a hundred megabytes of frames, but one or two of video."""
	host, remote = gpu_dir(RUN)
	base = ASSETS / 'authored'

	def one(slug: str) -> None:
		n = len(np.load(base / slug / 'motion.npz')['root_pos'])
		# A process that died leaves an empty placeholder behind.
		check = f'test $(find {slug} -name "*.png" -size +0 | wc -l) -eq {n} || {{ echo "{slug}: frames are missing; see worker-*.log" >&2; exit 1; }}'
		calls = ' && '.join(shlex.join(c) for c in video_commands(slug, size, slug, f'videos/{slug}'))
		run(['ssh', '-T', host, f'cd {remote} && mkdir -p videos/{slug} && {{ {check}; }} && {calls}'], quiet=True)

	with ThreadPoolExecutor(4) as pool:
		list(pool.map(one, slugs))
	run(['rsync', '-a', *(f'{host}:{remote}/videos/./{s}' for s in slugs), '--relative', f'{base}/'], quiet=True)
	run(['ssh', '-T', host, f'rm -rf {remote}'], quiet=True)
	finish(slugs)


# One empty file per loop, in the folder of its state. Renaming it is how a worker takes it, so two never get the same.
QUEUE = ASSETS / 'authored' / 'queue'
STATES = ('todo', 'doing', 'done', 'failed')
TRIES = 3


def bulk_add(slugs: list[str]) -> None:
	"""Longest first, so that no worker is left with a long one at the end."""
	for state in STATES:
		(QUEUE / state).mkdir(parents=True, exist_ok=True)
	busy = {f.name.split('~')[0] for f in (QUEUE / 'doing').iterdir()}
	for s in slugs:
		for state in ('done', 'failed'):
			(QUEUE / state / s).unlink(missing_ok=True)
		if s not in busy:
			(QUEUE / 'todo' / s).touch()
	bulk_status()


def bulk_status() -> None:
	for state in STATES:
		names = sorted(f.name for f in (QUEUE / state).glob('*'))
		print(f'{len(names):4}  {state}' + (f": {', '.join(names)}" if names and state in ('doing', 'failed') else ''))


def bulk_work(size: int, samples: int, blender: str) -> None:
	"""One worker: renders loop after loop on MOTION_GPU_HOST until none is left. Start as many as fit in the GPU's memory, on as many
	hosts as there are, at any time. The frames stay on the host; what a broken connection left unfinished goes on where it stopped."""
	host, remote = gpu_dir('bulk')
	me = f'{host}~{os.getpid()}'
	for f in (QUEUE / 'doing').iterdir():  # of workers that are gone
		slug, _, pid = f.name.split('~')
		if not Path(f'/proc/{pid}').exists():
			f.rename(QUEUE / 'todo' / slug)
	length = lambda f: -len(np.load(ASSETS / 'authored' / f.name / 'motion.npz')['root_pos'])
	tries: dict[str, int] = {}
	while waiting := sorted((QUEUE / 'todo').iterdir(), key=length):
		slug = waiting[0].name
		mine = QUEUE / 'doing' / f'{slug}~{me}'
		try:
			waiting[0].rename(mine)
		except FileNotFoundError:
			continue  # another worker was faster
		start = time.time()
		try:
			bulk_one(slug, size, samples, host, remote, blender)
		except (subprocess.CalledProcessError, SystemExit) as e:
			tries[slug] = tries.get(slug, 0) + 1
			print(f'{slug}: try {tries[slug]} failed on {host}: {str(e)[-300:]}', flush=True)
			mine.rename(QUEUE / ('todo' if tries[slug] < TRIES else 'failed') / slug)
			time.sleep(60)
			continue
		mine.rename(QUEUE / 'done' / slug)
		print(f'{slug}: {-length(QUEUE / "done" / slug)} frames in {time.time() - start:.0f} s on {host}', flush=True)


def bulk_masters(size: int) -> None:
	"""The full-size videos that are still missing, from the frames on MOTION_GPU_HOST: for loops that were rendered before there were any."""
	host, remote = gpu_dir('bulk')
	for slug in sorted(f.name for f in (QUEUE / 'done').iterdir()):
		loop = ASSETS / 'authored' / slug
		master = loop / 'render-4k.webm'
		if master.exists() and master.stat().st_mtime >= (loop / 'render.webm').stat().st_mtime:
			continue
		n = len(np.load(loop / 'motion.npz')['root_pos'])
		there = subprocess.run(['ssh', '-T', host, f'cd {remote}/{slug} 2>/dev/null && find {slug} -name "*.png" -size +0 | wc -l'], capture_output=True, text=True).stdout.strip()
		if there != str(n):
			continue  # made on another machine
		run(['ssh', '-T', host, f'cd {remote}/{slug} && mkdir -p videos && nice {shlex.join(master_command(slug, size, slug, "videos"))}'], quiet=True)
		run(['rsync', '-a', f'{host}:{remote}/{slug}/videos/render-4k.webm', f'{loop}/'], quiet=True)
		print(f'{slug}: {master.stat().st_size / 1e6:.1f} MB', flush=True)


def bulk_one(slug: str, size: int, samples: int, host: str, remote: str, blender: str) -> None:
	import fcntl

	need_equipment(slug)
	loop, at = ASSETS / 'authored' / slug, f'{remote}/{slug}'
	n = len(np.load(loop / 'motion.npz')['root_pos'])
	local = ASSETS / 'authored' / 'render'
	local.mkdir(parents=True, exist_ok=True)
	scene = build_scene(slug, size, samples, local)
	# The folder is only kept for the very same scene: frames of an older one would be mixed in. Empty files are frames somebody died over.
	made = hashlib.sha256(b''.join(f.read_bytes() for f in (loop / 'motion.npz', loop / 'character.npz', loop / 'props.json', loop / 'muscles.json',
		BODY, BODY.with_name('fine.blend'), HERE / 'blender' / 'preview.py', HERE / 'blender' / 'studio.py', HERE / 'blender' / 'equipment.py') if f.exists())
		+ f'{size} {samples}'.encode()).hexdigest()
	run(['ssh', host, f'mkdir -p {at} && cd {at} && {{ [ "$(cat made 2>/dev/null)" = {made} ] || rm -rf {slug} videos; }} && echo {made} > made && find . -name "*.png" -size 0 -delete'], quiet=True)
	run(['rsync', '-a', str(scene), str(HERE / 'remote' / 'render.py'), f'{host}:{at}/'], quiet=True)
	scene.unlink()
	run(['ssh', host, f'cd {at} && {blender} -b --factory-startup -P render.py -- . > render.log 2>&1; '
		f'test $(find {slug} -name "*.png" -size +0 | wc -l) -eq {n} || {{ echo "{slug}: frames are missing" >&2; tail -3 render.log >&2; exit 1; }}'], quiet=True)
	calls = ' && '.join(shlex.join(c) for c in [*video_commands(slug, size, slug, 'videos'), *([master_command(slug, size, slug, 'videos'), *master_mp4_commands(slug, size, slug, 'videos')] if size > SITE_SIZE else [])])
	run(['ssh', '-T', host, f'cd {at} && mkdir -p videos && {calls} && rm -f {slug}.blend'], quiet=True)
	run(['rsync', '-a', f'{host}:{at}/videos/', f'{loop}/'], quiet=True)
	with open(QUEUE / 'publish.lock', 'w') as lock:
		fcntl.flock(lock, fcntl.LOCK_EX)
		publish()


def encode(slugs: list[str]) -> None:
	"""Videos from frames that were fetched with --frames-only."""
	base = ASSETS / 'authored'

	def one(slug: str) -> None:
		first = base / 'render' / slug / '0001.png'
		need(first, f'run: pnpm motion render {slug}')
		size = int.from_bytes(first.read_bytes()[16:20], 'big')  # the PNG's width
		for call in video_commands(slug, size, str(first.parent), str(base / slug)):
			run(call, quiet=True)

	with ThreadPoolExecutor(4) as pool:
		list(pool.map(one, slugs))
	finish(slugs)


def finish(slugs: list[str]) -> None:
	icons(slugs)
	print('open in a browser:', review_page(ASSETS / 'authored').relative_to(REPO))
	publish()


def icons(slugs: list[str]) -> bool:
	"""The flat icon of each exercise for the site's lists (lib/icons.py), drawn from its loop. True when all passed their checks."""
	from lib import icons as ic

	tools = {'blender': blender_bin(), 'script': HERE / 'blender' / 'icon.py', 'body': BODY, 'equipment': EQUIPMENT}

	def one(slug: str) -> list[str]:
		if slug not in ic.ICONS:
			return ['no icon yet: add a view to ICONS in lib/icons.py']
		loop = ASSETS / 'authored' / slug
		need(loop / 'character.npz', f'run: pnpm motion author {slug}')
		need_equipment(slug)
		return ic.draw(slug, loop / 'icon.webp', loop, **tools)

	with ThreadPoolExecutor(4) as pool:
		lost = dict(zip(slugs, pool.map(one, slugs)))
	for slug, problems in lost.items():
		print(f"{'FAIL' if problems else 'PASS'} icon {slug}", *(f'     - {p}' for p in problems), sep='\n')
	return not any(lost.values())


def catalogue() -> set[str]:
	"""The ids of all exercises on the site, without the retired ones."""
	return {slug for slug, e in muscles.exercises().items() if not e.get('retired')}


def status(missing: bool = False) -> None:
	"""Where every exercise stands. Read from the files, so there is no list to keep up to date."""
	base, ids = ASSETS / 'authored', catalogue()
	clips = {f.stem for f in (ASSETS / 'footage').glob('*.mp4')}
	tracked = {(f.parent / 'source.txt').read_text().strip() for f in ASSETS.glob('*/gvhmr.npz') if (f.parent / 'source.txt').exists()}
	steps: dict[str, list[str]] = {}
	for slug in sorted(ids | clips | set(choreo.EXERCISES)):
		video = base / slug / 'render.webm'
		if slug in choreo.EXERCISES:
			if not video.exists():
				step = 'built, not rendered'
			elif not choreo.EXERCISES[slug].reviewed:
				step = 'rendered, needs a review'
			elif any(f.exists() and f.stat().st_mtime > video.stat().st_mtime for f in (BODY, base / slug / 'motion.npz')):
				step = 'on the site, newer motion or body not rendered yet'
			else:
				step = 'on the site'
		elif slug in clips:
			step = 'tracked, not built' if slug in tracked else 'clip downloaded, not tracked'
		else:
			step = 'nothing yet'
		steps.setdefault(step, []).append(slug if slug in ids else f'{slug} (no such id on the site)')
	for step in ('on the site', 'on the site, newer motion or body not rendered yet', 'rendered, needs a review', 'built, not rendered',
			'tracked, not built', 'clip downloaded, not tracked', 'nothing yet'):
		names = steps.get(step, [])
		print(f'{len(names):4}  {step}')
		if names and (step != 'nothing yet' or missing):
			print('\n'.join(f'        {n}' for n in names))
	print(f'{len(ids):4}  exercises on the site' + ('' if missing else '; --missing lists those without anything'))


def publish() -> None:
	"""Copy every finished loop to the site's static files; the exercise pages show whatever is there (src/lib/fitness/exerciseMotion.ts).

	Unreviewed loops carry a label, so they stay out, and what was published before they needed a review goes."""
	SITE.mkdir(parents=True, exist_ok=True)
	wanted, sprites = {}, {}
	for slug, ex in choreo.EXERCISES.items():
		loop = ASSETS / 'authored' / slug
		videos = {SITE / f'{slug}{part}': loop / f'render{part}' for part in ('.webm', '-light.mp4', '-dark.mp4')}
		if ex.reviewed and all(v.exists() for v in videos.values()):
			wanted |= videos
			# The 4K ones for the full-screen view, if they are all there and not older than the rest.
			large = {SITE / f'{slug}-4k{part}': loop / f'render-4k{part}' for part in ('.webm', '-light.mp4', '-dark.mp4')}
			if all(v.exists() and v.stat().st_mtime >= videos[SITE / f'{slug}.webm'].stat().st_mtime - 3600 for v in large.values()):
				wanted |= large
			if (loop / 'icon.webp').exists():
				sprites[slug] = loop / 'icon.webp'
	from lib import icons as ic
	outlines = ASSETS / 'authored' / 'icons.svg'  # all of them in one file, or a list of exercises would ask for hundreds
	outlines.write_text(ic.sheet(sprites))
	wanted[SITE / 'icons.svg'] = outlines
	for old in set(SITE.iterdir()) - set(wanted):
		old.unlink()
	changed = [(to, src) for to, src in wanted.items() if not to.exists() or not filecmp.cmp(src, to, shallow=False)]
	for to, src in changed:
		part = to.with_name(f'.{to.name}')  # never a half-written file under the real name
		shutil.copyfile(src, part)
		part.replace(to)
	print(f'{SITE.relative_to(REPO)}: {sum(f.suffix == '.webm' and not f.stem.endswith('-4k') for f in wanted)} exercises, {len(changed)} files updated')


def review_page(base: Path) -> Path:
	"""All transparent clips on the site's page colours, those that need a review first. Video players drop the alpha channel, which
	leaves hard edges; a browser shows what the site would."""
	light, dark = (c.replace('0x', '#') for c in page_colours().values())
	clips = ''.join(f'<figure><video src="{s}/render.webm" autoplay loop muted playsinline></video><figcaption>{s}</figcaption></figure>'
		for s in sorted(choreo.EXERCISES, key=lambda s: choreo.EXERCISES[s].reviewed) if (base / s / 'render.webm').exists())
	out = base / 'review.html'
	out.write_text(f"""<!doctype html><meta charset="utf-8"><title>Exercise loops</title>
<style>
body {{ margin: 0; padding: 1rem; background: {dark}; color: #e5e5e5; font: 14px Helvetica, Arial, sans-serif; }}
body:has(#light:checked) {{ background: {light}; color: #2a2a2a; }}
main {{ display: grid; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); gap: 1rem; }}
figure {{ margin: 0; text-align: center; }} video {{ width: 100%; }}
</style>
<label><input type="checkbox" id="light"> light page</label><main>{clips}</main>
""")
	return out


def body() -> None:
	"""Rebuild the character from the purchased ecorche: muscle map, skeleton, skin, baked detail."""
	src = BODY.parents[1]
	need(src / 'male_ecorche.OBJ', 'the ecorche files go there (see README.md)')
	for script in ('segment.py', 'muscles.py', 'bones.py'):
		run([sys.executable, str(HERE / 'ecorche' / script)])
	run([blender_bin(), '-b', '--factory-startup', '-P', str(HERE / 'blender' / 'skin.py'), '--',
		'--src', str(src / 'male_ecorche.OBJ'), '--bones', str(BODY.parent / 'bones.npz'),
		'--muscles', str(BODY.parent / 'muscles.npz'), '--out', str(BODY.parent), '--bake', '2048'], stdout=subprocess.DEVNULL)
	run([sys.executable, str(HERE / 'ecorche' / 'plain_head.py')])
	run([blender_bin(), '-b', '--factory-startup', '-P', str(HERE / 'blender' / 'fine.py'), '--',
		'--src', str(src / 'male_ecorche.OBJ'), '--bones', str(BODY.parent / 'bones.npz'),
		'--muscles', str(BODY.parent / 'muscles.npz'), '--out', str(BODY.parent)], stdout=subprocess.DEVNULL)


def look(slug: str, views: list[str], at: list[float], zoom: list[float] | None, contacts: bool) -> None:
	"""A sheet of stills (one row per view) and what touches what -> motion-assets/authored/<slug>/look.png"""
	import cv2
	import numpy as np

	d = ASSETS / 'authored' / slug
	need(d / 'character.npz', f'run: pnpm motion author {slug}')
	need_equipment(slug)
	s = choreo.EXERCISES[slug].tempo
	count = len(np.load(d / 'motion.npz')['root_pos'])
	if np.ptp(s) > 1.01 or choreo.EXERCISES[slug].alternate:  # paced by time, not by s
		frames = [int(a * (count - 1)) + 1 for a in at]
	else:
		frames = [int(np.abs(s[:np.argmax(s) + 1] - a).argmin()) + 1 for a in at]
	out = d / 'look'
	job = {'dir': str(d), 'spec': str(specs.SPECS / f'{slug}.json'), 'body': str(BODY), 'equipment': str(EQUIPMENT), 'out': str(out), 'size': 560,
		'shots': [{'view': v, 'frame': f, 'zoom': zoom} for v in views for f in frames], 'contacts': contacts}
	(d / 'look.json').write_text(json.dumps(job))
	p = subprocess.run([blender_bin(), '-b', '--factory-startup', '-P', str(HERE / 'blender' / 'look.py'), '--', str(d / 'look.json')], capture_output=True, text=True)
	(d / 'look.json').unlink()
	for line in p.stdout.splitlines():
		if line.startswith('CONTACT'):
			print(' ', line[8:])
	stills = [Path(f'{out}-{k:02d}.png') for k in range(len(job['shots']))]
	if not all(f.exists() for f in stills):
		sys.exit((p.stdout + p.stderr)[-2000:])
	if stills:
		img = [cv2.imread(str(f)) for f in stills]
		cv2.imwrite(str(d / 'look.png'), np.vstack([np.hstack(img[k:k + len(frames)]) for k in range(0, len(img), len(frames))]))
		for f in stills:
			f.unlink()
		print(' ', (d / 'look.png').relative_to(REPO))


def timing() -> None:
	"""Read the speed of each rep from the tracked clips -> lib/timing.json"""
	import numpy as np

	from lib import figure, metrics, skeleton, timing as tm

	def own(slug, metric):
		q, pos = choreo.EXERCISES[slug].pose(np.linspace(0, 1, 61)).solve()
		j = skeleton.fk(q, pos * figure.UNIT, figure.REST)[0]
		if metric.startswith('path:'):  # how far a joint has come
			return np.r_[0, np.cumsum(np.linalg.norm(np.diff(j[:, skeleton.J[metric[5:]]], axis=0), axis=-1))]
		return metrics.series(j, metric)

	found = tm.measure(ASSETS, own)
	tm.FILE.write_text(json.dumps(found) + '\n')
	for slug, x in found.items():
		print(f"  {slug:32} {len(x['s']) / tm.FPS:.1f} s  from {x['clip']}")


def check_specs() -> None:
	for slug in specs.all_slugs():
		specs.load(slug)
		print(f'  ok  {slug}')


# ── cli ───────────────────────────────────────────────────────────────────


def main() -> None:
	load_env()
	ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
	sub = ap.add_subparsers(dest='stage', required=True)

	p = sub.add_parser('ingest', help='normalise a filmed clip to input.mp4')
	p.add_argument('slug')
	p.add_argument('--src', help='the filmed clip (copied to raw.mp4)')
	p.add_argument('--start', type=float, help='trim start (s)')
	p.add_argument('--end', type=float, help='trim end (s)')
	p.add_argument('--mirror', action='store_true', help='flip horizontally')

	p = sub.add_parser('track', help='a reference clip: trim it and track the person on the GPU host -> motion-assets/<name>/gvhmr.npz')
	p.add_argument('name', help="by convention yt-<exercise>-<n>")
	p.add_argument('--src', required=True, help='the clip, e.g. motion-assets/footage/<slug>.mp4')
	p.add_argument('--start', type=float, help='trim start (s)')
	p.add_argument('--end', type=float, help='trim end (s)')
	p = sub.add_parser('measure', help='print the poses at both ends of a rep in a tracked clip')
	p.add_argument('name')
	p.add_argument('metric', help='what changes most: elbow_flexion, pelvis_height, hip_flexion, shoulder_elevation, ... (lib/metrics.py)')
	p = sub.add_parser('look', help='stills of an authored loop and its contacts, while working on it -> look.png')
	p.add_argument('slug', choices=list(choreo.EXERCISES), metavar='slug')
	p.add_argument('--views', default='side,fq', help='comma separated: front, back, side, other, fq, bq (from 3/4), top')
	p.add_argument('--at', default='0,0.5,1', help='moments as s (lunge: share of the loop)')
	p.add_argument('--zoom', metavar='X,H,HALF', help='metres on the picture; write --zoom=-0.1,0.2,0.3 when it starts with a minus')
	p.add_argument('--contacts', action='store_true', help='also measure where skin touches equipment (slow)')

	for name, help_ in [('extract', 'GVHMR on the GPU host -> gvhmr.npz'), ('clean', '-> motion.npz, props.json'),
			('qa', '-> qa.json'), ('preview', '-> preview.mp4, contact.png, motion.glb'),
			('all', 'extract, clean, qa, preview')]:
		p = sub.add_parser(name, help=help_)
		p.add_argument('slug')
		if name in ('preview', 'all'):
			p.add_argument('--size', type=int, default=720, help='preview size per view (px)')
		if name == 'all':
			p.add_argument('--skip-extract', action='store_true', help='reuse gvhmr.npz')

	p = sub.add_parser('author', help='hand-authored loop from lib/choreo.py -> motion-assets/authored/<slug>/')
	p.add_argument('slug', choices=['all', *choreo.EXERCISES], metavar='slug', help="an exercise in lib/choreo.py, or 'all'")
	p.add_argument('--size', type=int, default=720, help='preview size per view (px)')
	p.add_argument('--no-preview', action='store_true', help='solve and check only')

	p = sub.add_parser('render', help='final look of the authored loops, transparent, on the GPU host -> render.webm')
	p.add_argument('slug', nargs='+', choices=['all', *choreo.EXERCISES], metavar='slug', help="authored exercises, or 'all'")
	p.add_argument('--proof', action='store_true', help='only two frames each, to check light and camera -> motion-assets/authored/proof/')
	p.add_argument('--encode-only', action='store_true', help='reuse the rendered frames, e.g. after a review')
	p.add_argument('--frames-only', action='store_true', help='stop before encoding: then --encode-only can run while the GPU host does the next batch')
	p.add_argument('--size', type=int, default=1080)
	p.add_argument('--samples', type=int, default=64, help='light samples per pixel')

	p = sub.add_parser('bulk', help='render many loops on several machines: `bulk add <slugs>`, then any number of `bulk work`, each on its own MOTION_GPU_HOST')
	p.add_argument('action', choices=['add', 'work', 'status', 'masters'])
	p.add_argument('slug', nargs='*', choices=['all', *choreo.EXERCISES, []], metavar='slug')
	p.add_argument('--size', type=int, default=2160, help='of the frames, which stay on the GPU host; the videos have the size the site shows')
	p.add_argument('--samples', type=int, default=64, help='light samples per pixel')
	p.add_argument('--blender', default='blender', help='where it is on that machine')

	p = sub.add_parser('icons', help='redraw the list icons, check them, then publish (render does this too)')
	p.add_argument('slugs', nargs='*', help='all exercises by default')
	sub.add_parser('publish', help='copy the finished loops to static/fitness/motion/ (render does this too)')
	p = sub.add_parser('status', help='which exercises are on the site, built, tracked, or only downloaded')
	p.add_argument('--missing', action='store_true', help='also list the exercises without anything')
	sub.add_parser('timing', help='speed of each rep from the tracked clips -> lib/timing.json')
	p = sub.add_parser('synth', help='write a synthetic gvhmr.npz (no GPU needed)')
	p.add_argument('slug')
	p.add_argument('--kind', default='squat')
	sub.add_parser('body', help='rebuild the character from motion-assets/ecorche/')
	sub.add_parser('check-specs', help='validate every spec')

	a = ap.parse_args()
	if a.stage == 'check-specs':
		return check_specs()
	if a.stage == 'icons':
		passed = icons(a.slugs or list(choreo.EXERCISES))
		publish()
		sys.exit(0 if passed else 1)
	if a.stage == 'bulk':
		if a.action == 'add':
			return bulk_add([s for s in choreo.EXERCISES if choreo.EXERCISES[s].reviewed] if 'all' in a.slug else a.slug)
		if a.action == 'masters':
			return bulk_masters(a.size)
		return bulk_work(a.size, a.samples, a.blender) if a.action == 'work' else bulk_status()
	if a.stage == 'status':
		return status(a.missing)
	if a.stage == 'publish':
		return publish()
	if a.stage == 'track':
		shown = clip_dir(a.name) / 'source.txt'
		if (clip_dir(a.name) / 'raw.mp4').exists() and (not shown.exists() or shown.read_text().strip() != Path(a.src).stem):
			sys.exit(f'{a.name} already holds another clip: take the next number, or delete motion-assets/{a.name} first')
		ingest(a.name, a.src, a.start, a.end, False)
		return extract(a.name)
	if a.stage == 'measure':
		from lib import measure
		return print(measure.describe(ASSETS / a.name, a.metric))
	if a.stage == 'look':
		zoom = [float(x) for x in a.zoom.split(',')] if a.zoom else None
		return look(a.slug, a.views.split(','), [float(x) for x in a.at.split(',')], zoom, a.contacts)
	if a.stage == 'timing':
		return timing()
	if a.stage == 'body':
		return body()
	if a.stage == 'render':
		slugs = list(choreo.EXERCISES) if 'all' in a.slug else a.slug
		if a.proof:
			return proof(slugs)
		if a.frames_only:
			return render_frames(slugs, a.size, a.samples)
		return encode(slugs) if a.encode_only else render(slugs, a.size, a.samples)
	if a.stage == 'author':
		slugs = list(choreo.EXERCISES) if a.slug == 'all' else [a.slug]
		sys.exit(0 if author(slugs, a.size, not a.no_preview) else 1)
	if a.stage == 'synth':
		synth.write(clip_dir(a.slug) / 'gvhmr.npz', a.kind)
		print(f'{a.slug}: wrote synthetic gvhmr.npz')
		return
	specs.load(a.slug)  # fail fast on a bad spec
	if a.stage == 'ingest':
		ingest(a.slug, a.src, a.start, a.end, a.mirror)
	elif a.stage == 'extract':
		extract(a.slug)
	elif a.stage == 'clean':
		clean(a.slug)
	elif a.stage == 'qa':
		sys.exit(0 if qa(a.slug) else 1)
	elif a.stage == 'preview':
		preview(a.slug, a.size)
	elif a.stage == 'all':
		if not a.skip_extract:
			extract(a.slug)
		clean(a.slug)
		ok = qa(a.slug)
		preview(a.slug, a.size)
		sys.exit(0 if ok else 1)


if __name__ == '__main__':
	main()
