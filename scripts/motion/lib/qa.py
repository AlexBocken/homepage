"""Check a cleaned clip against its spec. Every check reports its value, never just pass/fail."""

from __future__ import annotations

import numpy as np

from . import ground, metrics, props, skeleton

# Checks every clip gets unless its spec states the same metric itself.
DEFAULT_CHECKS = [
	{'metric': 'seam_ratio', 'max': 2.5, 'level': 'warn',
		'why': 'The loop seam is no bigger than an ordinary frame step'},
	{'metric': 'seam_root_cm', 'max': 1.5, 'level': 'warn', 'why': 'The body does not jump at the loop seam'},
	{'metric': 'seam_jump_mm', 'max': 1.5, 'level': 'warn', 'why': 'No joint jumps where the loop closes or a mirrored rep begins'},
	{'metric': 'fk_error_cm', 'max': 1.0,
		'why': "Our forward kinematics reproduces SMPL-X's joints (skipped for synthetic clips)"},
	{'metric': 'reach_miss_cm', 'max': 0.5,
		'why': 'Hands and feet can reach where the choreography puts them (authored loops only)'},
	{'metric': 'penetration_cm', 'max': 2.0, 'level': 'warn', 'why': 'Nothing sinks into the floor'},
]


def scalars(local_q, root_pos, joints, fps: float, contacts: np.ndarray) -> dict[str, float]:
	seam = metrics.loop_seam(local_q, root_pos)
	return {
		'foot_slide_cm': ground.foot_slide_cm(joints, contacts) if contacts.any() else 0.0,
		'penetration_cm': float(max(0.0, -joints[..., 1].min()) * 100.0),
		'seam_deg': seam['seam_deg'],
		'seam_ratio': seam['seam_deg'] / max(seam['step_p95_deg'], 0.5),
		'seam_root_cm': seam['seam_root_cm'],
		'jerk': metrics.jerk(joints, fps),
		'duration_s': len(joints) / fps,
	}


def _value(name: str, agg: str | None, series: dict, scalar: dict) -> float:
	if name in scalar:
		return float(scalar[name])
	if name not in series:
		series[name] = metrics.series(series['__joints__'], name)
	s = series[name]
	return float(metrics.summarize(s)[agg or 'max']) if agg != 'value' else float(s.mean())


def evaluate(spec: dict, local_q, root_pos, rest_joints, fps: float, contacts: np.ndarray,
		placed: list[dict], extra: dict | None = None) -> dict:
	joints, _ = skeleton.fk(local_q, root_pos, rest_joints)
	series = metrics.all_series(joints)
	series['__joints__'] = joints
	scalar = scalars(local_q, root_pos, joints, fps, contacts)
	scalar.update(extra or {})

	checks = list(spec.get('checks', []))
	stated = {c['metric'] for c in checks}
	checks += [c for c in DEFAULT_CHECKS if c['metric'] not in stated]

	results = []
	for c in checks:
		if c['metric'] in ('fk_error_cm', 'reach_miss_cm', 'seam_jump_mm') and c['metric'] not in scalar:
			continue
		try:
			v = _value(c['metric'], c.get('agg'), series, scalar)
		except KeyError as e:
			results.append({**c, 'status': 'fail', 'value': None, 'error': str(e)})
			continue
		ok = ('min' not in c or v >= c['min']) and ('max' not in c or v <= c['max'])
		results.append({**c, 'value': round(v, 3), 'status': 'pass' if ok else c.get('level', 'fail')})

	for c in spec.get('contacts', []):
		d = props.contact_distance_cm(c, placed, joints)
		p95 = float(np.percentile(d, 95))
		ok = p95 <= c['max_cm']
		results.append({
			'metric': f"contact:{c['joint']}->{c['prop']}", 'agg': 'p95', 'max': c['max_cm'],
			'value': round(p95, 2), 'status': 'pass' if ok else c.get('level', 'fail'),
			'why': f"{c['joint']} stays on the {c['prop']}",
		})

	statuses = [r['status'] for r in results]
	verdict = 'fail' if 'fail' in statuses else 'warn' if 'warn' in statuses else 'pass'
	summary = {k: metrics.summarize(v) for k, v in series.items() if k != '__joints__' and not k.endswith(('_l', '_r'))}
	return {
		'slug': spec['slug'],
		'verdict': verdict,
		'checks': results,
		'scalars': {k: round(float(v), 3) for k, v in scalar.items()},
		'series': {k: {a: round(x, 2) for a, x in s.items()} for k, s in summary.items()},
	}
