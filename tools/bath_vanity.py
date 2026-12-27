"""West-facing vanity, in the bathroom's world-space millimetres."""

from math import cos, hypot, pi, sin
from random import Random

from walnut_chair import X, Y, lathe, sweep

NICKEL = 'dedad2'
STEEL = 'ada9a2'
GLAZE = 'faf9f6'
ENAMEL = 'eee9df'
INK = '26282a'
SINK_X, SINK_Z = 6740, -4220
TOP = 883


def _surface(kit, finish, rings, sections, sample):
    """Join adjacent profile rings. The last sample wraps back to the first."""
    previous = None
    for params in rings:
        vertices = []
        for i in range(sections):
            t = i * 2 * pi / sections
            p, n, tint = sample(cos(t), sin(t), *params)
            vertices.append(kit.vertex(p, n, tint, finish))
        if previous:
            indices = kit.batches[finish][1]
            for i in range(sections):
                a, b = previous[i - 1], previous[i]
                c, d = vertices[i - 1], vertices[i]
                indices.extend((a, c, d, a, d, b))
        previous = vertices
    return previous


def _counter(kit):
    # The stone deck and the glazed bowl share the inner contour. No hidden
    # rectangular slab spans the recess, even below the countertop.
    def ring(c, s, rx, rz, y, slope, tint, square=False, inset=0):
        if square:
            fraction = max(abs(c), abs(s))
            x = 6745 + rx * c / fraction
            z = SINK_Z + rz * s / fraction
            p = (x + (SINK_X + 182*c - x) * inset, y,
                 z + (SINK_Z + 224*s - z) * inset)
            nx = (1 if c > 0 else -1) if abs(c) >= abs(s) - 1e-7 else 0
            nz = (1 if s > 0 else -1) if abs(s) >= abs(c) - 1e-7 else 0
        else:
            p = SINK_X + rx * c, y, SINK_Z + rz * s
            nx, nz = c / rx, s / rz
        k = sin(slope) / hypot(nx, nz)
        return p, (nx * k, cos(slope), nz * k), tint

    quartz = 'e6dfd3'
    _surface(kit, 'stone', [
        (248, 400, 838, pi, 'a39b91', True),
        (297, 437, 838, pi, 'b7afa1', True),
        (300, 440, 841, pi/2, 'd0c7b8', True),
        (300, 440, TOP - 5, pi/2, quartz, True),
        (299, 439, TOP - 2, .78, quartz, True),
        # Sample the broad deck between the outer edge and the basin.
        # This gives the AO bake contact points under the freestanding items.
        *((295, 435, TOP, 0, quartz, True, i/13) for i in range(13)),
        (182, 224, TOP, 0, quartz),
        (170, 212, TOP, 0, 'd4cabb'),
        (166, 208, TOP - 2, -.90, 'cfc5b8'),
        (165, 207, TOP - 5, -pi/2, 'b9b1a5'),
        (165, 207, 864, -pi/2, 'ada699'),
    ], 128, ring)
    _surface(kit, 'porcelain', [
        (165, 207, 864, 0, 'b7b6b1'),
        (159, 201, 864, -.15, 'dfdeda'),
        (155, 197, 861, -1.25, GLAZE),
        (153, 195, 842, -1.40, GLAZE),
        (146, 188, 817, -1.17, GLAZE),
        (134, 174, 797, -.90, GLAZE),
        (111, 149, 777, -.60, 'eceae7'),
        (83, 112, 764, -.32, 'e1dfdb'),
        (57, 69, 757, -.18, 'dad8d4'),
        (36, 36, 754, -.08, 'd2d0cb'),
        (29, 29, 753, -.07, 'c2c1bc'),
    ], 128, ring)
    # Pop-up drain with a reveal below the stopper.
    for r, y, h, color in [(31, 753, 3, NICKEL), (25, 755, 2, INK), (21, 757, 3, STEEL)]:
        kit.extrude((SINK_X, y, SINK_Z), (2*r, h, 2*r), color, 'chrome', r, 1, min(1, h/3))
    kit.extrude((7024, 904, SINK_Z), (42, 44, 880), quartz, 'stone', 3, 2, 1)


