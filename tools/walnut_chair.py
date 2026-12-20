"""Mineral-grey mesh task chair. Local origin is the gas lift at floor level.

The back and seat follow two curved membranes. Each stepped moulding follows
its corresponding membrane all the way around, including the waterfall lip.
The suspension is kept separate for the viewer's two-sided woven material.
"""

from math import cos, exp, sin, sqrt, tau

MINERAL, RIM, SLATE = 'c9ccc8', 'a8aeaa', '7a807f'
POLY, RUBBER, SPRING = '494f4e', '202125', 'b5b9b6'
X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)


def sub(a, b):
    return (a[0]-b[0], a[1]-b[1], a[2]-b[2])


def add(a, b, t=1):
    return (a[0]+b[0]*t, a[1]+b[1]*t, a[2]+b[2]*t)


def cross(a, b):
    return (a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0])


def unit(a):
    k = 1 / sqrt(a[0]**2 + a[1]**2 + a[2]**2)
    return (a[0]*k, a[1]*k, a[2]*k)


def smooth(path, steps=4, closed=False):
    """Catmull-Rom station interpolation, including the two section radii."""
    if closed:
        points = [path[-1], *path, *path[:2]]
    else:
        points = [path[0], *path, path[-1]]
    result = []
    for i in range(1, len(points)-2):
        coords = list(zip(*points[i-1:i+3]))
        for j in range(steps):
            t = j / steps
            result.append(tuple(b + .5*t*(c-a + t*(2*a-5*b+4*c-d + t*(3*(b-c)+d-a)))
                                for a, b, c, d in coords))
    if not closed:
        result.append(path[-1])
    return result


def loft(kit, rows, tint, finish='satin', closed=False, caps=True):
    """Join matched rings and derive unit normals from the deformed surface."""
    rings = []
    for r, row in enumerate(rows):
        before = rows[r-1] if closed or r else row
        after = rows[(r+1) % len(rows)] if closed or r+1 < len(rows) else row
        color = tint if isinstance(tint, str) else tint[r]
        ring = []
        for i, p in enumerate(row):
            tangent = sub(row[(i+1) % len(row)], row[i-1])
            normal = unit(cross(tangent, sub(after[i], before[i])))
            ring.append(kit.vertex(p, normal, color, finish))
        rings.append(ring)
    faces = kit.batches[finish][1]
    for a, b in zip(rings, rings[1:] + (rings[:1] if closed else [])):
        for i in range(len(a)):
            faces.extend((a[i-1], a[i], b[i], a[i-1], b[i], b[i-1]))
    if caps and not closed:
        for r, direction in ((0, -1), (-1, 1)):
            row = rows[r][::direction]
            n = unit(cross(sub(row[1], row[0]), sub(row[2], row[0])))
            color = tint if isinstance(tint, str) else tint[r]
            ring = [kit.vertex(p, n, color, finish) for p in row]
            for i in range(2, len(row)):
                faces.extend((ring[0], ring[i-1], ring[i]))


def sweep(kit, stations, tint, axis=X, finish='satin', count=12, power=.66, steps=3):
    """Tapered curved die casting with a rounded rectangular section."""
    line = smooth(stations, steps) if steps > 1 else stations
    rows = []
    def profile(a):
        return abs(a)**power * (1 if a > 0 else -1)

    section = [(profile(cos(tau*i/count)), profile(sin(tau*i/count))) for i in range(count)]
    for i, p in enumerate(line):
        tangent = sub(line[min(i+1, len(line)-1)], line[max(i-1, 0)])
        v = unit(cross(tangent, axis))
        u = unit(cross(v, tangent))
        rows.append([add(add(p, u, p[3]*a), v, p[4]*b) for a, b in section])
    loft(kit, rows, tint, finish)


def lathe(kit, base, direction, profile, tint, finish='satin', count=16):
    axis = Z if abs(direction[2]) < .9 else X
    u = unit(cross(direction, axis))
    v = cross(direction, u)
    circle = [add(add((0,0,0), u, cos(tau*i/count)), v, sin(tau*i/count)) for i in range(count)]
    loft(kit, [[add(add(base, direction, t), p, r) for p in circle] for t, r in profile],
         tint, finish)


def back_depth(x, y):
    return 225 + .16*(y-560) - 46*exp(-((y-739)/104)**2) - 62*(x/260)**2


