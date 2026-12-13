# Exercise motion pipeline

Filmed exercise clip → clean, seamlessly looping, QA-checked motion on the SMPL-X
body skeleton → preview video + `motion.glb`. This is phase 1 of the exercise
animations. Phase 2 moves this motion onto our own character, and phase 3 shows it
in a 3D viewer on the site.

```
pnpm motion ingest  <slug> --src clip.mp4 [--start s] [--end s] [--mirror]
pnpm motion extract <slug>      # GVHMR on the GPU host        -> gvhmr.npz
pnpm motion clean   <slug>      # smooth, ground, IK, cut loop -> motion.npz, props.json, cut.json
pnpm motion qa      <slug>      # spec checks                  -> qa.json   (exit 1 on fail)
pnpm motion preview <slug>      # Blender + ffmpeg             -> preview.mp4, contact.png, motion.glb
pnpm motion all     <slug>      # extract .. preview  (--skip-extract to reuse gvhmr.npz)
pnpm motion synth   <slug>      # synthetic gvhmr.npz, no GPU or clip needed (squat only)
pnpm motion check-specs
pnpm motion:test
```

Everything a stage writes goes to `motion-assets/<slug>/` at the repo root
(gitignored). The specs and code are tracked.

## Stages

| Stage | Where | What it does |
|---|---|---|
| ingest | laptop | Trims and rescales the clip to 30 fps, at most 1920 px. |
| extract | GPU host | Runs GVHMR with a static camera (`-s`), and writes SMPL-X parameters in its gravity-aligned world (+Y up). It also writes SMPL-X's own joint positions (`joints_check`), so `clean` can prove its forward kinematics matches (`fk_error_cm` in QA). |
| clean | laptop | 1. Resamples to 30 fps.<br>2. Smooths with Savitzky–Golay over sign-consistent quaternions, so depth is kept.<br>3. Turns the body to face +Z, puts the floor at y = 0 and centres the clip.<br>4. Detects planted feet, with debouncing, and fixes drift twice: a root shift removes drift shared by the whole body, then two-bone leg IK removes per-leg jitter.<br>5. Splits the clip into reps on the spec's driver metric, picks the most typical rep, and blends the loop seam. |
| qa | laptop | Runs the spec's checks plus the defaults (seam, root jump, floor penetration, FK error) and reports each value. Contacts are checked as the 95th-percentile distance from the joint to the prop. |
| preview | laptop | Headless Blender (Workbench, so it works without a GPU context) renders a capsule mannequin with the props, one render per view in the spec. It also exports `motion.glb`: armature + mannequin + props, with the animation. |

Conventions:
- Coordinates are SMPL/glTF: metres, +Y up, the body faces +Z, and its left is +X.
- Quaternions are stored as (x, y, z, w).
- `local_q[:, 0]` is the global orientation.
- `root_pos` is the pelvis joint's world position.

## Specs

`specs/<slug>.json` holds everything the pipeline needs that the clip itself
doesn't tell it, validated by `specs/spec.schema.json`:
- views
- ground mode (`feet`, or `lowest` for a dead hang)
- props and how they're anchored (`barbell` on `palms` or `upper_back`, a fixed `bar`, `bench`, `cable` per side)
- contacts
- the cycle (`rep` with a driver metric and start extreme, or `hold`)
- checks on any metric in `lib/metrics.py`, or on the scalars `foot_slide_cm`, `seam_ratio`, `seam_root_cm`, `penetration_cm`, `duration_s`, `jerk` and `rep_count`

The `slug` is the internal id from `src/lib/data/exercises.ts`.

## GPU host setup (once)

GVHMR needs CUDA, and this laptop has none. On the NVIDIA machine:

```sh
scp scripts/motion/remote/setup.sh gpu-box: && ssh gpu-box bash setup.sh
```

The script:
- clones GVHMR into `~/motion-gpu` (override with `MOTION_GPU_DIR`)
- creates a Python 3.10 venv with torch 2.3 + cu121
- fetches the checkpoints from GVHMR's Google Drive folder with `gdown`
- records the installed commit in `GVHMR.lock`

Once a clip works, pin that commit with `GVHMR_REF=<sha>`.

The **SMPL and SMPL-X body models need a free registration** and have to be placed
by hand (the script prints where). For SMPL, take "version 1.1.0 for Python 2.7
(female/male/neutral)". The Python 2.7 label is only about its bundled loader:
rename `basicmodel_{neutral,m,f}_lbs_10_207_0_v1.1.0.pkl` to
`SMPL_{NEUTRAL,MALE,FEMALE}.pkl`. For SMPL-X, take "SMPL-X v1.1 (NPZ+PKL)" and use
the `SMPLX_*.npz` files. Their licence is non-commercial. They stay on the
GPU host and are only used to estimate joint rotations: the site never ships SMPL
meshes or weights, and phase 2 retargets onto our own CC0 MPFB2 character.

Then, in the repo's `.env`:

```sh
MOTION_GPU_HOST=gpu-box        # an ssh alias with key auth
MOTION_GPU_DIR=~/motion-gpu    # optional
```

## Recording guide

How good the source clip is limits how good everything after it can be.

- **Camera:** on a tripod, completely still, at hip height, 3–4 m away. GVHMR runs
  in static-camera mode. A handheld phone ruins the world trajectory.
- **Framing:** the whole body *including the feet*, plus the equipment, in frame
  the whole time, with some margin. Landscape for standing exercises.
- **Angle:** the view named first in the spec, usually from the **side**. Film the
  cable crossover from **45° in front**.
- **Video:** 1080p or better, 30 or 60 fps, even light, no backlight from a window.
- **Clothing:** fitted, contrasting with the background. No baggy hoodie: joints
  have to be visible.
- **Take:** stand still for 1 s, do **3 slow, strict reps**, then stand still for 1 s.
  The pipeline picks the most typical rep, so one imperfect rep is fine. Plank:
  hold still for 10 s.
- **One exercise per clip.** Trim with `--start/--end` instead of re-filming.

## Review

`contact.png` (8 frames × every view) together with `qa.json` is what a reviewer,
human or Claude, judges. For now, ask Claude in a session to review a slug; it
writes `motion-assets/<slug>/review.md`. Later this becomes a Claude API call in a
batch step.
