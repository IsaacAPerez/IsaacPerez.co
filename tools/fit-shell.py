"""Strip superseded props from the original GLB. Preserve its node hierarchy,
including parents with live children, and do not re-encode any texture data.

Input is the November model at commit 557c488. Output is the smaller shell.
"""
import json
from pathlib import Path
from struct import pack, unpack_from
import sys

import numpy as np
from walnut_gallery import replaced


def fit(source, destination):
    raw = source.read_bytes()
    size = unpack_from('<I', raw, 12)[0]
    model = json.loads(raw[20:20+size])
    blob = memoryview(raw)[28+size:]
    views, accessors = model['bufferViews'], model['accessors']
    chunks = [blob[v.get('byteOffset', 0):v.get('byteOffset', 0)+v['byteLength']] for v in views]
    plan = (Path(__file__).resolve().parents[1] / 'room/plan.js').read_text()
    retire = set(json.loads(plan.split('window.ROOM_PLAN = ')[1].rstrip(';\n'))['retire'])
    retire.update(['Grey quilt rumpled across foot', 'Olive duvet with edge drape',
                   'Olive pillow', 'Olive pillow.001'])
    assert any(n['name'] == 'R6 | full sneaker collection' and 'mesh' in n for n in model['nodes'])

    # Each legacy shelf material combines meshes from both walls and the
    # keychain board. Keep its original normals and UVs outside our regions.
    def array(i):
        a = accessors[i]
        assert not a.get('byteOffset') and not views[a['bufferView']].get('byteStride')
        dtype = {5126: '<f4', 5123: '<u2'}[a['componentType']]
        return np.frombuffer(chunks[a['bufferView']], dtype).reshape(a['count'], -1)

    def update(i, data):
        a = accessors[i]
        a['count'] = len(data)
        if 'min' in a:
            a.update(min=data.min(axis=0).tolist(), max=data.max(axis=0).tolist())
        chunks[a['bufferView']] = data.tobytes()

    for node in model['nodes']:
        if node['name'] in retire:
            node.pop('mesh', None)
        if 'mesh' not in node or not node['name'].startswith('Detail | Material batch |'):
            continue
        p = model['meshes'][node['mesh']]['primitives'][0]
        points = array(p['attributes']['POSITION'])
        triangles = array(p['indices']).reshape(-1, 3)
        mask = np.array([replaced(*point) for point in points])
        if not mask.any():
            continue
        keep = triangles[~mask[triangles].any(axis=1)]
        if len(keep) == 0:
            del node['mesh']
            continue
        verts, indices = np.unique(keep.ravel(), return_inverse=True)
        for i in p['attributes'].values():
            update(i, array(i)[verts])
        update(p['indices'], indices.astype('<u2').reshape(-1, 1))

    # Rebuild the reference chain from the remaining nodes down to byte ranges.
    def trim(key, refs):
        refs = list(refs)
        used = sorted({item[k] for item,k in refs})
        remap = {old: new for new, old in enumerate(used)}
        model[key] = [model[key][old] for old in used]
        for item,k in refs:
            item[k] = remap[item[k]]
        return used

    trim('meshes', [(n,'mesh') for n in model['nodes'] if 'mesh' in n])
    parts = [p for mesh in model['meshes'] for p in mesh['primitives']]
    trim('accessors', [(p,'indices') for p in parts] +
         [(p['attributes'],k) for p in parts for k in p['attributes']])
    keep = trim('bufferViews', [(item,'bufferView') for item in model['accessors'] + model['images']])
    binary = bytearray()
    for i, v in zip(keep, model['bufferViews']):
        v.update(byteOffset=len(binary), byteLength=len(chunks[i]))
        binary += chunks[i]
        binary += bytes(-len(binary) % 4)
    model['buffers'][0]['byteLength'] = len(binary)
    header = json.dumps(model, separators=(',', ':')).encode()
    header += b' ' * (-len(header) % 4)
    destination.write_bytes(pack('<4sIII4s', b'glTF', 2, len(header)+len(binary)+28, len(header), b'JSON')
                            + header + pack('<I4s', len(binary), b'BIN\0') + binary)
    print(destination.stat().st_size, 'bytes,', sum(model['accessors'][p['indices']]['count']//3
                                                   for p in parts), 'triangles')


if __name__ == '__main__':
    fit(Path(sys.argv[1]), Path(sys.argv[2]))
