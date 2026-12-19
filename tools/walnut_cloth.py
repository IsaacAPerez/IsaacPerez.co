"""Build and relight the studio bedding with Blender 5.2.

Set BUILD to a private output directory containing walnut.blend from walnut_scene.py.
From the repository root, run these commands with Blender on PATH.

    python3 tools/walnut_weave.py "$BUILD/cloth"
    blender -b -t 2 --disable-autoexec "$BUILD/walnut.blend" --python-exit-code 1 --python tools/walnut_cloth.py -- "$BUILD/cloth" --preview

Keep cloth.blend as a private object library for the complete scene. The runtime
uses cloth.glb and the grid-new.json data for window.ROOM_CAT_BEHAVIORS.bedHeightGrid.
The optional preview is a small Cycles still. This script changes only the output
directory. The input scene retains the four legacy names for mesh replacement.
"""

import argparse
import json
import math
import random
import struct
import sys
from math import cos, exp, pi, sin
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('output', type=Path, help='Directory containing walnut_weave.py textures')
parser.add_argument(
    '--grid-source', type=Path, default=Path(__file__).resolve().parents[1] / 'room' / 'cat-behaviors.js'
)
parser.add_argument('--preview', action='store_true', help='Render preview.png after export')
args = parser.parse_args(sys.argv[sys.argv.index('--') + 1 :])
output = args.output.resolve()
scene = bpy.context.scene
objects = []


def material(name, color, rough=0.65, metal=0, spec=0.3):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    s = m.node_tree.nodes.get('Principled BSDF')
    s.inputs['Base Color'].default_value = (*color, 1)
    s.inputs['Roughness'].default_value = rough
    s.inputs['Metallic'].default_value = metal
    s.inputs['Specular IOR Level'].default_value = spec
    m.diffuse_color = (*color, 1)
    return m


class Mesh:
    """Collect sheets and round seam profiles into one object per textile."""

    def __init__(self):
        self.v = []
        self.f = []
        self.m = []
        self.s = []
        self.uv = []

    def add(self, vs, fs, mat, smooth=True, uv=None):
        n = len(self.v)
        self.v.extend(vs)
        self.f.extend(tuple(n + i for i in f) for f in fs)
        self.m.extend([mat] * len(fs))
        self.s.extend([smooth] * len(fs))
        self.uv.extend(uv or [(v[0], v[2]) for v in vs])

    def sweep(self, points, r, mat, sides=12):
        vs = []
        fs = []
        for i, p in enumerate(points):
            t = Vector(points[min(i + 1, len(points) - 1)]) - Vector(points[max(i - 1, 0)])
            t.normalize()
            u = t.cross(Vector((0, 0, 1)))
            if u.length < 0.01:
                u = t.cross(Vector((0, 1, 0)))
            u.normalize()
            v = t.cross(u)
            radius = r[i] if isinstance(r, list) else r
            for j in range(sides):
                vs.append(
                    tuple(
                        Vector(p)
                        + radius
                        * (u * math.cos(j * math.tau / sides) + v * math.sin(j * math.tau / sides))
                    )
                )
        for i in range(len(points) - 1):
            for j in range(sides):
                a = i * sides + j
                b = i * sides + (j + 1) % sides
                fs.append((a, b, b + sides, a + sides))
        fs.extend(
            [tuple(reversed(range(sides))), tuple(range((len(points) - 1) * sides, len(points) * sides))]
        )
        self.add(vs, fs, mat)

    def install(self, name):
        obj = scene.objects[name]
        inv = obj.matrix_world.inverted()
        me = bpy.data.meshes.new(name + ' photo-guided')
        me.from_pydata([tuple(inv @ Vector(v)) for v in self.v], [], self.f)
        mats = []
        for m in self.m:
            if m not in mats:
                mats.append(m)
                me.materials.append(m)
        for p, m, s in zip(me.polygons, self.m, self.s):
            p.material_index = mats.index(m)
            p.use_smooth = s
        layer = me.uv_layers.new(name='UVMap')
        for loop in me.loops:
            layer.data[loop.index].uv = self.uv[loop.vertex_index]
        me.update()
        obj.data = me
        for mod in list(obj.modifiers):
            obj.modifiers.remove(mod)
        return obj


def smooth(a):
    t = min(1, max(0, a))
    return t * t * (3 - 2 * t)


def install(mesh, name):
    obj = mesh.install(name)
    obj['r5VertexLight'] = True
    for m in obj.data.materials:
        m['r5VertexLight'] = True
    objects.append(obj)
    print(name, len(mesh.v), flush=True)
    return obj