def _cabinet(kit, doors):
    box = kit.extrude
    box((6805, 53, SINK_Z), (440, 94, 820), '99958d')
    # Leave the internal volume open for the undermount basin.
    for side in (-1, 1):
        box((6770, 468, SINK_Z + side * 409), (510, 740, 22), ENAMEL, 'satin', 3, 0, 2)
    box((7014, 468, SINK_Z), (22, 740, 798), ENAMEL, 'satin', 3, 0, 2)
    for y, height in ((758, 160), (116, 36)):
        box((6527, y, SINK_Z), (24, height, 800), ENAMEL, 'satin', 3, 0, 2)
    for side in (-1, 1):
        box((6527, 405, SINK_Z + side * 383), (24, 552, 34), ENAMEL, 'satin', 3, 0, 2)
    box((6770, 110, SINK_Z), (468, 24, 798), ENAMEL)
    _supplies(kit)
    # False drawer masks the bowl. The paired doors have recessed panels.
    box((6501, 758, SINK_Z), (22, 144, 811), ENAMEL, 'satin', 3, 0, 2)
    for side, door in zip((-1, 1), doors):
        box = door.extrude
        z = SINK_Z + side * 205
        box((6505, 394, z), (14, 570, 400), 'd6d3cb', 'satin', 3, 0, 1)
        for sign in (-1, 1):
            box((6498, 394, z + sign * 173), (18, 570, 54), ENAMEL, 'satin', 3, 0, 2)
            box((6498, 394 + sign * 258, z), (18, 54, 292), ENAMEL, 'satin', 3, 0, 2)
        box((6495, 394, z), (14, 420, 248), ENAMEL, 'satin', 8, 0, 5)
        z = SINK_Z + side * 34
        for x, depth, r in [(6487, 5, 14), (6478, 15, 7), (6467, 10, 12)]:
            box((x, 598, z), (depth, 2*r, 2*r), STEEL, 'chrome', r, 0, 2)
        box((6460, 598, z), (17, 32, 32), NICKEL, 'chrome', 16, 0, 6)
        for y in (169, 610):
            box((6507, y, SINK_Z + side * 408), (12, 42, 11), STEEL, 'chrome', 4, 1, 1)
    box = kit.extrude
    for offset in (-1, 1):
        box((6486, 758 + 40*offset, SINK_Z), (10, 18, 733), ENAMEL, 'satin', 4, 0, 3)
        box((6486, 758, SINK_Z + 358*offset), (10, 62, 17), ENAMEL, 'satin', 4, 0, 3)


def _supplies(kit):
    # Visible pipework, spare hand towels and a tray of everyday supplies.
    box = kit.extrude
    lathe(kit, (SINK_X, 699, SINK_Z), Y,
          [(-97,19),(-47,19),(-47,26),(-40,26),(-40,19),(20,19),(22,35),(60,35)],
          STEEL, 'chrome')
    sweep(kit, [(x,y,SINK_Z,20,20) for x,y in (
        (6740,615),(6740,519),(6749,481),(6781,466),(6812,477),(6825,520),
        (6843,568),(6888,575),(7005,575))], 'e2e1dc', axis=(0,0,1), power=1)
    lathe(kit, (6976,575,SINK_Z), X, [(0,27),(12,27),(17,42),(29,42)], STEEL, 'chrome')
    # Tray with mitred rim on the right, a stack of folded linen on the left.
    x, z = 6706, SINK_Z+168
    box((x,131,z), (295,18,325), '9e764e', 'wood', 12, 1, 3)
    for side in (-1, 1):
        box((x + 141*side,162,z), (13,65,325), 'ae8661', 'wood', 5, 1, 3)
        box((x,162,z + 156*side), (272,65,13), '916d49', 'wood', 5, 1, 3)
    for i, (dx,dz,r,h,tint) in enumerate(((-67,76,55,181,'f3ece0'),
            (-67,-49,52,214,'306061'),(61,60,53,257,'929e82'),(52,-61,49,277,'b06733'))):
        base = (x+dx, 140, z+dz)
        lathe(kit, base, Y, [(0,r-6),(7,r),(h-39,r),(h-29,r-6),(h-14,19),(h,17)], tint)
        lathe(kit, base, Y, [(h-8,20),(h+14,20),(h+16,18)], INK if i%2 else GLAZE)
        lathe(kit, base, Y, [(57,r+.5),(h-65,r+.5)], 'ddd9c7' if i else '9ab3b5')
    for i, tint in enumerate(('919183','9eaaa0','d7d3c9','ede7df')):
        x, y, z = 6755 + 8*sin(3*i), 160 + i*74, SINK_Z-202 + 9*cos(4*i)
        box((x,y,z), (389,76,286),tint,'terry',32,0,10)
        box((x-191,y,z), (16,52,278),tint,'terry',8,0,6)
        box((x-199,y+4,z), (6,5,254),'796e61','terry',2,2,1)


