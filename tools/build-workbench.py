#!/usr/bin/env python3
"""Build the studio furniture with Python 3. Final lighting uses pack-studio.py.

Coordinates below are millimetres from the top's back left corner at full
standing height. The viewer translates the entire kit with the oak top.
"""

import json
from math import cos, sin, pi, sqrt
from pathlib import Path
from struct import pack

# Batch by surface finish, including the status lights so they dim with lamps.
FINISHES = {
    'satin': (.58, .04, None),
    'alloy': (.34, .46, None),
    'glass': (.21, .16, None),
    'cloth': (.92, 0, None),
    'cyan': (.28, 0, (.01, .47, 1.0)),
}
INK, COAL, EDGE = '101014', '28292b', '474745'
SILVER, PALE, GOLD = 'bababa', 'efede4', 'd8a354'
LED = '15bfe7'


def desktop_lighting(point, normal):
    # Analytic vertex fill from the west window and the warm work light.
    # Fade the contact edge at the desktop. The shader applies live presets.
    nx, ny, nz = normal
    day = max(0, -.74 * nx + .5 * ny + .45 * nz)
    lamp = max(0, .23 * nx + .95 * ny + .21 * nz)
    occlusion = .52 + .48 * min(1, max(0, point[1] / 25))
    return [occlusion * (.16 + day * k + lamp * w)
            for k, w in zip((.32, .34, .38), (.62, .44, .29))]


class Kit:
    def __init__(self, name, origin=(0, 0, 0), lighting=desktop_lighting):
        self.batches = {}
        self.name = name
        self.origin = origin
        self.lighting = lighting
        self.finishes = FINISHES.copy()

    def vertex(self, point, normal, tint, finish):
        position = tuple((t + p) / 1000 for t, p in zip(self.origin, point))
        color = [round((v / 255) ** 2.2 * 65535) for v in bytes.fromhex(tint)]
        light = self.lighting(point, normal)
        verts, _ = self.batches.setdefault(finish, ([], []))
        verts.append((position, normal, color, light))
        return len(verts) - 1

    def extrude(self, center, size, tint, finish='satin', radius=0, axis=2, bevel=0):
        """Extrude a filleted rectangle along x, y or z with optional chamfers."""
        u, v = (axis + 1) % 3, (axis + 2) % 3
        a, b, h = (size[i] / 2 for i in (u, v, axis))
        assert 0 <= bevel <= min(radius, h) and radius <= min(a, b)

        def vertex(x, y, z, nx, ny, nz):
            pos, normal = list(center), [0] * 3
            pos[u] += x
            pos[v] += y
            pos[axis] += z
            normal[u], normal[v], normal[axis] = nx, ny, nz
            return self.vertex(pos, normal, tint, finish)

        edges = []
        if radius:
            # Avoid duplicate points when a rounded rectangle becomes a disk.
            steps = 6 if radius >= 12 else 3 if radius >= 3 else 2
            for quarter, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
                for step in range(steps + int((a, b)[quarter % 2] > radius)):
                    angle = (quarter + step / steps) * pi / 2
                    dx, dy = cos(angle), sin(angle)
                    edges.append((sx * (a - radius) + radius * dx,
                                  sy * (b - radius) + radius * dy, dx, dy))
        else:
            edges = [(a, b, 0, 1), (-a, b, -1, 0), (-a, -b, 0, -1), (a, -b, 1, 0)]
        indices = self.batches.setdefault(finish, ([], []))[1]

        def quad(i, j, k, l):
            indices.extend((i, j, k, i, k, l))

        def band(low, high):
            for i in range(len(low)):
                quad(low[i - 1], low[i], high[i], high[i - 1])

        caps = []
        for side in (-1, 1):
            cap = [vertex(x - bevel * dx, y - bevel * dy, side * h, 0, 0, side)
                   for x, y, dx, dy in edges]
            for i in range(2, len(cap)):
                indices.extend((cap[0], cap[i - 1], cap[i]) if side > 0
                               else (cap[0], cap[i], cap[i - 1]))
            caps.append(cap)
        if radius:
            lower, upper = ([vertex(x, y, side * (h - bevel), dx, dy, 0)
                             for x, y, dx, dy in edges] for side in (-1, 1))
            if bevel:
                band(caps[0], lower)
                band(upper, caps[1])
            band(lower, upper)
        else:
            for i, (x, y, nx, ny) in enumerate(edges):
                xx, yy = edges[(i + 1) % 4][:2]
                quad(vertex(x, y, -h, nx, ny, 0), vertex(xx, yy, -h, nx, ny, 0),
                     vertex(xx, yy, h, nx, ny, 0), vertex(x, y, h, nx, ny, 0))

    def line(self, start, end, diameter, tint, finish='satin'):
        """A rod with flat ends or a segment of cable."""
        vec = [b - a for a, b in zip(start, end)]
        mag = sqrt(sum(x * x for x in vec))
        n = [x / mag for x in vec]

        def cross(a, b):
            return [a[i-2] * b[i-1] - a[i-1] * b[i-2] for i in range(3)]
        u = cross(n, [1, 0, 0] if abs(n[0]) < .85 else [0, 0, 1])
        u = [x / sqrt(sum(y * y for y in u)) for x in u]
        v = cross(n, u)
        ring = []
        for i in range(8):
            angle = i * pi / 4
            normal = [cos(angle) * a + sin(angle) * b for a, b in zip(u, v)]
            ring.append([self.vertex([a + b * diameter / 2 for a, b in zip(p, normal)],
                                     normal, tint, finish) for p in (start, end)])
        indices = self.batches[finish][1]
        for i, (j, k) in enumerate(ring):
            a, b = ring[i - 1]
            indices.extend((a, j, k, a, k, b))
            if i >= 2:
                indices.extend((ring[0][0], j, a, ring[0][1], b, k))

    def loop(self, x, y, z, r, d, tint, flat=False, start=0, span=2*pi):
        def point(i):
            t = start + i * span / 20
            delta = r * sin(t)
            return (x + r * cos(t), y if flat else y + delta, z + delta if flat else z)
        for i in range(20):
            self.line(point(i), point(i + 1), d, tint, 'cyan' if tint == LED else 'satin')

