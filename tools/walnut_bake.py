"""Blender Cycles lighting for the walkable studio. Run on private walnut.blend.

Receivers at the visible surface heights let us reuse the original model and UVs.
The moving worktop and desk mat use horizontal coordinates only.
"""
import sys
from pathlib import Path
import time

import bpy
import numpy as np

scene = bpy.context.scene
output = Path(bpy.data.filepath).parent / 'output'
output.mkdir(exist_ok=True)
args = sys.argv[sys.argv.index('--') + 1:]
start = time.time()
prefs = bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type = 'METAL'
prefs.get_devices()
for device in prefs.devices:
    device.use = device.type == 'METAL'
scene.render.engine = 'CYCLES'
scene.render.threads_mode = 'FIXED'
scene.render.threads = 2
scene.cycles.device = 'GPU' if any(d.use for d in prefs.devices) else 'CPU'
scene.cycles.samples = int(args[1])
scene.cycles.max_bounces = 5
scene.cycles.diffuse_bounces = 3
scene.cycles.glossy_bounces = 2
scene.cycles.sample_clamp_indirect = 8
settings = scene.render.bake
settings.use_pass_color = False
settings.use_pass_direct = True
settings.use_pass_indirect = True
settings.use_clear = True
print('Start', args, scene.cycles.device, flush=True)
for material in bpy.data.materials:
    if material.node_tree:
        for n in material.node_tree.nodes:
            if n.type == 'NORMAL_MAP':
                n.inputs['Strength'].default_value = 0


def bake(receiver):
    bpy.ops.object.select_all(action='DESELECT')
    receiver.select_set(True)
    bpy.context.view_layer.objects.active = receiver
    bpy.ops.object.bake(type='DIFFUSE')


def atlas(walls=False, seated=False):
    # Use the same ceiling bounce and doorway shadows on both sides of the
    # 20 mm rug edge. The viewer supplies the rug's own contact shadow.
    scene.objects['Light grey area rug'].hide_render = True
    size = 512 if seated else 1024 if walls else 2048
    pts, faces, coords = [], [], []

    def plane(origin, u, v, x, y, w, h):
        p = np.array(origin)
        faces.append(tuple(range(len(pts), len(pts) + 4)))
        pts.extend([p, p+u, p+u+v, p+v])
        coords.extend([(x,y), (x+w,y), (x+w,y+h), (x,y+h)])

    if seated:
        # The fixed board is revealed as the monitor drops 25 cm. Render a
        # second pose, packed into the remaining corner of the wall atlas.
        moving = {
            '70 inch oak standing desk', 'Keyboard base', 'Keyboard keys', 'Mouse',
            'R3 | articulated microphone mount', 'R3 | circular panel articulated desk mount',
            'Circular video panel black housing', 'Circular video panel diffuser',
            'Ultrawide monitor body', 'Ultrawide monitor display', 'Runtime | Monitor screen',
            'Runtime | Desk monitor arm', 'Monitor top light bar', 'Runtime | Desk upper legs',
            'Runtime | Desk crossbeam', 'Runtime | Desk controller', 'Screen | reflected glow',
            'Workbench | task bar', 'Reference | circular panel'
        }
        for item in scene.objects:
            if item.name in moving or item.get('kit') in ('Workbench | Desktop kit', 'Workbench | Cable basket'):
                if item.parent is None or item.parent.name not in moving:
                    item.location.z -= .25
        bpy.context.view_layer.update()
        plane((2.2,4.1485,1.285), (1.6,0,0), (0,0,.56), 6,6,432,152)
    elif walls:
        # Smaller, less prominent surfaces get a dedicated 1K atlas. Their
        # previous shadows belonged to the original door and display layout.
        plane((.0003,.49,0), (0,3.71,0), (0,0,2.65), 6,6,545,389)
        plane((4,.4903,0),(-4,0,0),(0,0,2.65),6,405,545,361)
        plane((3.9997,3.22,0),(0,-2.73,0),(0,0,2.65),563,6,454,440)
        plane((1.85,-2.04,.0013),(3.2,0,0),(0,2.04,0),563,457,454,289)
        plane((1.88,-2.0397,0),(3.12,0,0),(0,0,2.65),6,778,282,239)
        plane((3.05,.3501,2.121),(.77,0,0),(0,0,.52),304,778,154,104)
        # A receiver just in front of the outward face of the door.
        from room_fit import PLAN
        from math import cos, sin, radians
        spec = PLAN['entrance']
        angle = radians(spec['angle'])
        c, s = cos(angle), sin(angle)
        x, y = spec['hinge']
        plane((x-.034*s-.835*c, y-.034*c+.835*s, 0), (.835*c, -.835*s, 0), (0,0,2.14),477,778,96,239)
    else:
        # Keep these texel rectangles aligned with studioUV in viewer.js.
        plane((0, 4.1998, 0), (4,0,0), (0,0,2.65), 8,8,1100,730)
        plane((0, 0, .0034), (4,0,0), (0,4.2,0), 1120,8,916,962)
        plane((2.111, 3.45, .99825), (1.778,0,0), (0,.68,0), 8,758,1100,423)
        plane((2.17, 4.1767, .74), (1.66,0,0), (0,0,1.91), 8,1200,720,830)
        plane((2.2, 4.1485, 1.285), (1.6,0,0), (0,0,.56), 1120,984,916,320)
        plane((2.6525, 3.537, 1.0113), (.827,0,0), (0,.31,0), 742,1200,360,135)
        plane((1.735, 3.505, .78025), (.4,0,0), (0,.59,0), 742,1350,300,442)
        plane((0, 4.2, 2.6495), (4,0,0), (0,-4.2,0), 1058,1320,675,710)
        plane((.06, .97, .74025), (.38,0,0), (0,1.03,0), 1750,1320,250,678)
        plane((2.17, 3.95, 2.1053), (1.66,0,0), (0,.25,0), 742,1806,300,45)
        plane((2.111, 3.4496, .936), (1.778,0,0), (0,0,.062), 742,1870,300,12)
        plane((.081, 4.1187, .306), (1.628,0,0), (0,0,.64), 742,1898,300,118)
    me = bpy.data.meshes.new('Studio lighting receivers')
    me.from_pydata(pts, [], faces)
    me.update()
    uv = me.uv_layers.new(name='Bake')
    for loop, (u,v) in zip(uv.data, coords):
        loop.uv = (u / size, v / size)
    obj = bpy.data.objects.new('Studio receivers', me)
    scene.collection.objects.link(obj)
    obj.visible_shadow = obj.visible_diffuse = obj.visible_glossy = False
    mat = bpy.data.materials.new('Studio lighting')
    mat.use_nodes = True
    me.materials.append(mat)
    image = bpy.data.images.new('Studio atlas', width=size, height=size, alpha=False, float_buffer=True)
    node = mat.node_tree.nodes.new('ShaderNodeTexImage')
    node.image = image
    mat.node_tree.nodes.active = node
    settings.target = 'IMAGE_TEXTURES'
    settings.margin = 5
    settings.margin_type = 'EXTEND'
    bake(obj)
    pixels = np.empty(size * size * 4, dtype=np.float32)
    image.pixels.foreach_get(pixels)
    field = pixels.reshape(size, size, 4)[:,:,:3]
    assert np.isfinite(field).all() and field.max() > 0
    print('Light percentiles', np.percentile(field, [5, 40, 75, 96, 99, 100]), flush=True)
    if seated:
        np.save(output / 'seated.npy', field[:164,:444])
    else:
        np.save(output / ('returns.npy' if walls else 'irradiance.npy'), field)


