# Exercise icons: how to get a good one

The lists show a flat figure with its equipment in the site's blue, at 56 px. `pnpm motion icons <slug>`
draws it from the exercise's loop in a few seconds, without the GPU host. Almost everything is automatic;
what is left is one entry per exercise in `ICONS` (`lib/icons.py`) and a look at the result. This page is
about that entry.

An icon is a logo, not an instruction. It may exaggerate, leave things out and show a pose no frame of the
video has. The videos never change because of it.

## The steps

1. The loop has to exist: `pnpm motion author <slug>`.
2. Add an entry to `ICONS`. Start from the closest exercise in the table below.
3. `pnpm motion icons <slug>`. It prints PASS or what got lost.
4. Look at it, at 56 px and next to its neighbours in the list, in both themes (`/fitness/exercises` on the
   dev server). A big preview flatters; the small one decides.
5. Not right? Change the view first, then the moment, then the exaggeration. Two or three variants side by
   side are quicker than thinking about it.

`tests/test_icons.py` fails when an exercise has no entry.

## What to decide, in order of effect

### View

`view` is the direction to the camera in Blender's axes: the body faces -Y, its left is +X, up is +Z.

| Shape of the exercise | View | Examples |
|---|---|---|
| Symmetrical, bar across the body | front, `(0, -1, 0.04..0.10)` | squat, deadlift, overhead press, shrug |
| Lying or bent over | from the side with a little front, `(1, -0.35..-0.75, 0.12..0.25)` | bench presses, Romanian deadlift |
| Arms work in front of the body | 3/4 front, `(0.6, -1, 0.10)` | all curls, bent-over row |
| The outline from the side is the point | exact side, `(1, 0, 0.03)` | chin-up |
| The back works | 3/4 back, `(0.55, 1, 0.10)` | lat pulldown |

- A bar seen end-on disappears. Turn the camera until it shows between the plates.
- Keep the camera low (z up to 0.12). Higher only for someone lying down.
- A far limb that peeps out as a sliver looks like dirt: turn fully to the side, or far enough to show it properly.

### Moment

`at` is s on the way out (0 start, 1 turnaround), or `{'frame': n}`. The turnaround is usually right.
Exceptions: curls at 0.75 (the forearm is still clear of the chest), overhead press near lockout, pulls
where the elbow makes the shape that tells the exercise apart.

### How much of the body

Legs that only stand there waste the space. `'cut'` ends the figure at a height in metres: 0.93 is the waist
(curls, presses), 0.72 mid-thigh (anything held at arm's length, like shrugs). The frame then fits what is
left. Seated, the same place on the body is lower: the pulldown uses 0.62.
`'top'` does the opposite and starts the picture at a height: the calf raise shows only the legs (0.95).

### Exaggeration

| Option | For | Value that works |
|---|---|---|
| `bar` | barbell or rig bar thickness | 2.2 to 2.6; 4.2 when it is seen end-on |
| `plates_at`, `end`, `thick` | plates closer in, short ends, thick plates | use `FRONT` and `ANGLED` |
| `plate` | smaller plates, when they hide the body (hip thrust) | 0.7 |
| `dumbbell` | dumbbell size | 1.35 with a cropped body, else 1.5 (default) |
| `cable` | cable thickness | 6 to 7, or it vanishes |
| `grow` | handles and lat bar, metres added all round | 0.012 to 0.016 |
| `shorten` | a cable bar that covers the arm behind it | 0.62 |
| `traps` | the slope from neck to shoulder, metres | 0.13 |
| `bench_length` | turns a bench that stands across to show its long side | 0.55 |
| `rig_width` | pull-up bar length | 0.8 |

### What to leave out

`hide` takes name prefixes, `keep` makes exceptions. Machines go down to what the hands, seat and cable
need: the pulldown is a bar and its cable, the dips are two handles. `'fit': 'body'` with a `margin` of 1.35
to 1.75 frames the body and lets cables run out of the picture.

For wrists and feet the whole body is too much: `'only': ['left arm']` leaves a lone limb (names as in `PARTS`), and `'ahead'` starts the
picture that many metres in front of the body's middle, for outstretched legs.

Object names come from `blender/equipment.py`. The rig is `RIG`; the towers are `tower*`, `low*`,
`cable_<side>*`; the pulldown is `lat_*`; the dip station `dip_*`.

### Pose

`'tuck': True` bends the knees of a body hanging from a bar. With straight legs it looks like someone
standing behind a fence. Other poses can be added the same way (`tucked()` in `lib/icons.py`).

### Telling two exercises apart

If two icons could be swapped without anyone noticing, find what really differs and turn the camera to it.
Pull-up: flat and wide, from the front. Chin-up: from the side, elbow at a right angle. Hammer curl: the
dumbbells stand upright. Close-grip bench: turned until both hands and the short piece of bar between them show.

## The checks

They compare the icon with the 3D render and report parts that got lost.

| Message | Usual cause | Fix |
|---|---|---|
| `bar: only n% of it is drawn`, `piece of the bar missing` | gaps from hand, plate and body eat it from all sides | `'join': True`, thicker `bar`, turn the camera |
| `plates` with a ring or crescent in the middle | the gap around the bar's end | `'join': True` (in `ANGLED`) |
| `left arm`, `head` | hidden behind equipment or another limb | turn the camera; another moment |
| `right leg` or another far limb | only a sliver is visible | look; if it is fine, list it in `'ok'` |
| `piece of equipment missing` | too thin to survive | `grow`, `cable`, or `hide` it |

`'ok'` means somebody looked and it is fine. A PASS only says that nothing is missing, not that it looks good.

## Why it works the way it does

These were tried and were worse. Don't go back to them without a reason.

- **The gap follows the depth of the 3D render.** Wherever something stands more than 7 cm clear in front of
  something else, the part behind ends 17 px (of 1024) early. The gap swells and runs out by itself, and that is
  what makes the figure look alive. Gaps of constant width drawn along clean outlines looked dead.
- **The outline is the body's own, muscle and all.** Smoothing every limb's outline, or redrawing the figure from
  simple shapes, gave cleaner lines and lost the athletic look: the squat's V-shaped torso, the calves.
- **Hands count as 14 cm closer to the camera,** but only against equipment. Otherwise hand and bar cut each
  other to pieces; against their own forearm the step would cut the hands off.
- **No shading, no highlighted muscles.** Both turn to mush at 56 px.
- **Two masks, coloured by the site.** One file serves both themes, and the blue is the site's `--color-primary`.

Constants that were tuned by eye: `GAP`, `STANDS_CLEAR` and `HANDS` in `lib/icons.py`; 26 smoothing rounds,
4 mm of extra flesh and 12 mm more on the arms in `blender/icon.py`.
