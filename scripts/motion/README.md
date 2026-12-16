# Exercise motion pipeline

- **[A new exercise, from a video to the site](docs/new-exercise.md)**: start here. The whole workflow, step by step.
- **[Exercise icons](docs/icons.md)**: how to get a good one, and what not to try again.

This page is the reference: every command, how the parts work, and the one-time setup.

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
pnpm motion author  <slug|all>  # hand-authored loops (lib/choreo.py), no clip needed -> authored/<slug>/
pnpm motion status  [--missing]  # every exercise and how far it is: on the site, built, tracked, only a clip
pnpm motion track   <name> --src clip.mp4     # a reference clip: trim it and track the person -> <name>/gvhmr.npz
pnpm motion measure <name> <metric>           # the poses at both ends of a rep in a tracked clip
pnpm motion timing              # the speed of each rep from the tracked clips -> lib/timing.json
pnpm motion look    <slug> [--contacts]       # stills while working on a loop, and what touches what -> look.png
pnpm motion render  <slug|all>  # final look, transparent background, on the GPU host -> authored/<slug>/render.webm
pnpm motion render  <slug> --proof            # two frames of it, to judge light and camera
pnpm motion icons   [slug...]   # flat icons for the site's lists
pnpm motion publish             # copy finished loops and icons to static/fitness/motion/
pnpm motion body               # rebuild the character from the ecorche model -> ecorche/build/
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

## Authored loops and the character

`author` doesn't clean a clip. It builds the loop from key poses in `lib/choreo.py`,
measured from GVHMR estimates of reference clips. `lib/rig.py` solves arms and legs
exactly, so hands stay on the bar and planted feet stay put. Output goes to
`motion-assets/authored/<slug>/`, next to a filmed version, not over it.

The character is Chris Fischer's "Male Ecorche" (purchased; keep the files out of git).
Its OBJ and `diffuse.jpeg` belong in `motion-assets/ecorche/`, which is gitignored.
`pnpm motion body` turns them into `ecorche/build/`:
- `ecorche/segment.py` and `muscles.py` split the body into the site's muscle groups, from
  the flat colours of the texture -> `muscles.png`, an index map.
- `blender/skin.py` reduces the mesh to 50k triangles, skins it and bakes a normal map.
  It also gives it a plain mannequin head, a flat shape for each glute (blended in as the hip
  bends, videos only) and elbows with a sharp crease inside and a round outside.
- `ecorche/plain_head.py` clears the head's baked detail.
- `blender/fine.py` -> `fine.blend`: the same body with all of the original's 650k triangles. The studio render shows this
  one; it lies on the skinned body, which does the bending. Its muscles are coloured by the mesh itself, with sharp edges at
  any size. Without the file the skinned body is shown.

Equipment: `blender/equipment.py` fits the machines of `motion-assets/equipment/source/equipment.blend`
(gitignored, textures unused) to the body: bench with rack, lat pulldown, dip station, dumbbells and
cable towers. The barbell, the pull-up rig, the sloped benches, step and mat are modelled in code. Without that file the preview
falls back to plain shapes.

The bikes and the elliptical are in `cardio.blend` next to it: `blender/cardio_pack.py` makes it from the downloaded models in
`motion-assets/equipment/unpacked/`, `lib/cardio.py` holds their measures and solves their levers and rods.
Likewise `boots.blend`, the hiking boots: `blender/boots.py` makes it, `lib/soles.py` has their measures and how soles roll.

