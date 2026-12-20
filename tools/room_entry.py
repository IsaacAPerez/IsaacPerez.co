"""Fitted returns, illuminated hall and practical lights, in millimetres."""
from math import sin, cos, pi


def architecture(Kit, lighting):
    kit = Kit('Walnut | Entry and trim', lighting=lighting)
    box = kit.extrude
    white, wall, charcoal = 'f6f0e6', 'e3d5c1', '282525'
    # Jamb, centred header and side return on the room side of the threshold.
    box((3420,2448,-420), (890,404,140), wall)
    box((3957,1325,-420), (226,2650,140), wall)
    box((4070,1325,-645), (140,2650,365), wall)
    box((4065,2452,-875), (140,396,498), wall)
    box((4305,2053,-1418), (523,32,1107), 'eae4d6', radius=4, axis=1)
    # Layered baseboards stop at the passages. There is no trim across a door.
    for x, z, w, d in ((1490,-499,2980,18),(3947,-499,100,18),(9,-2345,18,3710),
                       (2000,-4191,4000,18),(3991,-652,18,324)):
        box((x,54,z),(w,108,d),white)
        box((x,111,z),(w+4,14,d+4),'eee8df',radius=4,axis=1,bevel=3)
        box((x,17,z),(w+14,26,d+14),white,radius=5,axis=1,bevel=4)
    # A short sightline into the hall, like the view in the open-door photo.
    box((3450,1325,2090),(3400,2650,100), wall)
    box((5030,1325,868),(60,2650,2350),wall)
    box((1850,1325,868),(60,2650,2350),wall)
    box((3430,2650,852),(3200,60,2380),white)
    box((3430,-24,1060),(3200,50,2080),'654732')
    box((3430,55,2026),(3150,110,28),white)
    box((3480,770,1834),(1420,46,385),'82573c',radius=7,axis=1,bevel=4)
    for x in (2810,4150):
        box((x,376,1836),(45,751,355),'513626')
    box((3480,554,1860),(1300,350,312),'724831',radius=3)
    for x in (3163,3797):
        box((x,551,1694),(620,322,20),'946244',radius=3,bevel=2)
        box((x,632,1679),(93,9,19),'b09055','alloy')
    # Abstract framed print, vase and cut stems beyond the threshold.
    box((3480,1530,2019),(1100,736,41),'352f26')
    box((3480,1530,1996),(1076,706,10),'e5d8bf')
    for k in range(13):
        for j in range(20):
            def arc(t):
                return (2980+t*1000,1525+155*sin(7*t+k*.085)+k*6,1987)
            kit.line(arc(j/20),arc((j+1)/20),7,'293f51' if k<6 else 'bc9157')
    box((3240,911,1804),(151,235,151),'ba9475',radius=75,axis=1,bevel=30)
    box((3240,1044,1804),(63,70,63),'b18b6f',radius=31,axis=1)
    for i in range(10):
        a = 2*pi*i/10
        tip = (3240+138*sin(a),1210+65*cos(3*a),1804+87*cos(a))
        kit.line((3240,1051,1804),tip,3,'53623a')
        box(tip,(32,81,28),'80835a',radius=12,bevel=9)
    # LED floor bar beside the right desk foot, with a luminous skirt.
    lamp = Kit('Walnut | Corner light', lighting=lighting)
    lamp.finishes['strip'] = (.38,0,(1,.84,.6))
    led = lamp.extrude
    led((3979,12,-3980),(146,21,146),'fff3df','strip',73,1,4)
    led((3979,91,-3980),(147,146,147),'272424','satin',73,1,4)
    led((3979,166,-3980),(144,8,144),'fff7ed','strip',72,1,3)
    led((3979,175,-3980),(126,14,126),'2b2926','alloy',63,1,4)
    led((3979,896,-3990),(23,1432,24),charcoal,'alloy',10,1)
    led((3979,897,-3976),(19,1424,12),'ffedcf','strip',6,1)
    return [kit,lamp]
