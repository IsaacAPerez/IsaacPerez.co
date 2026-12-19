"""Seamless quilted cotton, washed linen and fisherman knit, for walnut_cloth.py.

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
rng = np.random.default_rng(20261219)


def gradient(height, axis):
    # Wrap both directions so tangent-space normals tile at the texture edge.
    return (np.roll(height, 1, axis) - np.roll(height, -1, axis)) * 0.77


def fields(size):
    """Small random variations in the lengths and widths of neighbouring stitches."""
    y, x = np.mgrid[0:size, 0:size] * (2 * np.pi / size)
    slub = rng.normal(size=(size, 1)) + rng.normal(size=(1, size))
    fuzz = rng.standard_normal(x.shape)
    return x, y, slub, fuzz


def save(name, base, height, albedo):
    normal = np.stack([gradient(height, 1), -gradient(height, 0), np.ones_like(height)], -1)
    normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
    Image.fromarray(((normal + 1) * 127.5).astype('uint8')).save(root / f'{name}-normal.png')
    rgb = (albedo[..., None] * np.array(base)).clip(0, 255).astype('uint8')
    Image.fromarray(rgb).save(root / f'{name}.jpg', quality=95)


# Stitched channels at 54 mm centres. The raised baffle and its pulled stitches
# should read separately even when grazing light falls across the side panel.
x, y, slub, fuzz = fields(320)
u = x + .006 * np.sin(3 * y + np.sin(4 * x))
v = y + .012 * np.sin(4 * x + y) + .004 * np.cos(17 * x + 2 * y)
welt = .5 + .5 * np.cos(4 * v)
stitch = welt**39
lock = np.sin(40 * u + .12 * np.sin(3 * x))
ribs = np.cos(72 * v + .6 * np.sin(33 * u))
yarn = np.sin(77 * u) * np.sin(69 * v)
puff = 1 - .84 * welt**4 - .34 * stitch
height = 1.15 * puff + .35 * lock * stitch + .26 * ribs + .15 * yarn + .09 * fuzz
tint = .88 + .13 * puff + .06 * lock * stitch + .06 * yarn + .113 * ribs + .028 * slub + .078 * fuzz
save('olive', [82, 91, 64], height, tint)


# Muted sage percale has a finer, flatter weave than the coverlet.
x, y, slub, fuzz = fields(192)
warp = np.cos(66 * x + .45 * np.cos(9 * y + 3 * x))
weft = np.sin(61 * y + .28 * np.sin(7 * x - 2 * y))
linen = .25 * warp * weft + .2 * warp + .16 * weft + .06 * slub
save('sage', [104, 118, 92], linen + .09 * fuzz, 1 + .21 * linen + .054 * fuzz)


# Pairs of yarn legs meet as interlocked V stitches. Reverse the stitch at
# every third column to form a rib, with darker recesses in between.
x, y, slub, fuzz = fields(288)
u = 18 * x + .21 * np.sin(5 * y + 2 * x) + .11 * np.sin(7 * x - 8 * y)
v = 24 * y + .15 * np.sin(6 * x + 3 * y) + .14 * np.cos(8 * y - 4 * x)
rib = np.cos(u / 3)
sign = np.tanh(14 * (rib + .62))
loop = np.cos(v - 1.48 * sign * np.arccos(np.cos(u)))
legs = -.5 * np.cos(2 * u - .85 * np.sin(v)) + .75 * loop
height = .7 * legs + .5 * rib + .17 * np.sin(4 * u + v) + .16 * fuzz
tint = 1 + .133 * legs + .058 * rib + .042 * slub + .084 * fuzz
save('oat', [203, 187, 165], height, tint)
