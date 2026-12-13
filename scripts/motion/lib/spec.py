"""Exercise motion specs: specs/<slug>.json, validated against specs/spec.schema.json."""

from __future__ import annotations

import json
from pathlib import Path

import jsonschema

ROOT = Path(__file__).resolve().parent.parent
SPECS = ROOT / 'specs'
SCHEMA = SPECS / 'spec.schema.json'


def load(slug: str) -> dict:
	path = SPECS / f'{slug}.json'
	if not path.exists():
		raise FileNotFoundError(f'no spec at {path}')
	spec = json.loads(path.read_text())
	validate(spec)
	if spec['slug'] != slug:
		raise ValueError(f"{path.name}: slug {spec['slug']!r} doesn't match the file name")
	return spec


def validate(spec: dict) -> None:
	jsonschema.validate(spec, json.loads(SCHEMA.read_text()))
	names = {p.get('name', p['type']) for p in spec.get('props', [])}
	for c in spec.get('contacts', []):
		if c['prop'] not in names:
			raise ValueError(f"{spec['slug']}: contact refers to unknown prop {c['prop']!r} (have {sorted(names)})")


def all_slugs() -> list[str]:
	return sorted(p.stem for p in SPECS.glob('*.json') if p.name != SCHEMA.name)