def seat_height(x, depth):
    return 538 + 18*(x/260)**2 - 11*depth/205 - 49*(max(0, (-depth-131)/114)**2)


def shell(body, fabric, back):
    if back:
        half = [(0, 558), (86, 562), (154, 572), (180, 590), (186, 627),
                (183, 704), (187, 771), (207, 836), (249, 925), (265, 993),
                (257, 1040), (231, 1074), (177, 1093), (76, 1101), (0, 1102)]
        middle = 830

        def place(x, y, h):
            return (x, y, back_depth(x, y) + h)
    else:
        # The seat's second coordinate points towards the desk.
        half = [(0, -204), (91, -199), (163, -180), (211, -143), (233, -90),
                (243, -10), (250, 100), (246, 161), (221, 209), (160, 228),
                (83, 235), (0, 237)]
        middle = 0

        def place(x, z, h):
            return (x, seat_height(x, -z) + h, -z)

    outline = smooth(half + [(-x, y) for x, y in half[-2:0:-1]], closed=True)

    def ring(scale, offset):
        return [place(x*scale, middle + (y-middle)*scale, offset) for x, y in outline]

    # Moulded rail, rear retaining bead, front reveal and pressed-in spline.
    profile = [(.957, -16, SPRING), (.993, -12, MINERAL), (1.009, -6, MINERAL),
               (1.011, 5, MINERAL), (1.002, 12, MINERAL), (.982, 15, MINERAL),
               (.909, 15, MINERAL), (.892, 12, SPRING), (.883, 6, SPRING),
               (.883, 1, SLATE), (.866, 0, RIM), (.864, -4, RIM),
               (.879, -8, RIM), (.89, -13, SPRING), (.92, -16, MINERAL)]
    loft(body, [ring(s, h) for s, h, _ in profile], [c for _, _, c in profile], closed=True)
    # One thin sheet with radial subdivisions so both sides share a silhouette.
    rows = [ring(.872 * i / 17, -3) for i in range(17, 0, -1)]
    loft(fabric, rows, 'b9bdb9' if back else 'a6aca9', 'cloth', caps=False)
    faces = fabric.batches['cloth'][1]
    start = len(fabric.batches['cloth'][0]) - len(outline)
    normal = unit(cross(sub(place(1, middle, -3), place(-1, middle, -3)),
                        sub(place(0, middle+1, -3), place(0, middle-1, -3))))
    center = fabric.vertex(place(0, middle, -3), normal, 'b9bdb9' if back else 'a6aca9', 'cloth')
    for i in range(len(outline)):
        faces.extend((start+i, start+(i+1) % len(outline), center))

    if back:
        for i in (0, 12, 26, 33, 42, 70, 79, 86, 100):
            x, y, z = ring(.955, 14)[i]
            lathe(body, (x, y, z), Z, [(0,5), (2,4.5), (2.4,3.6)], SLATE, 'alloy', 10)
            lathe(body, (x, y, z), Z, [(2,2.1), (2.6,2.1)], POLY, count=6)