def write(path, *kits):
    """One mesh per kit, no textures. Each primitive has its own 16-bit indices."""
    blob, views, accessors, materials = bytearray(), [], [], []

    def attribute(values, fmt, kind, component, **extra):
        size = len(blob)
        for value in values:
            blob.extend(pack('<' + fmt, *value))
        views.append(dict(buffer=0, byteOffset=size, byteLength=len(blob) - size))
        blob.extend(b'\0' * (-len(blob) % 4))
        accessors.append(dict(bufferView=len(views)-1, count=len(values),
                              componentType=component, type=kind, **extra))
        return len(accessors) - 1

    nodes, meshes = [], []
    for kit in kits:
        primitives = []
        for name, (vertices, indices) in kit.batches.items():
            rough, metal, light = kit.finishes[name]
            material = dict(name=name, extras={'r5VertexLight': True},
                            pbrMetallicRoughness=dict(roughnessFactor=rough, metallicFactor=metal))
            if kit.name == 'Atelier | Suspension' or name == 'clear':
                material.update(doubleSided=True, alphaMode='BLEND')
            if name in ('linen', 'terry'):
                material['doubleSided'] = True
            if light:
                material['emissiveFactor'] = light
            materials.append(material)
            pos, normals, colors, lights = zip(*vertices)
            bounds = dict(min=list(map(min, zip(*pos))), max=list(map(max, zip(*pos))))
            attrs = dict(POSITION=attribute(pos, '3f', 'VEC3', 5126, **bounds),
                         NORMAL=attribute(normals, '3f', 'VEC3', 5126),
                         COLOR_0=attribute([(*rgb, 65535) for rgb in colors], '4H',
                                           'VEC4', 5123, normalized=True),
                         _R5_IRRADIANCE=attribute(lights, '3f', 'VEC3', 5126))
            idx = attribute([(i,) for i in indices], 'H', 'SCALAR', 5123)
            primitives.append(dict(attributes=attrs, material=len(materials)-1, indices=idx))

        nodes.append(dict(mesh=len(meshes), name=kit.name))
        meshes.append(dict(primitives=primitives))

    doc = dict(asset={'version': '2.0'}, scene=0, scenes=[dict(nodes=list(range(len(nodes))))],
               nodes=nodes, meshes=meshes, materials=materials, accessors=accessors,
               bufferViews=views, buffers=[dict(byteLength=len(blob))])
    data = json.dumps(doc, separators=(',', ':')).encode('ascii')
    data += b' ' * (-len(data) % 4)
    path.write_bytes(pack('<4sIII4s', b'glTF', 2, 28 + len(data) + len(blob), len(data), b'JSON')
                     + data + pack('<I4s', len(blob), b'BIN\0') + blob)


