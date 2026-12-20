"""Shelf sculptures based on Isaac's reference photos. Lengths are in mm.

The two shelves face in opposite directions. Sculpt in a local frame (+Z
points toward the viewer) and turn the entire display, including its paint.
"""
from math import ceil, cos, sin, sqrt, pi, radians, hypot

INK, WHITE, RED, BLUE, GOLD = '17131a', 'f3ede0', 'bc1829', '1a3255', 'ca9035'
STEEL, GREEN, BLACK = 'a6a6a3', '397536', '101116'


def replaced(x, y, z):
    """Regions of the legacy mixed material batches occupied by new sculpts."""
    return (z > -.5 or (z < -3.85 and 2.32 < x < 2.91 and y > 2.096)
            or (x < .6 and -2 < z < -.6 and y > .74))


def unit(vec):
    scale = max(1e-10, hypot(*vec))
    return tuple(i / scale for i in vec)


def cross(a, b):
    return (a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0])


def diff(a, b):
    return tuple(x-y for x, y in zip(a, b))


class Form:
    def __init__(self, kit, origin, turn=0, size=1):
        self.kit, self.origin, self.size = kit, origin, size
        self.s, self.c = sin(radians(turn)), cos(radians(turn))

    def spin(self, xyz):
        x, y, z = xyz
        return (self.c*x + self.s*z, y, self.c*z - self.s*x)

    def xyz(self, p):
        return [o + v*self.size for o, v in zip(self.origin, self.spin(p))]

    def box(self, p, dims, tint, r=0, axis=2, finish='satin'):
        # Transform the finished vertices, including the bevel normals.
        batch = self.kit.batches.setdefault(finish, ([], []))[0]
        start = len(batch)
        self.kit.extrude(p, dims, tint, finish, r, axis, min(r * .32, dims[axis]*.22))
        for i in range(start, len(batch)):
            v, n, color, _ = batch[i]
            q = self.xyz([t*1000 for t in v])
            m = self.spin(n)
            batch[i] = tuple(t/1000 for t in q), m, color, self.kit.lighting(q, m)

    def shell(self, rings, tint, finish='vinyl', closed=True):
        """Sweep manual profiles. The last vertex wraps to the first."""
        indices = self.kit.batches.setdefault(finish, ([], []))[1]
        last = []
        for j, ring in enumerate(rings):
            row = []
            for i, p in enumerate(ring):
                u = diff(ring[(i+1) % len(ring) if closed else min(i+1,len(ring)-1)],
                         ring[i-1 if closed else max(0,i-1)])
                v = diff(rings[min(j+1, len(rings)-1)][i], rings[max(0,j-1)][i])
                row.append(self.kit.vertex(self.xyz(p), self.spin(unit(cross(u, v))), tint, finish))
            if last:
                for i in range(0 if closed else 1, len(row)):
                    indices.extend([last[i-1],last[i],row[i],last[i-1],row[i],row[i-1]])
            last = row

    def loft(self, levels, tint, finish='vinyl', count=24):
        # Levels run bottom to top, and can sweep forward or taper to a point.
        self.shell([[(x+rx*sin(t*2*pi/count), y, z+rz*cos(t*2*pi/count))
                     for t in range(count)] for x, y, z, rx, rz in levels], tint, finish)

    def oval(self, p, radii, tint, finish='vinyl', steps=16):
        x, y, z = p
        a, b, c = radii
        angles = [(-.5 + i/(steps//2))*pi for i in range(steps//2+1)]
        self.loft([(x,y+b*sin(t),z,max(.025,a*cos(t)), max(.025,c*cos(t)))
                   for t in angles], tint, finish, steps)

    def cord(self, pts, d, tint, finish='satin', sides=6):
        rings = []
        ref = (0,0,1)
        for i, p in enumerate(pts):
            n = unit(diff(pts[min(i+1,len(pts)-1)],pts[max(0,i-1)]))
            if abs(sum(x*y for x,y in zip(ref,n))) > .98:
                ref = (0,1,0) if abs(n[1]) < .94 else (1,0,0)
            side = unit(cross(ref,n))
            ref = cross(n,side)
            rings.append([tuple(a+.5*d*(b*cos(t*2*pi/sides)+c*sin(t*2*pi/sides))
                                for a,b,c in zip(p,side,ref)) for t in range(sides)])
        self.shell(rings, tint, finish)

    def enamel(self, outline, project, tint, finish='vinyl'):
        # Project contoured inlays to a curved cheek or visor in concentric bands.
        x, y = [sum(c)/len(c) for c in zip(*outline)]
        area = sum(u*outline[i-1][1] - v*outline[i-1][0] for i, (u,v) in enumerate(outline))
        if area < 0:
            outline = list(reversed(outline))
        # Follow the cheek even where a straight outline spans most of a face.
        edge = []
        for i, (a,b) in enumerate(outline):
            u, v = outline[i-1]
            n = ceil(hypot(a-u, b-v)/7)
            edge.extend((u+(a-u)*j/n,v+(b-v)*j/n) for j in range(n))
        self.shell([[(u, v, project(u,v)) for a, b in edge
                     for u,v in [(x+(a-x)*t, y+(b-y)*t)]]
                    for t in (.003,.22,.46,.65,.79,.895,.96,1.)], tint, finish)


def web_head(f, cx, cy, cz, size, paint=RED, rim=INK, lens=WHITE, web=True):
    # The bust tapers into the jaw, while the collectible bears keep round
    # faces. Use the same transform for the head, the web and the lenses.
    rx, ry, rz = size
    profile = ry > 1.16*rx
    def shape(y):
        chin = min(1.,max(0.,-y-.08)) if profile else 0
        return (1.-.29*chin,1.-.15*chin,.27*chin)
    levels = []
    for i in range(25):
        t = pi*(i/24-.5)
        w,h,z = shape(sin(t))
        r = max(.0003,cos(t))
        levels.append((cx,cy+ry*sin(t),cz+rz*z,rx*r*w,rz*r*h))
    f.loft(levels,paint,'vinyl',40)
    def face(x,y,d=0):
        b = (y-cy)/ry
        w,h,z = shape(b)
        return cz+rz*(z+h*sqrt(max(.002,1-((x-cx)/rx/w)**2-b*b)))+d
    if web:
        def knot(i, t):
            a = i*pi/7
            b = cos(a)*sin(t)
            w,h,z = shape(b)
            return (cx+(rx+.48)*w*sin(a)*sin(t),cy+(ry+.48)*b,cz+(rz+.48)*(z+h*cos(t)))
        for i in range(14):
            f.cord([knot(i,.053+j*.1084) for j in range(29)],rx*.017,rim,'filigree',5)
        for r in (.29,.55,.82,1.09,1.36,1.63,1.90,2.17,2.44,2.71):
            f.cord([knot(i/4,r-.046*abs(sin(pi*i/4))) for i in range(57)],rx*.014,rim,'filigree',4)
    for s in (-1,1):
        points = [(.088,.067),(.26,.137),(.48,.268),(.718,.434),(.814,.524),(.84,.34),
                  (.80,.137),(.73,-.048),(.61,-.165),(.48,-.215),(.34,-.203),(.21,-.13),(.128,-.042)]
        for scale,d,color in ((1,min(2.4,rx*.05),rim),(.81,min(3.8,rx*.08),lens)):
            outline = [(cx+s*rx*(.49+scale*(x-.49)),cy+ry*(.056+scale*(y-.056))) for x,y in points]
            f.enamel(outline,lambda x,y: face(x,y,d),color,'filigree')


def spider(f, y, z, size, color):
    f.oval((0,y,z),(size*.15,size*.36,2),color,steps=10)
    for side in (-1,1):
        for j in range(4):
            f.cord([(0,y+size*.1,z),(side*.33*size, y+(.56-.28*j)*size,z),
                    (side*.61*size, y+(.98-.61*j)*size,z-2)],size*.089,color,sides=4)


def vinyl_bear(f, style):
    # Gloss paint over the mould line, offset shoulder pivots and split hands.
    p, q, piping = [(RED,BLUE,INK),('191923','15151c',WHITE),('951322','b57a33','e3ae51')][style]
    for s in (-1,1):
        f.box((s*22,12,6),(42,24,58),p if style!=1 else q,6,0,'vinyl')
        f.box((s*22,4,6),(42,5,58),BLACK,4,1)
        f.box((s*22,46,0),(38,54,39),q,4,1,'vinyl')
        f.box((s*22,55,20),(34,14,3),p,2)
        f.oval((s*50,129,1),(15,18,18),p)
        f.loft([(s*53,79,9,11,12),(s*55,81,10,16,17),(s*54,92,8,16,16),
                (s*50,126,1,15,17),(s*49,132,0,13,14)], q)
        f.oval((s*56,78,12),(15,14,16),p)
        f.oval((s*56,74,23),(8,8,6),INK)
    f.box((0,77,0),(81,22,48),p,4,0,'vinyl')
    f.box((0,114,0),(82,65,51),p,8,0,'vinyl')
    f.box((0,88,0),(83,6,53),q,3,1)
    f.oval((0,149,0),(32,15,24),BLACK)
    if style!=2:
        spider(f,115,27,27,piping)
    else:
        f.oval((0,119,26),(17,17,2.5),GOLD,'alloy')
        f.oval((0,119,29),(12,12,2),'e6fdff','pearl')
    for s in (-1,1):
        f.oval((s*39,235,0),(22,22,18),p)
        f.oval((s*39,235,10),(14,14,10),q)
    if style==2:
        f.oval((0,198,1),(54,52,47),p,steps=24)
        f.enamel([(-39,226),(-11,220),(0,210),(11,220),(39,226),(35,192),(24,171),
                   (0,163),(-24,171),(-35,192)],lambda x,y: 3+47*sqrt(max(.02,1-((y-198)/52)**2-(x/54)**2)),GOLD,'alloy')
        for side in (-1,1):
            f.enamel([(side*x,y) for x,y in ((5,197),(32,201),(27,194),(8,192))],
                     lambda x,y: 6+47*sqrt(1-((y-198)/52)**2-(x/54)**2), 'd0f3ff','pearl')
        f.cord([(-18,177,42),(0,181,48),(18,177,42)],2,INK)
    else:
        web_head(f,0,198,1,(54,52,47),p,INK,WHITE,style==0)
        if style==1:
            f.oval((0,178,42),(32,13,10),'611128')
            for j in range(-5,6):
                f.oval((5*j,181-.01*j*j,52-.021*j*j*5),(2.2,4,2),WHITE,steps=8)
            f.cord([(8,175,52),(18,165,60),(29,162,65),(34,170,68)],5,'c13149')


def bust(f):
    f.box((0,7,0),(175,14,160),BLACK,12,1)
    f.loft([(0,11,0,75,62),(0,35,0,76,61),(0,61,-2,65,56),
            (0,77,0,51,53),(0,142,6,51,56)],BLUE)
    f.loft([(0,73,3,54,56),(0,85,2,53,58),(0,105,1,52,59),(0,143,0,61,54)],RED)
    for i in range(-3,4):
        a = i*.415
        f.cord([(w*sin(a),y,z+r*cos(a)) for y,z,w,r in
                [(74,3,55,57),(85,2,54,59),(105,1,53,60),(141,0,62,55)]],1.4,INK,'filigree')
    for level in (79,94,110,125):
        f.cord([(54*sin(i*.104),level-3*abs(sin(i*pi/4)),3+59*cos(i*.104))
                for i in range(-12,13)],1.2,INK,'filigree')
    spider(f,57,61,31,RED)
    web_head(f,0,208,1,(89,116,98))


def goblin(f):
    f.box((0,9,0),(154,18,153),INK,11,1)
    f.loft([(0,13,0,57,49),(0,68,-8,47,44),(0,126,-2,68,65)],BLACK)
    f.loft([(0,57,32,32,49),(0,77,13,68,73),(0,127,2,89,88),
            (0,204,0,105,106),(0,259,-13,104,105),(0,294,-25,95,89),
            (0,326,-53,71,57),(0,343,-81,46,30),(0,359,-124,2,2)],'427341','jade',32)
    f.oval((0,125,90),(66,50,18),BLACK,steps=22)
    for s in (-1,1):
        f.loft([(s*81,116,6,17,26),(s*103,168,3,27,32),(s*120,231,-28,18,17),
                (s*141,281,-93,1,1)],'387535','jade',16)
        f.loft([(s*81,111,46,7,8),(s*72,158,76,20,18),(s*81,207,52,21,21),
                (s*94,237,34,7,9)],'61994b','jade',16)
        f.cord([(s*17,215,93),(s*44,240,92),(s*71,250,71),(s*87,269,33),(s*80,313,-20)],25,'4d903a','jade',10)
        for k in range(3):
            f.cord([(s*(12+k*19),238,95-k*8),(s*(15+k*20),282,78-k*11),
                    (s*(18+k*19),316,29-k*14),(s*(16+k*16),339,-48-k*4)],6,'75ac55','jade')
        for d,scale,tint in ((0,1.16,BLACK),(4,.85,'d39a23')):
            f.enamel([(s*(46+(x-46)*scale),202+(y-202)*scale) for x,y in
                      [(13,193),(43,219),(80,227),(71,199),(57,187),(34,186)]],
                     lambda x,y: 108+d-.0056*x*x,tint,'alloy')
        f.cord([(s*9,167,118),(s*38,161,112),(s*56,151,98),(s*77,169,90)],12,'70a153','jade')
        for i in range(5):
            x = s*(7+11*i)
            y = 156-2*i
            f.loft([(x,y-15-i*2,114-i*3,.1,.1),(x,y-1,114-i*3,5,5),(x,y+4,114-i*3,5,5)],WHITE,count=8)
            f.loft([(x,88+i*6,103,5,4),(x,103+i*5,107,1,1)],WHITE,count=8)
    f.loft([(0,148,140,2,2),(0,164,118,22,28),(0,194,103,12,19),
            (0,234,93,17,12),(0,283,72,5,8)],'639e50','jade',16)
    f.cord([(-62,117,93),(-44,89,101),(0,74,104),(44,89,101),(62,117,93)],14,'548145','jade',10)


def hood(f):
    # Folded cowl, brushed mask and crossed gauntlets on the last tall case.
    f.loft([(0,0,0,127,76),(0,24,0,149,87),(0,90,0,145,86),(0,134,-8,115,75),
            (0,142,-16,88,54),(0,197,-19,84,74),(0,243,-14,65,58),(0,282,0,29,30),
            (0,292,0,1,1)],'12362b','satin',26)
    f.oval((0,190,36),(69,81,42),BLACK)
    f.loft([(0,133,67,18,13),(0,144,60,44,23),(0,180,60,56,24),
            (0,218,58,49,21),(0,238,54,12,9)],STEEL,'alloy')
    for s in (-1,1):
        f.cord([(0,268,46),(s*39,242,62),(s*69,172,60),(s*61,144,65),(s*79,117,54)],12,'224438')
        f.cord([(s*23,146,86),(s*39,166,80),(s*34,181,78)],4,'303237')
        f.cord([(s*7,193,87),(s*23,195,86),(s*43,202,78)],8,BLACK)
        f.oval((s*99,116,36),(53,28,40),STEEL,'alloy')
        f.oval((s*58,122,74),(16,16,6),GOLD,'alloy')
        f.oval((s*124,56,24),(39,44,60),'525a60','alloy')
        f.cord([(s*123,47,62),(s*91,46,88),(s*5,58+s*23,108+s*22),
                (-s*47,65+s*28,108+s*25)],47,'555d62','alloy',14)
        for j in range(4):
            x = 98-j*36
            y = 43+j*(6+s*8)
            z = 86+j*(7+s*8)
            f.cord([(s*x,y,z),(s*(x-8),y+1,z+2)],53,STEEL,'alloy',14)
        for j in range(4):
            y = 52+j*9+s*27
            f.cord([(-s*33,y,105+s*28),(-s*55,y+3,118+s*27),
                    (-s*(76+4*sin(j)),y+9,115+s*27),(-s*89,y+9,96+s*26)],10,STEEL,'alloy',8)
        f.oval((-s*44,86+s*26,121+s*22),(18,8,9),STEEL,'alloy')
        for j in range(3):
            f.cord([(s*(64+j*13),122,76-j*5),(s*(97+j*12),102,70-j*9),
                    (s*(129+j*10),84,60-j*14)],12,'214537','cloth')
    for i in range(-6,7):
        y = 105 + 12*(i/6)**2
        f.cord([(i*9+6*cos(j*pi/6),y+(3+i%2*2)*sin(j*pi/6),93+3*sin(j*pi/6))
                for j in range(13)],3.4,STEEL,'alloy')
    f.cord([(0,200,85),(0,177,94),(0,172,87)],10,'666e78','alloy')
    f.box((0,159,83),(38,8,3),BLACK,2)
    for j in range(-2,3):
        f.box((j*6,159,86),(2,9,2),STEEL,finish='alloy')


def plush(f):
    purple, foot, ear = '6a468b','563378','493160'
    f.oval((0,101,-5),(105,90,75),purple,'cloth',32)
    for s in (-1,1):
        for i in range(3):
            f.loft([(s*(7+19*i),162,-26,19,15),(s*(15+17*i),186,-29,12,10),
                    (s*(21+19*i),203-8*i,-30,1,1)],ear,'cloth',10)
        f.loft([(s*60,142,-18,38,24),(s*68,176,-21,26,19),(s*81,202,-23,12,10),
                (s*91,225,-24,1,1)],purple,'cloth',14)
        f.oval((s*76,26,20),(38,26,43),foot,'cloth')
        f.oval((s*96,92,7),(27,38,31),purple,'cloth')
        for i in range(3):
            f.oval((s*(86+10*i),71,29),(7,11,9),foot,'cloth',10)

    def face(x,y,d=0):
        return -5+75*sqrt(max(.003,1-(x/105)**2-((y-101)/90)**2))+d
    for side in (-1,1):
        for scale,dep,color in ((1,1.1,ear),(.93,2.5,'db443f')):
            f.enamel([(side*(53+scale*(x-53)),120+scale*(y-120)) for x,y in
                      ((21,119),(43,131),(73,154),(76,139),(71,115),(56,105),(37,106))],
                     lambda x,y:face(x,y,dep),color,'cloth')
        f.oval((side*49,120,face(49,120,4)),(4,10,3),BLACK)
        f.oval((side*48,124,face(49,120,7)),(1.5,1.5,1),WHITE,steps=8)
    # Contoured embroidery follows the pile all the way around the cheeks.
    def grin(x,t):
        y = 54 + 51*(x/86)**2 + t*(40-36*(x/86)**2)
        return (x,y,face(x,y,1.6))
    f.shell([[grin(x,t/5) for x in range(-84,85,4)] for t in range(6)],'f0e4d4','cloth',False)
    for t in (0,1):
        f.cord([grin(x,t) for x in range(-84,85,4)],4.2,INK)
    for x in range(-60,61,24):
        f.cord([grin(x,t*.1) for t in range(11)],2.2,INK)


def miniature(f):
    # Small crouching figure in the gap between the bust and the plush.
    f.box((0,3,0),(93,6,68),'433835',13,1)
    f.loft([(5,34,-12,11,10),(4,44,-11,15,11),(-3,58,0,21,13),
            (-5,68,6,16,10),(-6,71,9,9,7)],RED,count=16)
    spider(f,57,14,9,INK)
    for side in (-1,1):
        knee = (side*29,36+side*8,14)
        f.cord([(6,38,-10),(side*14,32,-5),knee,(side*32,24,9)],18,BLUE,sides=10)
        f.oval(knee,(9,10,10),BLUE,steps=10)
        f.cord([(side*32,24,9),(side*30,12,-1),(side*29,8,-1)],13,RED,sides=10)
        f.oval((side*32,10,4),(10,5,13),RED,steps=12)
    for shoulder,elbow,hand in [((-21,62,4),(-29,50,-3),(-50,70,11)),
                                ((13,61,9),(16,37,26),(7,11,29))]:
        f.oval(shoulder,(8,9,8),RED,steps=10)
        f.cord([shoulder,elbow],13,BLUE,sides=10)
        f.oval(elbow,(7,7,7),RED,steps=10)
        f.cord([elbow,hand],11,RED,sides=10)
        x,y,z = hand
        f.oval(hand,(6,5,6),RED,steps=10)
        for i in (-1,0,1):
            f.cord([(x+3*i,y,z),(x+5*i,y+(-4 if x>0 else 8),z+5)],2.7,RED,sides=5)
    web_head(f,-7,80,17,(13,16,13),web=False)


def window_display(kit):
    # Looking towards the window, local +X runs right towards the printer.
    # The speaker and foliage sit behind the tumbler and gamepad stand.
    rear = Form(kit,(145,740,-1467),90)
    rear.oval((0,46,0),(50,48,50),'20212a','cloth',24)
    rear.oval((0,88,0),(24,3,24),'171824','vinyl')
    plant = Form(kit,(207,740,-1545),90)
    plant.loft([(0,0,0,24,24),(0,57,0,32,32),(0,60,0,31,31),(0,60,0,.1,.1)],BLACK)
    for i in range(37):
        a = i*2.39996
        dx,dz = cos(a),sin(a)
        height=110+34*cos(2.17*i)
        spread=24+16*sin(3.2*i)
        plant.shell([[(dx*r-dz*w,y,dz*r+dx*w) for w in (-width,0,width)]
                     for r,width,y in [(spread*.24,2,56),(spread*.6,4.5,65+height*.58),
                                       (spread,.15,64+height)]],['426632','6c8b33','8e9e36'][i%3],'cloth',False)

    cup = Form(kit,(307,748,-1332),90)
    cup.loft([(0,0,0,39,39),(0,4,0,42,42),(0,16,0,37,37),(0,21,0,37,37)],RED)
    cup.loft([(0,14,0,35,35),(0,26,0,39,39),(0,185,0,53,53),(0,196,0,52,52)],'20426f','vinyl',32)
    for j in range(23):
        # A little skyline wrapped around a printed souvenir cup.
        height=58+25*sin(j*4.42)
        def arc(y,k):
            t=(j+k)*2*pi/23
            r=40+(y-25)*.088
            return (sin(t)*r,y,cos(t)*r)
        cup.shell([[arc(y,k) for k in (-.49,0,.49)] for y in (24,height)],'12172a','satin',False)
        for k in range(2):
            for r in range(26,int(height)-4,8):
                if (r+k+j)%3:
                    cup.shell([[arc(y,u) for u in (-.38+.48*k,-.15+.48*k)] for y in (r,r+3)],
                              'd0af6a','satin',False)
    cup.loft([(0,189,0,53,53),(0,195,0,56,56),(0,203,0,55,55),
              (0,205,0,50,50),(0,205,0,.1,.1)],'161620','vinyl',32)
    cup.loft([(0,203,0,4,4),(-1,233,0,4,4),(-49,214,0,3.5,3.5),(-84,198,0,3,3)],'dddddb')
    cup.oval((0,117,46),(29,36,4),RED)
    spider(cup,117,51,26,BLACK)
    # The tiny hanging toy on the bent straw.
    trinket = Form(kit,(307,941,-1246),92)
    trinket.oval((-6,-46,0),(8,13,7),RED)
    web_head(trinket,-6,-23,0,(10,12,10),web=False)
    for s in (-1,1):
        trinket.cord([(s*6-6,-39,0),(s*9-3,-21,0),(0,5,0)],5,RED)
        trinket.cord([(s*2-6,-54,0),(s*5-9,-67,0),(s*7-12,-74,0)],7,BLUE)
        trinket.cord([(s*7-12,-74,0),(s*9-18,-88,0),(s*9-17,-88,5)],6,RED)

    stand = Form(kit,(333,748,-1520),85)
    stand.box((0,7,0),(156,14,130),INK,60,1)
    stand.loft([(0,10,0,54,46),(0,14,0,52,45),(0,15,0,.1,.1)],'42414b')
    stand.oval((0,62,-16),(32,21,22),BLUE)
    stand.loft([(0,59,-15,26,20),(0,86,-9,22,17),(0,108,0,39,22),
                (0,119,1,35,20),(0,132,0,16,13),(0,145,1,14,14)],RED)
    spider(stand,108,23,16,INK)
    web_head(stand,0,157,2,(28,35,31))
    for side in (-1,1):
        x = side*44
        stand.cord([(side*19,64,-12),(x,57,17),(side*51,47,7)],32,BLUE,sides=12)
        stand.oval((x,55,16),(17,17,17),BLUE)
        stand.cord([(x,54,16),(side*53,31,5),(side*56,19,17)],23,RED,sides=10)
        stand.oval((side*55,20,22),(14,7,21),RED)
        stand.oval((side*35,113,0),(13,15,15),RED)
        stand.cord([(side*33,113,0),(x,86,4),(x,88,17)],22,BLUE,sides=10)
        stand.cord([(x,87,3),(x,93,20),(x,100,38)],21,RED,sides=10)
        stand.oval((x,105,43),(13,12,12),RED)
        for j in range(4):
            finger=x+side*(j*5-7)
            stand.cord([(finger,102,49),(finger,116,54),(finger,123-abs(j-1)*2,50)],5.2,RED)
        stand.cord([(x,102,45),(side*32,109,44),(side*30,116,39)],6.3,RED)


def gallery(Kit):
    from walnut_room import interior_light
    kit = Kit('Atelier | Gallery', lighting=interior_light)
    kit.finishes.update(vinyl=(.306,.052,None), jade=(.245,.48,None),
                        filigree=(.39,.04,None), pearl=(.28,.07,(.46,.48,.5)))
    acrylic = Kit('Atelier | Acrylic', lighting=interior_light)
    acrylic.finishes['clear'] = (.12,.01,None)
    for i, x in enumerate([1306,1030,754]):
        display = Form(kit,(x,2183,-655),180)
        for y in (8,350):
            display.box((0,y,0),(250,15,224),BLACK,6,1,'vinyl')
        display.box((0,17,0),(238,4,214),'46454a',4,1)
        display.box((0,340,0),(67,6,67),'fff9df',33,1,'pearl')
        display.box((0,25,0),(159,12,132),INK,8,1)
        box = Form(acrylic,(x,2183,-655),180)
        for side in (-1,1):
            box.box((side*122,179,0),(3,328,216),'d7e1eb',0,0,'clear')
        box.box((0,179,109),(246,328,2),'edf5ff',0,2,'clear')
        for s in (-1,1):
            display.box((s*121,179,108),(1.8,328,1.8),'828692',finish='alloy')
        vinyl_bear(Form(kit,(x,2214,-649),[173,179,186][i],1.125),i)
    bust(Form(kit,(1620,2183,-654),198,1.06))
    goblin(Form(kit,(417,2183,-658),149))
    Form(kit,(1911,2052,-685)).box((0,6,0),(338,12,184),BLACK,7,1)
    hood(Form(kit,(1968,2064,-685),181,.76))
    # The larger red bear rests on top of the short stack in front of the poster.
    vinyl_bear(Form(kit,(2326,1308,-670),182,1.96),0)
    plate = Form(kit,(2326,1308,-670),182)
    for side in (-1,1):
        plate.oval((side*114,161,55),(23,25,44),RED)
    plate.box((0,168,101),(255,114,6),'e0dcd1',8,2,'alloy')
    plate.box((0,168,105),(246,105,3),WHITE,6)
    for side in (-1,1):
        for high in (-1,1):
            plate.oval((side*92,168+high*43,107),(6,3,2),STEEL,'alloy',10)
    # Keep the prop personal without publishing a licence plate number.
    plate.cord([(-37,209,108),(37,209,108)],4,RED)
    for i,letter in enumerate(('74464','72227','75655','74717','72222')):
        for row,bits in enumerate(letter):
            for col in range(3):
                if int(bits) & (4 >> col):
                    plate.box(((i-2)*42+col*10-10,188-row*12,108),(10,12,1),BLUE)
    bust(Form(kit,(2753,1308,-666),167,.74))
    # Desk shelf. Keep the keyboard-side click volumes in object-play.js.
    bust(Form(kit,(2450,2105,-4043),-6,.77))
    miniature(Form(kit,(2607,2105,-4018),-19,1.02))
    plush(Form(kit,(2780,2105,-4040),-4))
    window_display(kit)
    return [kit, acrylic]
