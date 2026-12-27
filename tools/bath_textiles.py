"""Bath linens and their fittings in the room's Y-up millimetre coordinates."""

from math import cos, exp, pi, sin, tau

from walnut_chair import X, Y, Z, add, cross, lathe, loft, sub, unit

NICKEL = 'bab9b3'
STEEL = 'ada9a2'


def shade(tint, factor):
    return bytes(min(255, round(channel * factor)) for channel in bytes.fromhex(tint)).hex()


def sheet(kit, rows, finish, skip=lambda i, j: False):
    """Open fabric with smooth normals at the differently spaced seam rows."""
    previous = None
    for j, row in enumerate(rows):
        before, after = rows[max(0, j - 1)], rows[min(j + 1, len(rows) - 1)]
        current = []
        for i, (point, tint) in enumerate(row):
            across = sub(row[min(i + 1, len(row) - 1)][0], row[max(i - 1, 0)][0])
            along = sub(after[i][0], before[i][0])
            current.append(kit.vertex(point, unit(cross(across, along)), tint, finish))
            if previous and i and not skip(i, j):
                kit.batches[finish][1].extend((previous[i-1], previous[i], current[i],
                                               current[i], current[i-1], previous[i-1]))
        previous = current


def ring(kit, center, axis, radius, wire, count):
    rows = []
    for i in range(count):
        radial = add(tuple(t * sin(tau*i/count) for t in Y), axis, cos(tau*i/count))
        outward = cross(axis, Y)
        rows.append([add(add(center, radial, radius + wire*cos(tau*j/6)),
                         outward, -wire*sin(tau*j/6)) for j in range(6)])
    loft(kit, rows, NICKEL, 'eyelets', closed=True)


def shower(kit):
    # Alternating metal eyelets threaded directly onto the shower rod.
    lathe(kit, (4850, 2160, -3030), X,
          [(0, 33), (6, 33), (11, 28), (12, 17), (36, 17), (39, 13),
           (2161, 13), (2164, 17), (2188, 17), (2189, 28), (2194, 33), (2200, 33)],
          NICKEL, 'chrome', count=24)
    hooks = [5354, 5475, 5620, 5777, 5901, 6046, 6180, 6298, 6453, 6591, 6723, 6837]
    axes = [unit((.26, 0, (-1)**k)) for k in range(len(hooks))]
    kit.finishes['eyelets'] = kit.finishes['chrome']
    for x, axis in zip(hooks, axes):
        ring(kit, (x, 2154, -3030), axis, 24, 4.5, 20)

    # Broad pleats start at the eyelets and loosen below the sheer band.
    # The lowest folds settle just inside the tub lip behind the trolley.
    heights = [2213, 2210, 2207, 2192, 2178, 2166, 2154, 2142, 2130, 2115,
               2098, 2095, 2092, 2089, 2086, 2040, 1980, 1920, 1860, 1800,
               1740, 1711, 1707, 1704, 1701, 1698, 1695, *range(1660, 480, -40)]
    # Shallow horizontal packing creases wander along the fabric. Concentrate
    # the extra mesh rows here instead of subdividing the entire panel.
    creases = (1540, 1380, 1260, 1020, 740)
    heights.extend(h+d for h in creases for d in (-17, -7, 7, 17))
    rows = []
    heights.sort(reverse=True)
    for y in heights:
        row = []
        t = max(0, (2154-y)/1650)
        crease = min(creases, key=lambda h: abs(h-y))
        offset = y-crease
        for i in range(-5, 11*16 + 6):
            q = i/16
            k = min(10, max(0, int(q)))
            u = q-k
            wave = sin(pi*u)
            phase = pi*q + t*(.69*sin(1.69*q + 4*t) + .3*cos(3.8*q - 8*t))
            fold = sin(phase) + .14*t*sin(3*phase+5*t)
            width = hooks[k+1]-hooks[k]
            x = hooks[k] + width*(u - .76*exp(-7*t)*sin(tau*u)/tau) + 10*t*sin(q*2.4+5*t)
            z = -3030 + (55-22*t)*fold + t*9*sin(3*q+8*t)
            # Tuck the hem into the basin, behind the rounded front lip.
            z += 112 * max(0, min(1, (882-y)/320))**2
            sag = 9*wave**2*exp(-5*t) + t*7*cos(q*2.7)
            if abs(offset) < 80:
                sag += (5*sin(1.53*q+crease)+2*sin(4.5*q+crease))*exp(-(offset/45)**2)
                strength = .5+.36*sin(1.9*q+crease)+.14*cos(6.5*q+crease)
                z -= 1.7*strength*exp(-(offset/8)**2)
            # Shape the cutouts to the rings. Leave their centers open.
            eye = round(q)
            dx, dy = (q-eye)*8, (y-2154)/24
            if max(abs(dx), abs(dy)) <= 1:
                r = 24/max(1, (dx*dx + dy*dy)**.5)
                x, _, z = add((hooks[eye], 2154, -3030), axes[eye], r*dx)
                sag = 24*dy - r*dy
            tint = 'dfdcd5' if 1704 < y < 2092 else 'aaa7ac'
            color = (1 - .16*max(0, fold)) * (1 + .018*sin(6*q+22*t))
            if y in (1704, 2092, 2210) or i in (-4, 11*16+4):
                z += 1.1
                color *= .79
            row.append(((x, y-sag, z), shade(tint, color)))
        rows.append(row)

    def eyelet(i, j):
        return 2130 <= heights[j] < 2178 and (i-5+1) % 16 < 4

    sheet(kit, rows, 'linen', eyelet)


