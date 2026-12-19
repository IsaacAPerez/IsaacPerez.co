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


def storage(kit):
    # The right bay is behind the original movable mirror. Keep the three
    # trays inside the door track and light the back less than the fronts.
    box = kit.extrude
    box((4280, 345, -1725), (428, 686, 820), BLACK)
    for z in (-1925, -1525):
        box((4056, 358, z), (20, 635, 394), ASH, axis=0, radius=5)
        box((4040, 600, z), (12, 22, 22), 'bbac96', 'alloy', 11, 0)
    for y in (702, 1080, 1458):
        box((4275, y, -1725), (398, 28, 784), BLACK)
    for z in (-2103, -1725, -1347):
        box((4275, 1080, z), (398, 734, 28), BLACK)
    for z, color in ((-1914, '727149'), (-1536, 'cf8a45')):
        box((4262, 1197, z), (356, 203, 328), color, 'cloth', 10, 0, 3)
        box((4082, 1244, z), (9, 44, 124), BLACK, radius=18, axis=0)
        box((4265, 1341, z), (267, 88, 285), '393735', radius=21, axis=0, bevel=9)
        for offset in (-75, 75):
            box((4129, 1358, z + offset), (14, 30, 28), 'e6ae47', radius=3, axis=0)
        box((4285, 1584, z), (320, 222, 332), '363331', 'cloth', 12, 0)
        box((4121, 1665, z), (15, 33, 44), BLACK, radius=5, axis=0)
    for y in (801, 980):
        box((4108, y, -1914), (54, 169, 340), ASH, radius=5, axis=0)
        kit.line((4082, y, -1914), (4065, y, -1914), 20, 'dfc9a1', 'alloy')
    for i in range(3):
        y = 726 + i * 112
        box((4253, y, -1536), (338, 16, 328), BIRCH)
        box((4090, y + 26, -1536), (18, 58, 328), BIRCH, radius=4, axis=0)
        box((4080, y + 47, -1536), (5, 22, 66), BLACK, radius=10, axis=0)
        for direction in (-1, 1):
            box((4246, y + 30, -1536 + direction * 156), (312, 48, 16), BIRCH)
        if i == 1:
            box((4253, y + 21, -1536), (267, 26, 245), '326458')
        else:
            for direction in (-1, 1):
                box((4215, y + 43, -1536 + direction * 69), (213, 65, 126),
                    '958c7d', 'glass', 8, 0)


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
