# A new exercise, from a video to the site

The whole way, in the order that works. Setup (GPU host, purchased models) is in the [README](../README.md);
icons have [their own page](icons.md). `<slug>` is the id in `src/lib/data/exercises.ts`;
a new exercise needs its entry there and its text in `exerciseTexts.ts` first.

An hour or two per exercise at first; nine took one sitting once the tools below existed. Most of that time is
step 5. The machine does the rest.

```
 1 choose a clip ─ 2 download ─ 3 track ─ 4 measure ─ 5 author <─> look ─ 6 timing ─ 7 icon ─ 8 proof ─ 9 render ─ 10 review
      you           yt-dlp      GPU host                   laptop                             GPU host                 you
```

**Why not use the tracked motion directly?** One camera can't see the far arm, guesses depth, knows nothing
about the bar, and the person isn't perfect. So the clip gives us the poses, the path and the rhythm, and the
loop itself is written by hand in `lib/choreo.py`, with hands exactly on the bar and feet exactly on the floor.

`pnpm motion status` shows how far every exercise is; `--missing` also lists those without anything.

## 1. Choose a clip

Good enough beats pretty. In order of importance:

- The camera stands still and there is no cut during the reps. Logos and titles before and after don't matter.
- The whole body is in the picture, from the side (or straight on for raises to the side).
- Three or more full reps with the form we want to show. Watch the end positions: how deep, how high, where
  the weight goes. A clip with the wrong range is fine for rhythm; note down what to do differently.
- 720p is enough. Dark or busy backgrounds are fine as long as you can make out arms and weights.

Look at a contact sheet instead of scrubbing:

```sh
ffmpeg -i clip.mp4 -vf "fps=24/<seconds>,scale=-2:200,tile=8x3" -frames:v 1 sheet.jpg
```

Keep the list of picks, backups and notes in `motion-assets/TODO.md`. Filming it yourself is always an option
and often the best one (recording guide in the README).

## 2. Download

```sh
cd motion-assets/footage
yt-dlp --ignore-config --no-playlist -f 'bv*[height<=1080][ext=mp4]/bv*[height<=1080]/b' \
  --remux-video mp4 -o '<slug>.%(ext)s' 'https://youtu.be/<id>'
```

- `--ignore-config` matters: a personal yt-dlp config may send browser cookies, and accounts used that way can
  get blocked. No login is needed.
- YouTube counts requests per connection. At home its bot check ("Sign in to confirm you're not a bot") came after
  about three downloads and was gone some hours later. Leave a minute or two between clips and stop at the first
  refusal. Over a phone's connection nine in a row worked. Saving clips by hand works too.
- Footage is only measured. It stays in `motion-assets/` (gitignored) and nothing of it ships.

## 3. Track the person

```sh
pnpm motion track yt-<exercise>-1 --src motion-assets/footage/<slug>.mp4 --start 1.5 --end 10.4
```

Cut off logos, titles and standing around: they confuse the rep detection. Two to three minutes per clip on the
GPU host. Then look at `motion-assets/yt-<exercise>-1/gvhmr_overlay.mp4`: does the grey body follow the person?
What to expect:

- The limb turned away from the camera, hands, and anything behind plates or a bench is guesswork.
- Height drifts when plates hide the hips (hip thrust). Angles stay usable.

## 4. Measure the poses

```sh
pnpm motion measure yt-<exercise>-1 elbow_flexion
```

Prints both ends of two reps. Pick the metric that changes most (`lib/metrics.py`): `elbow_flexion` for presses,
curls and rows, `pelvis_height` for squats, `hip_flexion` for hinges and leg raises, `shoulder_elevation` for
raises. If it finds no reps, try another one.

