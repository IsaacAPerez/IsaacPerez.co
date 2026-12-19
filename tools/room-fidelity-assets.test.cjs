const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const context = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(root, 'room/plan.js'), 'utf8'), context);
vm.runInNewContext(fs.readFileSync(path.join(root, 'room/room-config.js'), 'utf8'), context);
const config = context.window.ROOM_CONFIG;
const local = url => {
  assert.match(url, /^\/room\/[a-z0-9/.-]+$/i);
  return path.join(root, url);
};
const bytes = fs.readFileSync(local(config.modelUrl));
assert.equal(bytes.readUInt32LE(0), 0x46546c67);
assert.equal(bytes.readUInt32LE(4), 2);
assert.equal(bytes.readUInt32LE(8), bytes.length);
const jsonLength = bytes.readUInt32LE(12);
const model = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString());
const binaryOffset = 28 + jsonLength;
const manifest = JSON.parse(fs.readFileSync(local(config.lightingUrl)));

test('every baked surface has valid UV or HDR transport with finite data', () => {
  let atlasSurfaces = 0, vertexSurfaces = 0;
  for (const mesh of model.meshes) for (const primitive of mesh.primitives) {
    const material = model.materials[primitive.material];
    const extras = material.extras || {};
    const position = model.accessors[primitive.attributes.POSITION];
    if (extras.r4LightGroup) {
      assert.ok(manifest.groups[extras.r4LightGroup], mesh.name);
      const uv = model.accessors[primitive.attributes.TEXCOORD_1];
      assert.equal(uv.type, 'VEC2');
      assert.equal(uv.count, position.count);
      atlasSurfaces++;
    }
    if (extras.r5VertexLight) {
      assert.equal(extras.r4LightGroup, undefined, 'lighting must not be counted twice');
      const a = model.accessors[primitive.attributes._R5_IRRADIANCE];
      assert.equal(a.type, 'VEC3');
      assert.equal(a.componentType, 5126, 'HDR must not be clamped to normalized color');
      assert.equal(a.count, position.count);
      const view = model.bufferViews[a.bufferView];
      const offset = binaryOffset + (view.byteOffset || 0) + (a.byteOffset || 0);
      const stride = view.byteStride || 12;
      assert.ok(offset + (a.count - 1) * stride + 12 <= bytes.length);
      let peak = 0;
      for (let i = 0; i < a.count; i++) for (let c = 0; c < 3; c++) {
        const value = bytes.readFloatLE(offset + i * stride + c * 4);
        assert.ok(Number.isFinite(value) && value >= 0, mesh.name);
        peak = Math.max(peak, value);
      }
      if ((material.pbrMetallicRoughness?.metallicFactor ?? 1) < 1) {
        assert.ok(peak > 0, 'diffuse mesh must not lose its illumination: ' + mesh.name);
      }
      vertexSurfaces++;
    }
  }
  assert.ok(atlasSurfaces > 50 && vertexSurfaces > 50);
});

test('curated room retains its reviewed geometry and bounded runtime payload', () => {
  const triangles = model.nodes.filter(n => n.mesh !== undefined).reduce((sum, node) =>
    sum + model.meshes[node.mesh].primitives.reduce((n, primitive) =>
      n + model.accessors[primitive.indices ?? primitive.attributes.POSITION].count / 3, 0), 0);
  assert.equal(triangles, 380526);
  for (const node of model.nodes) {
    if (context.window.ROOM_PLAN.retire.includes(node.name)) {
      assert.equal(node.mesh, undefined, 'retired geometry still shipped: ' + node.name);
    }
  }
  let payload = bytes.length + fs.statSync(local(config.workbenchUrl)).size;
  assert.equal(Object.keys(manifest.groups).length, 6);
  assert.equal(manifest.version, 9);
  payload += fs.statSync(local(config.textilesUrl)).size;
  payload += fs.statSync(local(manifest.reflection.url)).size + fs.statSync(local(manifest.interior.url)).size;
  for (const group of Object.values(manifest.groups)) {
    assert.ok(group.rgbmRange > 1);
    const atlas = fs.readFileSync(local(group.url));
    assert.equal(atlas.toString('ascii', 8, 12), 'WEBP');
    payload += atlas.length;
  }
  let mobile = payload;
  for (const name of ['architecture', 'detail']) {
    const { url, compactUrl } = manifest.groups[name];
    const compact = fs.readFileSync(local(compactUrl));
    const size = compact.readUInt32LE(21);
    assert.equal(compact.toString('ascii', 8, 16), 'WEBPVP8L');
    assert.equal((size & 16383) + 1, 2048);
    assert.equal(((size >>> 14) & 16383) + 1, 2048);
    mobile += compact.length - fs.statSync(local(url)).size;
  }
  assert.ok(mobile < payload, 'compact light data must save bandwidth');
  assert.ok(payload < 90 * 1024 * 1024, 'review increases beyond the 90 MiB room budget');
});

