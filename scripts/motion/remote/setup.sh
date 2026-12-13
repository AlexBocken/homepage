#!/usr/bin/env bash
# One-time setup of GVHMR on the NVIDIA machine. Run it THERE (not on the laptop):
#
#   scp scripts/motion/remote/setup.sh gpu-box: && ssh gpu-box bash setup.sh
#
# Layout it creates (MOTION_GPU_DIR, default ~/motion-gpu):
#   GVHMR/        the upstream repo, checked out at GVHMR_REF
#   venv/         Python 3.10 (GVHMR's pytorch3d wheel is cp310-only), torch 2.3 + cu121
#   GVHMR.lock    the commit that was installed; pin GVHMR_REF to it once a clip works
#   jobs/<slug>/  per-clip work dirs (written by motion.py extract)
#
# Needs: git, uv, an NVIDIA driver new enough for CUDA 12.1. Re-running is safe.
set -euo pipefail

DIR="${MOTION_GPU_DIR:-$HOME/motion-gpu}"
GVHMR_REF="${GVHMR_REF:-main}"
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
# requirements.txt pulls torch from the cu121 index; let uv pick across indexes.
uv pip install --python venv/bin/python --index-strategy unsafe-best-match -r GVHMR/requirements.txt
uv pip install --python venv/bin/python -e GVHMR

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
