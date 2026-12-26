"""Align the September shell with the doorway photos before the Cycles bake."""
import json
from pathlib import Path
from math import radians
import bpy
import bmesh
from walnut_gallery import replaced
from mathutils import Matrix

PLAN = json.loads((Path(__file__).resolve().parents[1] / 'room/plan.js').read_text()
                  .split('window.ROOM_PLAN = ')[1].rstrip(';\n'))


def apply(objects):
    for name in PLAN['retire']:
        if name in objects:
            bpy.data.objects.remove(objects[name], do_unlink=True)
    for names, move in PLAN['move']:
        x, h, depth, dx, dh, dz = move[:6]
        yaw = move[6] if len(move) > 6 else 0
        transform = (Matrix.Translation((dx, -dz, dh)) @
                     Matrix.Rotation(radians(yaw), 4, 'Z') @
                     Matrix.Diagonal((x, depth, h, 1)))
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
    # Several shelves and the keychain board share the original material batches.
    for obj in list(objects):
        if not obj.name.startswith('Detail | Material batch |'):
            continue
        # Retain the other occupants of these shared material batches.
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        remove = []
        for vertex in bm.verts:
            p = obj.matrix_world @ vertex.co
            if replaced(p.x, p.z, -p.y):
                remove.append(vertex)
        bmesh.ops.delete(bm, geom=remove, context='VERTS')
        bm.to_mesh(obj.data)
        bm.free()
    bpy.context.view_layer.update()
