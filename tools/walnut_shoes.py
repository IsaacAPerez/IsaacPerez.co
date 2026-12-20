"""Paired lasts for the nine columns of clear cases, in millimetres.

Local X runs from the toe towards the heel, Z towards the visible side.
The rear shoe gets the same last, panel colours and laces with fewer seams.
Only two vertex-coloured finishes per batch go to the browser.
"""
from bisect import bisect_right
from math import cos, sin, sqrt
from pathlib import Path
import json

PLAN = json.loads((Path(__file__).resolve().parents[1] / 'room/plan.js').read_text()
                  .split('window.ROOM_PLAN = ')[1].rstrip(';\n'))

# Columns and bottom-up pairs follow the interaction labels in object-play.js.
# Each entry specifies the cut, foundation, overlays, side graphic and lace.
PALETTE = {
    'w': 'f1efeb', 'c': 'ded1ac', 'b': '17171e', 'd': '414348',
    's': 'a5abae', 'f': 'd7dce0', 'g': '767b7d', 'k': '86684c',
    'r': 'c81827', 'R': '941a2d', 'o': 'ff511a', 'p': 'f52971',
    'l': 'b2fa2a', 'y': 'ffcd15', 'u': '228be5', 'n': '1d2a50',
    'B': '2049b6', 't': '2dcdb8', 'v': '6942ac', 'a': 'eb94b7',
    'm': '135451', 'h': 'e7a562', 'j': 'b8a593',
}
# Court, high-top, runner, track, basketball, foam and ribbed.
DISPLAY = [
    'Rsgfw Tordy Cwckc Hdbsw RBuww Rfwbg TyyBl Cwrbw',
    'Cfwbw Rsdbw HnBfw Rwsgo Tbdbd Rfsbg Twpur Rwfsw',
    'Trbow Hbdsb Ccwjc Rsgwf Hwrbw Rwcrw Rsgbw Twdbb',
    'Cwwgw Tppal Rtwfm Rbdsg KBnww Rfsgo TcwRb Cwgbg',
    'Rtmwo Rwsfb Hnnww Toory Kyyby Kbddb Ksgnw Krrow',
    'Tooro Cvvvw Rndbw Fsfgs Fvvnv Fllml Fccfc Gttmt',
    'KBnfw Trvry GnBnn Gppap GooRo',
    'Cckhc Tpapp Kprbp Hwrbw Rbbgd',
    'Cwfbr Hrrbr Ccjgc Hbdbs Kbdbb',
]
INK = '232329'


def tone(color, multiplier):
    return ''.join('%02x' % min(255, int(x * multiplier)) for x in bytes.fromhex(color))


def blend(a, b, t):
    return tuple(i + (j - i) * t for i, j in zip(a, b))


def cross(a, b):
    return (a[1]*b[2] - a[2]*b[1], a[2]*b[0] - a[0]*b[2], a[0]*b[1] - a[1]*b[0])


def unit(a):
    length = sqrt(sum(x*x for x in a))
    return tuple(v / length for v in a)


def minus(a, b):
    return tuple(i-j for i, j in zip(a, b))


# Width and height measurements at stations along a men's 280 mm outsole.
X = (0, 6, 17, 36, 64, 88, 111, 134, 155, 172, 184, 197, 218, 242, 259, 271, 278, 280)
WIDTH = (8, 24, 36, 46, 52, 54, 52, 47, 43, 41, 41, 42, 44, 45, 43, 35, 20, 7)
# The last two arrays vary independently for each cut. Toe spring and arch
# make contact on the ball and heel, with the toe lifted off the shelf.
SOLE = (13, 10, 7, 3, 0, 0, 0, 1, 4, 5, 3, 1, 0, 0, 0, 1, 3, 6)
VAMP = (33, 42, 50, 55, 58, 64, 80, 95, 111, 122, 118, 105, 99, 108, 116, 117, 102, 76)
RAISE = (0, 0, 0, 0, 0, 0, .04, .22, .62, .9, 1, 1, 1, .92, .8, .65, .24, 0)
OPEN = (0, 0, 0, 0, 0, 0, 0, 0, 0, 0, .46, .70, .80, .77, .58, .15, 0, 0)
QUARTER = (0, .41, .74, .91, 1)
WHITE = 'eeeae0'


