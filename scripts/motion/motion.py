"""Exercise motion pipeline. See README.md.

    pnpm motion <stage> <slug> [options]

Stages: ingest, extract, clean, qa, preview, all (= extract..preview), synth, check-specs.
Artefacts live in motion-assets/<slug>/ at the repository root (gitignored).
"""

from __future__ import annotations

import argparse
import json
import os
import shlex
import shutil
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parent.parent
ASSETS = REPO / 'motion-assets'
sys.path.insert(0, str(HERE))

from lib import pipeline, spec as specs, synth  # noqa: E402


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


def clip_dir(slug: str) -> Path:
	d = ASSETS / slug
	d.mkdir(parents=True, exist_ok=True)
	return d


def run(cmd: list[str], **kw) -> None:
	print('$', ' '.join(shlex.quote(c) for c in cmd), flush=True)
	subprocess.run(cmd, check=True, **kw)


def need(path: Path, hint: str) -> None:
	if not path.exists():
		sys.exit(f'missing {path.relative_to(REPO)}: {hint}')


# ── stages ─────────────────────────────────────────────────────────────────


def ingest(slug: str, src: str | None, start: float | None, end: float | None, mirror: bool) -> None:
	d = clip_dir(slug)
	raw = d / 'raw.mp4'
	if src:
		shutil.copyfile(src, raw)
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
	run(['ssh', host, f'mkdir -p {job}'])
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


def qa(slug: str) -> bool:
	d = clip_dir(slug)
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


def preview(slug: str, size: int) -> None:
	d = clip_dir(slug)
	need(d / 'motion.npz', f'run: pnpm motion clean {slug}')
	spec_path = specs.SPECS / f'{slug}.json'
	run([blender_bin(), '-b', '--factory-startup', '-P', str(HERE / 'blender' / 'preview.py'), '--',
		'--dir', str(d), '--spec', str(spec_path), '--size', str(size)], stdout=subprocess.DEVNULL)
	views = json.loads(spec_path.read_text()).get('views', ['side', 'front'])
	inputs = []
	for v in views:
		inputs += ['-framerate', '30', '-i', str(d / f'frames_{v}' / '%04d.png')]
	stack = f"{''.join(f'[{i}:v]' for i in range(len(views)))}hstack=inputs={len(views)}" if len(views) > 1 else '[0:v]null'
	frames = len(list((d / f'frames_{views[0]}').glob('*.png')))
	# Three passes of the loop, so a reviewer sees the seam twice.
	run(['ffmpeg', '-y', '-v', 'error', *inputs, '-filter_complex',
		f'{stack},loop=loop=2:size={frames}:start=0,format=yuv420p[v]', '-map', '[v]',
		'-c:v', 'libx264', '-crf', '20', '-movflags', '+faststart', str(d / 'preview.mp4')])
	step = max(1, frames // 8)
	run(['ffmpeg', '-y', '-v', 'error', *inputs, '-filter_complex',
		f"{stack},select='not(mod(n\\,{step}))',scale={320 * len(views)}:-1,tile=4x2[v]", '-map', '[v]',
		'-frames:v', '1', str(d / 'contact.png')])
	print(f'{slug}: {d.relative_to(REPO)}/preview.mp4, contact.png, motion.glb')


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

	for name, help_ in [('extract', 'GVHMR on the GPU host -> gvhmr.npz'), ('clean', '-> motion.npz, props.json'),
			('qa', '-> qa.json'), ('preview', '-> preview.mp4, contact.png, motion.glb'),
			('all', 'extract, clean, qa, preview')]:
		p = sub.add_parser(name, help=help_)
		p.add_argument('slug')
		if name in ('preview', 'all'):
			p.add_argument('--size', type=int, default=720, help='preview size per view (px)')
		if name == 'all':
			p.add_argument('--skip-extract', action='store_true', help='reuse gvhmr.npz')

	p = sub.add_parser('synth', help='write a synthetic gvhmr.npz (no GPU needed)')
	p.add_argument('slug')
	p.add_argument('--kind', default='squat')
	sub.add_parser('check-specs', help='validate every spec')

	a = ap.parse_args()
	if a.stage == 'check-specs':
		return check_specs()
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
