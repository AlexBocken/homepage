#!/usr/bin/env bash
# One-time setup of GVHMR on the NVIDIA machine. Run it THERE (not on the laptop):
#
#   scp scripts/motion/remote/setup.sh gpu-box: && ssh gpu-box bash setup.sh
#
# Layout it creates (MOTION_GPU_DIR, default ~/motion-gpu):
#   GVHMR/        the upstream repo, checked out at GVHMR_REF
#   venv/         Python 3.10, torch 2.9 + cu130 (GVHMR pins 2.3 + cu121, which has no
#                 kernels for Blackwell / RTX 50xx), pytorch3d built from source
#   GVHMR.lock    the commit that was installed; pin GVHMR_REF to it once a clip works
#   jobs/<slug>/  per-clip work dirs (written by motion.py extract)
#
# Needs: git, uv, an NVIDIA driver for CUDA 13, and the CUDA 13 toolkit (nvcc;
# Arch: pacman -S cuda) to compile pytorch3d. Re-running is safe.
set -euo pipefail

DIR="${MOTION_GPU_DIR:-$HOME/motion-gpu}"
GVHMR_REF="${GVHMR_REF:-main}"
TORCH_PKGS=(torch==2.9.1+cu130 torchvision==0.24.1+cu130)
TORCH_INDEX=https://download.pytorch.org/whl/cu130
PYTORCH3D_REF=v0.7.9
CUDA_HOME="${CUDA_HOME:-/opt/cuda}"
# The GPU's compute capability, e.g. 12.0 for an RTX 5060; pytorch3d is compiled for just that.
ARCH="${TORCH_CUDA_ARCH_LIST:-$(nvidia-smi --query-gpu=compute_cap --format=csv,noheader 2>/dev/null | head -1)}"
DRIVE_FOLDER='https://drive.google.com/drive/folders/1eebJ13FUEXrKBawHpJroW0sNSxLjh9xD'

command -v uv >/dev/null || { echo "uv is missing: curl -LsSf https://astral.sh/uv/install.sh | sh"; exit 1; }
command -v nvidia-smi >/dev/null && nvidia-smi --query-gpu=name,driver_version,memory.total --format=csv \
	|| echo "warning: nvidia-smi not found; GVHMR needs CUDA"

mkdir -p "$DIR/jobs"
cd "$DIR"

if [ ! -d GVHMR/.git ]; then
	git clone https://github.com/zju3dv/GVHMR GVHMR
fi
git -C GVHMR fetch --quiet origin
git -C GVHMR checkout --quiet "$GVHMR_REF"
git -C GVHMR rev-parse HEAD > GVHMR.lock
echo "GVHMR at $(cat GVHMR.lock)"

[ -x venv/bin/python ] || uv venv --python 3.10 venv
# chumpy (an smplx dependency) imports pip from its setup.py without declaring
# it, so uv's isolated build fails. Build it in the venv itself, which then has
# pip. PyPI's 0.70 also breaks on pip >= 20.1; this master commit fixes that.
CHUMPY_REF=580566eafc9ac68b2614b64d6f7aaa84eebb70da
uv pip install --python venv/bin/python pip 'setuptools>=68' wheel numpy==1.23.5 scipy six
uv pip install --python venv/bin/python --no-build-isolation \
	"chumpy @ git+https://github.com/mattloper/chumpy@$CHUMPY_REF"
# Our torch instead of GVHMR's pins: drop its torch/torchvision/pytorch3d lines.
uv pip install --python venv/bin/python --index-url "$TORCH_INDEX" \
	--extra-index-url https://pypi.org/simple --index-strategy unsafe-best-match "${TORCH_PKGS[@]}"
grep -vE '^(--extra-index-url|torch==|torchvision==|pytorch3d)' GVHMR/requirements.txt > requirements.local.txt
uv pip install --python venv/bin/python -r requirements.local.txt
uv pip install --python venv/bin/python -e GVHMR