test('public model embeds curated textures and omits private authoring metadata', () => {
  for (const image of model.images) {
    assert.ok(image.bufferView !== undefined);
    assert.equal(image.uri, undefined);
    assert.equal(image.extras, undefined);
  }
  for (const node of model.nodes) assert.equal(node.extras, undefined);
  for (const material of model.materials) for (const key of Object.keys(material.extras || {})) {
    assert.ok(['r4LightGroup', 'r5VertexLight'].includes(key));
  }
  assert.doesNotMatch(JSON.stringify(model), /\/Users\/|\/tmp\/|codex-remote-attachments|r5-private-references/);
});

test('the walnut room keeps the desktop kit separate from the fixed furnishings', () => {
  const data = fs.readFileSync(local(config.workbenchUrl));
  assert.equal(data.toString('ascii', 0, 4), 'glTF');
  assert.equal(data.readUInt32LE(4), 2);
  assert.equal(data.readUInt32LE(8), data.length);
  const bin = 28 + data.readUInt32LE(12);
  const doc = JSON.parse(data.subarray(20, bin - 8));
  assert.equal(doc.buffers[0].byteLength, data.length - bin);
  assert.doesNotMatch(JSON.stringify(doc), /\/Users\/|\/tmp\/|codex-remote-attachments|"uri"/);
  assert.deepEqual(doc.nodes.map(n => n.name).sort(), [
    'Atelier | Acrylic', 'Atelier | Chair', 'Atelier | Gallery',
    'Atelier | Sneakers 1', 'Atelier | Sneakers 2', 'Atelier | Sneakers 3', 'Atelier | Suspension',
    'Walnut | Bedside', 'Walnut | Corner light', 'Walnut | Entry and trim', 'Walnut | Outlet and vine', 'Walnut | Printer', 'Walnut | Project trays',
    'Walnut | Slats and shelf light', 'Workbench | Cable basket', 'Workbench | Desktop kit'
  ]);
  let deskBottom = Infinity;
  for (const node of doc.nodes) for (const p of doc.meshes[node.mesh].primitives) {
    const position = doc.accessors[p.attributes.POSITION];
    if (node.name === 'Workbench | Desktop kit') deskBottom = Math.min(deskBottom, position.min[1]);
    const material = doc.materials[p.material];
    assert.equal(material.extras.r5VertexLight, true);
    if (node.name === 'Atelier | Suspension' || node.name === 'Atelier | Acrylic') {
      assert.equal(material.doubleSided, true);
      assert.equal(material.alphaMode, 'BLEND');
    }
    for (const key of ['NORMAL', 'COLOR_0', '_R5_IRRADIANCE']) {
      assert.equal(doc.accessors[p.attributes[key]].count, position.count, node.name);
    }
    assert.equal(doc.accessors[p.attributes._R5_IRRADIANCE].componentType, 5126);
    const indices = doc.accessors[p.indices];
    assert.equal(indices.componentType, 5123);
    assert.equal(indices.count % 3, 0);
    const start = bin + doc.bufferViews[indices.bufferView].byteOffset;
    for (let i = 0; i < indices.count; i++) {
      assert.ok(data.readUInt16LE(start + 2 * i) < position.count, node.name);
    }
  }
  assert.equal(deskBottom, config.desk.max);
});