def devices(kit):
    box = kit.extrude
    # Three independent felt-lined slots. Port edges face the seated visitor.
    box((101, 7, 201), (136, 14, 272), INK, radius=11, axis=1, bevel=2)
    for x in (42, 84, 125, 159):
        box((x, 25, 201), (9, 29, 264), COAL, radius=4, axis=0, bevel=1)
    for j, (x, width, height, length, finish) in enumerate((
            (63, 20, 351, 242, '676867'), (105, 17, 308, 219, 'd1cec7'),
            (142, 9, 252, 182, 'aba59e'))):
        y, z = 14 + height / 2, 208 + length / 2
        box((x, y, 208), (width, height, length), finish, 'alloy', 13, 0, 2)
        box((x - width / 2 + 3, y, z), (1, height - 26, .5), INK)
        if j != 2:
            for h, size in ((72, 12), (100, 12), (138, 29), (177, 9), (218, 13)):
                box((x + 1, h, z), (5, size, 1.3), INK, radius=2.3)
            for h in range(58, int(height) - 16, 13):
                box((x + width/2, h, 114), (1.1, 9, 2.7), EDGE)
        else:
            box((x, 139, z), (4, 11, 1.1), INK, radius=1.9)
            box((x+5, 244, 137), (2, 26, 26), INK, 'glass', 6, 0)
            for h in (239, 249):
                box((x+6, h, 139), (2, 8, 8), EDGE, 'glass', 4, 0)
    # Four individual retractable leads, chrome ends and USB sockets.
    box((265, 63, 180), (150, 126, 151), COAL, radius=15, bevel=4)
    box((265, 68, 256), (139, 104, 4), INK, radius=8, bevel=1)
    for x in (214, 248, 282, 316):
        box((x, 69, 259), (32, 95, 5), '333235', radius=3, bevel=1)
        box((x, 80, 262), (19, 66, 2), INK, radius=5)
        box((x, 86, 268), (13, 43, 15), EDGE, radius=4, bevel=1)
        box((x, 59, 268), (12, 11, 6), PALE, 'alloy', 2)
        box((x, 32, 262), (14, 6, 2), SILVER, 'alloy', 3)
        box((x, 32, 263), (11, 3, 1), INK, radius=1.4)
    box((311, 10, 256), (18, 8, 2), INK, radius=3)
    box((286, 10, 256), (3, 3, 2), LED, 'cyan', 1.5)
    # Silver dock, status arc, card slots, ports and side control.
    box((467, 37, 198), (220, 74, 125), SILVER, 'alloy', 11, bevel=2)
    box((467, 37, 261), (214, 68, 5), INK, 'glass', 9, bevel=2)
    kit.loop(467, 46, 264, 15, 2, LED, start=-.4, span=pi + .8)
    for x, height in ((461, 7), (466, 12), (471, 9), (476, 5)):
        box((x, 42 + height / 2, 264), (2, height, 1), LED, 'cyan')
    for x in (440, 467, 494):
        box((x, 19, 264), (17, 7, 1.5), EDGE, 'alloy', 3)
        box((x, 19, 265), (13, 3, 1), '0c4953', 'glass')
        box((x, 27, 264), (8, 1.5, 1), LED, 'cyan')
    for h, width in ((14, 33), (22, 24)):
        box((391, h, 264), (width, 2.5, 1), EDGE)
    box((580, 35, 241), (11, 19, 19), SILVER, 'alloy', 9.5, 0, 1)
    for x in (265, 467):
        kit.line((x, 39, 148), (x, 39, -6), 6, INK)
    box((889, 21, 45), (94, 42, 88), COAL, radius=7, axis=1, bevel=2)


