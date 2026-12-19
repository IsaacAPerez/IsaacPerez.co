"""Merge the cloth library into a private copy of the studio for editing."""
from pathlib import Path
import bpy

directory = Path(bpy.data.filepath).parent
names = ['Grey quilt rumpled across foot', 'Olive duvet with edge drape',
         'Olive pillow', 'Olive pillow.001']
for name in names:
    bpy.data.objects.remove(bpy.data.objects[name], do_unlink=True)
with bpy.data.libraries.load(str(directory / 'cloth' / 'cloth.blend')) as (src, dest):
    assert set(names) <= set(src.objects)
    dest.objects = names
for obj in dest.objects:
    bpy.context.scene.collection.objects.link(obj)
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(directory / 'Studio.blend'), compress=True)