def textile(name):
    m = material(
        'Walnut | ' + name + ' woven yarn',
        (0.55, 0.42, 0.30) if name == 'oat' else (0.10, 0.12, 0.055),
        0.89,
        0,
        0.24,
    )
    nodes = m.node_tree.nodes
    connect = m.node_tree.links.new
    bs = nodes['Principled BSDF']
    uv = nodes.new('ShaderNodeUVMap')
    uv.uv_map = 'UVMap'
    for detail in (False, True):
        tex = nodes.new('ShaderNodeTexImage')
        tex.image = bpy.data.images.load(str(output / (name + ('-normal.png' if detail else '.jpg'))))
        connect(uv.outputs[0], tex.inputs['Vector'])
        if detail:
            tex.image.colorspace_settings.name = 'Non-Color'
            normal = nodes.new('ShaderNodeNormalMap')
            normal.inputs['Strength'].default_value = 0.48
            connect(tex.outputs[0], normal.inputs['Color'])
            connect(normal.outputs[0], bs.inputs['Normal'])
        else:
            connect(tex.outputs[0], bs.inputs['Base Color'])
        tex.image.pack()
    return m


olive = textile('olive')
oat = textile('oat')
ecru = material('Walnut | spun tassels', (0.59, 0.49, 0.345), 0.91)
thread = material('Walnut | olive piping', (0.075, 0.082, 0.039), 0.92)
cx = 0.895
x0 = 0.183
x1 = 2 * cx - x0
y0 = 2.137
y1 = 4.113


def top(x, y):
    # Gradually compress the duvet where the pillow rests.
    t = smooth((3.62 - y) / 0.17)
    ripple = (
        0.0048 * sin(8 * x + 5 * y + sin(13 * y))
        + 0.0032 * sin(24 * x - 18 * y + sin(11 * x))
        + 0.0022 * sin(38 * y + 7 * x + sin(12 * x))
        + 0.0012 * sin(60 * x + 49 * y + sin(12 * x + 13 * y))
    )
    # Shoulder creases and compressions taper into taut cotton mid-panel.
    for X, Y, k, w, d, f in [
        (0.32, 3.42, -0.5, 0.026, 0.014, 0.36),
        (1.52, 3.56, 0.26, 0.027, 0.014, 0.40),
        (0.26, 2.29, 0.66, 0.042, 0.014, 0.35),
        (1.25, 3.28, -0.6, 0.03, 0.009, 0.29),
        (1.64, 2.8, -0.73, 0.032, 0.012, 0.32),
        (0.7, 3.5, -0.16, 0.023, 0.010, 0.2),
    ]:
        q = (x - X + k * (y - Y) + 0.017 * sin(12 * y)) / w
        ripple += d * (exp(-q * q) - 0.5 * exp(-0.7 * (q - 1.65) ** 2)) * exp(-(((y - Y) / f) ** 2))
    return 0.656 + 0.028 * t + ripple * (0.24 + 0.76 * t)


def folds(y, v):
    return (
        0.008 * sin(y * 24 + sin(y * 9) + v)
        + 0.0046 * sin(49 * y + 0.8 * v)
        + 0.0027 * sin(97 * y + 1.4 * sin(y * 10) + v)
    ) * v


def side(y, sign, a, v):
    x = x0 if sign < 0 else x1
    z = top(x, y) - 0.093 * (1 - cos(a))
    drape = 0.431 + 0.016 * sin(14 * y) + 0.011 * sin(28 * y + 1 + sign) + 0.006 * sin(y * 47)
    return x + sign * (0.093 * sin(a) + folds(y, v)), z - v * drape


