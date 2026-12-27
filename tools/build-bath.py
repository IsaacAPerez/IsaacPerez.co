"""Bake the adjoining bathroom. Run from the project root with Blender 5.2.

blender -b --factory-startup -t 2 --python-exit-code 1 -P tools/build-bath.py -- room/bath.glb

Geometry is in the same millimetre, Y-up frame as the studio furniture.
The public scene contains only the resulting glTF geometry and vertex light.
"""
from importlib import import_module
from math import cos, exp, sin, sqrt, tau
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.dont_write_bytecode = True
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from walnut_chair import X, Y, Z, lathe, loft
import bath_textiles
import bath_vanity

workbench = import_module('build-workbench')
workbench.FINISHES.update({
    'porcelain': (.234, .018, None), 'chrome': (.191, .91, None),
    'stone': (.31, .01, None), 'wood': (.45, .01, None),
    'linen': (.86, 0, None), 'terry': (.94, 0, None),
})
Kit = workbench.Kit
GLAZE, ENAMEL, NICKEL, CHARCOAL = 'f6f6f2', 'f0efec', 'c6c6c3', '26272a'


def lighting(point, normal):
    # Warm globes on the east wall, cool entry bounce and a diffuse ceiling.
    x, y, z = point
    nx, ny, nz = normal
    sky = .5 + .5*ny
    bounce = max(0, -.86*nx+.45*ny+.12*nz)
    p = (x/1000, y/1000, z/1000)
    bulb = 0
    for center in (-4.435, -4.225, -4.015, -3.805):
        a, b, c = 6.82-p[0], 2-p[1], center-p[2]
        d2 = a*a+b*b+c*c
        bulb += .23 * max(0, a*nx+b*ny+c*nz) / ((.19+d2)*sqrt(.025+d2))
    overhead = .44 * sky * (1-.4*abs(5.94-p[0]))
    base = .15 + .1*sky + overhead
    fade = .61 + .39*min(1, max(0, y-3)/185)
    return [fade * (base*a + bulb*b + bounce*c) for a,b,c in
            ((1, 1, .15), (.94, .78, .169), (.84, .55, .19))]


def porcelain():
    kit = Kit('Bath | Vitreous china', lighting=lighting)
    box = kit.extrude
    z = -3455

    # Each station gives the fore-aft centre and both radii. The foot,
    # pedestal, flared pan and interior return form one smooth ceramic shell.
    def bowl(profile, tint):
        rings = [[(x + rx*cos(tau*i/56), h, z - rz*sin(tau*i/56))
                  for i in range(56)] for h,x,rx,rz in profile]
        loft(kit, rings, tint, 'porcelain')

    bowl([(3,6670,227,126), (9,6670,232,129), (18,6670,232,129),
          (27,6670,230,127), (41,6670,223,123), (85,6660,208,113),
          (152,6635,184,100), (184,6616,177,100), (210,6600,181,109),
          (248,6577,213,135), (293,6569,241,161), (346,6565,261,177),
          (388,6564,269,183), (405,6564,270,183), (415,6564,267,180),
          (420,6564,259,172), (420,6552,232,151), (416,6551,226,145),
          (408,6551,222,142), (365,6553,216,137), (323,6561,195,128),
          (282,6580,150,106), (260,6615,100,80), (250,6645,56,46),
          (232,6650,46,38)], GLAZE)
    bowl([(278,6582,141,99), (280,6582,148,105)], 'c4d2d2')
    box((6855, 385, z), (315, 89, 297), GLAZE, 'porcelain', 45, 1, 8)
    box((6922, 613, z), (210, 365, 383), ENAMEL, 'porcelain', 48, 1, 10)
    box((6922, 797, z), (208, 6, 380), '7b7b78', 'satin', 47, 1)
    box((6922, 808, z), (223, 21, 393), GLAZE, 'porcelain', 51, 1, 6)
    lathe(kit, (6818,745,z-141), (-1,0,0), [(0,18),(12,18),(17,13)], NICKEL,'chrome')
    box((6797,745,z-111), (12,14,76), NICKEL, 'chrome', 6, 2, 2)
    # The lid and raised seat hinge independently above the rear deck.
    for side in (-1, 1):
        box((6741,431,z+side*73), (70,23,35), ENAMEL,'satin',10,1,3)
    lathe(kit, (6749,451,z), Z, [(-99,12),(-94,15),(94,15),(99,12)], ENAMEL)
    def seat(profile, x, closed):
        rings = [[(x+offset+(h-452)*.056, h, z+width*sin(tau*i/52))
                  for i in range(52) for h in [660+height*cos(tau*i/52)]]
                 for offset, height, width in profile]
        loft(kit, rings, ENAMEL, 'porcelain', closed=closed)

    seat([(-8,217,170),(-6,223,177),(0,224,178),(9,218,172)], 6781, False)
    seat([(-16,211,163),(-11,221,171),(4,223,173),(9,217,169),
          (9,177,131),(4,168,124),(-6,167,125),(-16,175,133)],6747,True)
    for side in (-1,1):
        for y in (540,768):
            box((6728+(y-452)*.056,y,z+side*122), (7,29,12), 'd5d3c9','satin',6,0,2)
    return kit