def pedestal(body):
    # Five gently sloping, tapered cast legs and independently trailing casters.
    for j, toe in enumerate((.19, -.41, .65, -.22, .39)):
        a = j*tau/5 + .115
        ray = (sin(a), 0, cos(a))
        across = (cos(a), 0, -sin(a))
        legs = [(*add((0, h, 0), ray, r), w, d) for r,h,w,d in
                ((21,162,28,19), (58,155,24,17), (161,141,19,14),
                 (283,120,15,12), (317,113,15,13), (326,107,13,11))]
        sweep(body, legs, MINERAL, across, 'alloy', power=.49)
        end = add((0, 0, 0), ray, 318)
        lathe(body, end, Y, [(80,14),(82,16),(111,16),(118,14),(121,10)], MINERAL)
        lathe(body, end, Y, [(54,7),(66,7),(67,10),(73,10),(74,7),(81,7)], POLY, 'alloy')
        trailing = (sin(a+toe), 0, cos(a+toe))
        axle = (cos(a+toe), 0, -sin(a+toe))
        hub = add(add(end, Y, 34), trailing, 18)
        sweep(body, [(*add(end, Y, 64), 8, 9), (*add(add(end, Y, 54), trailing, 4), 11, 13),
                     (*add(hub, Y, 2), 11, 14), (*add(add(hub, Y, -6), trailing, 3), 8, 10)], RUBBER, axle, count=8)
        for side in (-1, 1):
            direction = tuple(side*u for u in axle)
            lathe(body, hub, direction, [(5,26),(5,29),(7,31),(19,31),
                                        (21,30),(22,27),(22,23),(21,21)], RUBBER, count=20)
            lathe(body, hub, direction, [(21.1,17),(22,17),(22.8,13),(23,7)], '36383a', count=12)
            lathe(body, hub, direction, [(22.9,5),(24,5)], POLY, 'alloy', 10)
    lathe(body, (0,0,0), Y, [(59,23),(60,26),(125,28),(132,35),(169,35),
                              (176,33),(178,27),(192,27),(194,24)], MINERAL, 'alloy', 28)
    lathe(body, (0,0,0), Y, [(194,23),(197,23),(197,18),(352,18),(354,24),(362,24)], '313538', 'alloy', 24)
    lathe(body, (0,0,0), Y, [(360,32),(371,36),(395,36)], RIM, count=20)
    # Single tilt cartridge with moulding split, tension knob and side levers.
    sweep(body, [(0,366,14,52,69), (0,370,14,65,86), (0,383,14,78,103),
                 (0,407,14,87,116), (0,420,14,87,115), (0,422,14,85,114)],
          RIM, count=28, power=.51, steps=1)
    body.extrude((0,423,14), (168,6,222), SLATE, 'satin', 47, 1, 1)
    sweep(body, [(0,425,14,86,115), (0,429,14,88,117), (0,446,14,86,112),
                 (0,459,14,75,99), (0,465,14,51,78), (0,466,14,27,52)],
          MINERAL, count=28, power=.51, steps=1)
    for i in range(-3,4):
        body.extrude((i*9,366,49), (4,2,31), SLATE, 'satin', 2, 1, .5)
    for side in (-1, 1):
        axle = (side,0,0)
        lathe(body, (0,409,-34), axle, [(78,12),(152,12),(154,15),(193,15)], SLATE, 'alloy')
        lathe(body, (0,409,-34), axle, [(81,18),(95,18),(98,15)], RIM)
        lathe(body, (0,409,-34), axle, [(96,14),(101,14)], POLY)
        lathe(body, (48*side,366,2), (0,-1,0), [(0,6),(1,6)], SLATE, count=8)
        if side == 1:
            lathe(body, (0,409,-34), axle, [(245,13),(246,13)], SLATE)
            lathe(body, (0,409,-34), axle, [(246,11),(247,11)], RIM)
            body.extrude((247,409,-34),(1,3,13), SLATE)
            body.extrude((247,409,-34),(1,13,3), SLATE)
            lathe(body, (0,409,-34), axle, [(185,19),(188,24),(241,24),(244,22),(245,15)], RIM)
            for i in range(14):
                a = i*tau/14
                body.line((191,409+23*cos(a),-34+23*sin(a)), (239,409+23*cos(a),-34+23*sin(a)), 4, MINERAL)
        else:
            for p in (-1,1):
                sweep(body, [(-178,409,-34,9,10), (-195,421,-34+p*23,7,8),
                             (-217,436,-34+p*48,9,16), (-251,440,-34+p*51,6,13)], RIM, Y)


