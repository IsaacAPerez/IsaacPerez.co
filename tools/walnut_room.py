"""Fixed furnishings in v6 room coordinates (mm). See build-workbench.py."""

from math import exp, sin
from random import Random

BLACK = '252322'
ASH = '393633'
BIRCH = 'e5b882'


def wall_light(p, n):
    x, y, z = p
    # Vertical falloff of the concealed shelf strip, with dimmer returns.
    strip = max(0, min(1, (830 - abs(x - 3000)) / 150))
    wash = strip * exp(-abs(y - 2026) / 99) if y < 2056 else 0
    edge = .45 + .55 * max(0, n[2])
    return [edge * (base + wash * glow) for base, glow in
            zip((.86, .72, .59), (7, 3.4, 1.25))]


def walnut(kit):
    # The reveal leaves the diploma, light shelf and passage pegboard clear.
    kit.extrude((3000, 1695, -4196), (1660, 1910, 7), '1a1512', 'cloth')
    rng = Random(42)
    levels = (740, 1020, 1350, 1830, 1940, 1990, 2030, 2055, 2110, 2320, 2540, 2650)
    for i in range(42):
        x = 3000 + (i - 20.5) * 39.5
        tone = rng.uniform(.84, 1.10)
        # Recessed sides, bevels and thin, irregular streaks on the face.
        previous = []
        for y in levels:
            wave = sin(y * .012 + i)
            row = []
            sections = [(-14, -4193, -1, 0), (-14, -4179, -.8, .6),
                        (-12, -4177, 0, 1), (-5 + wave, -4177, 0, 1),
                        (1 + wave, -4177, 0, 1), (8 - wave, -4177, 0, 1),
                        (12, -4177, 0, 1), (14, -4179, .8, .6), (14, -4193, 1, 0)]
            for col, (offset, z, nx, nz) in enumerate(sections):
                value = tone * (.88 if col == 3 else 1) * rng.uniform(.94, 1.05)
                color = ''.join('%02x' % int(c * value) for c in (157, 92, 53))
                row.append(kit.vertex((x + offset, y, z), (nx, 0, nz), color, 'satin'))
            if previous:
                for a, b, c, d in zip(previous, previous[1:], row[1:], row):
                    kit.batches['satin'][1].extend((a, b, c, a, c, d))
            previous = row
    kit.finishes['strip'] = (.6, 0, (1.0, .56, .22))
    kit.extrude((3000, 2048, -4115), (1510, 14, 20), '463423')
    kit.extrude((3000, 2040, -4112), (1496, 7, 20), 'ffdfa8', 'strip')
    # Two flush black panels, each mounted at four points.
    kit.extrude((3000, 1565, -4148), (4, 556, 4), '100f0e')
    for x in (2225, 2975, 3025, 3775):
        for y in (1310, 1820):
            kit.extrude((x, y, -4147), (12, 12, 5), 'ad9d88', 'alloy', 6)


def interior_light(p, n):
    x, y, z = p
    front = max(0, -n[0])
    key = .48 + .35 * front + .38 * max(n[1], 0)
    if x > 4000:
        key *= max(.28, min(1, (4530 - x) / 420))
    return (key, key * .85, key * .66)


def _locker_tag(kit, x, y, z, title):
    """Brass card pull. Stencil the tiny block letters directly on its insert."""
    glyphs = {
        'A': '25755', 'B': '65656', 'C': '34443', 'E': '74647',
        'I': '72227', 'K': '55655', 'L': '44447', 'N': '57775', 'O': '75557',
        'P': '75744', 'R': '75655', 'S': '74717', 'T': '72222',
    }
    box = kit.extrude
    box((x - 2, y, z), (5, 49, 163), '977651', 'alloy', 4, 0, 1.6)
    box((x - 4.6, y, z), (2, 36, 130), '423625', radius=2, axis=0)
    box((x - 5.5, y, z), (1, 31, 125), 'e5d6b5')
    for side in (-1, 1):
        box((x - 5, y, z + 73 * side), (2, 7, 7), 'e5c58c', 'alloy', 3.5, 0, .7)
    # The closet faces -X. Each bit set is a single outward-facing ink quad.
    indices = kit.batches['satin'][1]
    for i, char in enumerate(title):
        for row, bits in enumerate(glyphs[char]):
            for col in range(3):
                if int(bits) & (4 >> col):
                    h = y + (2 - row) * 4
                    u = z + ((i - (len(title) - 1) / 2) * 4.5 + col - 1) * 4
                    a, b, c, d = [kit.vertex((x - 6.3, h + dy, u + dz), (-1, 0, 0), '302e24', 'satin')
                                  for dy, dz in ((2, -2), (-2, -2), (-2, 2), (2, 2))]
                    indices.extend((a, b, c, a, c, d))