def amenities():
    kit = Kit('Bath | Fittings and trolley', lighting=lighting)
    box = kit.extrude
    # Slim wheeled three-tier caddy in the gap between the bowl and the curtain.
    for x in (6394,6896):
        for z in (-3224,-3121):
            lathe(kit, (x,25,z), Z, [(-9,20),(-6,22),(6,22),(9,20)], '171819')
            box((x,406,z),(13,743,13),CHARCOAL,'satin',5,1)
    for y in (74,404,759):
        box((6645,y,-3172), (551,16,144), '212226','satin',13,1,3)
        for x in (6375,6915):
            box((x,y+17,-3172),(10,27,132),CHARCOAL,'satin',4,0,2)
        for z in (-3240,-3105):
            box((6645,y+17,z), (538,27,8), CHARCOAL, 'satin',4,2,2)
    for i,color in enumerate(('9a9d95','83847d','bfbcb0')):
        box((6585+i*7,432+i*40,-3175), (297,40,117),color,'terry',17,0,5)
    for x,h,d,color in ((6480,143,79,'344e50'),(6550,162,51,'c7bb9b'),(6712,84,85,'e3e0d1')):
        r = d/2
        lathe(kit, (x,82,-3175), Y, [(0,r-3),(4,r),(h-10,r),(h-1,r-8),(h,r-12)],color)
        box((x,h+90,-3175),(d-21,16,d-21),CHARCOAL,'satin',(d-21)/2,1)
    for x,tint in ((6441,'265360'),(6810,'242727')):
        lathe(kit,(x,767,-3172),Y,[(0,42),(3,45),(47,45),(50,41)],tint)
        lathe(kit,(x,817,-3172),Y,[(0,46),(12,46),(14,43)],'393838')
    # Pink wide-tooth comb on the hamper, including its curved hanging hook.
    box((5843,872,-3520),(157,6,12),'be3c64','satin',3,0)
    for i in range(15):
        box((5816+i*7.2,872,-3500),(3.7,5,41-i*.35),'de4d75','satin',1.8)
    for i in range(10):
        def p(t):
            return (5766-20*sin(t),872,-3500-20*cos(t))
        kit.line(p(i*.43),p((i+1)*.43),6,'dd446b')
    # Vent vanes, recessed lamp and moulded skirting around the open walls.
    box((5950,2639,-3680), (338,22,268), ENAMEL, 'satin', 9, 1, 4)
    box((5950,2627,-3680), (306,4,234), '767574')
    for i in range(19):
        box((5815+i*15,2623,-3680),(10,7,232),ENAMEL)
    box((5950,2620,-3680),(27,7,233),ENAMEL)
    box((5350,2637,-3640),(260,26,199),ENAMEL,'satin',9,1,4)
    for y,r,h,color,finish in ((2621,79,9,NICKEL,'chrome'),(2616,68,8,'484747','satin'),(2612,53,7,'fdf5dc','glass')):
        box((5350,y,-3640),(r*2,h,r*2),color,finish,r,1,2)
    for x,z,w in ((5682,-4740,1664),(4345,-4190,688),(4340,-3315,680)):
        box((x,48,z),(w,90,18),'eee8dc','satin',4,0,1)
        box((x,95,z),(w,8,14),'fcf5e7','satin',4,0,1)
    # Painted jambs with a stepped outside casing. The hinge stays clear of
    # the open leaf at z = -4130, including along its swing-side face.
    for z in (-4182,-3297):
        box((4788,1080,z),(131,2154,37),ENAMEL,'satin',4,1,1)
        box((4717,1080,z),(20,2154,61),ENAMEL,'satin',4,1,1)
        box((4704,1080,z+12),(8,2154,20),GLAZE,'satin',4,1,2)
    box((4717,2186,-3740),(20,61,946),ENAMEL,'satin',4,2,1)
    box((4704,2199,-3740),(8,20,946),GLAZE,'satin',4,2,2)
    return kit


def bake(kits):
    # Cosine-weighted short rays from the actual curved surfaces. Bake only
    # the local occlusion into HDR vertex light, leaving live reflections,
    # exposure, shadows and all light controls to the WebGL renderer.
    vertices, faces = [], []
    for kit in kits:
        for batch, indices in kit.batches.values():
            start = len(vertices)
            vertices.extend(Vector(v[0]) for v in batch)
            faces.extend(tuple(start+i for i in indices[j:j+3]) for j in range(0,len(indices),3))
    mesh = BVHTree.FromPolygons(vertices,faces,all_triangles=True)
    rays = []
    for i in range(40):
        r = (i+.5)/40
        a = 2.39996323*i
        rays.append((sqrt(r)*cos(a),sqrt(r)*sin(a),sqrt(1-r)))
    for kit in kits:
        for batch,_ in kit.batches.values():
            for pos, normal, _, light in batch:
                n = Vector(normal).normalized()
                a = n.orthogonal().normalized()
                b = n.cross(a)
                start = Vector(pos)+n*.0011
                shade = 0
                for u,v,w in rays:
                    dist = mesh.ray_cast(start,a*u+b*v+n*w,.29)[3]
                    if dist is not None:
                        shade += exp(-dist*10)
                factor = 1 - .77*shade/len(rays)
                for j in range(3):
                    light[j] *= factor


if __name__ == '__main__':
    kits = [porcelain(), amenities(), *bath_vanity.build(Kit,lighting), *bath_textiles.build(Kit,lighting)]
    bake(kits)
    kits.append(bath_vanity.water(Kit, lighting))
    for kit in kits:
        print(kit.name, sum(len(v) for v,_ in kit.batches.values()), 'vertices')
    workbench.write(Path(sys.argv[sys.argv.index('--')+1]), *kits)