def _paper_roll(kit):
    # Fit the cantilevered holder to the right cabinet side, clear of the door.
    box = kit.extrude
    box((6575, 599, -3794), (38, 38, 12), STEEL, 'chrome', 19, 2, 2)
    box((6575, 599, -3716), (15, 15, 149), NICKEL, 'chrome', 7.5, 2, 2)
    box((6620, 599, -3647), (105, 14, 14), NICKEL, 'chrome', 7, 0, 1)
    box((6666, 599, -3720), (15, 15, 161), NICKEL, 'chrome', 7.5, 2, 2)
    box((6666, 599, -3720), (39, 39, 114), '71624d', 'satin', 19.5, 2)
    box((6666, 599, -3720), (120, 120, 111), 'f3f0e9', 'cloth', 60, 2, 1)
    # A short sheet unrolls over the end and curls away from the cabinet.
    # Use both sides of the same continuous strip so its reverse reads in the mirror.
    profile = [(6609, 621), (6605, 599), (6606, 563), (6612, 516),
               (6615, 465), (6611, 413), (6603, 397)]
    indices = kit.batches['cloth'][1]
    for side in (-1, 1):
        for i, (x, y) in enumerate(profile):
            dx = profile[min(i+1, len(profile)-1)][0] - profile[max(0, i-1)][0]
            dy = profile[min(i+1, len(profile)-1)][1] - profile[max(0, i-1)][1]
            d = side * hypot(dx, dy)
            for edge in (-1, 1):
                v = kit.vertex((x, y, -3720 + edge * 55 * side), (dy/d, -dx/d, 0),
                               'f3f0e9', 'cloth')
            if i:
                indices.extend((v-3, v-1, v, v-3, v, v-2))


def _tap(kit, handle):
    # A continuous bent tube keeps the chrome highlights smooth around the arch.
    def arch(c, s, turn):
        radius = 88 + c * 12
        p = 6862 + radius * cos(turn), 1010 + radius * sin(turn), SINK_Z + s * 12
        return p, (c * cos(turn), c * sin(turn), s), NICKEL

    _surface(kit, 'chrome', [(i * pi / 24,) for i in range(25)], 24, arch)
    box = kit.extrude
    for offset in (-90, 0, 90):
        z = SINK_Z + offset
        for dia, h, y, color in [(48, 4, 885, INK), (46, 7, 889, STEEL), (37, 42, 912, NICKEL)]:
            box((6950, y, z), (dia, h, dia), color, 'chrome', dia/2, 1, 1)
        if offset:
            sign = 1 if offset > 0 else -1
            box((6950, 934, z), (34, 3, 34), INK, 'satin', 17, 1)
            lever = handle.extrude if sign > 0 else box
            lever((6950, 944, z), (36, 18, 36), NICKEL, 'chrome', 18, 1, 2)
            lever((6950, 944, z + sign * 42), (19, 10, 72), NICKEL, 'chrome', 5, 1, 2)
            lever((6950, 953.5, z), (6, 1, 6), 'ad4641' if sign < 0 else '4f789c', 'satin', 3, 1)
    for x, y, h, r, tint in [(6950, 939, 14, 16, STEEL), (6950, 977, 66, 12, NICKEL),
                              (6774, 1003, 14, 12, NICKEL), (6774, 991, 11, 13, STEEL),
                              (6774, 985, 2, 10, INK)]:
        box((x, y, SINK_Z), (r*2, h, r*2), tint, 'chrome', r, 1, min(1, h/3))


