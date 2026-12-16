"""Which muscles an exercise works, from the site's own exercise list."""

from __future__ import annotations

import json
import re
from pathlib import Path

DATA = Path(__file__).resolve().parents[3] / 'src' / 'lib' / 'data'
EXERCISES = DATA / 'exercises.ts'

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
	'cardiovascular system': (),  # no muscle to colour: what else it works is shown
}


# The site's data knows one 'neck' and means the muscle at its side. These work the back of the neck, or both.
NAPE = ('nape', 'deep nape')
NECK = {
	'forward-flexion-neck-stretch': NAPE,
	'front-and-back-neck-stretch': ('neck', *NAPE),
	'seated-flexion-extension-neck': ('neck', *NAPE),
}


def _regions(names) -> list[str]:
	return [r for n in names for r in ALIASES.get(n, (n,))]


def _block(text: str, slug: str, indent: str) -> str | None:
	# On one line, or over several: without the first, a short entry would run on into the next ones.
	key = rf"^{indent}'{re.escape(slug)}': \{{"
	m = re.search(key + r'(.*)\},?$', text, re.M) or re.search(key + rf'\n(.*?)^{indent}\}}', text, re.S | re.M)
	return m and m[1]


def _scraped(slug: str) -> tuple[list[str], list[str]]:
	"""An exercise that is only in the ExerciseDB data, with the site's corrections (exerciseOverrides.ts)."""
	ours = _block((DATA / 'exerciseOverrides.ts').read_text(), slug, '\t') or ''
	if "target: '" in ours:
		listed = re.search(r'secondaryMuscles: \[(.*?)\]', ours, re.S)
		return re.findall(r"target: '([^']+)'", ours), re.findall(r"'([^']+)'", listed[1] if listed else '')
	record = re.search(rf"^\t'(exr_\w+)': *'{re.escape(slug)}',", (DATA / 'exercisedb-map.ts').read_text(), re.M)
	if not record:
		raise KeyError(f'{slug} is not an exercise of the site')
	raw = next(e for e in json.loads((DATA / 'exercisedb-raw.json').read_text())['exercises'] if e['exerciseId'] == record[1])
	simple = dict(re.findall(r"^\t'([A-Z][A-Z ()-]+)': '([^']+)'", (DATA / 'muscleMap.ts').read_text().split('MUSCLE_NAME_MAP')[1].split('};')[0], re.M))
	named = lambda key: [simple.get(m, m.lower()) for m in raw.get(key) or []]
	return named('targetMuscles'), named('secondaryMuscles')


def worked(slug: str) -> dict[str, list[str]]:
	"""{'target': [...], 'secondary': [...]} as region names of the model."""
	m = re.search(rf"id: '{re.escape(slug)}',(.*?)instructions:", EXERCISES.read_text(), re.S)
	if m:
		listed = re.search(r'secondaryMuscles: \[(.*?)\]', m[1], re.S)
		main, others = re.findall(r"target: '([^']+)'", m[1]), re.findall(r"'([^']+)'", listed[1] if listed else '')
	else:
		main, others = _scraped(slug)
	target = list(dict.fromkeys(r for n in main for r in (NECK[slug] if n == 'neck' and slug in NECK else _regions([n]))))
	return {'target': target, 'secondary': [s for s in dict.fromkeys(_regions(others)) if s not in target]}
