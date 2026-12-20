"""Build a private editable Blender scene from room-r6-lit.blend.

Run Blender with --python walnut_scene.py -- /absolute/output/directory.
The input scene and editable output stay outside the public tree.
"""
import sys
from pathlib import Path
import runpy

import bpy
import numpy as np
from mathutils import Vector, Matrix


HERE = Path(__file__).resolve().parent
OUT = Path(sys.argv[sys.argv.index('--') + 1]).resolve()
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE))

builder = runpy.run_path(str(HERE / 'build-workbench.py'))
scene = bpy.context.scene
objects = scene.objects
assert 'Desk wall pegboard' in objects and 'North wall' in objects

for name in ('Closed laptop', 'Desk catchall', 'Fabric in desk catchall', 'Desk large mat',
             'Desk small speaker', 'Desk small speaker.001', 'Desk pegboard trays and tools',
             'R3 | Desk small speaker driver and badge', 'R3 | Desk small speaker.001 driver and badge',
             'Bedside details', 'Bedside tray', 'Runtime | Desk fixed power cable',
             'Runtime | Desk cable tray', 'Runtime | Desk suspended cables'):
    if name in objects:
        bpy.data.objects.remove(objects[name], do_unlink=True)

# Apply the same placement as the web runtime in Blender's Z-up basis.
board = objects['Desk wall pegboard']
board.matrix_world = (Matrix.Translation((3, 0, 1.565)) @
                      Matrix.Diagonal((1.6 / 1.85, 1, .56 / .74, 1)) @
                      Matrix.Translation((-3, 0, -1.46)) @ board.matrix_world)
from room_fit import apply
apply(objects)
for name in ('R3 | articulated microphone mount', 'R3 | circular panel articulated desk mount',
             'Circular video panel black housing', 'Circular video panel diffuser'):
    objects[name].location.y -= .125
objects['Mouse'].location.z -= .02

# Separate meshes by finish so each can be edited and re-baked independently.
def swizzle(v):
    return v[0], -v[2], v[1]


def insert(kit):
    group = bpy.data.collections.new(kit.name)
    scene.collection.children.link(group)
    for finish, (vertices, indices) in kit.batches.items():
        mesh = bpy.data.meshes.new(kit.name + ' ' + finish)
        positions, normals, colors, _ = zip(*vertices)
        mesh.from_pydata([swizzle(v) for v in positions], [], np.asarray(indices).reshape(-1, 3).tolist())
        mesh.update()
        mesh.polygons.foreach_set('use_smooth', np.ones(len(mesh.polygons), dtype=bool))
        mesh.normals_split_custom_set_from_vertices([swizzle(n) for n in normals])
        attr = mesh.color_attributes.new(name='Finish', type='FLOAT_COLOR', domain='POINT')
        attr.data.foreach_set('color', (np.array([(*c, 65535) for c in colors], np.float32) / 65535).ravel())
        material = bpy.data.materials.new(mesh.name)
        material.use_nodes = True
        tree = material.node_tree
        shader = tree.nodes.get('Principled BSDF')
        tint = tree.nodes.new('ShaderNodeVertexColor')
        tint.layer_name = attr.name
        tree.links.new(tint.outputs['Color'], shader.inputs['Base Color'])
        roughness, metallic, emission = kit.finishes[finish]
        shader.inputs['Roughness'].default_value = roughness
        shader.inputs['Metallic'].default_value = metallic
        if emission:
            shader.inputs['Emission Color'].default_value = (*emission, 1)
            shader.inputs['Emission Strength'].default_value = 2 if finish == 'cyan' else 4
        if finish == 'clear' or kit.name == 'Atelier | Suspension':
            # Let light pass through the thin display and open suspension weave.
            shader.inputs['Alpha'].default_value = .07 if finish == 'clear' else .49
        mesh.materials.append(material)
        obj = bpy.data.objects.new(mesh.name, mesh)
        obj['kit'] = kit.name
        obj['finish'] = finish
        if finish in ('clear','filigree'):
            obj.visible_shadow = False
        group.objects.link(obj)