def _canvas_bin(kit, x, y, z, color, label):
    """Sewn face, bound lid, metal-backed webbing pull and paper stock card."""
    box = kit.extrude
    tone = bytes.fromhex(color)

    def shade(factor):
        return ''.join('%02x' % min(255, round(c * factor)) for c in tone)

    box((x + 171, y, z), (342, 202, 328), color, 'cloth', 9, 0, 3)
    # Low-frequency variation in the dyed cotton stays visible at a distance.
    rng = Random(y + z)
    previous = []
    for j in range(17):
        row = []
        for i in range(25):
            wave = sin(i * 1.7 - j * 1.05)
            dye = .99 + .023 * wave + rng.uniform(-.03, .03)
            p = (x - 1 + .42 * wave, y + j * 11 - 88, z + i * 12.75 - 153)
            row.append(kit.vertex(p, (-1, 0, 0), shade(dye), 'cloth'))
        if previous:
            for a, b, c, d in zip(previous, previous[1:], row[1:], row):
                kit.batches['cloth'][1].extend((a, b, c, a, c, d))
        previous = row
    box((x + 167, y + 94, z), (350, 18, 333), shade(.86), 'cloth', 6, 0, 2)
    for side in (-1, 1):
        box((x - 1, y - 1, z + 154 * side), (4, 181, 5), shade(.73), 'cloth')
        box((x - 1, y + 87 * side, z), (4, 6, 309), shade(.79), 'cloth')
    # Two leather tabs hold the curved pull away from the bin face.
    grip = y + 41
    for side in (-1, 1):
        off = z + 71 * side
        box((x - 5, grip, off), (9, 36, 31), '47352a', 'cloth', 5, 0, 1)
        box((x - 10, grip, off + 6 * side), (3, 8, 8), 'c1a57c', 'alloy', 4, 0, 1)
        box((x - 18, grip, off - 10 * side), (23, 27, 7), '302620', radius=3, axis=0, bevel=1)
    box((x - 29, grip, z), (9, 28, 128), '392c23', 'cloth', 5, 0, 2)
    for side in (-1, 1):
        kit.line((x - 34, grip + 10 * side, z - 58), (x - 34, grip + 10 * side, z + 58),
                 1.5, '8e7257', 'cloth')
    _locker_tag(kit, x - 2, y - 36, z, label)