def make_one(kit, case, code, rear):
    col, row = case
    style = code[0]
    foundation, trim, accent, lace = [PALETTE[c] for c in code[1:]]
    court, track, foam = style in 'CH', style in 'RT', style in 'FG'
    high = dict(C=7, H=44, R=1, T=-6, K=27, F=-7, G=-5)[style]
    side = -1 if rear else 1
    scale = (1.008 if style in 'HK' else .989) + .011 * sin(col * 21 + row)
    angle = side * (.052*sin(col*9.1+row*2.1) + .024)
    co, si = cos(angle), sin(angle)
    cx = (260 + col*370)*PLAN['shoeScale'] + 3*sin(row*11 + col + side)
    cy = 75.9 + row*248 + (.3 if not (foam or rear) else 0)
    cz = -1000*PLAN['entrance']['wall'] - (136 if rear else 265) + 5*cos(row*4+col)
    upper = 'satin' if court or foam else 'cloth'
    outsole = tone(trim, .74) if foam else accent if court and code[2] != 'w' else INK
    midsole = foundation if foam else 'e4d9be' if code[1] == 'c' else WHITE
    if style == 'T' and code[1] in 'yopr':
        midsole = tone(foundation, 1.18)
    if code[1] == 'b' and code[2] in 'bd':
        midsole = '353638'

    def place(p):
        x, y, z = p
        # Counter and toe roll away gently from their outermost welt.
        x += min(1, max(0, (y-29)/27)) * max(0, 1-x/36)**2 * 10
        x -= min(1, max(0, (y-45)/63)) * max(0, (x-230)/50)**2 * 6
        x = scale*(x - 140)
        return cx - co*x - si*z, cy + y, cz + si*x - co*z

    def grid(lines, paint, finish='satin', reverse=False):
        """Grid indexed along X then around a section. Smooth inside a panel."""
        if reverse:
            lines = list(reversed(lines))
        pts = [[place(p) for p in line] for line in lines]
        idx = []
        for i, line in enumerate(pts):
            before, after = pts[max(0, i-1)], pts[min(len(pts)-1, i+1)]
            chain = []
            for j, p in enumerate(line):
                tangent = minus(after[j], before[j])
                normal = unit(cross(tangent, minus(line[min(len(line)-1, j+1)], line[max(0, j-1)])))
                color = paint if isinstance(paint, str) else paint[j]
                chain.append(kit.vertex(p, normal, color, finish))
            if idx:
                indices = kit.batches[finish][1]
                for a, b, c, d in zip(idx, chain, chain[1:], idx[1:]):
                    indices.extend((a,b,c,a,c,d))
            idx = chain

    arch = []
    for i, x in enumerate(X):
        rise = SOLE[i] * (1.5 if track and x < 64 else .33 if court else 1)
        thickness = (22 if court else 19 + 18*x/280 if track else
                     25 + 21*x/280 if foam else 24 + 8*x/280)
        rim = rise + thickness
        top = VAMP[i] + RAISE[i]*high + (7 if foam else 1 if style == 'T' else 0)
        if foam:
            top = max(top, rim + 9)
        top = max(top, rim+2.3)
        width = WIDTH[i] * (1.025 if foam else .965)
        center = side * (4*sin(x/48) - 1)
        arch.append((x, rise, rim, width, center, top))

    def section(i, s):
        x, base, rim, w, center, top = arch[i]
        # Cross-section rolls into a padded collar around the hollow heel.
        span = w - (3.3 if track else 1.6)
        lip = OPEN[i]
        points = [(x, rim + h*(top-rim), center+s*span*z) for h,z in zip(
            QUARTER, (1, .985, .89, .67 + lip*.24, .01 + lip*.89))]
        if lip == 0:
            points[-1] = x, top, center
        return points

    stations = range(len(X)) if not rear else (0, 2, 4, 5, 7, 9, 10, 12, 13, 14, 15, 16, 17)
    bumpers = {0: [], len(X)-1: []}
    for s in (1, -1):
        sections = [section(i, s) for i in stations]
        grid(sections, foundation, upper, s < 0)
        lining = []
        lip = []
        for i in (9,10,11,12,13,14,15):
            x, y, z = section(i, s)[-1]
            c = arch[i][4]
            if i == 9:
                z = c + s*.15
            lip.append([(x,y-1,z+s*1.8), (x,y+1,z), (x,y-1,c+(z-c)*.80)])
            lining.append([(x,y,z), (x, y-5, c+(z-c)*.85), (x, y-51, c)])
        grid(lip, [tone(trim,.67), trim, tone(trim,.86)], 'cloth', s < 0)
        grid(lining, [tone(trim, .85), INK, '0c0b0d'], 'cloth', s < 0)
        tread, wall = [], []
        for i in stations:
            x, base, rim, w, c, top = arch[i]
            low = base + (5.5 if court else 4)
            shoulder = w + (3 if track else 0)
            tread.append([(x,base,c), (x,base,c+s*(w-3)), (x,low,c+s*shoulder)])
            wall.append([(x,low,c+s*shoulder), (x,low+4,c+s*(shoulder+1.4)),
                         (x,rim-3,c+s*w), section(i,s)[0]])
            if i in bumpers:
                cap = tread[-1][1:] + wall[-1][1:3] + section(i,s)[:-1]
                bumpers[i].append(cap)
        grid(tread, outsole, reverse=s<0)
        grid(wall, [tone(midsole, .75),midsole,midsole,tone(midsole,.76)], reverse=s<0)

    # Close the toe and heel with their own bevelled, rubberised bumper.
    for i, sides in bumpers.items():
        grid(sides, [outsole,midsole,midsole,midsole,midsole,trim,trim,trim], reverse=i==0)
        tip = section(i, 1)[-1]
        order = sides if i else sides[::-1]
        normal = (co,0,-si) if i == 0 else (-co,0,si)
        cap = [kit.vertex(place(p),normal,trim,'satin')
               for p in (order[0][-1], order[1][-1], tip)]
        kit.batches['satin'][1].extend(cap)

    # Interpolate across the real surface so the overlays hug a compound curve.
    def skin(x, h, lift=1.3, s=1):
        i = min(len(X)-2, max(0, bisect_right(X, x)-1))
        j = min(3, max(0, bisect_right(QUARTER, h)-1))
        u = (x-X[i]) / (X[i+1]-X[i])
        t = (h-QUARTER[j]) / (QUARTER[j+1]-QUARTER[j])
        a, b = section(i,s), section(i+1,s)
        # Use the same diagonal as grid() at the curved boundaries.
        corner = b[j] if u > t else a[j+1]
        y, z = [a[j][k]*(1-max(u,t)) + b[j+1][k]*min(t,u) + corner[k]*abs(u-t)
                for k in (1,2)]
        roll = max(0., min(1., (h-.70)/.30))
        return x, y + lift*roll, z + s*lift*(1-roll*.66)

    def panel(points, color, lift=1.4, finish='satin'):
        subdivide = max(abs(h1-h2) for _,h1,_,h2 in points)
        n = 5 if subdivide > .62 else 3 if subdivide > .15 else 1
        grid([[skin(x1+(x2-x1)*j/n,h1+(h2-h1)*j/n,lift) for j in range(n+1)]
              for x1,h1,x2,h2 in points],color,finish)

    def band(points, color, lift=1.4, finish='satin'):
        panel([(u,lo,u,hi) for u,lo,hi in points], color, lift, finish)

    if not foam:
        # Padded tongue, including its extension above the last lace.
        def tongue(x, v, thickness=2.5):
            i = min(len(X)-2, max(0, bisect_right(X,x)-1))
            _, y, z = blend(section(i,1)[-1], section(i+1,1)[-1], (x-X[i])/(X[i+1]-X[i]))
            if x >= 172:
                y = arch[9][5] + (x-172)*.78
                z = arch[9][4]
            return x, y + thickness - 10*v*v, z + v*(23+.048*x)
        grid([[tongue(x,v) for v in (-1,-.5,0,.5,1)] for x in (76,88,111,134,155,172,184)],
             tone(foundation,.78) if code[1] != 'b' else trim, 'cloth', True)
        grid([[tongue(x,v,3.9) for v in (-.5,0,.5)] for x in (166,172,181)], accent, reverse=True)
        grid([[tongue(x,v,t) for x,t in ((184,2.5),(185,0),(184,-3.4),(169,-4))]
              for v in (-1,-.5,0,.5,1)], tone(foundation,.67), 'cloth')
        # Crossed flat shoelaces run out of recessed eye stays.
        for n in range(5 if not rear else 4):
            first = 84 + n*(15 if not rear else 19)
            for d in (1,-1):
                grid([[tongue(first + (v*d+1)*7 + dx, v, 5.2 + d*1.0)
                       for v in (-.99,-.55,0,.55,.99)] for dx in (-2.85,2.85)], lace, 'cloth', True)
    if rear:
        return

    if foam:
        # Moulded foam arches around dark tapered gills.
        for k in range(11):
            u = 22 + 20*k
            t = 19 if style == 'F' else 12
            panel([(u+t,.64,u+t+2,.65),(u+t-5,.53,u+t+6,.54),
                   (u,.15,u+12,.14),(u-3,.03,u,.03)],
                  tone(trim,.72), 2.4)
            panel([(u+t,.58,u+t+2,.58),(u+t-3,.49,u+t+4,.49),
                   (u+3,.20,u+10,.20),(u+1,.11,u+2,.11)],
                  INK if style=='F' else tone(trim,.64),3.5)
            panel([(u+t+5,.63,u+t+6,.63),(u+t+3,.52,u+t+8,.52),
                   (u+11,.1,u+15,.1),(u+6,.04,u+7,.04)],
                  tone(foundation,1.09), 3.0)
        band([(x,.69,.79) for x in (155,172,184,197,218,242,259,271)], tone(trim,.88),2.75)
        return

    # Toecap and quarter panels, welt, padded heel cup and eye stays.
    vamp = [(0,.01,.95),(6,.01,.88),(17,.01,.78),(36,.01,.56),(64,.01,.34),
            (88,.01,.21),(111,.01,.11),(134,.01,.06)]
    band(vamp, trim, 1.15)
    # Second layer of the mudguard wraps the front of the last.
    grid([[skin(x,h,1.9,-1) for h in (.04,.32,.59,.78)] for x in (0,6,17)],trim,reverse=True)
    band([(x,h-.055,h) for x,_,h in vamp], tone(trim,.62), 1.7)
    heel = [(166,.01,.035),(184,.01,.14),(197,.01,.31),(218,.01,.44),
            (242,.01,.57),(259,.01,.64),(271,.01,.67),(278,.01,.72),(280,.01,.73)]
    band(heel, trim)
    # Pull tab folds around the back seam, overlapping the lining and heel.
    for s in (-1,1):
        grid([[skin(x,h,2,s) for h in (.08,.41,.74,.91,.978)] for x in (269,271,278,280)],trim, reverse=s<0)
    grid([[(281.1,y,z) for y in (44,66,81,101,109)] for z in (10,0,-10)],
         [trim,trim,tone(trim,.71),trim,tone(trim,1.21)])
    grid([[(x,y,z) for x,y in ((281.1,109),(278,114),(271,115),(265,108))]
          for z in (10,0,-10)],tone(trim,.85),'cloth')
    band([(x,h-.04,h) for x,_,h in heel[1:]],tone(trim,.67),1.9)
    eyestay = (76,88,111,134,155,172,181)
    band([(x,.685,.928) for x in eyestay],trim,1.9)
    band([(x,.676,.697) for x in eyestay],tone(trim,.52),2.2)
    collar = [(180,.86,.955),(184,.80,.96),(197,.69,.96),(218,.61,.96),
              (242,.68,.96),(259,.69,.96),(271,.68,.96),(278,.66,.96)]
    band(collar,tone(trim,.80),2.58,'cloth')
    band([(x,h,h+.025) for x,h,_ in collar],tone(trim,.46),3.1)
    # Contrasting lock stitches around the edge of the stay.
    for x in range(79,169,6):
        band([(x,.706,.72),(x+3.4,.706,.72)],tone(trim,1.48),2.5)
    for x in range(88,169,15):
        band([(x-4,.765,.829),(x-2,.746,.846),(x+2,.746,.846),(x+4,.765,.829)],tone(trim,1.15),2.85)
        band([(x-3,.774,.828),(x,.751,.853),(x+3,.774,.828)],INK,3.45)
        grid([[skin(x+d,.81,4.6), skin(x+d-1,.883,4.7), skin(x+d-2,.916,4.5),
               tongue(x+d-1,.80,5.2)] for d in (-2.9,2.9)], lace,'cloth')

    if style == 'R':
        # Curving rails and a reflective runner's cage.
        band([(20,.29,.48),(36,.41,.53),(64,.29,.41),(88,.21,.30),
              (111,.23,.28)],tone(trim,1.18),2.8)
        for slope in (0,17,34):
            panel([(204+slope,.63,211+slope,.64),(188+slope,.35,198+slope,.36),
                   (182+slope,.12,192+slope,.11)],tone(trim,1.22),2.5)
        for d in (0,21):
            panel([(94+d,.0,102+d,.02),(111+d,.29,122+d,.31),(137+d,.81,149+d,.81)][::-1],
                  tone(trim,.72),2.8)
        for h in (0,.17):
            band([(56,.08+h,.1+h),(88,.17+h,.27+h),(111,.29+h,.39+h),
                  (134,.41+h,.52+h),(155,.48+h,.56+h),(172,.46+h,.53+h),
                  (197,.37+h,.43+h),(218,.24+h,.31+h),(242,.15+h,.2+h)],accent,4.35)
        for d in (0,17):
            panel([(128+d,.02,140+d,.02),(156+d,.32,168+d,.32),(176+d,.64,185+d,.63)][::-1],accent,5)
    elif style == 'K':
        # Open triangular midfoot supports around a contrasting heel counter.
        for h in (.15,.31,.47,.63):
            band([(85,h,h+.01),(111,h,h+.042),(134,h,h+.05),(155,h,h+.05),
                  (177,h,h+.04)],tone(trim,.76),1.8)
        for d in (0,18,36,54):
            panel([(84+d,.02,95+d,.02),(92+d,.26,104+d,.27),(109+d,.76,117+d,.76)][::-1],
                  tone(trim,1.20),2.7)
        band([(153,.5,.53),(172,.44,.54),(197,.28,.56),(218,.31,.60),
              (242,.44,.73),(259,.63,.76),(271,.75,.78)],accent,4.3)
    else:
        # Swept side inlay wrapping up and around the heel.
        swoop = [(87,.28,.37),(90,.20,.423),(95,.144,.47),(98,.12,.40),
                 (100,.11,.33),(104,.095,.28),(111,.09,.25),(118,.098,.248),
                 (126,.116,.267),(155,.217,.38),(184,.34,.48),(218,.49,.59),
                 (242,.595,.651),(259,.66,.70),(271,.697,.72),(278,.731,.739)]
        band(swoop, accent, 3.35)
        if court:
            panel([(159,.77,178,.81),(167,.65,207,.64),(178,.27,184,.27)],
                  trim,2.1)
            band([(181,.73,.81),(197,.63,.73),(218,.57,.68),(242,.61,.72),(259,.62,.74)],trim,2.6)
            for x in range(187,251,7):
                h = .595 + .032*((x-220)/22)**2
                band([(x,h,h+.018),(x+4.1,h,h+.018)],tone(trim,1.28),3)
            # A row of toe-box vents follows the curvature of the leather.
            for x in (34,44,54,64,74):
                for h in (.799,.867,.937,.962,.986):
                    rad = .004 if h>.91 else .022
                    band([(x-1,h-.4*rad,h+.4*rad),(x,h-rad,h+rad),(x+1,h-.4*rad,h+.4*rad)],
                         tone(foundation,.42),1.65)
            band([(x,h-.055,h-.035) for x,_,h in heel[1:]],tone(trim,1.19),2.2)
    if track:
        # A short webbing tab at the tongue, with a soft round loop of lace.
        grid([[tongue(x,v,5) for v in (-.18,.18)] for x in (152,167,178)],tone(trim,1.12),'cloth',True)
        for direction in (-1,1):
            loop = []
            for k in range(13):
                angle = k*6.283185/12
                x = 151 + 15*(1-cos(angle))
                z = direction * (4+14*(1-cos(angle))) + 6*sin(angle)
                y = arch[9][-1] - 4 + 9*sin(angle) - 3*cos(angle) - direction
                # Rounded section perpendicular to the tangent.
                axis = unit(cross((15,3,direction*14), (0,9,6)))
                tangent = unit((15*sin(angle), 3*sin(angle)+9*cos(angle),
                                direction*14*sin(angle)+6*cos(angle)))
                inward = cross(axis,tangent)
                loop.append([tuple(pos + t*u + r*v for pos,u,v in zip((x,y,z),axis,inward))
                             for t,r in ((-1.7,0),(0,-1.4),(1.7,0),(0,1.4),(-1.7,0))])
            grid(loop,lace,'cloth')
    # A welt above the midsole and flexible grooves at the ball of the foot.
    edge = [section(i,1)[0] for i in range(len(X))]
    grid([[(x,y-2.6,z+1.85),(x,y-.7,z+1.65)] for x,y,z in edge],
         tone(midsole,.54 if court else .69))
    def sole_side(x, y, d=1.1):
        i = min(len(X)-2, max(0, bisect_right(X,x)-1))
        _,base,rim,w,c,_ = blend(arch[i], arch[i+1], (x-X[i])/(X[i+1]-X[i]))
        return x,base+(rim-base)*y,c+w+(4.5 if track else 1.5)*(1.26-y)+d
    if style in 'RK':
        # A recessed heel insert, its ribs and a contrasting raised lip.
        pocket = (183,188,197,218,242,255,261,265)
        grid([[sole_side(x,h,1.4) for h in ((.44,.46,.53,.56) if x in (183,265)
              else (.23,.32,.63,.77))] for x in pocket],
             [tone(trim,.54), tone(trim,.92), tone(trim,1.21), tone(trim,.69)])
        grid([[sole_side(x,h,2.35) for h in ((.43,.47,.54) if x in (188,261) else (.32,.46,.61))]
              for x in pocket[1:-1]], [INK, tone(accent,.66),INK])
        for x in range(195,261,11):
            grid([[sole_side(x+d,.32,3), sole_side(x+d+1,.61,3)] for d in (0,2.8)], tone(midsole,.85))
    if court:
        grid([[sole_side(x,.59),sole_side(x,.67),sole_side(x,.70)] for x in X],
             [tone(midsole,.70),tone(midsole,.50),midsole])
        for x in range(24,266,7):
            grid([[sole_side(x+d,.627,1.8),sole_side(x+d,.666,1.8)] for d in (0,4.2)],midsole)
    if style == 'T':
        grid([[sole_side(x,h+.02*sin(x/27)) for h in (.34,.41,.51)]
              for x in X[3:]], [tone(trim,.62),trim,tone(trim,.84)])
    for i in (3,4,5,6,7):
        x,base,rim,w,c,_ = arch[i]
        z = c+w+(4.6 if track else 1.7)
        grid([[(x+dx,base+3,z-.9),(x+dx+2,base+10,z)] for dx in (-1,1)], tone(midsole,.47))
    # Recessed grooves in the outsole read from below the eye-level cases.
    for i in (2,3,4,5,6,7,8,12,13,14):
        x,base,rim,w,c,_ = arch[i]
        grid([[(x+dx+4*abs(v),base-0.3,c+v*w*.92) for v in (-1,0,1)]
              for dx in (-1.2,1.2)], tone(outsole,.46))


def shoes(Kit):
    kits = []
    for col, column in enumerate(DISPLAY):
        if col % 3 == 0:
            kit = Kit('Atelier | Sneakers ' + str(col//3+1))
            kits.append(kit)
        for row, code in enumerate(column.split()):
            for rear in (False, True):
                make_one(kit, (col,row), code, rear)
    return kits