def supports(body):
    # Posture support. Independent sacral and lumbar pads sit against the
    # curved mesh, with a flexible strip between them and the forked yoke.
    for y, w, h in ((642,41,39), (748,55,52)):
        z = back_depth(0, y)
        stations = []
        for t, breadth, depth in ((-1,.24,3),(-.88,.65,7),(-.46,.8,10),(.31,.99,11),
                                  (.7,.97,9),(.91,.72,6),(1,.25,3)):
            height = y + h*t
            stations.append((0, height, back_depth(0,height)+9, w*breadth, depth))
        sweep(body, stations, '888e8a', count=16)
        lathe(body, (0,y,z+11), Z, [(0,17),(13,17),(16,11)], RIM)
        sweep(body, [(0,y-19,z+17,10,8), (0,y,z+25,15,12),
                     (0,y+16,z+18,10,9)], RIM)
    sweep(body, [(0,589,247,12,8), (0,638,237,13,7), (0,680,236,10,6),
                 (0,711,230,10,6), (0,747,224,12,7), (0,767,222,9,6)], SPRING)
    sweep(body, [(0,549,212,17,12), (0,567,246,19,15), (0,610,265,14,12),
                 (0,669,270,15,12), (0,696,268,22,12), (0,708,267,11,9)], MINERAL)
    lathe(body, (0,597,255), Z, [(0,14),(23,14),(25,12)], SLATE)
    lathe(body, (0,597,280), Z, [(0,10),(9,11),(13,9)], RIM)
    # Recess and adjustment index on the lumbar dial.
    lathe(body, (0,597,293), Z, [(0,6),(1,6)], SLATE)
    body.extrude((0,597,294), (9,2.5,1.5), POLY)
    for side in (-1, 1):
        direction = (side,0,0)

        def rail(stations, color=MINERAL, axis=X, **kwargs):
            sweep(body, [(x*side,y,z,w,d) for x,y,z,w,d in stations], color, axis, **kwargs)

        # The broad, flat rear fork extends around the elastic spine.
        rail([(2,690,269,17,11), (32,706,267,13,10), (88,751,259,11,9),
              (153,810,235,12,9), (182,835,213,15,8), (195,839,204,13,7)], axis=Y)
        # S-shaped rear carrier. Its upper bearing also serves as the arm mount.
        rail([(55,405,84,24,26),(116,427,121,18,20),(174,485,152,19,20),
              (185,556,185,21,22),(188,647,172,17,18),(192,714,165,16,17),
              (192,756,176,19,18),(191,775,180,16,12)])
        for y,z in ((567,197), (760,182)):
            lathe(body, (side*190,y,z), Z, [(0,15),(14,15),(17,12)], RIM)
            lathe(body, (side*190,y,z+14), Z, [(1,8),(4,7)], '656968','alloy',12)
            lathe(body, (side*190,y,z+18), Z, [(0,4),(1,4)], POLY,count=6)
        # Pan support, low front pivots and an exposed tension latch.
        rail([(70,436,-54,21,16), (130,442,-57,19,14),
              (196,471,-54,16,13), (228,523,-48,20,17)], axis=Z)
        rail([(182,541,146,17,15), (218,512,88,14,18),
              (235,501,2,12,17), (238,527,-50,12,18)], SPRING)
        lathe(body, (224*side,536,-47), direction, [(0,18),(26,18),(32,15)], RIM)
        lathe(body, (254*side,536,-47), direction, [(0,12),(4,12)], SLATE, 'alloy')
        lathe(body, (258*side,536,-47), direction, [(0,5),(1,5)], POLY, count=6)
        # Sliding arm guide and release paddle.
        rail([(205,612,169,21,16),(220,642,161,29,21),
              (225,700,154,26,23),(218,746,165,18,18),(205,765,171,13,12)], SPRING)
        rail([(238,650,165,7,8),(237,678,171,7,7),
              (233,701,172,6,6),(227,735,175,5,6)], SLATE)
        for k in range(5):
            body.extrude((side*(237-k),676+k*9,178),(5,2,2),MINERAL)
        body.extrude((side*235,647,187),(54,57,26),MINERAL,'satin',12,2,5)
        body.extrude((side*235,644,199),(23,46,8),POLY,'satin',4,2,2)
        body.extrude((side*235,628,205),(15,54,14),SLATE,'satin',6,2,2)
        rail([(233,644,162,22,20),(264,659,135,20,17),(275,692,108,15,15),
              (275,738,91,12,15),(272,769,68,15,16),(270,781,37,17,19)])
        # Rolled pad edges with a narrower, slightly darker moulded base.
        rail([(270,789,58,20,8),(270,786,45,27,12),(270,785,21,26,11),
              (270,785,-48,19,6),(270,786,-73,9,5)], SLATE)
        rail([(270,795,93,4,3),(270,795,90,17,8),(270,796,81,28,13),(270,798,57,38,18),
              (270,800,5,37,17),(268,800,-53,36,16),(266,801,-100,38,17),
              (264,801,-138,37,17),(263,800,-161,29,14),(263,799,-171,16,9),
              (263,799,-175,4,3)], 'a7aca9', count=20, power=.8)


def chair(Kit):
    """Build the rigid and suspension meshes in the current navigation footprint."""
    body = Kit('Atelier | Chair', (2960, 0, -3060))
    fabric = Kit('Atelier | Suspension', body.origin)
    shell(body, fabric, True)
    shell(body, fabric, False)
    pedestal(body)
    supports(body)
    return [body, fabric]