def towel(kit, center, width, length, tint, seed, face=1):
    # A continuous doubled towel wraps across the bar, with rolled side
    # edges and narrow woven bands in the pile just above its turned hem.
    cx, cy, cz = center
    radius = 22 if face < 0 else 18
    stations = [(d, -1, 0) for d in (length-48, length-52, 310, 200, 84, 30)]
    stations += [(-radius*sin(pi*i/10), -cos(pi*i/10), sin(pi*i/10)) for i in range(11)]
    stations += [(d, 1, 0) for d in (30, 80, 145, 214, 296, length-104, length-85,
                                    length-81, length-78, length-75, length-69,
                                    length-55, length-48, length-45, length-42,
                                    length-38, length-17, length-14, length-11,
                                    length-4, length)]
    rows = []
    for d, side, top in stations:
        row = []
        for i in range(33):
            u = i/32
            t = max(0, d/length)
            edge = min(i, 32-i)
            phase = tau*(2.7*u + .13*sin(6*u+seed) + .08*t) + seed
            ripple = sin(phase) + .42*cos(phase*2.2 + 2*t)
            x = cx + face*((.5-u)*width + 7*t*sin(seed+5*u))
            y = cy - d + t*((82 if face < 0 else 12)*(u-.5) + 5*sin(8*u+seed))
            z = cz + face*(radius + 5*t + (2+10*t)*ripple)*side
            if face < 0:
                # A little gathering as the bath towel settles over the rod.
                bunch = sin(tau*(4.4*u+.08*sin(9*u))+.65*t)
                z -= side*(3+6*t)*bunch
                y += 3*top*bunch - t*(16*sin(6*u)+5*bunch)
                x += 12*t*sin(3*u+1.5*t)
            if edge == 0:
                z -= 4*side*face
                y -= 4*top
            band = 48 <= length-d <= 69
            seam = length-d in (81, 42, 14)
            if band or seam:
                z -= (1.7 if band else 1.1)*side*face
            level = (.83 if band else .72 if seam else 1) * (1 + .055*ripple)
            row.append(((x, y, z), shade(tint, level*(.86 if edge == 0 else 1))))
        rows.append(row)
    sheet(kit, rows, 'terry')


