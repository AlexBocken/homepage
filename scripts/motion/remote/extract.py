"""Run GVHMR on one clip and save its world-space SMPL-X estimate as gvhmr.npz.

Runs ON the GPU host, from MOTION_GPU_DIR, with GVHMR's venv:

    ./venv/bin/python extract.py --job jobs/<slug>

Reads <job>/input.mp4 (already 30 fps, from `motion.py ingest`). Writes <job>/gvhmr.npz:
  fps                 30.0
  global_orient (T,3) body_pose (T,63) transl (T,3)   SMPL-X axis-angle, GVHMR's
                                                      gravity-aligned world (+Y up)
  betas (10,)         the clip's mean body shape
  rest_joints (22,3)  SMPL-X body joints at zero pose for those betas
  joints_check (T,22,3) SMPL-X's own forward pass, so the laptop can verify its FK
  kp2d (T,17,3)       ViTPose keypoints + confidence, when GVHMR cached them
and gvhmr_overlay.mp4 (GVHMR's render of its estimate, for eyeballing).

GVHMR's demo CLI always renders; that costs a minute but keeps us on its
supported entry point instead of its internals.
"""

from __future__ import annotations

import argparse
import os
import shutil
import subprocess
import sys
from pathlib import Path

import numpy as np
import torch

HERE = Path(__file__).resolve().parent
GVHMR = HERE / 'GVHMR'
BODY_MODELS = GVHMR / 'inputs' / 'checkpoints' / 'body_models'


def find_one(root: Path, pattern: str) -> Path | None:
	hits = sorted(root.rglob(pattern))
	return hits[0] if hits else None


def to_np(x) -> np.ndarray:
	return x.detach().cpu().numpy() if torch.is_tensor(x) else np.asarray(x)


def main() -> None:
	ap = argparse.ArgumentParser()
	ap.add_argument('--job', required=True)
	a = ap.parse_args()
	job = Path(a.job).expanduser().resolve()
	video = job / 'input.mp4'
	out_root = job / 'gvhmr_out'
	if not video.exists():
		sys.exit(f'missing {video}')

	# torch >= 2.6 (needed for Blackwell GPUs) defaults torch.load to weights_only,
	# which the pinned ultralytics and GVHMR's own checkpoint loading predate.
	# This restores torch 2.3's behaviour: these are the pickles setup.sh fetched.
	env = {**os.environ, 'TORCH_FORCE_NO_WEIGHTS_ONLY_LOAD': '1'}
	# torch's runtime kernel compiler (NVRTC) dlopens libnvrtc-builtins by bare name,
	# so the pip CUDA libs must be on the search path or a system toolkit shadows them.
	import nvidia
	cuda_libs = [str(p / 'lib') for d in nvidia.__path__ for p in Path(d).glob('cu1*') if (p / 'lib').is_dir()]
	env['LD_LIBRARY_PATH'] = os.pathsep.join(cuda_libs + [env.get('LD_LIBRARY_PATH', '')]).rstrip(os.pathsep)
	# -s: static camera (skip visual odometry); the recording guide requires a tripod.
	subprocess.run(
		[sys.executable, 'tools/demo/demo.py', f'--video={video}', '-s', f'--output_root={out_root}'],
		cwd=GVHMR, check=True, env=env,
	)

	res_path = find_one(out_root, 'hmr4d_results.pt')
	if res_path is None:
		sys.exit(f'GVHMR finished but no hmr4d_results.pt under {out_root}')
	pred = torch.load(res_path, map_location='cpu', weights_only=False)
	g = pred['smpl_params_global']
	body_pose = to_np(g['body_pose']).reshape(-1, 63)
	global_orient = to_np(g['global_orient']).reshape(-1, 3)
	transl = to_np(g['transl']).reshape(-1, 3)
	betas_all = to_np(g['betas']).reshape(-1, to_np(g['betas']).shape[-1])
	betas = betas_all.mean(axis=0)[:10]
	T = len(body_pose)

	import smplx

	model = smplx.create(str(BODY_MODELS), model_type='smplx', gender='neutral', num_betas=10,
		use_pca=False, flat_hand_mean=True)
	bt = torch.tensor(betas, dtype=torch.float32)[None]
	with torch.no_grad():
		rest = model(betas=bt).joints[0, :22].numpy()
		# smplx's default face/hand inputs are batch 1, so give every input all T frames.
		z = lambda n: torch.zeros(T, n)
		check = model(
			betas=bt.expand(T, -1), jaw_pose=z(3), leye_pose=z(3), reye_pose=z(3),
			left_hand_pose=z(45), right_hand_pose=z(45), expression=z(model.num_expression_coeffs),
			global_orient=torch.tensor(global_orient, dtype=torch.float32),
			body_pose=torch.tensor(body_pose, dtype=torch.float32),
			transl=torch.tensor(transl, dtype=torch.float32),
		).joints[:, :22].numpy()

	extra = {}
	vp = find_one(out_root, 'vitpose*.pt')
	if vp is not None:
		kp = torch.load(vp, map_location='cpu', weights_only=False)
		if torch.is_tensor(kp):
			extra['kp2d'] = to_np(kp)

	np.savez_compressed(
		job / 'gvhmr.npz', fps=np.float64(30.0), global_orient=global_orient, body_pose=body_pose,
		transl=transl, betas=betas, rest_joints=rest, joints_check=check, **extra,
	)
	overlay = find_one(out_root, '*global_horiz*.mp4') or find_one(out_root, '*global*.mp4')
	if overlay is not None:
		shutil.copyfile(overlay, job / 'gvhmr_overlay.mp4')
	print(f'{job.name}: {T} frames -> gvhmr.npz')


if __name__ == '__main__':
	main()