def make_duvet():
    U, V = 94, 110

    def edge(i, j, a, v, travel):
        sign = -1 if i == 0 else 1 if i == U else 0
        x = x0 + (x1 - x0) * i / U
        y = y0 + (y1 - y0) * j / V
        shift = 0.093 * sin(a)
        u = x
        w = y
        if sign:
            x, z = side(y, sign, a, v)
            u += sign * travel
        else:
            z = top(x, y) - 0.093 * (1 - cos(a)) - v * (0.426 + 0.011 * cos(17 * x) + 0.008 * sin(35 * x))
        if j == 0:
            # Drop over the rounded edge and continue in front of the storage bin.
            d = smooth((x - 0.2) / 0.18) * smooth((1.31 - x) / 0.18) * smooth(v / 0.6)
            y -= shift + folds(x, v) * 0.85 * (1 - 0.58 * d) + 0.035 * d
            w -= travel
        if j == V:
            y += 0.002 * sin(a)
            w += travel
        # Creased miters round the visible corners of the bed.
        if j == 0 or sign:
            k = max(0, 1 - min(i, U - i) / 5 - j / 5)
            y += k * k * shift * 0.115
            x -= (1 if i > U / 2 else -1) * k * k * shift * 0.115
            z -= k * v * 0.046
        if j == V or sign:
            z += smooth((j - V + 6) / 6) * 0.28 * v
        return (x, y, z), (u / 0.176, w / 0.176)

    # Retain the top and side vertices at the roll for a continuous smooth normal.
    vs = []
    uvs = []
    fs = []
    for j in range(V + 1):
        for i in range(U + 1):
            p, t = edge(i, j, 0, 0, 0)
            vs.append(p)
            uvs.append(t)
            if i < U and j < V:
                idx = j * (U + 1) + i
                fs.append((idx, idx + 1, idx + U + 2, idx + U + 1))
    perimeter = (
        [(0, j) for j in range(V, 0, -1)] + [(i, 0) for i in range(U)] + [(U, j) for j in range(V + 1)]
    )
    previous = [(U + 1) * j + i for i, j in perimeter]
    for level in range(1, 17):
        a = min(1, level / 6) * pi / 2
        v = max(0, (level - 6) / 10)
        nextloop = []
        for i, j in perimeter:
            p, t = edge(i, j, a, v, a * 0.093 + v * 0.43)
            nextloop.append(len(vs))
            vs.append(p)
            uvs.append(t)
        for k in range(1, len(previous)):
            fs.append((previous[k - 1], nextloop[k - 1], nextloop[k], previous[k]))
        previous = nextloop
    mesh = Mesh()
    mesh.add(vs, fs, olive, True, uvs)
    install(mesh, 'Olive duvet with edge drape')


def make_throw():
    # A folded throw spans the width, with two visible bound hems and tassels.
    U, V = 136, 42

    def throw(i, j):
        orient = 1 if i >= U / 2 else -1
        q = max(0, 24 - min(i, U - i))
        t = min(1, q / 7)
        a = t * pi / 2
        v = max(0, (q - 7) / 17)
        s = max(0, min(1, (i - 24) / (U - 48)))
        x = x0 + s * (x1 - x0)
        attr = s + (t * 0.13 + 0.24 * v) * orient
        b = j / V
        y = (
            2.265
            + 0.604 * b
            + 0.018 * sin(4 * attr)
            + 0.006 * sin(17 * attr + 1)
            + 0.0038 * sin(22 * attr + 9 * b)
        )
        dx = 0.0055 * sin(22 * y + v + attr) + 0.0018 * sin(66 * y + v)
        crown = (
            0.016
            + 0.002 * sin(26 * y + 9 * attr)
            + 0.0018 * sin(53 * y - 3 * attr)
            + 0.002 * cos(45 * attr + 18 * y)
        )
        crown += 0.003 * exp(-(((b - 0.03) / 0.03) ** 2)) + 0.003 * exp(-(((b - 0.97) / 0.03) ** 2))
        z = top(x, y) + crown
        if q > 0:
            xp, zp = side(y, orient, a, 0.61 * v)
            x = xp + orient * (crown * sin(a) + v * dx)
            z = zp + crown * cos(a) - v * (0.009 * sin(14 * y + 1) + 0.003 * sin(41 * y))
        return (x, y, z), ((s * (x1 - x0) + orient * (a * 0.109 + v * 0.27)) / 0.156, (b * 0.604) / 0.156)

    vs = []
    fs = []
    uvs = []
    for j in range(V + 1):
        for i in range(U + 1):
            p, t = throw(i, j)
            vs.append(p)
            uvs.append(t)
            if i < U and j < V:
                k = i + j * (U + 1)
                fs.append((k, k + 1, k + U + 2, k + U + 1))
    mesh = Mesh()
    mesh.add(vs, fs, oat, True, uvs)
    for j in (0, V):
        # Fold the knit at each long edge. The second bead makes both layers
        # of the hem visible on the silhouette, and hides the gap under it.
        pts = [throw(i, j)[0] for i in range(U + 1)]
        mesh.sweep(pts, 0.0041, ecru, 6)
        hem = []
        for i, p in enumerate(pts):
            t = Vector(pts[min(i + 1, U)]) - Vector(pts[max(0, i - 1)])
            n = Vector((-t.z, 0, t.x)).normalized()
            hem.append(tuple(Vector(p) - 0.0075 * n))
        mesh.sweep(hem, 0.0046, ecru, 6)
    rng = random.Random(363)
    for i in [0, U]:
        sign = 1 if i > 0 else -1
        mesh.sweep([throw(i, j)[0] for j in range(V + 1)], 0.004, ecru, 5)
        for n in range(34):
            b = (n + 0.5) / 34
            x, y, z = throw(i, b * V)[0]
            drift = 0.008 * sin(15 * b) + rng.uniform(-0.005, 0.005)
            length = 0.07 + rng.uniform(-0.009, 0.007)
            points = []
            for t in [0, 0.085, 0.2, 0.24, 0.51, 0.74, 1]:
                points.append(
                    (
                        x + sign * (0.005 * sin(t * 2) + 0.004 * t),
                        y + drift * t + 0.002 * sin(t * 5),
                        z - t * length,
                    )
                )
            mesh.sweep(points, [0.005, 0.003, 0.0054, 0.0055, 0.0048, 0.005, 0.0041], ecru, 6)
    install(mesh, 'Grey quilt rumpled across foot')