def _toiletries(kit):
    box = kit.extrude
    # Walnut corral with a lip for the dispenser and toothbrush.
    box((6790, 890, -4530), (292, 14, 174), '875938', 'wood', 17, 1, 3)
    box((6790, 897, -4530), (273, 2, 155), '583922', 'wood', 11, 1)
    x, z = 6710, -4515

    def bottle(c, s, height, radius, angle, color):
        return ((x + c * radius, 898 + height, z + s * radius),
                (c * cos(angle), sin(angle), s * cos(angle)), color)

    _surface(kit, 'glass', [
        (0, 33, -.8, '412010'), (3, 37, -.24, '532511'), (10, 38, 0, '804219'),
        (92, 38, 0, '793616'), (100, 37, .24, '904621'), (108, 33, .77, '874221'),
        (114, 24, 1.15, '773717'), (117, 15, 1, '6e3211'), (122, 15, 0, '6e3211')
    ], 24, bottle)
    # Cream wrap and small bands of ink rather than a readable product label.
    box((x, 953, z), (77, 57, 77), 'f1e4c8', 'satin', 38.5, 1)
    for y, w, h in ((967, 19, 3), (954, 27, 1.5), (950, 25, 1), (946, 17, 1), (934, 14, 1)):
        box((x - 38.5, y, z), (1, h, w), '4a3827')
    for y, h, r in ((1026, 18, 17), (1043, 16, 7), (1053, 8, 12)):
        box((x, y, z), (2*r, h, 2*r), INK, 'satin', r, 1, 2)
    box((x - 26, 1054, z), (58, 7, 13), INK, 'satin', 6, 1, 2)
    kit.line((x - 52, 1054, z), (x - 55, 1043, z), 7, INK)
    # Toothbrush stand, handle, switch, neck, and bristles.
    x, z = 6855, -4529
    for y, h, r, tint in ((908, 20, 31, 'bdb5a8'), (918, 8, 25, GLAZE),
                          (988, 135, 14, 'e9eae6'), (1057, 5, 12, STEEL),
                          (1065, 13, 9, 'eceae6'), (1099, 56, 5, GLAZE)):
        box((x, y, z), (r*2, h, r*2), tint, 'satin', r, 1, 2)
    box((x-14, 1018, z), (3, 13, 13), '899895', 'satin', 6.5, 0, 1)
    box((x, 1131, z), (7, 25, 10), GLAZE, 'satin', 4, 0, 1)
    for i in range(5):
        box((x - 8, 1122 + i * 4.5, z), (10, 4, 9), '6b9a97' if i % 2 else 'c5d7d1')
    # The sage organizer to the right has rolled top edges and a real interior.
    sage = '8a9b7e'
    box((6782, 890, -3910), (149, 14, 176), '5a6852', 'satin', 10, 1, 3)
    for side in (-1, 1):
        box((6782 + side*71, 927, -3910), (8, 85, 169), sage, 'satin', 6, 0, 2)
        box((6782, 927, -3910 + side*84), (144, 85, 8), sage, 'satin', 6, 2, 2)
    # Teal rinse bottle, capped tube, round tin, placed inside the organizer.
    for y, h, r, tint in ((969, 144, 33, '418480'), (981, 51, 34, 'e2e4da'),
                          (1041, 22, 26, '418480'), (1062, 27, 18, 'c26b3f')):
        box((6809, y, -3948), (r*2, h, r*2), tint, 'satin', r, 1, min(h/3, 8))
    for y, h, d, tint in ((911, 29, 38, '435866'), (973, 100, 42, 'e6e4d7'),
                          (980, 24, 43, '547666')):
        box((6750, y, -3890), (d, h, d), tint, 'satin', d/2, 1, 3)
    for y, h, d, tint in ((934, 76, 56, INK), (980, 18, 58, 'b6afa1')):
        box((6811, y, -3866), (d, h, d), tint, 'satin', d/2, 1, 3)
    # Low sage ceramic jar on the clear right-hand return.
    for y, h, d, tint, finish in ((911, 56, 91, '83988b', 'porcelain'),
                                   (939, 3, 87, '505b52', 'satin'),
                                   (948, 16, 92, 'ae8058', 'wood')):
        box((6634, y, -3912), (d, h, d), tint, finish, d/2, 1, min(h/3, 4))


