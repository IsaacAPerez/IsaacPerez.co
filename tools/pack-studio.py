"""Encode Cycles radiance for WebGL. Run with Python 3, numpy and Pillow."""
import json
from pathlib import Path
import runpy
import sys

import numpy as np
from PIL import Image

sys.dont_write_bytecode = True
here = Path(__file__).resolve().parent
public = here.parent / 'room'
lighting = public / 'lighting'


def denoise(field, step=1):
    # A small bilateral kernel reduces sample noise but preserves the contact
    # edges of the mat, keyboard and rack. The UV islands have 5px gutters.
    margin = 2 * step
    padded = np.pad(field, ((margin, margin), (margin, margin), (0, 0)), mode='edge')
    h, w = field.shape[:2]
    result = field.copy()
    weights = np.ones((h, w, 1), dtype=np.float32)
    level = .031 + field[:, :, 1] * .34
    for x, y in [(i,j) for i in range(-2,3) for j in range(-2,3) if 0 < i*i+j*j <= 5]:
        i, j = margin + y*step, margin + x*step
        other = padded[i:i+h, j:j+w]
        delta = (other[:, :, 1] - field[:, :, 1]) / level
        weight = (1 / (1 + delta ** 2 + (x*x+y*y)*.25))[:, :, None]
        result += other * weight
        weights += weight
    return result / weights


def encode(field, scale, name):
    # Constant magnitude avoids interpolation seams in mipmapped reflections.
    assert np.isfinite(field).all() and field.max() > 0
    data = np.rint(np.sqrt(np.clip(field / scale, 0, 1)) * 255).astype('uint8')
    path = lighting / (name + '.webp')
    Image.fromarray(data).save(path, lossless=True, method=5)
    print(path.name, path.stat().st_size)
    return dict(url='/room/lighting/' + path.name, rgbmRange=scale)


def compact_radiance(group, definition):
    # Halve 4K data maps for phones. Average linear irradiance, never encoded
    # RGBM. Blocking the rows keeps temporary working memory below 64 MiB.
    hdr = definition['rgbmRange']
    encoded = np.asarray(Image.open(public.parent / definition['url'][1:]).convert('RGBA'))
    assert encoded.shape == (4096, 4096, 4)
    out = np.empty((2048, 2048, 3), dtype=np.float32)
    for start in range(0, 2048, 32):
        tile = encoded[2*start:2*start+64].astype(np.float32) / 255
        light = tile[:, :, :3]**2 * tile[:, :, 3:] * hdr
        out[start:start+32] = light.reshape(32, 2, 2048, 2, 3).mean(axis=(1, 3))
    return encode(out, hdr, group + '-compact')


def pack(source):
    manifest = json.loads((lighting / 'manifest-v6.json').read_text())
    manifest['version'] = 9
    manifest['interior'] = {'url': '/room/lighting/interior.webp'}
    manifest['groups']['studio'] = encode(denoise(denoise(np.load(source / 'irradiance.npy')), 2), 8, 'studio')
    walls = np.load(source / 'returns.npy')
    walls[772:936, 579:1023] = np.load(source / 'seated.npy')
    manifest['groups']['returns'] = encode(denoise(denoise(walls), 2), 8, 'returns')
    manifest['reflection'] = encode(np.load(source / 'reflection.npy'), 16, 'reflection')
    for group in ('architecture', 'detail'):
        entry = manifest['groups'][group]
        entry['compactUrl'] = compact_radiance(group, entry)['url']
    (lighting / 'manifest-v9.json').write_text(json.dumps(manifest, indent=2) + '\n')

    pack_furniture(source)


def pack_furniture(source):
    builder = runpy.run_path(str(here / 'build-workbench.py'))
    kits = builder['furnishings']()
    with np.load(source / 'furniture.npz') as light:
        for kit in kits:
            for finish, (vertices, _) in kit.batches.items():
                if kit.finishes[finish][2]:
                    continue
                field = light[kit.name + '/' + finish]
                assert field.shape == (len(vertices), 3) and np.isfinite(field).all()
                for i, (point, normal, color, fill) in enumerate(vertices):
                    # Retain a small fill at shared corners inside the bevels.
                    value = .91 * np.maximum(0, field[i]) + .09 * np.array(fill)
                    vertices[i] = point, normal, color, value.tolist()
    builder['write'](public / 'workbench.glb', *kits)


if __name__ == '__main__':
    pack(Path(sys.argv[1]))