test('the gallery ships five stripped WebPs and loads only the doorway in the markup', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const script = fs.readFileSync(local('/room/interface.js'), 'utf8');
  assert.deepEqual(html.match(/\/room\/media\/concept\/\w+\.webp/g), ['/room/media/concept/doorway.webp']);
  const directory = '/room/media/concept/';
  const files = ['bedside', 'charging', 'desk', 'doorway', 'kits'];
  assert.deepEqual(fs.readdirSync(local(directory)).filter(f => !f.startsWith('.')).sort(), files.map(f => f + '.webp'));
  for (const file of files) {
    assert.ok(script.includes("'" + file + "'"), file);
    const image = fs.readFileSync(local(directory + file + '.webp'));
    assert.equal(image.toString('ascii', 0, 4), 'RIFF');
    assert.equal(image.toString('ascii', 8, 12), 'WEBP');
    assert.equal(image.readUInt32LE(4) + 8, image.length);
    for (let i = 12; i < image.length;) {
      const chunk = image.toString('ascii', i, i + 4);
      assert.ok(!['EXIF', 'XMP ', 'ICCP'].includes(chunk), file + ' contains ' + chunk);
      const size = image.readUInt32LE(i + 4);
      i += 8 + size + (size & 1);
      assert.ok(i <= image.length);
    }
  }
});

test('Cycles atlas and room reflection have the expected texel layouts', () => {
  for (const [asset, width, height, range] of [
    [manifest.groups.returns, 1024, 1024, 8], [manifest.groups.studio, 2048, 2048, 8], [manifest.reflection, 1024, 512, 16],
  ]) {
    const bytes = fs.readFileSync(local(asset.url));
    assert.equal(bytes.toString('ascii', 8, 16), 'WEBPVP8L');
    assert.equal(bytes[20], 0x2f);
    const size = bytes.readUInt32LE(21);
    assert.equal((size & 16383) + 1, width);
    assert.equal(((size >>> 14) & 16383) + 1, height);
    assert.equal(asset.rgbmRange, range);
    assert.equal(bytes.readUInt32LE(16) + 20 + (bytes.readUInt32LE(16) % 2), bytes.length);
  }
});

test('replacement bedding is self-contained and matches the cat support grid', () => {
  const glb = fs.readFileSync(local(config.textilesUrl));
  assert.equal(glb.readUInt32LE(8), glb.length);
  const doc = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)));
  assert.doesNotMatch(JSON.stringify(doc), /\/Users\/|\/tmp\/|codex-remote-attachments|"uri"/);
  for (const image of doc.images) assert.ok(image.bufferView !== undefined);
  for (const mesh of doc.meshes) for (const part of mesh.primitives) {
    const a = part.attributes;
    assert.ok(doc.materials[part.material].extras.r5VertexLight);
    assert.equal(doc.accessors[a._R5_IRRADIANCE].count, doc.accessors[a.POSITION].count);
    assert.equal(doc.accessors[a._R5_IRRADIANCE].componentType, 5126);
  }
  vm.runInNewContext(fs.readFileSync(local('/room/cat-behaviors.js'), 'utf8'), context);
  const grid = context.window.ROOM_CAT_BEHAVIORS.bedHeightGrid;
  assert.deepEqual(doc.nodes.map(n => n.name).sort(), Array.from(grid.source_nodes).filter(n => !n.startsWith('Queen mattress')).sort());
  assert.equal(grid.height_rows.length, grid.z_values.length);
  for (const row of grid.height_rows) {
    assert.equal(row.length, grid.x_values.length);
    assert.ok(row.every(y => y > .6 && y < .9));
  }
});