def storage(kit):
    # The right bay is behind the original movable mirror. Keep the three
    # trays inside the door track and light the back less than the fronts.
    box = kit.extrude
    brass = 'c6a475'
    ink = '1b1918'
    box((4280, 345, -1725), (428, 686, 820), BLACK)
    for z in (-1925, -1525):
        box((4056, 358, z), (20, 635, 394), ASH, axis=0, radius=5, bevel=2)
        # Brushed metal backplate and a lathe-turned mushroom knob.
        for x, diameter, depth, color in ((4045, 37, 4, '837362'), (4041, 14, 8, brass),
                                          (4037, 27, 7, 'cfbc9d')):
            box((x, 600, z), (depth, diameter, diameter), color, 'alloy', diameter / 2, 0, 1.5)
    for y in (702, 1080, 1458):
        box((4275, y, -1725), (398, 28, 784), BLACK, radius=2, axis=0, bevel=1)
    for z in (-2103, -1725, -1347):
        box((4275, 1080, z), (398, 734, 28), BLACK, radius=2, axis=0, bevel=1)
    for z, color, label, upper in ((-1914, '73764d', 'CABLES', 'PRINT'),
                                   (-1536, 'c9874b', 'TOOLS', 'STOCK')):
        _canvas_bin(kit, 4084, 1196, z, color, label)
        _canvas_bin(kit, 4124, 1573, z, '464241', upper)
        # Stacked two-piece field cases. Recessed ribs break the lid reflection.
        box((4265, 1330, z), (267, 62, 285), '383639', radius=13, axis=0, bevel=6)
        box((4265, 1360, z), (269, 8, 287), ink, radius=3, axis=0, bevel=1)
        box((4265, 1376, z), (267, 26, 285), '454244', radius=9, axis=0, bevel=4)
        for off in (-108, -40, 40, 108):
            box((4266, 1390, z + off), (208, 4, 14), '535051', radius=6, axis=1, bevel=1)
        for side in (-1, 1):
            off = z + 79 * side
            box((4130, 1356, off), (11, 46, 37), ink, radius=5, axis=0, bevel=2)
            box((4123, 1353, off), (8, 30, 29), 'd29440', radius=3, axis=0, bevel=2)
            kit.line((4119, 1366, off - 14), (4119, 1366, off + 14), 5, brass, 'alloy')
            box((4120, 1339, off), (3, 4, 20), '5b4225')
        box((4125, 1332, z), (15, 12, 96), ink, radius=5, axis=0, bevel=2)
    for y in (801, 980):
        box((4108, y, -1914), (54, 169, 340), ASH, radius=5, axis=0, bevel=2)
        for side in (-1, 1):
            z = -1914 + 67 * side
            box((4080, y + 20, z), (5, 25, 25), '71583f', 'alloy', 12, 0, 1)
            kit.line((4080, y + 20, z), (4052, y + 20, z), 11, brass, 'alloy')
        kit.line((4052, y + 20, -1998), (4052, y + 20, -1830), 14, brass, 'alloy')
    for i in range(3):
        y = 726 + i * 112
        # Exposed ply laminations, shell pulls, and rivets.
        box((4253, y, -1536), (338, 16, 328), BIRCH)
        box((4090, y + 26, -1536), (18, 58, 328), BIRCH, radius=4, axis=0, bevel=2)
        for h in (2, 49, 52):
            box((4080, y + h, -1536), (2, 1, 319), 'af815a')
        box((4079, y + 30, -1536), (6, 28, 112), '63442c', 'alloy', 9, 0, 1)
        box((4075, y + 31, -1536), (6, 24, 107), ink, radius=8, axis=0, bevel=2)
        box((4067, y + 39, -1536), (18, 8, 73), '4a403a', 'alloy', 3, 0, 2)
        for direction in (-1, 1):
            box((4071, y + 31, -1536 + direction * 44), (3, 6, 6), brass, 'alloy', 3, 0, 1)
            box((4246, y + 30, -1536 + direction * 156), (312, 48, 16), BIRCH)
        if i == 1:
            # Green electronics work mat, screwdriver and three parts cards.
            box((4253, y + 12, -1536), (267, 8, 245), '326458')
            for off in (-62, 0, 62):
                box((4173, y + 34, -1536 + off), (72, 36, 52), '243a3d', radius=4, axis=1)
                box((4164, y + 58, -1536 + off), (32, 12, 31), ink)
                for pad in (-12, -4, 4, 12):
                    box((4147, y + 56, -1536 + off + pad), (8, 8, 4), brass, 'alloy')
            kit.line((4120, y + 31, -1658), (4120, y + 31, -1582), 21, '9b5731')
            kit.line((4120, y + 31, -1582), (4120, y + 31, -1440), 6, 'aea593', 'alloy')
        else:
            for side in (-1, 1):
                z = -1536 + side * 73
                box((4215, y + 26, z), (213, 36, 133), '7f7567', 'glass', 8, 0, 2)
                box((4215, y + 45, z), (202, 4, 123), '433d36', radius=6, axis=1)
                color = 'dfd3b8' if (i == 2) == (side == 1) else '262529'
                for h in (52, 61, 70):
                    kit.loop(4165, y + h, z, 46, 10, color, flat=True)
                box((4121, y + 62, z), (18, 29, 17), '976444', 'cloth', 3, 0)
                box((4132, y + 61, z + 34), (21, 21, 31), color, radius=5, axis=0)
                box((4132, y + 61, z + 53), (12, 8, 12), 'b5b4b2', 'alloy', 2, 0)


