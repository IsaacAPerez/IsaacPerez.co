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


def _console(kit):
    """The upright console has flared white skins around a recessed black core."""
    box = kit.extrude
    box((210, 12, -1030), (188, 18, 188), '171719', 'satin', 94, 1, 4)
    box((210, 191, -1030), (72, 352, 246), '14151b', 'glass', 23, 0, 6)
    # Each shell widens independently near the vent and curls at the top.
    rows = [(19, 41, 123, 0), (65, 39, 131, 0), (170, 39, 131, 0),
            (268, 41, 132, 0), (324, 45, 133, 0), (373, 52, 131, 24)]
    for side in (-1, 1):
        for face in (1, -1):
            grid = []
            for y, width, depth, lift in rows:
                row = []
                for j in range(9):
                    t = j / 4 - 1
                    x = 210 + side * (width + 2.5 * face + 4 * (1 - t*t))
                    h = y + lift * (1 - t) * .5
                    normal = (side * face, 0, 0)
                    tint = 'f2f3f4' if face > 0 else 'c2c4cb'
                    row.append(kit.vertex((x, h, -1030 + depth * t), normal, tint, 'satin'))
                if grid:
                    for a, b, c, d in zip(grid[-1], row, row[1:], grid[-1][1:]):
                        kit.batches['satin'][1].extend((a, b, c, a, c, d) if side == face else
                                                       (a, d, c, a, c, b))
                grid.append(row)
        for z in range(-1137, -918, 10):
            box((210+side*34, 364, z), (14, 11, 4), '2c2e33')
        # Fine seam of blue light following the front edge of the core.
        box((210+side*30, 269, -906), (2, 141, 2), '559be5', 'cyan')
    box((201, 138, -906), (5, 121, 2), '08090b')
    for y in (209, 236):
        box((218, y, -906), (12, 5, 3), '687076', 'alloy')
        box((218, y, -904), (9, 3, 2), '0d0e12')


def _cabinet_contents(kit):
    box = kit.extrude
    ink = '191a1d'
    # Upper left. A four-bay NAS and small vertical desktop sit under a
    # switch and a charging shelf. Preserve the negative space around them.
    box((296, 477, -1389), (240, 198, 234), '27282b', radius=6, axis=0, bevel=4)
    box((415, 482, -1389), (6, 179, 223), '101012')
    for i in range(4):
        z = -1311 - i * 52
        box((420, 495, z), (9, 140, 47), '36373b', radius=4, axis=0, bevel=2)
        box((425, 557, z), (2, 5, 18), '878787', 'alloy')
        box((425, 432, z), (2, 4, 29), '232429')
        box((420, 407, z), (5, 4, 4), 'b9e0ec', 'cyan', 2, 0)
    box((421, 407, -1480), (8, 8, 20), '6b7178', 'alloy')
    box((289, 473, -1553), (191, 190, 59), 'b2b1af', 'alloy', 10, 2, 3)
    for y in (496, 517):
        box((385, y, -1553), (3, 7, 15), '252525')
    box((385, 420, -1553), (3, 3, 3), 'fffedc', 'cyan')
    box((260, 595, -1435), (318, 12, 340), '313236')
    for z in (-1268, -1600):
        box((260, 484, z), (317, 211, 8), '333438')
    box((301, 620, -1354), (135, 38, 155), '212326', 'alloy', 3, 0)
    for z in range(-1313, -1427, -24):
        box((370, 617, z), (4, 13, 18), '797976', 'alloy')
        box((373, 617, z), (4, 11, 15), '121214')
        box((373, 630, z), (3, 3, 3), 'b4ffe1', 'cyan')
    for z, color in ((-1481, 'ca7657'), (-1562, 'acb3b3')):
        box((327, 606, z), (152, 10, 73), color, radius=10, axis=1)
        box((327, 612, z), (147, 2, 68), '1c2026', 'glass', 9, 1)
    # Upper right. Varied paper blocks between slightly overhanging covers.
    y = 378
    for width, h, z, x, color in ((296, 39, -1793, 397, '728153'),
                                   (257, 18, -1784, 405, '727988'),
                                   (222, 46, -1764, 392, '805330'),
                                   (193, 34, -1756, 408, 'b88961'),
                                   (200, 27, -1750, 395, 'ae7361')):
        box((x-122, y+h/2, z), (240, h-4, width-7), 'd6bd95')
        for yy in (y+1, y+h-1):
            box((x-122, yy, z), (244, 2, width), color)
        box((x-121, y+h/2, z+width/2-2), (242, h, 4), color)
        y += h
    box((310, y+27, -1748), (133, 54, 172), 'c8c6bf', radius=26, axis=1, bevel=21)
    box((310, y+38, -1748), (136, 6, 174), '33333b', radius=25, axis=1)
    for z, h, shade in ((-1885, 222, '444a52'), (-1920, 241, '24242a'),
                         (-1952, 255, '794536')):
        box((267, 418+h/2, z), (209, h, 32), shade)
        box((372, 462+h/2, z), (2, 53, 24), 'b9af99')


