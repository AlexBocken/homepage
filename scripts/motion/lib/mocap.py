"""Reads a recording of the CMU Graphics Lab motion capture database (ASF skeleton, AMC frames): where every joint is and how its
bone is turned, in metres, +Y up."""

from __future__ import annotations

from pathlib import Path

import numpy as np
from scipy.spatial.transform import Rotation

METRES = 0.0254 / 0.45  # the files are in inches, scaled by 0.45


class Skeleton:
	def __init__(self, path: Path):
		self.bones, self.parent, part, bone = {}, {}, None, None
		for line in path.read_text().splitlines():
			w = line.split()
			if not w or w[0].startswith('#'):
				continue
			if w[0].startswith(':'):
				part = w[0]
			elif part == ':bonedata':
				if w[0] == 'begin':
					bone = {'dof': []}
				elif w[0] == 'end':
					self.bones[bone['name']] = bone
				elif w[0] in ('name', 'dof'):
					bone[w[0]] = w[1] if w[0] == 'name' else w[1:]
				elif w[0] in ('direction', 'axis'):
					bone[w[0]] = np.array(w[1:4], float)
				elif w[0] == 'length':
					bone['length'] = float(w[1])
			elif part == ':hierarchy' and w[0] not in ('begin', 'end'):
				self.parent |= {child: w[0] for child in w[1:]}


def read(asf: Path, amc: Path) -> dict[str, np.ndarray]:
	"""Per bone its far end 'name' (T, 3) and its turn from the rest pose 'name.q' (T, 4); 'root' is the pelvis."""
	s = Skeleton(asf)
	frames, now = [], None
	for line in amc.read_text().splitlines():
		w = line.split()
		if len(w) == 1 and w[0].isdigit():
			frames.append(now := {})
		elif now is not None and len(w) > 1:
			now[w[0]] = [float(x) for x in w[1:]]
	of = lambda name: np.array([f[name] for f in frames])
	root = of('root')
	out = {'root': root[:, :3] * METRES}
	turn = {'root': Rotation.from_euler('xyz', root[:, 3:], degrees=True)}
	for name in s.parent:  # parents come first in the files
		b = s.bones[name]
		c = Rotation.from_euler('xyz', b['axis'], degrees=True)
		angles = np.zeros((len(frames), 3))
		if b['dof']:
			angles[:, ['rx', 'ry', 'rz'].index(b['dof'][0]) if len(b['dof']) == 1 else [['rx', 'ry', 'rz'].index(d) for d in b['dof']]] = of(name) if len(b['dof']) > 1 else of(name)[:, 0]
		p = s.parent[name]
		turn[name] = turn[p] * c * Rotation.from_euler('xyz', angles, degrees=True) * c.inv()
		out[name] = out[p] + turn[name].apply(b['direction'] * b['length'] * METRES)
	return out | {f'{k}.q': v.as_quat() for k, v in turn.items()}