test('the entrance clears the cases, swings toward the tech bay and matches its collider', () => {
  const plan = context.window.ROOM_PLAN;
  const door = config.entranceDoor;
  const [hx, hy] = door.hinge;
  const [dx, dy] = door.direction;
  const [wallScale,,wallDepth,tx,,tz] = plan.move.find(([names]) => names.includes('South wall'))[1];
  const wall = model.nodes.find(n => n.name === 'South wall');
  const wallBox = model.accessors[model.meshes[wall.mesh].primitives[0].attributes.POSITION];
  const jamb = (wall.translation[0] + wallBox.max[0]) * wallScale + tx;
  assert.ok(Math.abs((wall.translation[2] + wallBox.min[2]) * wallDepth + tz + hy) < .02);
  assert.ok(Math.abs(hx - jamb - door.width) < .02);
  assert.equal(config.bounds[0].maxZ, -door.wall);
  assert.ok(plan.retire.includes('East entrance lintel'));
  const shoe = config.obstacles.find(o => o.name === 'Shoe collection');
  const closet = config.obstacles.find(o => o.name === 'Closet');
  assert.ok(shoe.maxX < jamb && config.spawn.x > jamb + .1 && config.spawn.x < hx - .1);
  assert.ok(hy + door.width * dy > -closet.maxZ && dx < 0 && dy > .9);
  assert.ok(Math.abs(-(config.spawn.x-hx)*dy + (-config.spawn.z-hy)*dx) > .12);

  // Compare all the original leaf vertices, including the bevels, against
  // the player segment. The v6 door was authored at a 30 degree offset.
  const pivot = model.nodes.find(n => n.name === 'R4 | Entrance open door hinge');
  const leaf = pivot.children.map(i => model.nodes[i]).find(n => n.name === 'Entrance open door');
  const a = model.accessors[model.meshes[leaf.mesh].primitives[0].attributes.POSITION];
  const view = model.bufferViews[a.bufferView];
  const start = binaryOffset + (view.byteOffset || 0) + (a.byteOffset || 0);
  const angle = (-30 - door.angle) * Math.PI / 180;
  let min = Infinity, max = -Infinity, deviation = 0;
  for (let i = 0; i < a.count; i++) {
    const offset = start + i * (view.byteStride || 12);
    const x = bytes.readFloatLE(offset) + leaf.translation[0];
    const z = bytes.readFloatLE(offset + 8) + leaf.translation[2];
    const east = Math.cos(angle)*x + Math.sin(angle)*z;
    const north = Math.sin(angle)*x - Math.cos(angle)*z;
    const along = dx*east + dy*north;
    min = Math.min(min, along); max = Math.max(max, along);
    deviation = Math.max(deviation, Math.abs(-dy*east + dx*north));
  }
  assert.ok(Math.abs(min) < .01 && Math.abs(max - door.width) < .01 && deviation < .02,
    JSON.stringify({min, max, deviation}));
});

test('all shoe interactions land on the relocated clear fronts', () => {
  vm.runInNewContext(fs.readFileSync(local('/room/object-play.js'), 'utf8'), context);
  const name = 'Sneaker clear doors';
  const targets = context.window.RoomObjectPlay.buildTargets([{ name }]);
  const mesh = model.meshes[model.nodes.find(n => n.name === name).mesh];
  const a = model.accessors[mesh.primitives[0].attributes.POSITION];
  const [sx, sy, sz, tx, ty, tz] = context.window.ROOM_PLAN.move.find(([names]) => names.includes(name))[1];
  assert.equal(targets.length, 63);
  for (const { point: [x,y,z] } of targets) {
    assert.ok(x > a.min[0]*sx + tx && x < a.max[0]*sx + tx);
    assert.ok(y > a.min[1]*sy + ty && y < a.max[1]*sy + ty);
    assert.ok(Math.abs(z - (a.min[2]*sz + tz)) < .002);
  }
});

test('the gallery figures are selectable from the aisle without hitting a shoe or another figure', () => {
  vm.runInNewContext(fs.readFileSync(local('/room/object-play.js'), 'utf8'), context);
  const api = context.window.RoomObjectPlay;
  const glb = fs.readFileSync(local(config.workbenchUrl));
  const kit = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)));
  // The moving monitor needs live world bounds and is outside these shelves.
  const all = api.buildTargets(model.nodes.concat(kit.nodes).filter(n => n.mesh !== undefined && n.name !== 'Runtime | Monitor screen'));
  const figures = all.filter(t => t.kind === 'collectible');
  assert.equal(figures.length, 15);
  for (const t of figures) {
    const [x,y,z] = t.point;
    const position = t.normal[2] === -1 ? [Math.max(.95,x),1.55,-1.56]
      : t.normal[0] === 1 ? [1.35,1.55,-1.46] : [2.41,1.55,-2.41];
    const dx = x-position[0], dy = y-position[1], dz = z-position[2];
    const state = {loaded: true, mode: 'human', position,
      yaw: Math.atan2(dx,-dz), pitch: Math.atan2(dy,Math.hypot(dx,dz))};
    assert.equal(api.selectTarget(state,all)?.id, t.id);
    assert.equal(api.selectTarget(state,all,() => false), null);
  }
});
