"""Synthesize seamless olive cotton and oatmeal knit tiles using NumPy and Pillow.

Run python3 tools/walnut_weave.py "$BUILD/cloth" before walnut_cloth.py.
"""

import argparse
from pathlib import Path

import numpy as np
from PIL import Image

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('output', type=Path, help='Directory for the maps consumed by walnut_cloth.py')
root = parser.parse_args().output
root.mkdir(parents=True, exist_ok=True)


def gradient(height, axis):
    # Wrap both directions so tangent-space normals tile at the texture edge.
    return (np.roll(height, 1, axis) - np.roll(height, -1, axis)) * 0.77


size = 256
y, x = np.mgrid[0:size, 0:size] * (2 * np.pi / size)
rng = np.random.default_rng(20261219)
for name, base, H, V, N in [('olive', [85, 93, 63], 19, 39, 64), ('oat', [209, 190, 161], 12, 27, 40)]:
    fuzz = rng.standard_normal(x.shape)
    seam = np.cos(H * y + 0.11 * np.sin(6 * x) + 0.1 * np.sin(9 * y + x))
    welt = np.cos(V * x + 0.18 * np.sin(7 * y + x))
    yarn = np.sin(N * x) * np.sin(N * y)
    warp = np.cos(N * y + 0.8 * np.sin(N * x))
    weft = np.sin(N * x + 0.9 * np.cos(N * y))
    irregularities = np.sin(x * 5) * np.cos(x * 3 + y * 6) + 0.6 * np.sin(y * 11 - x * 2)
    height = (
        0.67 * seam
        + 0.25 * welt
        + 0.19 * yarn
        + 0.16 * warp
        + 0.18 * weft
        + 0.06 * fuzz
        + 0.09 * irregularities
    )
    if name == 'oat':
        height += 0.27 * seam * welt + 0.18 * np.cos(2 * H * y)
    normal = np.stack([gradient(height, 1), -gradient(height, 0), np.ones_like(height)], -1)
    normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
    albedo = 1 + height * 0.112 + fuzz * 0.042 + irregularities * 0.025
    Image.fromarray(((normal + 1) * 127.5).astype('uint8')).save(root / f'{name}-normal.png')
    Image.fromarray((albedo[..., None] * np.array(base)).clip(0, 255).astype('uint8')).save(
        root / f'{name}.jpg', quality=96
    )