def make_pillow(index, name):
    cx = 0.498 + 0.756 * index
    cy = 3.799
    angle = 0.039 if index else -0.042
    mesh = Mesh()
    N = 40

    def pillow(u, v, upper=True):
        x = 0.365 * u * (1 - 0.041 * abs(v) ** 8)
        y = 0.246 * v * (1 - 0.037 * abs(u) ** 8)
        loft = max(0, (1 - u * u) * (1 - v * v)) ** 0.54
        edge = max(abs(u), abs(v))
        w = smooth((edge - 0.38) / 0.61)
        crease = w * (
            0.004 * sin(27 * u + 6 * v + index) * sin(19 * v - 6 * u)
            + 0.003 * sin(33 * v + 7 * u - index)
            + 0.002 * sin(39 * u - 5 * v)
        )
        pucker = (
            (
                0.017 * exp(-((u - 0.22) ** 2 + (v + 0.05) ** 2) / 0.11)
                + 0.006 * exp(-(((v + 0.48 - 0.23 * sin(3 * u)) / 0.15) ** 2))
            )
            if upper
            else 0
        )
        z = 0.767 + (0.124 if upper else -0.112) * loft + v * 0.053 + crease - pucker
        z = max(z, top(cx + x, cy + y) - 0.0006)
        return cx + x * cos(angle) - y * sin(angle), cy + x * sin(angle) + y * cos(angle), z

    for upper in [True, False]:
        vs = [pillow(i / N * 2 - 1, j / N * 2 - 1, upper) for j in range(N + 1) for i in range(N + 1)]
        uv = [(i / N * 4.2, j / N * 3) for j in range(N + 1) for i in range(N + 1)]
        fs = []
        for j in range(N):
            for i in range(N):
                k = j * (N + 1) + i
                q = (k, k + 1, k + N + 2, k + N + 1)
                fs.append(q if upper else tuple(reversed(q)))
        mesh.add(vs, fs, olive, True, uv)
    pts = (
        [pillow(i / N * 2 - 1, -1) for i in range(N + 1)]
        + [pillow(1, j / N * 2 - 1) for j in range(1, N + 1)]
        + [pillow(1 - i / N * 2, 1) for i in range(1, N + 1)]
        + [pillow(-1, 1 - j / N * 2) for j in range(1, N + 1)]
    )
    mesh.sweep(pts + [pts[0]], 0.0026, thread, 6)
    install(mesh, name)


make_duvet()
make_throw()
for index, name in enumerate(['Olive pillow', 'Olive pillow.001']):
    make_pillow(index, name)
bpy.context.view_layer.update()


def tree(o):
    return BVHTree.FromPolygons(
        [o.matrix_world @ v.co for v in o.data.vertices], [p.vertices[:] for p in o.data.polygons]
    )


duvet, blanket = map(tree, objects[:2])
assert not duvet.overlap(blanket), 'Throw intersects duvet'
for target in [
    'Queen mattress 1.524 x 2.032 metres',
    'Bed black platform',
    'Walnut | Printer satin',
    'Under bed storage',
    'Walnut | Bedside satin',
    'Window',
    'Bedside black drawers',
]:
    assert not duvet.overlap(tree(scene.objects[target])), f'Duvet intersects {target}'
# Only parse the JSON grid. Never evaluate application code in Blender.
grid_text = args.grid_source.read_text().split('"bedHeightGrid"', 1)[1].split(':', 1)[1].lstrip()
grid, _ = json.JSONDecoder().raw_decode(grid_text)


def trace(x, z):
    return max(
        loc.z
        for loc in [t.ray_cast(Vector((x, -z, 1)), Vector((0, 0, -1)))[0] for t in (duvet, blanket)]
        if loc is not None
    )


