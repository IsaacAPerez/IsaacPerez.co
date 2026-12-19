"""Make one repeating WebGL data texture for the room. Requires NumPy & Pillow.

RGB channels are independent scalar fields, not sRGB colors. All sampling is
periodic, including the displacements. Lossless WebP avoids chroma bleed.
"""
from pathlib import Path

import numpy as np
from PIL import Image


def fields(size=1024):
    rng = np.random.default_rng(2184)
    u = np.arange(size, dtype=np.float32)[None, :] / size
    v = u.T

    def noise(x, y, nx, ny):
        grid = rng.standard_normal((ny, nx), dtype=np.float32)
        ix, iy = np.floor(x * nx), np.floor(y * ny)
        tx, ty = x * nx - ix, y * ny - iy
        tx, ty = tx * tx * (3 - 2 * tx), ty * ty * (3 - 2 * ty)
        ix, iy = ix.astype(int) % nx, iy.astype(int) % ny
        jx, jy = (ix + 1) % nx, (iy + 1) % ny
        a = grid[iy, ix] * (1 - tx) + grid[iy, jx] * tx
        b = grid[jy, ix] * (1 - tx) + grid[jy, jx] * tx
        return a * (1 - ty) + b * ty

    def encode(h):
        # 6-bit fields stored in one byte each. Filtering interpolates smoothly.
        h = (h - h.mean()) / h.std()
        return np.rint(np.rint(np.clip(.5 + .166 * h, 0., 1.) * 63) * (255 / 63)).astype('uint8')

    # Follow tangential grain in a flat-sawn board. Grain narrows as it curves
    # around a few eyes. Latewood, earlywood and pores share the same flow.
    y = v + .011 * noise(u, v, 3, 5) + .002 * noise(u, v, 6, 12)
    knots = 0.
    for center, height, length, width in [(.17, .37, .074, .041), (.71, .88, .032, .024)]:
        dx = ((u - center + .5) % 1 - .5) / length
        dy = ((y - height + .5) % 1 - .5) / width
        r = np.sqrt(dx * dx + dy * dy)
        y -= .75 * width * dy * np.exp(-r * r)
        knots += np.exp(-3 * r * r) * (.8 + .45 * np.cos(29 * r))
    y += .00085 * noise(u, y, 13, 35) + .0005 * noise(u, y, 39, 50)
    band = np.cos(np.pi * 2 * (y * 72 + .52 * noise(u, y, 3, 12)))
    grain = (.34 * noise(u, y, 4, 29) + .26 * noise(u, y, 8, 96)
             + .28 * noise(u, y, 14, 245) + .18 * noise(u, y, 55, 480)
             - .41 * np.maximum(band, 0.) ** 4 - 1.35 * knots)
    pores = np.maximum(0, noise(u, y, 178, 685) - .7)
    timber = encode(grain - .42 * pores + .11 * noise(u, v, size, size))

    # Pile has a changing lay. Tufts with bright tips clump around darker
    # troughs. Leave some low frequency variation visible across mip levels.
    x = u + .0017 * noise(u, v, 50, 39)
    y = v + .0023 * noise(u, v, 44, 43)
    loops = noise(x, y, 155, 174)
    pile = encode(.13 * noise(u, v, 12, 11) + .24 * noise(u, v, 44, 61)
                  + .53 * loops + .28 * np.tanh(loops * 3)
                  + .69 * noise(x, y, 388, 215) + .52 * noise(u, v, size, size))

    # Rolled paint and acoustic ceiling aggregate share one field. Use a
    # longer scale and higher relief on the ceiling.
    dots = noise(u, v, 287, 287) + .41 * noise(u, v, 87, 87)
    plaster = encode(.19 * noise(u, v, 43, 45) + .55 * np.maximum(0, dots)
                     + .46 * noise(u, v, 531, 516) + .22 * noise(u, v, size, size))
    return np.stack((timber, pile, plaster), axis=-1)


if __name__ == '__main__':
    output = Path(__file__).resolve().parents[1] / 'room/lighting/interior.webp'
    Image.fromarray(fields()).save(output, lossless=True, method=5)
    print(output.name, output.stat().st_size)