def bath(kit):
    # The alcove is revealed as the rings draw towards the far end. Loft a
    # continuous enamel shell from the kick, over the lip and down to the drain.
    def contour(y, rx, rz, r):
        return [(5950+sx*(rx-r)+r*cos(t), y, -2824+sz*(rz-r)-r*sin(t))
                for i,(sx,sz) in enumerate(((1,-1),(-1,-1),(-1,1),(1,1)))
                for t in [(i+j/9)*pi/2 for j in range(10)]]
    shape = [(3,1087,250,16),(11,1087,250,16),(18,1092,255,16),
             (470,1092,255,16),(473,1094,254,16),(487,1096,259,16),
             (494,1096,259,16),(501,1093,256,16),(503,1090,252,16),
             (503,1000,204,83),(501,991,196,87),(494,986,191,92),
             (415,961,179,100),(224,891,154,116),(160,843,137,120),
             (138,812,129,120),(128,788,122,113),(126,764,112,109)]
    loft(kit, [contour(*r) for r in shape], 'eeeae3', 'porcelain')
    lathe(kit,(5346,124,-2824),Y,[(0,39),(6,39),(12,34)],NICKEL,'chrome')
    lathe(kit,(5346,134,-2824),Y,[(0,30),(4,30)],'4f504e')
    lathe(kit,(5346,136,-2824),Y,[(0,27),(4,26)],NICKEL,'chrome')

    # Glazed tiles with narrow, recessed grout lines.
    box = kit.extrude
    box((5950,1396,-2558),(2192,1795,16),'84817b')
    shades = ('e1e1da','e4e2d9','dcded8','e1dfda','dbddd6')
    for row in range(9):
        for col in range(6):
            box((5040+364*col,596+200*row,-2572),(361,197,12),
                shades[(row**2+row*col+3*col)%5],'porcelain',4,2,2)
    # Shower head with rubber nozzles, diverter, and tub spout.
    x = 5560
    forward = (0,0,-1)
    lathe(kit,(x,1980,-2578),forward,[(0,39),(5,40),(11,32),(14,17),(15,12),
          (146,12),(150,11)],NICKEL,'chrome')
    axis = unit((0,-1,-.56))
    head = (x,1980,-2718)
    lathe(kit,head,axis,[(-6,12),(12,16),(21,20),(34,56),(44,62),(49,62),(51,58)],
          NICKEL,'chrome',32)
    lathe(kit,head,axis,[(51,54),(54,54)],'565755')
    for r,count in [(17,8),(42,16)]:
        for j in range(count):
            a = tau*j/count
            offset = add(add(head,X,r*cos(a)),cross(axis, X),r*sin(a))
            lathe(kit,offset,axis,[(54,3),(58,2)],'d8d7cd',count=6)
    lathe(kit,(x,1070,-2577),forward,[(0,76),(6,76),(11,67),(13,45),
          (16,31),(44,26),(46,23)],NICKEL,'chrome',28)
    lathe(kit,(x,1070,-2625),forward,[(0,23),(11,27),(14,24)],STEEL,'chrome')
    box((x,1025,-2632),(16,113,13),NICKEL,'chrome',8,2,4)
    lathe(kit,(x,678,-2577),forward,[(0,42),(12,40),(26,33),(142,22),(154,19)],
          NICKEL,'chrome')
    lathe(kit,(x,637,-2710),Y,[(0,16),(6,17),(23,15)],NICKEL,'chrome')
    lathe(kit,(x,697,-2701),Y,[(0,6),(11,6),(14,10),(18,10)],NICKEL,'chrome')

    # Wall-mounted shelf, bottles with caps, and paired corner supports.
    box((6180,1217,-2647),(338,13,138),'484944','satin',8,1,2)
    for x in (6038,6322):
        box((x,1204,-2585),(21,53,16),NICKEL,'chrome',5,2,1)
    for i, (tint,h,r) in enumerate((('254b45',179,33),('b8a278',160,31),('8f6748',117,28))):
        base = (6080+i*93,1224,-2647)
        lathe(kit,base,Y,[(0,r-4),(4,r),(h-19,r),(h-12,r-4),(h,13)],tint)
        lathe(kit,base,Y,[(27,r+.5),(h-53,r+.5)],'eae5d5')
        lathe(kit,base,Y,[(h-2,15),(h+16,15)],'242826')


def build(Kit, lighting):
    curtain = Kit('Bath | Linen curtain and rings', lighting=lighting)
    shower(curtain)
    towel(curtain, (5107, 2160, -3030), 354, 723, 'c2b6aa', .4, face=-1)
    rail = Kit('Bath | Hand towel and rail', lighting=lighting)
    for x in (5870, 6300):
        lathe(rail, (x, 1410, -4750), Z,
              [(0, 27), (6, 27), (9, 24), (10, 12), (89, 12), (99, 11)], NICKEL, 'chrome')
    lathe(rail, (5855, 1410, -4660), X,
          [(0, 8), (2, 10), (458, 10), (460, 8)], NICKEL, 'chrome')
    towel(rail, (6082, 1410, -4660), 266, 461, 'dfd7cb', 3)
    alcove = Kit('Bath | Tub and shower', lighting=lighting)
    bath(alcove)
    return [curtain, rail, alcove]
