# Room fidelity runtime

The WebGL2 homepage opens at eye level facing the workstation. The toolbar
offers toy height and overview. Entrance restores the eye-level camera,
including the narrower yaw on portrait displays. The camera change leaves
object stories, cat controls, photo activities and the desk in the same runtime.

`room/room-config.js` selects the trimmed 380,526-triangle v6 shell, the
workstation and bedding GLBs, and `room/lighting/manifest-v9.json`. Four
RGBM atlases supply the original UV1 light data. The 2048² studio atlas
replaces outdated light on the wall, floor, ceiling, slats, pegboard, desk,
mat, headboard and cabinets. A sixth, 1024² atlas covers the door, side
walls and short hall. The two new atlases use a range of 8. Its rectangles correspond to the receiver
definitions in `tools/walnut_bake.py`. Keep them in sync with `studioLight`
in `room/viewer.js`. The room and the Blender camera use different axes.
WebGL (x, y, z) maps to Blender (x, −z, y).

The v10 furnishings reuse the v9 lighting format. The shell omits the
old shoe, chair and bedding geometry. `tools/fit-shell.py` and
`tools/room_fit.py` share a region filter for props that were joined into
larger meshes on export. Keep the other objects in those meshes intact.

The 63 pairs in `tools/walnut_shoes.py` are split into three
column groups to keep 16-bit indices. Seven profiles approximate the
collection. The labels and target volumes live in `room/object-play.js`.
Run `node --test tools/room-sneaker-pairs.test.cjs` after moving the cases.
The 15 interactive collectibles include the display sculptures and
controller holder from `tools/walnut_gallery.py`.
The chair frame and its two-sided suspension come from `tools/walnut_chair.py`.
The shader filters the woven grid using the on-screen size of each thread.

Cloth, shoes and furniture carry linear FLOAT3 `_R5_IRRADIANCE`. Keep
albedo separate from diffuse light. When decoding RGBM, preserve straight
RGB with `premultiplyAlpha: 'none'` and disable color conversion. Alpha
stores magnitude. The studio atlas and the 1024 × 512 reflection use a
constant scale and square-root encoding. A box projection adjusts the
reflection for camera position. Roughness selects the mip level. Closet
and bathroom mirrors still use their live render passes. AgX tone mapping
is adapted from Three.js under the included MIT license.

The material shader in `room/interior.js` reads timber, pile and plaster
from the RGB channels of a single tiled data texture. The ultrawide draws
the canonical About page between panes of public room data and shader code.
`room/lens.js` resolves multisampled colour and depth once per main
eye-level or toy frame. Screen-space occlusion and highlight diffusion
run after the planar mirrors. Unsupported sample counts, allocations that
fail framebuffer validation and viewports over 3.3 million pixels use the
original direct path. The overhead view always uses the direct path.

The welcome screen uses the doorway concept image while the room loads.
The other four WebPs in `room/media/concept/` load when selected in the
shared story dialog. The gallery works independently of WebGL. Keep private
references out of this directory. Only reviewed, metadata-free renders ship.

The viewer omits replaced props on import and positions the wall fixtures,
mirror and desk arms before computing bounds. The monitor, two laptops,
tablet, charging gear and cable basket follow the top. The single outlet,
walnut, pegboard, storage and printer stay fixed. Initial rendering pauses
behind the cover after the first frame.

Diffuse illumination is baked, so it stays available while moving without sample
accumulation. The lighting controls scale and tint that bake. The pegboard
interpolates between two Cycles passes as the monitor moves. The board
shader continues the staggered slot pattern behind the display. Other fixed
surfaces retain the standing-height shadows. Specular response, mirror captures, cat contact and
monitor content remain live. The moving desk carries its baked diffuse light with
its surfaces. Desktop targets 60 Hz and compact/touch viewports target 30 Hz; the
browser and hardware still determine actual performance. Local Chrome testing
was display-limited near 30 Hz and is not physical-phone evidence.

The photo-based plan in `room/plan.js` is shared by Blender and WebGL. The
door is in the sneaker wall. It opens across the tech side of the closet.
The bathroom passage stays on the closet wall, beside the desk. The
4 × 3.71 m bedroom, 835 mm leaf and open angle of 72 degrees are estimates.
The hallway is short scenery beyond the camera boundary. The overview clips
the scene at the threshold. The entrance leaf uses an oriented player
collider and a conservative cat AABB. Keep the transform data valid JSON
inside the assignment so `tools/room_fit.py` can read it.
The cat bed support grid is sampled from the final bedding geometry. The original
70-inch desk, queen mattress and bathroom route remain scale/layout anchors.

The three room GLBs and lighting require 80.5 MB on desktop and 62.9 MB
on compact or coarse-pointer devices, before transport compression. This
excludes the cats and media. Phones load the architecture and detail
lightmaps at 2048², which saves 96 MiB of RGBA8 texture memory. The desk
atlas, reflection, cloth and geometry stay at full resolution.
The five renders together add about 1 MB. The film and matching social poster
preserve the 24-second walkthrough of the earlier layout. Original photos,
editable Blender source, intermediate exports and private comparison pages stay
outside the deployment. Material extras retain only the baked-light group or
vertex-light flag; authoring metadata is stripped from the public GLB.

Verify with `node --test tools/*.test.cjs`, `tools/check-site.sh`, and a local
header-replaying browser preview. Before release, inspect actual WebGL rendering,
movement, both cats, camera modes, a story, mirror, desk, film, lighting and compact
controls. After the approved push, verify the exact Vercel commit, public assets,
rendered homepage, `/about/`, sitemap routes and photo redirects.

## Rebuilding the studio

Use Blender 5.2 with Cycles, plus NumPy and Pillow for local asset packing.
Set `SOURCE` to the private `room-r6-lit.blend` and `BUILD` to a private
directory outside the checkout. Run the commands from the repository root.

```sh
mkdir -p "$BUILD/cloth"
git show 557c488:room/room-fidelity-v6.glb > "$BUILD/original.glb"
python3 -B tools/fit-shell.py "$BUILD/original.glb" room/room-fidelity-v6.glb
studio() {
  blender -b --factory-startup -t 2 --disable-autoexec "$1" --python-exit-code 1 --python "$2" -- "${@:3}"
}
studio "$SOURCE" tools/walnut_scene.py "$BUILD"
python3 tools/walnut_weave.py "$BUILD/cloth"
studio "$BUILD/walnut.blend" tools/walnut_cloth.py "$BUILD/cloth" --preview
studio "$BUILD/walnut.blend" tools/walnut_master.py
studio "$BUILD/Studio.blend" tools/walnut_bake.py furniture 192
studio "$BUILD/Studio.blend" tools/walnut_bake.py atlas 192
studio "$BUILD/Studio.blend" tools/walnut_bake.py walls 164
studio "$BUILD/Studio.blend" tools/walnut_bake.py seated 192
studio "$BUILD/Studio.blend" tools/walnut_bake.py probe 48
python3 -B tools/interior-fields.py
python3 -B tools/pack-studio.py "$BUILD/output"
cp "$BUILD/cloth/cloth.glb" room/cloth.glb
```

The packing script writes the furniture, new lighting data and manifest.
After changing bedding, replace only the `bedHeightGrid` value in
`room/cat-behaviors.js` with `$BUILD/cloth/grid-new.json`. Keep navigation
nodes and the other behavior data intact. Use `python3 -B tools/build-workbench.py
"$BUILD/test.glb"` for a geometry-only test before baking. The editable
`Studio.blend` and all intermediates stay private.
