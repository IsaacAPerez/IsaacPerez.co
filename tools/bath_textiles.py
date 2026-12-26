"""Bath linens and their fittings in the room's Y-up millimetre coordinates."""

from math import cos, exp, pi, sin, tau

from walnut_chair import X, Y, Z, add, cross, lathe, loft, sub, unit

NICKEL = 'bab9b3'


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
    loft(kit, rows, NICKEL, 'chrome', closed=True)


def shower(kit):
    # Alternating metal eyelets threaded directly onto the shower rod.
    lathe(kit, (4850, 2160, -3030), X,
          [(0, 33), (6, 33), (11, 28), (12, 17), (36, 17), (39, 13),
           (2161, 13), (2164, 17), (2188, 17), (2189, 28), (2194, 33), (2200, 33)],
          NICKEL, 'chrome', count=24)
    hooks = [5354, 5475, 5620, 5777, 5901, 6046, 6180, 6298, 6453, 6591, 6723, 6837]
    axes = [unit((.26, 0, (-1)**k)) for k in range(len(hooks))]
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
    return [curtain, rail]