# No pytorch3d wheel exists for this torch, so compile it against the venv's torch.
if ! venv/bin/python -c 'from pytorch3d import _C' 2>/dev/null; then
	[ -x "$CUDA_HOME/bin/nvcc" ] || { echo "nvcc not found under $CUDA_HOME; install the CUDA toolkit"; exit 1; }
	[ -n "$ARCH" ] || { echo "set TORCH_CUDA_ARCH_LIST to the GPU's compute capability"; exit 1; }
	echo "Compiling pytorch3d $PYTORCH3D_REF for sm_$ARCH (takes a few minutes)..."
	uv pip install --python venv/bin/python ninja
	# CUDA >= 12.8 makes templated __global__ stubs file-local by default, which
	# leaves pytorch3d's pulsar renderer with undefined symbols at link time.
	NVCC_FLAGS='-static-global-template-stub=false' \
	PATH="$CUDA_HOME/bin:$PATH" CUDA_HOME="$CUDA_HOME" FORCE_CUDA=1 TORCH_CUDA_ARCH_LIST="$ARCH" \
		MAX_JOBS="${MAX_JOBS:-$(nproc)}" \
		uv pip install --python venv/bin/python --no-build-isolation \
		"pytorch3d @ git+https://github.com/facebookresearch/pytorch3d@$PYTORCH3D_REF"
fi
venv/bin/python -c 'import torch; assert torch.cuda.is_available(); x = torch.randn(8, 8, device="cuda"); (x @ x).sum().item(); from pytorch3d import _C; print("torch", torch.__version__, "+ pytorch3d run on", torch.cuda.get_device_name())'

CK=GVHMR/inputs/checkpoints
mkdir -p "$CK"
need=(
	"$CK/gvhmr/gvhmr_siga24_release.ckpt"
	"$CK/hmr2/epoch=10-step=25000.ckpt"
	"$CK/vitpose/vitpose-h-multi-coco.pth"
	"$CK/yolo/yolov8x.pt"
)
missing=0
for f in "${need[@]}"; do [ -f "$f" ] || missing=1; done
if [ "$missing" = 1 ]; then
	echo "Downloading model checkpoints from the GVHMR Google Drive folder..."
	uvx gdown --folder "$DRIVE_FOLDER" -O "$CK" || echo "gdown failed; download the folder by hand into $DIR/$CK"
fi

echo
status=0
for f in "${need[@]}"; do
	if [ -f "$f" ]; then echo "  ok       $f"; else echo "  MISSING  $f"; status=1; fi
done
for f in "$CK/body_models/smplx/SMPLX_NEUTRAL.npz" "$CK/body_models/smpl/SMPL_NEUTRAL.pkl"; do
	if [ -f "$f" ]; then echo "  ok       $f"; else echo "  MISSING  $f"; status=1; fi
done
if [ ! -f "$CK/body_models/smplx/SMPLX_NEUTRAL.npz" ] || [ ! -f "$CK/body_models/smpl/SMPL_NEUTRAL.pkl" ]; then
	cat <<EOF

The SMPL and SMPL-X body models need a (free, non-commercial) registration, so
they can't be downloaded by script:
  SMPL-X: https://smpl-x.is.tue.mpg.de/ -> "SMPL-X v1.1 (NPZ+PKL)"; copy
          SMPLX_{NEUTRAL,MALE,FEMALE}.npz to $DIR/$CK/body_models/smplx/
  SMPL:   https://smpl.is.tue.mpg.de/ -> "version 1.1.0 for Python 2.7 (female/male/neutral)".
          The "Python 2.7" is only its bundled loader; GVHMR reads the .pkl files itself.
          From its models/ folder, rename into $DIR/$CK/body_models/smpl/:
            basicmodel_neutral_lbs_10_207_0_v1.1.0.pkl -> SMPL_NEUTRAL.pkl
            basicmodel_m_lbs_10_207_0_v1.1.0.pkl       -> SMPL_MALE.pkl
            basicmodel_f_lbs_10_207_0_v1.1.0.pkl       -> SMPL_FEMALE.pkl
They stay on this machine; the website never ships them.
EOF
fi
exit $status