def project(kit):
    box = kit.extrude
    # Mat and stitched edge under the room's existing keyboard and mouse.
    box((955, 6, 438), (827, 12, 310), '28242a', 'cloth', 26, 1, 2)
    box((955, 12, 438), (818, 2, 301), '413a3e', 'cloth', 23, 1)
    # Beech work tray with a U-shaped pull and a 10 mm cutting grid.
    wood = 'd99e65'
    box((350, 9, 465), (320, 18, 320), wood, radius=8, axis=1, bevel=2)
    box((350, 19, 465), (298, 3, 298), '215248', 'cloth', 3, 1)
    for s in (-1, 1):
        box((350 + s*155, 23, 465), (10, 15, 313), wood, radius=3, axis=0, bevel=1)
        box((350 + s*93, 23, 620), (122, 15, 10), wood, radius=4, bevel=1)
    box((350, 23, 310), (310, 15, 10), wood, radius=3, bevel=1)
    for step in range(-14, 15):
        tint = 'b4b977' if step % 5 == 0 else '668968'
        box((350 + 10*step, 20.5, 465), (.55, .3, 293), tint)
        box((350, 20.6, 465 + 10*step), (293, .3, .55), tint)
    # Single-board computer with pin headers and ribbon sockets.
    box((288, 24, 469), (88, 6, 62), '245264', radius=4, axis=1)
    for i in range(16):
        box((253 + 4.5*i, 30, 445), (2.3, 6, 4), GOLD, 'alloy')
    box((282, 31, 470), (28, 8, 26), INK, 'alloy', 3, 1, 1)
    for x in (261, 286, 313):
        box((x, 32, 495), (15, 10, 12), SILVER, 'alloy')
        box((x, 32, 501), (12, 6, 2), INK)
    for j in range(3):
        box((314, 30, 458 + j*9), (13, 6, 6), COAL)
    for y in (24, 30):
        kit.loop(415, y, 457, 42, 6, 'b63327', flat=True)
    kit.line((415, 27, 499), (415, 27, 528), 8, 'ad261e')
    box((415, 27, 535), (15, 10, 23), INK, radius=3, bevel=1)
    box((415, 27, 551), (11, 5, 11), SILVER, 'alloy', 2)