`lib/figure.py` holds its joints and `HEIGHT` (1.85 m; equipment keeps its real size).
`lib/character.py` adds twist and elbow helpers and gripping fingers. The highlighted muscles are
`target` with any `alsoTargets` (the site's blue) and `secondaryMuscles` (a lighter blue) from `src/lib/data/exercises.ts`, which
`lib/muscles.py` reads with `node`.

`render` is the final look (`blender/studio.py`): a white floor and surroundings light the
body but are hidden from the camera, so it floats on a transparent background. The laptop
builds the scenes, and Cycles renders them on the GPU host (`sudo pacman -S blender` there).
`ANGLES` sets the camera where the default view hides the working muscles. Next to `render.webm`
it writes `render-light.mp4` and `render-dark.mp4` for Safari, which doesn't reliably show
transparent WebM: the same frames on the page colours of `app.css` (`--color-bg-primary`). Check the clips in
a browser with `authored/review.html`: video players ignore the transparency.

**Many at once.** `pnpm motion bulk add all` (or some slugs) fills a work list, `pnpm motion bulk work` starts a worker that takes one loop after
the other until it is empty, and `bulk status` shows where it stands. Start as many as fit in the GPU's memory (three at 4K in 8 GB), also
for further machines and while others are at work: `MOTION_GPU_HOST=other pnpm motion bulk work --blender '~/path/to/blender'`. Every machine
needs the same version of Blender. Frames are 2160 px and stay on the machine that made them (`~/motion-gpu/bulk/<slug>`, about 100 GB for
all); the videos for the site are scaled down to 1080, and `render-4k.webm` with `render-4k-light.mp4` and `-dark.mp4` keep the full size, for the full-screen view on the site. Stopped halfway, a loop goes on with its next frame.

**Icons.** `pnpm motion icons [slug...]` draws the flat icon the exercise lists show: `blender/icon.py` renders
which part each pixel shows and its depth, and `lib/icons.py` cuts a gap wherever something stands clear in
front of something else. `ICONS` there holds the view, the moment and what is exaggerated; a new exercise
needs an entry. The checks compare the icon with the render and report what got lost (a bar eaten by the gaps
around it, say). They can't tell whether it looks good. The file is a sprite of two masks, figure and
equipment, which the site colours per theme.

**On the site.** `render` draws the icons too and ends with `publish`: every reviewed loop is copied to `static/fitness/motion/`
(gitignored; `scripts/deploy.sh` ships it with the rest of `static/`). The exercise pages show whatever is
there: `virtual:exercise-motion` (vite.config.ts) lists the folder with content hashes, so a re-rendered
loop gets a new URL and no list has to be kept. After a fresh clone, `pnpm motion publish` fills the folder
again from `motion-assets/authored/`. WebKit gets the MP4s, everyone else the WebM
(`src/lib/fitness/exerciseMotion.ts`).
The icons go there as one file, `icons.svg`: `publish` traces them (needs `potrace`), so a list of all exercises asks for one
small file instead of hundreds, and the server writes the first rows' outlines into the page itself.

**Derived loops.** Those made with `_derived` in `lib/choreo.py` vary another exercise's motion
by hand, with no footage behind them. Their videos carry the label "ARTIFICIAL MOTION - NEEDS
REVIEW" until the entry gets `reviewed=True`; then `pnpm motion render <slug>`
writes clean videos (`--encode-only` if the frames were fetched with `--frames-only`).

**Timing.** `pnpm motion timing` measures how fast each rep moves in its tracked clip (`CLIPS` in
`lib/timing.py`) and writes `lib/timing.json`: s is solved so that the same joint angle moves at the
same speed in our body. Derived exercises use the pace of the one they come from. The squats keep the
curve of every joint over two filmed reps (`lib/reps.py`, stored in `lib/reps.json`), because one s for the whole
body makes it stop dead at the bottom. The lunge has a
timeline of its own in `choreo.py`, because hips, feet and trunk don't move in step there. A breath
and a slightly trailing head keep the body from freezing between reps.

## Specs

`specs/<slug>.json` holds everything the pipeline needs that the clip itself
doesn't tell it, validated by `specs/spec.schema.json`:
- views
- ground mode (`feet`, or `lowest` for a dead hang)
- props and how they're anchored (the table in [docs/new-exercise.md](docs/new-exercise.md))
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
MOTION_RENDER_WORKERS=2        # optional: Blender processes that share the GPU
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