for kit in builder['furnishings']():
    insert(kit)


def aim(obj, target):
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat('-Z', 'Y').to_euler()


def area(name, pos, target, size, power, color):
    light = bpy.data.lights.new(name, 'AREA')
    light.shape = 'RECTANGLE'
    light.size, light.size_y = size
    light.energy, light.color = power, color
    obj = bpy.data.objects.new(name, light)
    scene.collection.objects.link(obj)
    obj.location = pos
    aim(obj, target)
    return obj


for name in ('Sneaker clear doors', 'Sneaker case frame', 'Sneaker shelves'):
    objects[name].visible_shadow = False
for x in (1.306, 1.03, .754):
    area('Display | puck', (x,.61,2.514), (x,.68,2.31), (.072,.072), .30, (1,.89,.78))
area('Display | bounced light', (1.39,1.29,2.57), (1.3,.59,2.23), (1.95,.47), 4.6, (1.,.85,.72))
objects['Reference | shelf practical'].data.energy = 0
objects['Reference | late afternoon sun'].data.energy = .36
objects['Reference | window sky'].data.energy = 90
objects['Reference | circular panel'].data.energy = 4
area('Shelf | gallery', (2.88, 3.42, 2.49), (3.05,4.09,2.19), (1.45,.29), 5.2, (1,.72,.49))
area('Shelf | indirect', (3, 4.103, 2.03), (3, 4.166, 1.83), (1.47, .017), 5.3, (1, .48, .18))
area('Screen | reflected glow', (3, 4.012, 1.375), (3, 3.55, 1.22), (1.29, .36), 1.15, (.65, .78, 1))
area('Workbench | task bar', (3, 4.00, 1.615), (3, 3.66, .998), (.82, .028), 6.9, (1, .62, .31))
area('Ceiling | shade', (2.63, 1.62, 2.56), (2.63, 1.62, 0), (1, 1), 24, (1, .78, .58))
area('Bedroom | softbox bounce', (3.7, 1.32, 2.32), (2.6, 4.12, 1.18), (1.6, 1.3), 9, (1, .72, .48))
area('Corner | reflected bar', (3.985, 4.012, .88), (3.748, 4.2, .8), (.027, 1.38), 8.7, (1,.60,.31))
area('Corner | skirt', (3.976, 3.87, .088), (3.94, 3.8, .004), (.114,.04), 1.1, (1,.65,.34))
area('Hall | glow', (3.48, -1.17, 2.56), (3.48, -1.52, 0), (1.46,.68), 41, (1,.76,.48))
area('Hall | doorway', (3.34,-.335,2.14), (3.32,1.66,.38), (.67,.71), 10, (1,.77,.55))
area('Closet | wash', (4.025, 1.69, 1.95), (4.27, 1.69, .7), (.65, .05), 2.8, (1, .63, .34))
area('Reading | wall', (1.854, 3.953, .925), (1.854, 4.2, 1.18), (.16, .115), 2.5, (1, .44, .14))
area('Reading | tray', (1.854, 3.85, .868), (1.86, 3.79, .76), (.22, .22), .8, (1, .51, .21))
area('Reading | bed', (1.745, 3.85, .933), (1.05, 3.42, .75), (.14, .13), 1.3, (1, .47, .17))

data = bpy.data.cameras.new('Studio')
camera = bpy.data.objects.new('Studio', data)
scene.collection.objects.link(camera)
scene.camera = camera
camera.location = (3.29, .89, 1.55)
data.lens = 16.7
aim(camera, (1.85, 4.0, 1.18))
scene.render.resolution_x, scene.render.resolution_y = 1200, 800
scene.render.resolution_percentage = 100
scene.render.engine = 'CYCLES'
scene.cycles.samples = 48
scene.cycles.use_denoising = True
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.view_settings.exposure = .55
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(OUT / 'walnut.blend'), relative_remap=True)