def _mirror(kit):
    box = kit.extrude
    for z in (-4743, -3237):
        box((7006, 1400, z), (16, 950, 14), STEEL, 'chrome', 3, 1, 1)
    for y in (932, 1868):
        box((7006, y, -3990), (16, 14, 1492), STEEL, 'chrome', 3, 2, 1)
    # The ledge over the cistern meets the three plant pots at Y=950.
    box((6958, 928, -3640), (182, 44, 820), 'e6dfd3', 'stone', 5, 1, 3)
    box((6977, 894, -3510), (138, 24, 540), 'c8bfb5', 'stone', 3, 1, 1)
    box((7030, 904, -3510), (38, 42, 540), 'e6dfd3', 'stone', 3, 2, 1)

    def speaker(c, s, angle):
        radius = 52 * cos(angle)
        n = c * cos(angle), sin(angle), s * cos(angle)
        return (6944 + radius*c, 993 + 51*sin(angle), -3362 + radius*s), n, INK

    _surface(kit, 'cloth', [(-.99 + 1.95 * i/14,) for i in range(15)], 24, speaker)
    box((6944, 1034, -3362), (62, 5, 62), '15171b', 'glass', 31, 1, 2)
    _succulents(kit)


def _succulents(kit):
    # Tapered charcoal pots. Slight offsets avoid identical reflected crowns.
    rng = Random(92)
    for plant, (x, z, color) in enumerate(((6930, -3960, '41433f'),
                                           (6935, -3780, '373739'),
                                           (6928, -3590, '41403f'))):
        def pot(c, s, height, radius, tilt, tint):
            p = x + radius*c, 950 + height, z + radius*s
            return p, (cos(tilt)*c, sin(tilt), cos(tilt)*s), tint

        _surface(kit, 'satin', [
            (0, 24, -.55, '201d1c'), (3, 27, -.1, color), (52, 33, -.1, color),
            (54, 35, -.6, color), (58, 35, .7, '545451'), (59, 33, pi/2, '61615e'),
            (58, 30, 2.8, color), (51, 30, pi, '231e1c'),
        ], 22, pot)
        kit.extrude((x, 1000, z), (62, 4, 62), '392e25', 'satin', 31, 1)

        # Each fleshy leaf has a curved axis, thick midrib and tapered tip.
        # Unfurl successive whorls from horizontal outer leaves to the core.
        for i in range(25):
            age = i / 24
            angle = i * 2.399963 + plant + rng.uniform(-.11, .11)
            dx, dz = cos(angle), sin(angle)
            length = (1 - .37*age) * rng.uniform(.9, 1.13) * (46, 62, 50)[plant]
            half_width = (1 - .36*age) * (12, 8, 11)[plant]
            tilt = (.4, .74, .3)[plant] + age * 1.13 + rng.uniform(-.12, .12)
            span = min(tilt * 1.5, .72)
            body = rng.choice(('75975e', '83a66b', '638458', '779c72'))
            tip = rng.choice(('bacf89', 'a9cb8a', 'a2bf77', 'd2b786'))

            def leaf(c, s, t, width, tint):
                # Integrate an arc of constant curvature from the rosette.
                a = tilt + span * (.5 - t)
                a0 = tilt + span * .5
                r = 8*(1-age) + length * (sin(a0)-sin(a)) / span
                y = 999 + age*18 + length * (cos(a)-cos(a0)) / span
                w = width*half_width
                r -= w * .41 * s * sin(a)
                y += w * .41 * s * cos(a)
                p = x + r*dx - w*c*dz, y, z + r*dz + w*c*dx
                u, v = .41*c/hypot(.41*c, s), s/hypot(.41*c, s)
                n = -dz*u - v*sin(a)*dx, v*cos(a), dx*u - v*sin(a)*dz
                return p, n, tint

            _surface(kit, 'satin', [(0, .24, '384c32'), (.29, .8, '507544'),
                     (.66, 1., body), (.9, .58, body), (1., .035, tip)], 8, leaf)


