"""Which muscles an exercise works, from the site's own exercise list."""

from __future__ import annotations

import re
from pathlib import Path

EXERCISES = Path(__file__).resolve().parents[3] / 'src' / 'lib' / 'data' / 'exercises.ts'

# Names in exercises.ts that aren't a region of the model (ecorche/muscles.py: GROUPS).
ALIASES = {
	'rhomboids': ('traps',),  # under the trapezius: light what covers them
	'core': ('abdominals', 'obliques'),
	'spine': ('erector spinae',),
	'shoulders': ('anterior deltoids', 'lateral deltoids', 'rear deltoids'),
	'deltoids': ('anterior deltoids', 'lateral deltoids', 'rear deltoids'),
	'quads': ('quadriceps',),
	'chest': ('pectorals',),
	'grip': ('forearms',),
	'achilles tendon': ('calves',),
}


def _regions(names) -> list[str]:
	return [r for n in names for r in ALIASES.get(n, (n,))]


def worked(slug: str) -> dict[str, list[str]]:
	"""{'target': [...], 'secondary': [...]} as region names of the model."""
	m = re.search(rf"id: '{re.escape(slug)}',(.*?)instructions:", EXERCISES.read_text(), re.S)
	if not m:
		raise KeyError(f'{slug} is not in {EXERCISES.name}')
	target = _regions(re.findall(r"target: '([^']+)'", m[1]))
	listed = re.search(r'secondaryMuscles: \[(.*?)\]', m[1], re.S)
	secondary = _regions(re.findall(r"'([^']+)'", listed[1] if listed else ''))
	return {'target': target, 'secondary': [s for s in secondary if s not in target]}