def controls(kit):
    box = kit.extrude
    # Desktop controls with a three-by-three set of lit glass keys.
    box((1346, 6, 185), (121, 12, 93), COAL, radius=11, axis=1, bevel=2)
    box((1346, 61, 169), (68, 108, 18), COAL)
    box((1346, 83, 191), (125, 139, 30), COAL, radius=19, bevel=5)
    box((1346, 83, 207), (117, 131, 6), INK, 'glass', 17, bevel=2)
    for i in range(9):
        x, y = 1310 + i % 3 * 36, 44 + (i // 3) * 39
        cap = ('eebb84', 'eae3d6', '969693')[i % 3]
        box((x, y, 212), (31, 34, 6), cap, 'glass', 7, bevel=1)
        box((x, y, 216), (8 + (i % 4)*2, 10, 2), EDGE, radius=3)
    # Round desktop driver and brushed trim.
    box((1482, 9, 157), (108, 18, 106), COAL, radius=36, axis=1, bevel=2)
    box((1482, 78, 146), (122, 122, 94), COAL, radius=61, bevel=6)
    box((1482, 78, 193), (114, 114, 8), '6b6762', 'alloy', 57, bevel=2)
    box((1482, 78, 198), (108, 108, 7), INK, radius=54, bevel=2)
    for i in range(36):
        a = i * pi / 18
        kit.line((1482 + cos(a)*11, 78 + sin(a)*11, 202),
                 (1482 + cos(a)*53, 78 + sin(a)*53, 202), 1.25, EDGE)
    box((1482, 78, 204), (21, 21, 6), COAL, 'alloy', 10.5, bevel=1)
    box((1482, 78, 208), (9, 9, 3), GOLD, 'alloy', 4.5)


def tools(kit):
    box = kit.extrude
    # Perforated arm-mounted board, safely forward of the microphone clamp.
    box((1671, 6, 310), (169, 12, 66), COAL, radius=9, axis=1, bevel=2)
    box((1671, 187, 310), (167, 357, 13), COAL, radius=11, bevel=2)
    for i in range(11):
        for j in range(14):
            x, y = 1601 + i * 14, 42 + j * 22 + (i % 2)*11
            face = [kit.vertex((x+dx, y+dy, 316.7), (0, 0, 1), INK, 'satin')
                    for dx, dy in ((-2, -6), (2, -6), (2, 6), (-2, 6))]
            a, b, c, d = face
            kit.batches['satin'][1].extend((a, b, c, a, c, d))
    for x in (1598, 1744):
        for y in (22, 353):
            box((x, y, 317), (7, 7, 4), SILVER, 'alloy', 3.5)
    # Driver rack with four gold collars, caliper and two coiled leads.
    box((1639, 263, 331), (91, 11, 32), EDGE, radius=3)
    for x in (1608, 1628, 1648, 1668):
        box((x, 300, 331), (14, 78, 14), INK, radius=7, axis=1, bevel=1)
        box((x, 324, 331), (15, 4, 15), GOLD, radius=7.5, axis=1)
        box((x, 274, 331), (16, 9, 16), 'f6a020', radius=8, axis=1)
        kit.line((x, 259, 331), (x, 216, 331), 4, SILVER, 'alloy')
    box((1718, 246, 325), (12, 187, 7), SILVER, 'alloy')
    for i in range(20):
        box((1719, 166+i*6, 329), (8 if i % 5 == 0 else 4, 1, 1), COAL)
    for y, tip in ((337, -14), (308, 14)):
        box((1713, y, 330), (53, 8, 8), PALE, 'alloy', 3)
        kit.line((1689, y, 330), (1689, y+tip, 330), 6, PALE, 'alloy')
    box((1717, 305, 335), (29, 19, 9), EDGE, radius=3)
    box((1717, 305, 340), (21, 12, 2), 'afbba3', 'glass')
    for x, y, tint in ((1631, 143, '788958'), (1707, 111, 'dfc9ad')):
        kit.line((x, y+37, 316), (x, y+37, 340), 6, SILVER, 'alloy')
        kit.loop(x, y, 328, 32, 8, tint)
        kit.loop(x, y, 334, 27, 8, tint)
        box((x, y+30, 333), (12, 22, 16), INK, radius=4)
    box((1680, 40, 347), (131, 33, 61), '86965d', radius=9, axis=1, bevel=2)
    box((1680, 56.5, 347), (124, 1, 54), '303b29', radius=8, axis=1)
    # Open parts tub and scissors, tucked behind the working edge.
    box((1492, 5, 408), (179, 10, 199), INK, radius=11, axis=1, bevel=2)
    for side in (-1, 1):
        box((1492 + side*85, 50, 408), (9, 97, 190), COAL, radius=4, axis=0, bevel=1)
        box((1492, 50, 408 + side*95), (171, 97, 9), COAL, radius=4, bevel=1)
    for side in (-1, 1):
        kit.line((1466 - side*21, 11, 341), (1466 + side*15, 110, 341), 6, SILVER, 'alloy')
        kit.loop(1466 + side*20, 127, 341, 16, 7, INK)
    for i in range(3):
        kit.loop(1506 + 3*i, 65, 382 + 21*i, 42, 5, EDGE)


def furnishings():
    from walnut_room import room, interior_light
    from walnut_details import details
    from room_entry import architecture
    from walnut_gallery import gallery
    from walnut_shoes import shoes
    from walnut_chair import chair

    desktop = Kit('Workbench | Desktop kit', (2111, 998, -4130))
    for build in (devices, project, controls, tools):
        build(desktop)
    return [desktop, *room(Kit), *details(Kit, interior_light), *architecture(Kit, interior_light),
            *chair(Kit), *gallery(Kit), *shoes(Kit)]


if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser(description='Create an unbaked furniture preview')
    parser.add_argument('output', type=Path)
    write(parser.parse_args().output, *furnishings())
