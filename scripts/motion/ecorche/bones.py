"""Write the character's skeleton for the Blender skinning step -> motion-assets/ecorche/build/bones.npz"""

import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve()
sys.path.insert(0, str(HERE.parents[1]))

from lib import character, figure  # noqa: E402

out = HERE.parents[3] / 'motion-assets' / 'ecorche' / 'build'
out.mkdir(parents=True, exist_ok=True)
np.savez(out / 'bones.npz', names=np.array(character.BONE_NAMES), parents=np.array(character.BONE_PARENTS),
	rest_joints=character.HEADS * character.METRES, tails=character.TAILS * character.METRES,
	metres=character.METRES, floor=figure.MODEL_FLOOR)