def furniture():
    settings.target = 'VERTEX_COLORS'
    results = {}
    for obj in scene.objects:
        if not obj.get('kit') or obj['finish'] in ('cyan','strip','opal','pearl'):
            continue
        mesh = obj.data
        attr = mesh.color_attributes.new(name='Baked', type='FLOAT_COLOR', domain='CORNER')
        mesh.color_attributes.active_color = attr
        bake(obj)
        data = np.empty(len(mesh.loops) * 4, dtype=np.float32)
        attr.data.foreach_get('color', data)
        corners = np.zeros(len(mesh.loops), dtype=np.int32)
        mesh.loops.foreach_get('vertex_index', corners)
        # The kit already uses split vertices at hard edges.
        light = np.zeros((len(mesh.vertices), 3), dtype=np.float32)
        np.add.at(light, corners, data.reshape((-1,4))[:,:3])
        light /= np.maximum(1, np.bincount(corners, minlength=len(light)))[:,None]
        assert np.isfinite(light).all()
        results[obj['kit'] + '/' + obj['finish']] = light
        print(obj.name, len(light), np.percentile(light, [10,50,90,99]), flush=True)
    np.savez(output / 'furniture.npz', **results)


def probe():
    # Reflections use a single capture in the open aisle, facing the desk.
    # Linear radiance is written bottom row first like the diffuse receivers.
    from math import pi
    camera = scene.camera
    camera.data.type = 'PANO'
    camera.data.panorama_type = 'EQUIRECTANGULAR'
    camera.location = (2.42, 2.55, 1.38)
    camera.rotation_euler = (pi / 2, 0, 0)
    scene.render.resolution_x = 1024
    scene.render.resolution_y = 512
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'OPEN_EXR'
    scene.render.filepath = str(output / 'studio.exr')
    scene.cycles.use_denoising = True
    bpy.ops.render.render(write_still=True)
    image = bpy.data.images.load(scene.render.filepath)
    buffer = np.empty(512 * 1024 * 4, dtype=np.float32)
    image.pixels.foreach_get(buffer)
    field = buffer.reshape(512, 1024, 4)[:,:,:3]
    assert np.isfinite(field).all() and field.max() > 0
    np.save(output / 'reflection.npy', field)


if args[0] == 'probe':
    probe()
elif args[0] == 'seated':
    atlas(seated=True)
elif args[0] == 'walls':
    sys.dont_write_bytecode = True
    sys.path.insert(0, str(Path(__file__).parent))
    atlas(True)
elif args[0] == 'atlas':
    atlas()
elif args[0] == 'furniture':
    furniture()
else:
    raise ValueError('Choose atlas, walls, seated, furniture or probe')
print('Bake seconds', time.time() - start, flush=True)
