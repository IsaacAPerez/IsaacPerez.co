"""Align the September shell with the doorway photos before the Cycles bake."""
import json
from pathlib import Path
from math import radians
import bpy
from mathutils import Matrix

PLAN = json.loads((Path(__file__).resolve().parents[1] / 'room/plan.js').read_text()
                  .split('window.ROOM_PLAN = ')[1].rstrip(';\n'))


def apply(objects):
    for name in PLAN['retire']:
        if name in objects:
            bpy.data.objects.remove(objects[name], do_unlink=True)
    for names, (x, h, depth, dx, dh, dz) in PLAN['move']:
        transform = Matrix.Translation((dx, -dz, dh)) @ Matrix.Diagonal((x, depth, h, 1))
        for name in names:
            obj = objects[name]
            obj.matrix_world = transform @ obj.matrix_world

    # Match the direction of the planks generated in room/interior.js.
    # Preserve the 4 x 4.2 m footprint and height of the thin floor surface.
    floor = objects['Bedroom floorboards']
    pivot = Matrix.Translation((2., 2.1, 0.))
    floor.matrix_world = (pivot @ Matrix.Diagonal((4 / 4.2, 4.2 / 4, 1, 1)) @
                          Matrix.Rotation(radians(90), 4, 'Z') @ pivot.inverted() @ floor.matrix_world)

    # Stretch only the five rows of type, preserving the smaller label.
    print_fit = PLAN['poster']
    label = objects['Sneaker poster type']
    for vertex in label.data.vertices:
        down = -vertex.co.y
        if down <= .55:
            row = print_fit['top'] + round((down - print_fit['top']) / print_fit['pitch']) * print_fit['pitch']
            vertex.co.x = print_fit['left'] + (vertex.co.x - print_fit['left']) * print_fit['widthScale']
            vertex.co.y = -(row + (down - row) * print_fit['heightScale'])

    # The original leaf extends from its parent 30 degrees towards the hall.
    door = PLAN['entrance']
    x, y = door['hinge']
    pivot = objects['R4 | Entrance open door hinge']
    pivot.matrix_world = (Matrix.Translation((x, y, 0)) @
                          Matrix.Rotation(radians(-30 - door['angle']), 4, 'Z'))
    frame = objects['R4 | entrance jamb stops and casing']
    frame.matrix_world = (Matrix.Translation((2.83, door['wall'] + 4, 0)) @
                          Matrix.Rotation(radians(-90), 4, 'Z') @ frame.matrix_world)
    # Material batches mix items on multiple shelves. Leave the desk and
    # passage figures alone when moving the sneaker wall and window cabinet.
    for obj in list(objects):
        if not obj.name.startswith('Detail | Material batch |'):
            continue
        inverse = obj.matrix_world.inverted()
        for vertex in obj.data.vertices:
            p = obj.matrix_world @ vertex.co
            if p.y < .5:
                p.x *= PLAN['shoeScale']
                p.y += door['wall']
            elif p.x < .6 and .6 < p.y < 2:
                p.y = 1.6 + (p.y - 1.546) * .78
            else:
                continue
            vertex.co = inverse @ p
    bpy.context.view_layer.update()
