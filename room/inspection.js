(function () {
  'use strict';

  // Selection works in the authored room's coordinates. Only the front shoe
  // leaves the case. Keep its partner, shelf and cabinet in the room.
  const batch = /^(Atelier \| (Sneakers \d+|Gallery)|Sneaker (clear doors|case frame)|Detail \| Material batch \| .+)$/;
  // Top-row figures are close enough that their arms overlap. Their finishes
  // tell the limbs apart without cutting through the sleeves of either figure.
  const sleeves = ['lucky cat green','lucky cat green','lucky cat green','Gengar violet',
    'navy vinyl','Goblin green','Spider-Man red','yellow','flame orange'];
  function owns(item, name, x, y, z, finish) {
    if (item.case) {
      // The clear leaves are still in the original wall's axes. The rebuilt
      // pairs are in world space. The lower pins turn with the leaf.
      const door = name.startsWith('Sneaker ');
      if (door) {
        if (z > -.362) return false;
        x *= window.ROOM_PLAN.shoeScale;
      } else if (z >= item.point[2] + .1635) return false;
      return Math.abs(x - item.point[0]) < .154 && Math.abs(y - item.point[1]) < .122;
    }
    if (item.kind === 'keychain') {
      const dx = Math.abs(x - item.point[0]);
      const dy = y - item.point[1];
      if (x > 4.48 && item.row === 3 && name.endsWith('ink and web')) return false;
      if (z > -4.105 || z < -4.144 || dy < -.045 || dx > .034) return false;
      if (name.endsWith('chain metal')) return dx < .013 && dy > .03 && dy < .11;
      if (dy > .043 || name.endsWith('display acrylic')) return false;
      if (item.row === 1 && dx > .016 && y > 1.685 && y < 1.715)
        return name.endsWith(sleeves[item.figure - 1]);
      return dx < (item.row === 1 ? .0245 : .033);
    }
    const id = item.id.slice(6);
    if (name === 'Atelier | Gallery') {
      if (z < -3.8) {
        if (id === 'spider-man') return x < 2.539;
        const split = y > 2.15 ? 2.655 : 2.662;
        if (id === 'crouch') return x >= 2.539 && x < split;
        if (id === 'gengar') return x >= split;
        return false;
      }
      if (z < -1) {
        if (id === 'controller') return x > .25 && z < -1.41;
        if (id === 'tumbler') return x > .25 && z >= -1.41;
        return false;
      }
      if (id === 'goblin') return x < .592;
      if (['armour', 'venom', 'spider-bear'].includes(id)) {
        return Math.abs(x - item.point[0]) < .09 && y > (finish === 'satin' ? 2.2141 : 2.2139) && y < 2.519;
      }
      if (id === 'mask') return x > 1.462 && x < 1.74;
      if (id === 'doom') return x >= 1.74 && x < 2.133 && y > 2.064;
      if (id === 'plate') return x > 2.133 && x < 2.54;
      if (id === 'small-bust') return x > 2.54;
    } else if (y > 2.10 && z < -3.89) {
      if (name.endsWith('wooden hand')) return id === 'puzzle-cubes' && x > 3.03 && x < 3.235;
      if (id === 'lucky-cat') return x > 2.90 && x < 3.089 && y < 2.351 && z > -4.08;
      if (id === 'puzzle-cubes') return x > (y > 2.351 || z < -4.08 ? 3.02 : 3.089) && x < 3.235;
    }
    return false;
  }

  function select(item, mesh, geometry) {
    const name = mesh.name;
    if (item.case) {
      const group = 'Atelier | Sneakers ' + Math.ceil(item.case.column / 3);
      if (name !== group && !name.startsWith('Sneaker ')) return null;
    } else {
      const detail = item.kind === 'keychain' || item.id === 'shelf-lucky-cat' || item.id === 'shelf-puzzle-cubes';
      if (detail ? !name.startsWith('Detail |') : name !== 'Atelier | Gallery') return null;
    }
    const { position, index } = geometry;
    if (!index) return null;
    const held = [];
    let rest, start = 0;
    // Classify once per triangle when picked up, never on a drag frame.
    for (let i = 0; i < index.length; i += 3) {
      const a = index[i] * 3, b = index[i + 1] * 3, c = index[i + 2] * 3;
      // Consecutive green figures share a paint finish. Keep the flat
      // vertical sides of the neighbouring bodies on the rack.
      if (item.row === 1 && position[a] === position[b] && position[b] === position[c] &&
        Math.abs(position[a] - item.point[0]) > .032) continue;
      const match = owns(item, name,
        (position[a] + position[b] + position[c]) / 3,
        (position[a+1] + position[b+1] + position[c+1]) / 3,
        (position[a+2] + position[b+2] + position[c+2]) / 3, mesh.materialName);
      if (!match) continue;
      // Copy only contiguous runs, avoiding full-size JS arrays on mobile.
      if (!rest) rest = new Uint32Array(index.length);
      if (i > start) rest.set(index.subarray(start,i), start - held.length);
      held.push(index[i], index[i+1], index[i+2]);
      start = i+3;
    }
    if (!held.length) return null;
    rest.set(index.subarray(start), start - held.length);
    return { held, rest: rest.subarray(0,index.length - held.length) };
  }

  // Both tools hang above the monitor at its highest setting. All ticks and
  // all flutes share a draw call per finish, including in the mirror.
  function makeTools(api) {
    const steel = [.49,.52,.55], charcoal = [.024,.025,.026];
    const metal = { metallic: .72, roughness: .32 };
    const tools = new Map();
    if (!api.meshes.some(m => m.name === 'Desk wall pegboard')) return tools;
    const ruler = [api.box('Pegboard ruler', [2.45,1.725,-4.13], [.312,.032,.0022], steel, metal)];
    const pos = [], nor = [], idx = [];
    // Millimetre divisions on a steel rule. Leave space before the zero mark.
    for (let mm = 0; mm <= 300; mm++) {
      const x = 2.30 + mm * .001, height = mm % 10 === 0 ? .013 : mm % 5 ? .005 : .008;
      const i = pos.length / 3;
      for (const [dx, dy] of [[-1,-1],[1,-1],[1,0],[-1,0]]) {
        pos.push(x + dx*.00017, 1.7408 + dy*height, -4.12882); nor.push(0,0,1);
      }
      idx.push(i,i+1,i+2,i,i+2,i+3);
    }
    ruler.push(api.geometry('Ruler graduations', pos, nor, idx, charcoal));
    tools.set('ruler', ruler);

    // Turn the stepped handle, cap and hex bit about their shared X axis.
    function lathe(profile, color, sides, fluted = false) {
      const pos = [], nor = [], idx = [];
      for (let row = 1; row < profile.length; row++) {
        const [a, ra] = profile[row-1], [b, rb] = profile[row];
        for (let i = 0; i < sides; i++) {
          const base = pos.length / 3;
          const angle = k => k * Math.PI * 2 / sides;
          const y = k => Math.cos(angle(k)) * (fluted && k%3 === 0 ? .92 : 1);
          const z = k => Math.sin(angle(k)) * (fluted && k%3 === 0 ? .92 : 1);
          const dy = y(i+1)-y(i), dz = z(i+1)-z(i);
          const n = [(ra-rb)*(dz*y(i)-dy*z(i)),dz*(b-a),-dy*(b-a)];
          const length = Math.hypot(...n);
          for (const [x,r,k] of [[a,ra,i],[a,ra,i+1],[b,rb,i+1],[b,rb,i]]) {
            pos.push(2.64+x*.001, 1.725+y(k)*r*.001, -4.126+z(k)*r*.001);
            nor.push(...n.map(v => v/length));
          }
          idx.push(base,base+1,base+2,base,base+2,base+3);
        }
      }
      return api.geometry('Pegboard driver', pos, nor, idx, color, metal);
    }
    tools.set('driver', [
      lathe([[0,0],[0,1.5],[3,2.5],[19,2.5],[19,0]], steel, 6),
      lathe([[18,0],[18,4],[20,5],[51,5],[58,9],[62,9],[62,0]], steel, 24),
      lathe([[61,0],[61,9],[63,11],[144,11],[148,9],[148,0]], charcoal, 48, true),
      lathe([[148,0],[148,8],[150,11],[157,11],[159,9],[159,0]], steel, 32),
      lathe([[66,11],[66,11.4],[69,11.4],[69,11]], [.86,.18,.032], 32),
    ]);
    for (const x of [2.343,2.561,2.722,2.764]) {
      api.box('Pegboard magnet', [x,1.725,-4.14], [.012,.016,.019], charcoal);
    }
    return tools;
  }


  // The original small-scale keychains use disconnected individual beads.
  // Thread them on a fine oval wire visible only at inspection distance.
  function makeWire(api) {
    const pos = [], nor = [], idx = [];
    for (let i = 0; i < 56; i++) {
      const a = i * Math.PI / 28;
      const n = Math.atan2(.01 * Math.cos(a), .034 * Math.sin(a));
      for (let j = 0; j < 6; j++) {
        const b = j * Math.PI / 3;
        const x = Math.cos(n) * Math.cos(b), y = Math.sin(n) * Math.cos(b), z = Math.sin(b);
        pos.push(.01*Math.sin(a) + x*.0006, .034*Math.cos(a) + y*.0006, z*.0006);
        nor.push(x,y,z);
        const v = i*6 + j, next = i*6 + (j+1)%6;
        idx.push(v,next,(v+6)%336,next,(next+6)%336,(v+6)%336);
      }
    }
    const mesh = api.geometry('Figure chain', pos, nor, idx, [.34,.34,.32], { metallic: .7 });
    mesh.fillMode = 50;
    mesh.hidden = true;
    return mesh;
  }

  function inspect(api) {
    const { camera, canvas, multiply, nodeMatrix, place } = api;
    const sources = api.meshes.filter(m => batch.test(m.name)).map(m => [m, m.geometry]);
    const translate = translation => nodeMatrix({ translation });
    const roll = angle => nodeMatrix({ rotation: [Math.sin(angle / 2), 0, 0, Math.cos(angle / 2)] });
    const turn = angle => nodeMatrix({ rotation: [0, Math.sin(angle / 2), 0, Math.cos(angle / 2)] });
    const clamp = t => Math.min(1, Math.max(0, t));
    const ease = t => clamp(t) ** 2 * (3 - 2 * clamp(t));
    const tools = makeTools(api);
    const wire = api.meshes.some(m => m.name.endsWith('chain metal')) ? makeWire(api) : null;
    let active = null;

    // The room is batched by finish. A selection temporarily replaces only
    // its affected batches with two index lists sharing the same GPU vertices.
    function putBack() {
      if (!active) return;
      for (const m of active.hidden) m.hidden = false;
      for (const m of active.temporary) api.remove(m);
      for (const m of active.tools) { m.fillMode = 0; place(m, api.identity()); }
      if (wire) wire.hidden = true;
      active = null;
      inspect.fade = 0;
    }
    function pick(item) {
      putBack();
      const held = [], panels = [], hidden = [], temporary = [];
      const tool = tools.get(item.id) || [];
      if (tool.length) held.push(...tool);
      else for (const [mesh, geometry] of sources) {
        const indices = select(item, mesh, geometry);
        if (!indices) continue;
        const source = { ...mesh, geometry };
        const moving = api.subset(source, indices.held);
        temporary.push(moving);
        if (indices.rest.length) temporary.push(api.subset(source, indices.rest));
        mesh.hidden = true;
        hidden.push(mesh);
        if (mesh.name.startsWith('Sneaker ')) {
          // The stationary shelf shader's finger-pull coordinates do not
          // rotate with the leaf. Let the real glass and bevel catch light.
          moving.fillMode = 0;
          moving.material = { ...moving.material, doubleSided: true, roughness: .145,
            base: [.74, .81, .9, mesh.name === 'Sneaker clear doors' ? .145 : .58] };
          panels.push(moving);
        } else held.push(moving);
      }
      active = { item, held, panels, hidden, temporary, tools: tool, time: 0,
        returning: false, yaw: 0, pitch: 0, changed: true };
      if (!held.length) { putBack(); return false; }
      for (const m of held) m.fillMode = 50;
      const lo = [0,1,2].map(i => Math.min(...held.map(m => m.bounds.min[i])));
      const hi = [0,1,2].map(i => Math.max(...held.map(m => m.bounds.max[i])));
      active.center = lo.map((x,i) => (x + hi[i]) / 2);
      active.diameter = Math.hypot(...hi.map((x,i) => x - lo[i]));
      api.invalidate();
      return true;
    }
    function close() {
      if (!active) return;
      active.returning = true;
      api.invalidate();
    }
    function rotate(dx, dy) {
      if (!active || active.returning) return;
      active.yaw += dx;
      active.pitch = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, active.pitch + dy));
      active.changed = true;
      api.invalidate();
    }

    function pose(obj) {
      const { item, center, diameter, time } = obj;
      const door = item.case ? .28 : 0;
      if (door) {
        const hinge = [item.point[0], item.bounds.min[1], item.point[2]];
        const swing = multiply(translate(hinge), multiply(roll(-1.63 * ease(time / door)),
          translate(hinge.map(x => -x))));
        for (const panel of obj.panels) place(panel, swing);
      }
      const pull = ease((time - door) / .22);
      const t = ease((time - door - .17) / (.83 - door));
      const fade = ease((t - .05) / .74);
      inspect.fade = fade;

      // Translate out of the opening before rotating. Interpolate inverse
      // depth to keep the projected enlargement smooth all the way to the eye.
      const aspect = canvas.width / Math.max(canvas.height, 1);
      const extent = api.viewExtent(aspect), half = extent * Math.min(.56, aspect * .81);
      const scale = .24 * half / (Math.hypot(1, half) * diameter);
      const view = multiply(turn(-camera.yaw), roll(camera.pitch));
      const offset = api.transformPoint(view, [0, .12 * (canvas.clientHeight < 500 ? .19 : .115) * extent, -.12]);
      const eye = [camera.x, camera.y, camera.z];
      const origin = center.map((x,i) => x + item.normal[i] * pull * (item.case ? .195 : .13));
      const distance = Math.hypot(...origin.map((x,i) => x - eye[i]));
      const travel = t * distance / Math.max(.001, .12 * (1 - t) + t * distance);
      const position = origin.map((x,i) => x + (eye[i] + offset[i] - x) * travel);
      const side = Math.atan2(item.normal[0], item.normal[2]);
      const facing = -camera.yaw - side;
      const yaw = Math.atan2(Math.sin(facing), Math.cos(facing));
      const size = 1 + (scale - 1) * travel;
      const pose = multiply(turn((yaw + side) * t),
        multiply(roll((camera.pitch + obj.pitch + .14) * t),
          turn((-side + obj.yaw + .24) * t)));
      const movement = multiply(nodeMatrix({ translation: position, scale: [size,size,size] }),
        multiply(pose, translate(center.map(x => -x))));
      for (const m of obj.held) place(m, movement);
      if (wire && item.kind === 'keychain') {
        wire.hidden = false;
        place(wire, multiply(movement, translate([item.point[0], item.point[1] + .0709, -4.128])));
      }
    }

    function step(dt, reduced) {
      if (!active || (!active.returning && !active.changed && active.time === 1)) return false;
      active.changed = false;
      active.time = clamp(active.time + (reduced ? 1 : dt) * (active.returning ? -2.05 : 1.53));
      if (active.returning && active.time === 0) putBack();
      else pose(active);
      return true;
    }
    function state() {
      return active && { id: active.item.id, time: active.time, returning: active.returning,
        yaw: active.yaw, pitch: active.pitch, panels: active.panels.length, parts: active.held.length };
    }
    inspect.controls = { pick, close, rotate };
    window.addEventListener('resize', () => { if (active) { active.changed = true; api.invalidate(); } });
    return { step, state };
  }
  inspect.fade = 0;
  if (typeof module !== 'undefined' && module.exports) module.exports = { owns, select };
  if (typeof window !== 'undefined') window.RoomInspection = inspect;
}());