def bedside(kit):
    box = kit.extrude
    box((895, 626, -4150), (1628, 640, 60), '784829', radius=12, bevel=4)
    for y in (673, 797, 921):
        box((895, y, -4119), (1616, 3, 3), '492917')
    # A low opal lamp, brass foot and a tray for bedside objects.
    box((1854, 795, -3850), (155, 30, 155), 'ae8150', 'alloy', 77, 1, 4)
    kit.finishes['opal'] = (.7, 0, (1, .5, .15))
    box((1854, 845, -3850), (88, 74, 88), 'a26b35', 'alloy', 44, 1, 5)
    box((1854, 883, -3850), (184, 24, 184), 'ffd892', 'opal', 92, 1, 4)
    box((1854, 920, -3850), (176, 65, 176), 'ffd892', 'opal', 88, 1, 23)
    box((1854, 956, -3850), (130, 27, 130), 'ffd892', 'opal', 65, 1, 12)
    box((2025, 792, -3690), (153, 24, 212), '906244', radius=18, axis=1)
    box((2025, 809, -3690), (78, 13, 151), BLACK, radius=10, axis=1)
    box((2025, 816, -3690), (71, 2, 143), '1c2531', 'glass', 8, 1)


def printer(kit):
    # Continue the low cabinet beside the window. Its front faces east.
    box = kit.extrude
    ink = '16181b'
    frame = '39393c'
    box((250, 370, -1795), (380, 740, 410), '212226')
    box((440, 192, -1795), (10, 344, 383), frame, radius=5, axis=0)
    box((448, 337, -1795), (9, 19, 77), ink, radius=9, axis=0)
    box((441, 539, -1795), (8, 308, 370), ink)
    for i in range(4):
        z = -1675 - i * 80
        box((446, 546, z), (9, 232, 71), frame, radius=5, axis=0)
        box((451, 645, z), (3, 6, 21), '908e8d', 'alloy')
        box((451, 445, z), (3, 4, 4), '96d6de', 'cyan')

    # Recessed build plate, guide rails and print head inside the housing.
    box((260, 964, -1795), (350, 448, 380), frame, radius=13, axis=0, bevel=4)
    box((436, 950, -1795), (6, 361, 344), ink, 'glass', 7, 0)
    for z in (-1658, -1932):
        box((440, 951, z), (3, 319, 7), '888890', 'alloy')
    for y in (1039, 1059):
        box((443, y, -1795), (6, 6, 306), '89898b', 'alloy')
    box((442, 874, -1795), (8, 13, 283), '74675a', 'alloy')
    box((442, 886, -1795), (8, 9, 293), 'ba904c', 'alloy')
    box((449, 1026, -1750), (13, 91, 74), '9c9da1', 'alloy', 8, 0, 2)
    box((457, 1011, -1750), (5, 45, 45), ink, radius=22, axis=0)
    box((450, 974, -1750), (9, 15, 12), 'b69770', 'alloy')
    box((441, 1153, -1670), (21, 61, 117), ink, 'glass', 6, 0)
    box((452, 1148, -1664), (2, 5, 71), '76d4e8', 'cyan')
    box((449, 953, -1967), (23, 58, 11), 'b6a899', 'alloy', 5, 0)
    # Four spools inside a dark feeder with a rounded hood.
    box((251, 1211, -1795), (292, 46, 365), ink, radius=12, axis=1)
    box((246, 1282, -1795), (272, 143, 353), '26282c', 'glass', 33, 2, 4)
    for i, color in enumerate(('834332', 'b9a991', '605c59', '7a7752')):
        z = -1672 - 82 * i
        box((253, 1273, z), (175, 175, 62), color, 'cloth', 87, 2)
        for offset in (-33, 33):
            box((253, 1273, z + offset), (186, 186, 5), ink, radius=93)
        box((384, 1257, z), (7, 48, 58), color, radius=6, axis=0)


def room(Kit):
    wall = Kit('Walnut | Slats and shelf light', lighting=wall_light)
    closet = Kit('Walnut | Project trays', lighting=interior_light)
    lamp = Kit('Walnut | Bedside', lighting=interior_light)
    machine = Kit('Walnut | Printer', lighting=interior_light)
    printer(machine)
    walnut(wall)
    storage(closet)
    bedside(lamp)
    return [wall, closet, lamp, machine]
