"""Small details shared by the editable Blender source and the web model."""
from math import cos, sin, pi
from random import Random


def basket(kit):
    # Open wire frame with two mounting plates and the strip inside.
    rod = kit.line
    coal = '242324'
    for x in (2590, 3030):
        kit.extrude((x, 931, -3910), (28, 10, 132), coal, radius=5, axis=1)
        for z in (-3970, -3850):
            rod((x, 930, z), (x, 845, z), 6, coal)
    for z in (-3970, -3930, -3890, -3850):
        rod((2540, 846, z), (3080, 846, z), 5, coal)
        if z in (-3970, -3850):
            rod((2540, 903, z), (3080, 903, z), 5, coal)
    for x in range(2540, 3081, 30):
        rod((x, 848, -3970), (x, 848, -3850), 3, coal)
        for z in (-3970, -3850):
            rod((x, 848, z), (x, 903, z), 3, coal)
    kit.extrude((2810, 870, -3910), (464, 40, 66), '171719', radius=10, axis=1, bevel=5)
    for x in (2630, 2730, 2830, 2930):
        kit.extrude((x, 906, -3910), (56, 32, 51), '3a3936', radius=7, axis=1, bevel=3)
    # Run along the crossbeam and down the hidden side of the moving leg.
    route = [(3025, 871, -3910), (3082, 877, -3910), (3120, 910, -3898),
             (3150, 918, -3850), (3750, 918, -3844), (3770, 898, -3844), (3770, 427, -3844)]
    for a,b in zip(route,route[1:]):
        rod(a,b,9,coal)


def outlet(kit):
    box = kit.extrude
    box((3289, 325, -4196), (76, 120, 8), 'e2ded6', radius=6, bevel=2)
    for y in (301, 349):
        box((3289,y,-4191), (35,31,4), 'f6f1e8', radius=9, bevel=1)
        for dx in (-6, 6):
            box((3289+dx,y+3,-4188), (2,8,2), '383636')
        box((3289,y-8,-4188), (4,4,2), '383636',radius=2)
    box((3289,301,-4176), (37,36,31), '181719', radius=15, bevel=5)
    # One relaxed cable from the socket to the fixed section of the leg.
    def curve(t):
        u = 1-t
        return (3289+481*t*t*(3-2*t), 296*u**3+3*10*t*u*u+3*20*t*t*u+141*t**3,
                -4163+319*(t*.55+.45*t*t))
    for i in range(28):
        kit.line(curve(i/28),curve((i+1)/28),10,'181719')
    kit.line(curve(1),(3770,610,-3844),10,'181719')
    for y in (159, 554):
        box((3770,y,-3839), (25,11,25), '363331', radius=4, axis=1)


def vines(kit):
    # Offset pairs on a trailing vine. Each lamina folds about a central vein.
    rng = Random(47)
    greens = ['45642d','608032','354f23','547730','778d37','466b33']
    def leaf(p, angle, length):
        x,y,z = p
        shade = rng.choice(greens)
        sides = [(-1, '2a461b'),(1,shade)]
        for sign, tint in sides:
            rows = []
            for i in range(7):
                t = i/6
                row = []
                for w in (-1,0,1):
                    width = w * length * (.033+.32*sin(pi*t**.68))
                    nx, ny, nz = w*.4, .32-.67*t, .84
                    place = (x + t*length*sin(angle) + width*cos(angle),
                             y - t*length*cos(angle) + width*sin(angle),
                             z + sign*.35 + 15*sin(pi*t) - abs(width)*.4)
                    normal = ((nx*cos(angle)-ny*sin(angle))*sign, (ny*cos(angle)+nx*sin(angle))*sign, nz*sign)
                    row.append(kit.vertex(place,normal,tint,'satin'))
                if rows:
                    for j in (0,1):
                        a,b,c,d = rows[-1][j],rows[-1][j+1],row[j+1],row[j]
                        kit.batches['satin'][1].extend((a,d,c,a,c,b) if sign==1 else (a,b,c,a,c,d))
                rows.append(row)
    for i in range(3):
        p = (2000, 2025, -4050)
        for j in range(9-2*i):
            dest = (2000+85*sin(.44*j+i)+i*9, 2065-48*j, -4010+min(j,3)*28+6*i)
            kit.line(p, dest, 3.8, '45602d')
            p = dest
            leaf(p, (-1)**(j+i)*rng.uniform(.41,1.6), rng.uniform(59,108))


def details(Kit, lighting):
    moving = Kit('Workbench | Cable basket', lighting=lighting)
    fixed = Kit('Walnut | Outlet and vine', lighting=lighting)
    basket(moving)
    outlet(fixed)
    vines(fixed)
    return [moving, fixed]