values = [[round(trace(x, z), 6) for x in grid['x_values']] for z in grid['z_values']]
err = np.abs(np.array(values) - np.array(grid['height_rows']))
print('cat grid differences', np.mean(err), np.max(err), flush=True)
grid['height_rows'] = values
(output / 'grid-new.json').write_text(json.dumps(grid, separators=(',', ':')))
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 224
scene.render.threads_mode = 'FIXED'
scene.render.threads = 2
prefs = bpy.context.preferences.addons['cycles'].preferences
if sys.platform == 'darwin':
    prefs.compute_device_type = 'METAL'
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == 'METAL'
    if any(d.use for d in prefs.devices):
        scene.cycles.device = 'GPU'
scene.cycles.max_bounces = 6
scene.cycles.diffuse_bounces = 4


def bake_and_export():
    # The live shader applies surface detail. Sample only geometric normals
    # for the diffuse irradiance stored at each shared mesh vertex.
    scene.render.bake.target = 'VERTEX_COLORS'
    scene.render.bake.use_pass_color = False
    scene.render.bake.use_pass_direct = True
    scene.render.bake.use_pass_indirect = True
    strengths = {
        node: node.inputs['Strength'].default_value
        for m in (oat, olive)
        for node in m.node_tree.nodes
        if node.type == 'NORMAL_MAP'
    }
    for n in strengths:
        n.inputs['Strength'].default_value = 0
    for obj in objects:
        bpy.ops.object.select_all(action='DESELECT')
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        me = obj.data
        col = me.color_attributes.new(name='Room lighting', type='FLOAT_COLOR', domain='CORNER')
        me.color_attributes.active_color = col
        print('Baking', obj.name, len(col.data), flush=True)
        bpy.ops.object.bake(type='DIFFUSE')
        arr = np.empty(len(col.data) * 4, dtype=np.float32)
        col.data.foreach_get('color', arr)
        values = np.maximum(arr.reshape(-1, 4)[:, :3], 0)
        assert np.isfinite(values).all() and np.max(values) > 0.01
        indices = np.empty(len(me.loops), dtype=np.int32)
        me.loops.foreach_get('vertex_index', indices)
        # Shared corners need identical lighting, or glTF will split them.
        counts = np.maximum(np.bincount(indices), 1)
        for idx in range(3):
            values[:, idx] = (np.bincount(indices, weights=values[:, idx]) / counts)[indices]
        me.color_attributes.remove(col)
        attr = me.attributes.new(name='_R5_IRRADIANCE', type='FLOAT_VECTOR', domain='CORNER')
        attr.data.foreach_set('vector', values.ravel())
        print('Light min/mean/max', values.min(), values.mean(), values.max(), flush=True)
    for n, v in strengths.items():
        n.inputs['Strength'].default_value = v
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objects:
        obj.select_set(True)
    bpy.data.libraries.write(str(output / 'cloth.blend'), set(objects), fake_user=True, compress=True)
    bpy.ops.export_scene.gltf(
        filepath=str(output / 'cloth.glb'),
        use_selection=True,
        export_format='GLB',
        export_extras=True,
        export_attributes=True,
        export_lights=False,
        export_cameras=False,
    )
    raw = (output / 'cloth.glb').read_bytes()
    doc = json.loads(raw[20 : 20 + struct.unpack_from('<I', raw, 12)[0]])
    assert {n['name'] for n in doc['nodes']} == {o.name for o in objects}
    print('Textile asset bytes', len(raw), flush=True)
    for mat in doc['materials']:
        print(mat['name'], mat.get('extras'))
        assert mat['extras']['r5VertexLight']
    for mesh in doc['meshes']:
        for prim in mesh['primitives']:
            assert '_R5_IRRADIANCE' in prim['attributes']
    print('Verified vertex lighting')
    assert len(raw) < 3_800_000


bake_and_export()

if args.preview:
    scene.cycles.samples = 10
    scene.render.resolution_x = 700
    scene.render.resolution_y = 490
    scene.render.resolution_percentage = 100
    scene.camera.location = (2.46, 1.14, 1.38)
    scene.camera.rotation_euler = (
        (Vector((0.925, 3.07, 0.5)) - scene.camera.location).to_track_quat('-Z', 'Y').to_euler()
    )
    scene.camera.data.lens = 31
    scene.camera.data.dof.use_dof = False
    scene.render.filepath = str(output / 'preview.png')
    scene.render.image_settings.file_format = 'PNG'
    bpy.ops.render.render(write_still=True)
