const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const context = { window: {} };
for (const file of ['plan.js', 'bath.js', 'room-config.js'])
  vm.runInNewContext(fs.readFileSync(path.join(root, 'room', file), 'utf8'), context);
const { ROOM_CONFIG, RoomBath, ROOM_PLAN } = context.window;

function model(url) {
  const bytes = fs.readFileSync(path.join(root, url));
  assert.equal(bytes.readUInt32LE(0), 0x46546c67);
  assert.equal(bytes.readUInt32LE(8), bytes.length);
  const end = 20 + bytes.readUInt32LE(12);
  const doc = JSON.parse(bytes.subarray(20, end));
  const data = index => {
    const attr = doc.accessors[index], view = doc.bufferViews[attr.bufferView];
    assert.ok(!view.byteStride);
    const Type = { 5123: Uint16Array, 5126: Float32Array, 5125: Uint32Array }[attr.componentType];
    const offset = bytes.byteOffset + end + 8 + (view.byteOffset || 0) + (attr.byteOffset || 0);
    return new Type(bytes.buffer, offset, attr.count * (attr.type === 'SCALAR' ? 1 : 3));
  };
  return { doc, data };
}
const base = model(ROOM_CONFIG.modelUrl), bath = model(ROOM_CONFIG.bathUrl);

test('the room quad meets the passage and bathroom at full width, on a single plane', () => {
  const node = base.doc.nodes.find(n => n.name === 'Bedroom floorboards');
  const [quad] = base.doc.meshes[node.mesh].primitives;
  const pos = base.doc.accessors[quad.attributes.POSITION];
  assert.equal(pos.count, 4);
  assert.equal(pos.max[1], pos.min[1]);
  const [passage, room] = RoomBath.flooring;
  assert.equal(passage[1], pos.max[0]);
  assert.equal(passage[2], room[1]);
  assert.ok(Math.abs(passage[4] + pos.min[2]) < 1e-5);
  assert.ok(room[3] <= passage[3] && room[4] >= passage[4]);
  for (const [name] of RoomBath.flooring) assert.ok(RoomBath.retired.has(name));
  for (const name of RoomBath.retired) assert.ok(base.doc.nodes.some(n => n.name === name), name);
  assert.ok(!RoomBath.retired.has('Runtime | Bathroom mirror surface'));
});

test('the vanity replaces only the low plants in the shared meshes', () => {
  const plant = base.doc.nodes.find(n => n.name === 'Plants');
  for (const p of base.doc.meshes[plant.mesh].primitives) {
    const pos = base.data(p.attributes.POSITION), data = base.data(p.indices).slice();
    const idx = { data, count: data.length };
    const east = i => pos[i*3] + plant.translation[0], height = i => pos[i*3+1] + plant.translation[1];
    const expected = data.filter(i => east(i) < 6.88 || height(i) >= 1.1);
    RoomBath.keepPlants(idx, pos, Array(12).fill(0).concat(plant.translation));
    assert.ok(idx.count < data.length && idx.count % 3 === 0);
    assert.deepEqual(idx.data, expected);
    assert.ok(idx.data.some(i => east(i) < 4));
    assert.ok(idx.data.some(i => east(i) > 5 && height(i) > 2));
  }
});

test('the soffit and side returns meet behind the inside face of the bathroom door frame', () => {
  function extent(name, axis) {
    const n = base.doc.nodes.find(node => node.name === name);
    const a = base.doc.accessors[base.doc.meshes[n.mesh].primitives[0].attributes.POSITION];
    const move = ROOM_PLAN.move.find(([names]) => names.includes(name))?.[1] || [1,1,1,0,0,0];
    return [a.min, a.max].map(pt => (pt[axis]+n.translation[axis])*move[axis] + move[axis+3]);
  }
  const jamb = extent('Bathroom West lower wall', 0);
  for (const name of ['Bathroom passage north wall','Passage lowered soffit','East passage return']) {
    const end = extent(name, 0)[1];
    assert.ok(end > jamb[0] && end < jamb[1], name);
  }
  const lintel = extent('Bathroom door lintel', 2);
  assert.ok(Math.abs(lintel[1] - extent('Bathroom West lower wall', 2)[0]) < .0001);
  assert.ok(Math.abs(lintel[0] - extent('Bathroom West upper wall', 2)[1]) < .0001);
});

test('bathroom surfaces carry finite vertex lighting, unit normals and valid triangles', () => {
  const { doc, data } = bath;
  const finishes = new Set();
  assert.ok(!doc.images && !doc.buffers[0].uri);
  for (const mesh of doc.meshes) for (const p of mesh.primitives) {
    const material = doc.materials[p.material], a = p.attributes;
    assert.ok(material.extras.r5VertexLight);
    finishes.add(material.name);
    if (['terry','linen'].includes(material.name)) assert.equal(material.doubleSided, true);
    const pos = data(a.POSITION), light = data(a._R5_IRRADIANCE), n = data(a.NORMAL);
    assert.equal(light.length, pos.length);
    assert.equal(n.length, pos.length);
    assert.ok(light.every(v => Number.isFinite(v) && v >= 0));
    assert.ok(pos.every(Number.isFinite));
    for (let i = 0; i < n.length; i+=3)
      assert.ok(Math.abs(Math.hypot(n[i], n[i+1], n[i+2]) - 1) < .001);
    const indices = data(p.indices);
    assert.equal(indices.length % 3, 0);
    assert.ok(indices.every(i => i*3 < pos.length));
  }
  for (const name of Object.keys(RoomBath.finishes)) assert.ok(finishes.has(name), name);
});