def _print_station(kit):
    box = kit.extrude
    ink, frame = '16181b', '36383c'
    zc = -1804
    # Open front with a deep, dark liner, recessed print bed and carriage.
    for z in (-1650, -1958):
        box((260, 746, z), (302, 12, 21), ink)
    box((90, 976, zc), (26, 448, 358), '191b1e')
    for y, height in ((771, 38), (1175, 50)):
        box((261, y, zc), (368, height, 360), frame, radius=8, axis=1, bevel=3)
    for side in (-1, 1):
        z = zc + side * 171
        box((258, 970, z), (362, 364, 18), frame, radius=4, axis=0)
        box((436, 970, z), (18, 364, 21), '2f3137', 'alloy', 4, 0, 2)
        for x in (157, 364):
            kit.line((x, 790, zc+side*147), (x, 1151, zc+side*147), 9,
                     '81878f', 'alloy')
        box((221, 1147, zc+side*136), (202, 5, 12), '88b1bd', 'cyan')
    box((266, 886, zc), (270, 18, 274), '464b53', 'alloy', 8, 1, 3)
    box((266, 897, zc), (276, 4, 277), 'b3925b', 'alloy', 8, 1)
    for y in (1056, 1082):
        kit.line((295, y, -1966), (295, y, -1642), 9, '989ba3', 'alloy')
    box((318, 1046, -1749), (68, 96, 78), '9199a4', 'alloy', 8, 0, 3)
    box((354, 1034, -1749), (6, 47, 47), ink, radius=23, axis=0)
    box((358, 1034, -1749), (4, 21, 21), '484f55', radius=10, axis=0)
    box((314, 994, -1749), (14, 12, 14), 'b69770', 'alloy', 7, 1)
    kit.line((313, 1094, -1749), (258, 1151, -1790), 6, '929598')
    box((450, 1179, -1705), (20, 59, 119), ink, 'glass', 6, 0, 2)
    box((461, 1171, -1703), (2, 4, 74), '76d4e8', 'cyan')
    box((461, 1189, -1683), (2, 8, 36), 'bac5cb')
    box((451, 973, -1974), (21, 61, 10), 'a8a4a1', 'alloy', 5, 0)
    # Four exposed filament rolls. A narrow lip leaves the wound coils visible.
    box((253, 1222, zc), (284, 44, 355), ink, radius=12, axis=1)
    box((385, 1251, zc), (25, 47, 348), '292c31', 'glass', 5, 2)
    for i, color in enumerate(('9f4035', 'dbbd92', '777d7f', '4c504d')):
        z = zc + 123 - 82*i
        box((249, 1280, z), (173, 173, 63), color, 'cloth', 86, 2)
        for offset in (-34, 34):
            box((249, 1280, z+offset), (188, 188, 5), frame, 'alloy', 94, 2)
        box((399, 1256, z), (6, 21, 56), color, radius=4, axis=0)


def printer(kit):
    """Window KALLAX, looking west. Left is +Z and the bed is at -Z."""
    box = kit.extrude
    ink, oak = '171719', '292729'
    # Two equal columns with a common center shelf and thick outer panels.
    box((68, 370, -1615), (16, 700, 739), '121113')
    for y in (15, 725):
        box((250, y, -1615), (380, 30, 770), oak, radius=3, axis=0, bevel=2)
    for z, width in ((-1245, 30), (-1615, 16), (-1985, 30)):
        box((250, 370, z), (380, 680, width), oak, radius=3, axis=0, bevel=2)
    for z in (-1433.5, -1796.5):
        box((250, 370, z), (380, 16, 347), oak, radius=3, axis=0, bevel=2)
    box((255, 192, -1434), (356, 324, 333), '302f33', 'cloth', 5, 0)
    box((433, 346, -1434), (7, 13, 332), '38363a', 'cloth')
    box((434, 305, -1434), (4, 22, 92), ink, radius=11, axis=0)
    box((425, 196, -1796), (22, 323, 340), '262425', radius=4, axis=0, bevel=2)
    box((445, 199, -1663), (22, 15, 15), 'ab9572', 'alloy', 7, 0)
    _cabinet_contents(kit)
    _print_station(kit)
    _console(kit)
    # The existing red desk figures are separate objects in the room shell.
    box((327, 744, -1425), (210, 8, 370), ink, radius=8, axis=1, bevel=2)
    box((144, 748, -1330), (146, 16, 146), ink, radius=73, axis=1, bevel=3)
    kit.line((144, 756, -1330), (144, 1385, -1330), 13, ink)
    for y, z in ((1158, -1391), (1254, -1278), (1353, -1381)):
        kit.line((144, y, -1330), (144, y, z), 10, ink)
        box((144, y, z), (69, 110, 69), '25252a', 'alloy', 34, 1, 3)
        box((144, y+55, z), (60, 2, 60), 'f6ead9', radius=30, axis=1)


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
