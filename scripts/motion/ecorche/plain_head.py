"""Paint the head's part of the normal map flat, after skin.py has simplified its shape.

    python plain_head.py [build folder]
"""

import sys
from pathlib import Path

import cv2
import numpy as np

from segment import BUILD

folder = Path(sys.argv[1]) if len(sys.argv) > 1 else BUILD
img = cv2.imread(str(folder / 'normal.png'))
h, w = img.shape[:2]
mask = np.zeros((h, w), np.uint8)
uv = np.load(folder / 'head_uv.npz')['uv']
for t in np.round(uv * [w, -h] + [0, h]).astype(np.int32):
	cv2.fillConvexPoly(mask, t, 255)
mask = cv2.dilate(mask, np.ones((9, 9), np.uint8))
img[mask > 0] = (255, 128, 128)  # BGR: straight out
cv2.imwrite(str(folder / 'normal.png'), img)
print(f'{100 * (mask > 0).mean():.0f}% of the map is now flat')