def _lights(kit):
    box = kit.extrude
    kit.finishes['diffuser'] = (.38, 0, (1, .82, .58))
    box((7035, 2000, -4120), (30, 94, 847), STEEL, 'chrome', 47, 0, 4)
    box((7020, 2000, -4120), (9, 75, 828), NICKEL, 'chrome', 37.5, 0, 3)
    for z in (-4435, -4225, -4015, -3805):
        for x, h, r, color in ((7009, 16, 35, STEEL), (6973, 59, 25, NICKEL),
                                (6949, 6, 29, STEEL)):
            box((x, 2000, z), (h, 2*r, 2*r), color, 'chrome', r, 0, 2)

        def globe(c, s, angle):
            n = cos(angle), c * sin(angle), s * sin(angle)
            return tuple(k + 53 * v for k, v in zip((6900, 2000, z), n)), n, 'fff3dd'

        last = _surface(kit, 'diffuser', [(.36 + (pi - .36) * i / 17,) for i in range(17)], 28, globe)
        pole = kit.vertex((6847, 2000, z), (-1, 0, 0), 'fff3dd', 'diffuser')
        for i, v in enumerate(last):
            kit.batches['diffuser'][1].extend((last[i - 1], pole, v))


def build(Kit, lighting):
    vanity = Kit('Bath | Vanity', lighting=lighting)
    doors = [Kit('Bath | Cabinet ' + side, lighting=lighting) for side in ('left','right')]
    handle = Kit('Bath | Cold lever', lighting=lighting)
    _cabinet(vanity, doors)
    _paper_roll(vanity)
    _counter(vanity)
    _tap(vanity, handle)
    _toiletries(vanity)
    _mirror(vanity)
    lights = Kit('Bath | Vanity light', lighting=lighting)
    _lights(lights)
    return [vanity, lights, handle, *doors]


def water(Kit, lighting):
    # Keep the jet out of the static occlusion bake so an idle sink stays dry.
    kit = Kit('Bath | Running tap', lighting=lighting)
    kit.finishes['water'] = (.10, .13, None)

    def stream(c, s, h, radius):
        return ((6774 + radius*c, h, SINK_Z - radius*s), (c, 0, -s), 'bcdded')

    # A free jet tapers as the water accelerates, then flares at the basin.
    _surface(kit, 'water', [(986-11*i, 7.5/(1+.20*i)**.25) for i in range(21)]
             + [(760,6), (757,10), (755,15)], 14, stream)
    # Shallow splash at the strike point. Contour its underside to the bowl.
    def splash(c, s, radius):
        x, z = 34 + radius*c, -radius*s
        y = 755 + (x*x + .64*z*z) * .00096 + 3*(1-radius/56)
        return ((6740+x, y, SINK_Z+z), (0,1,0), 'dbecf0')

    _surface(kit, 'water', [(i,) for i in (6,10,17,28,40,56)], 22, splash)
    return kit