Pitches are in the side plane: 0 straight up, 90 forward, 180 down, -90 backward. Positions are cm from the pelvis
(x to the body's left, y up, z forward). Use the arm that faces the camera and mirror it.

## 5. Write the motion

Three places, then a loop of solving and looking.

**`lib/choreo.py`**: a pose function of `s` (0 start, 1 turnaround) and an entry in `EXERCISES`. Copy the closest
exercise: there is one for standing, lying, hanging, kneeling, seated and supported on a bench. The building blocks:

| Call | What it does |
|---|---|
| `keys(s, a, b, c)` | a value that goes a, b, c from start to turnaround; smooth, never overshoots |
| `b.trunk(y, z, lean, spine, head, shrug, protract)` | pelvis position and the trunk's angles. Always first |
| `stand(b, x, turn, knee_out)`, `b.plant(side, ...)` | feet on the floor, or on something (`y`), heel up (`heel`) |
| `b.dangle(side, thigh, knee)`, `b.leg(...)` | legs in the air, or a foot anywhere |
| `grip(b, x, y, z, pole, thumb)` | both hands on a bar; `pole` is where the elbows point |
| `hang_y`, `hang_top` | bar height at straight arms, below or above the shoulders |
| `hang(b)`, `fold_arms(...)`, `b.arm(...)` | hanging dumbbells, arms from two angles, one arm anywhere |

Lengths are rig units; times `figure.UNIT` gives metres. Equipment keeps its real size, so a height that has to
match equipment is written as `metres / figure.UNIT`.

Things that cost time when forgotten:
- The shoulder twists badly when the elbow points the wrong way. If an armpit looks wrung out, change `pole`.
- Set something from the body when it has to follow the body (`b.joint('spine3')` plus an offset turned with the
  trunk, as in `goblet_squat`), not from numbers that happen to fit.
- A body held at one point moves around that point: solve the trunk once at zero, then shift it (`hip_thrust`).
- A foot rolling over its ball lifts the whole body by the ankle's path (`calf_raise`).
- If several body parts shouldn't move in step, give the exercise a timeline of its own (`lunge`).

**`specs/<slug>.json`**: equipment, contacts and checks. Checks say in numbers what good form is: depth, lockout,
arms straight, trunk still. Write them from the instructions on the site, not from what the motion happens to do.

| Equipment (`type`) | Placed from |
|---|---|
| `barbell` (`anchor`: `palms`, `upper_back`, `front_rack`), `dumbbell` (one per `side`, or one `upright`) | the hands, the back or the front of the shoulders, every frame |
| `bench` | under the back, along the body |
| `sloped_bench` | `slope_deg` rises towards the feet (negative: towards the head), `ends_m` from the pelvis, `seat_m`, `rollers` |
| `foot_bench`, `back_bench` | across, under one instep or under the shoulder blades (`shift_m`) |
| `step` (`height_m`), `mat` (`ends_m`) | under the balls of the feet, under the body |
| `bar`, `parallel_bars`, `lat_bar` + `seat`, `cable`, `cable_bar` | the hands |
| `towel` | under both heels; with `held` rolled up between the hands, which have to stay the same distance apart |
| `rings` (`bar_m`: height and depth of the bar) | the hands; the pose has to keep them at the length of the straps |
| `boots` | worn: the skeleton carries them. The feet have to be placed for their soles (`sole=soles.BOOT` in a `Track`, as for hiking) |
| `slope` (`slope_deg`, `height_m` under the pelvis, `ends_m`, `width`) | nowhere; its ends fade out |
| `treadmill` (`height_m` of the belt, `slope_deg`), `stairs` (`mode`: `flight` or `climber`; `tread_m`, `rise_m`, `height_m`, `at_m`, `turns`) | nowhere: the same measures as in the exercise's `Track` or `Gait` |
| `scull` | the feet and hands: a single scull, its oars turn about the locks of `lib/sculling.py` |
| `water` (`height_m`, `ends_m`, `width`; `flow_m`, `seconds`, `front_m`, `deep_m` for a swimmer, `gap_m` round a boat) | `author` works it out (`lib/water.py`: waves, foam, spray, bubbles; a minute or two) and keeps it as `water.npz`; `blender/water.py` draws it. It is shown slower than real, at 0.7 of its speed (`SLOW` in `lib/waves.py`), waves and drops with it; the body keeps its own pace |
| `stepper` | the feet; its arms turn about `STEPPER` in `lib/props.py` |
| `machine` (`mode`: `spin_bike`, `road_bike`, `air_bike`, `elliptical`; `turns`) | nowhere: these stand still and the body is fitted to them (`lib/cardio.py`) |

**Mat or no mat** (floor exercises only), so the list looks consistent:

- The worked muscles face the ceiling, or the person sits or lies on their back: with a `mat` (leg raise, crunch,
  Russian twist).
- The worked muscles face the floor: no mat, it would only cover what matters (plank, push-up).

`pad_gap_m` is the distance from joint to surface: 0.12 to 0.15 for a back, 0.03 for an instep.
New equipment needs an entry in three files: `specs/spec.schema.json`, `lib/props.py` (where it goes) and
`blender/equipment.py` (what it looks like). Use the purchased models (`Pack`) for machines, and `beam`, `tube`,
`rod` and `lathe` for simple shapes. No textures: four plain materials.

**Solve and look**, over and over:

```sh
pnpm motion author <slug> --no-preview            # a second; PASS or what is wrong
pnpm motion look <slug> --at 0,1 --contacts       # some 20 s; look.png and what touches what
pnpm motion look <slug> --views side --at 0,0.5,1 --zoom=-0.1,0.2,0.16    # a close-up
```

`--contacts` is the important one: it tells in centimetres how far skin sinks in, or what hovers within 2 cm.
Aim for 0 to 0.5 cm, up to 1 cm in a soft pad. Compare with a still of the clip at the same moment.
Order that converges fast: trunk and feet, then hands, then elbows, then `pad_gap_m`, then the bar's touch point.

## 6. Take the rhythm from the clip

Add the clip to `CLIPS` in `lib/timing.py`: clip, metric, how much slower than filmed, longest hold. Then:

```sh
pnpm motion timing && pnpm motion author <slug> --no-preview
```

Loops between 2.3 and 3.5 s read well. Working sets are too fast for a demonstration: 1.2 to 1.6 is normal.
A loop must never stand completely still; that is what made the first versions look cheap. Don't set speeds by hand
unless there is no clip.

Set the way back slower on its own with a pair, `(1.2, 1.6)`. An angle can fit while the hands or hips still rush: check their
speed too, and add the exercise to `CALM` if it jumps. Where the tracker loses a limb, follow it in the picture and save that as
a measure of its own (see `leg-curl-machine`).

Walking and running come from motion capture: `lib/strides.py` takes two strides of a recording (`TAKES`, CMU database, files in
`motion-assets/mocap/cmu/`), every joint with its own curve, left and right different, and keeps them in `strides.json`
(`uv run python -m lib.strides`). `_recorded()` in `lib/choreo.py` puts them on our body; a `Track` says how upright, how wide and on what ground. Motions put
together from published angles looked stiff next to them. Stairs still are: a `Gait`, for want of a recording with enough steps.
The soles roll over the ground (`lib/soles.py`), so that no foot slides.

Punches, kicks and jumps on the spot come the same way from pieces of recordings or of our own tracked clips: an entry in `MOVES` (`lib/moves.py`), then
`uv run python -m lib.moves <slug>`, and `_moved()` in `lib/choreo.py` puts it on our body; a `Stage` says what differs from the recording. A tracked jump has no usable
height: read from the pictures when the feet leave and land (`flights`), and the body falls freely in between.

Too fast for 30 frames a second (a jump rope turns 22 degrees in one)? `fps=60` on the `Exercise`, and `clock(seconds, 60)`. A rope also
gets a soft streak in the final look (`smear()` in `blender/equipment.py`); real motion blur makes it vanish.

Without a usable clip: `effort()` for reps that start with the work (curls, rows,
flyes), `lowering()` for those that start by giving way (squats, hinges). `tempo()` alone looks mechanical.

## 7. Icon

An entry in `ICONS` (`lib/icons.py`), then `pnpm motion icons <slug>`. See [icons.md](icons.md).

## 8. Proof the picture

```sh
pnpm motion render <slug> --proof      # under a minute, on the GPU host -> motion-assets/authored/proof/<slug>.jpg
```

Start and turnaround in the final look, on both page colours. The question is whether the **worked muscles** can be
seen all the time. If not, set a direction in `ANGLES` (`blender/studio.py`), in the same axes as the icon views.
Wrists and ankles are too small in a picture of the whole body: an entry in `CLOSE` there takes the camera to the joints named in it.
Which muscles light up comes from `target`, `alsoTargets` and `secondaryMuscles` in `exercises.ts`, as in the muscle map.

## 9. Render

```sh
pnpm motion render <slug> [<slug> ...]
```

About 0.7 s per frame, a minute per exercise, all on the GPU host. It writes the transparent WebM and the light and
dark MP4 for Safari, draws the icon and publishes everything to `static/fitness/motion/`. A dev server picks it up
at once; `pnpm deploy` ships it. Run `pnpm motion:test` before committing.

The GPU host also encodes; only the videos are copied back. To try other labels or encoding settings without
rendering again, fetch the frames with `--frames-only` first, then use `--encode-only`. After changing the body or shared equipment code:
render every exercise that uses it.

## 10. Review

Watch the loop on its page on the dev server, a few times in a row, at normal size. `authored/review.html` shows all
of them (in a browser; video players ignore the transparency). What the checks can't tell:

- Does it look like a person, or does everything start and stop at once?
- Is anything too fast, too deep, too wide? Those are one number each.
- Does skin fold or tear where a joint bends far?

A motion without footage of its own is `_derived(...)` and carries a red label until someone passes `reviewed=True`.

## What is where

| | |
|---|---|
| `motion-assets/TODO.md` | clips: picks, notes, what is done |
| `motion-assets/footage/` | downloaded or filmed clips |
| `motion-assets/yt-*/` | trimmed clip and tracked motion |
| `motion-assets/authored/<slug>/` | solved loop, stills, videos, icon |
| `motion-assets/ecorche/`, `equipment/` | purchased models (**never in git**), and `ecorche/backups/` |
| `static/fitness/motion/` | what the site shows |

All of `motion-assets/` and `static/fitness/motion/` is gitignored. Back up `motion-assets/` yourself: the code
alone can't bring back the models, the tracked clips or the rendered frames.
