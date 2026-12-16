"""Which muscles an exercise works, from the site's own exercise list."""

from __future__ import annotations

import json
import subprocess
from functools import cache
from pathlib import Path

LIST = Path(__file__).resolve().parents[3] / 'src' / 'lib' / 'data' / 'exercises.ts'


@cache
def exercises() -> dict[str, dict]:
	"""The entries of exercises.ts by id, retired ones included. Node reads the file as it is."""
	script = "import(process.argv[1]).then((m) => console.log(JSON.stringify(m.exercises)))"
	out = subprocess.run(['node', '-e', script, LIST.as_uri()], capture_output=True, text=True, check=True).stdout
	return {e['id']: e for e in json.loads(out)}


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


def worked(slug: str) -> dict[str, list[str]]:
	"""{'target': [...], 'secondary': [...]} as region names of the model."""
	if slug not in exercises():
		raise KeyError(f'{slug} is not an exercise of the site')
	e = exercises()[slug]
	main = [e['target'], *e.get('alsoTargets', [])]
	target = list(dict.fromkeys(r for n in main for r in (NECK[slug] if n == 'neck' and slug in NECK else _regions([n]))))
	return {'target': target, 'secondary': [s for s in dict.fromkeys(_regions(e['secondaryMuscles'])) if s not in target]}
