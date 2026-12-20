const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

test('each of the 63 inspectable clear cases contains two separate shoes resting on its shelf', () => {
  const root = path.join(__dirname, '..');
  const context = { window: {} };
  for (const file of ['plan.js', 'room-config.js', 'object-play.js']) {
    vm.runInNewContext(fs.readFileSync(path.join(root, 'room', file), 'utf8'), context);
  }
  const { ROOM_CONFIG, RoomObjectPlay } = context.window;
  const data = fs.readFileSync(path.join(root, ROOM_CONFIG.workbenchUrl));
  const bin = 28 + data.readUInt32LE(12);
  const doc = JSON.parse(data.subarray(20, bin - 8));
  const targets = RoomObjectPlay.buildTargets([{ name: 'Sneaker clear doors' }]);
  assert.equal(targets.length, 63);
  const pairs = targets.map(target => {
    // The interaction box sits on the front panel. Its bottom edge is
    // 4.6 mm above the shelf, which runs 330 mm back from the door.
    const shelf = target.bounds.min[1] - .0046;
    const shoe = () => ({ x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity,
                          z0: Infinity, z1: -Infinity });
    return { target, shelf, front: shoe(), rear: shoe() };
  });

  function accessor(id, component, width) {
    const a = doc.accessors[id], view = doc.bufferViews[a.bufferView];
    assert.equal(a.componentType, component);
    const start = bin + (view.byteOffset || 0) + (a.byteOffset || 0);
    const stride = view.byteStride || width;
    return { count: a.count, offset: i => start + i * stride };
  }

  for (const node of doc.nodes.filter(n => n.name.startsWith('Atelier | Sneakers '))) {
    assert.ok(!node.matrix && !node.rotation && !node.translation && !node.scale,
      'shoe positions must be in world space');
    for (const p of doc.meshes[node.mesh].primitives) {
      const xyz = accessor(p.attributes.POSITION, 5126, 12);
      const indices = accessor(p.indices, 5123, 2);
      const owners = new Array(xyz.count);
      let first;
      // Walk the indices, so unused vertices cannot stand in for a missing shoe.
      for (let i = 0; i < indices.count; i++) {
        const vertex = data.readUInt16LE(indices.offset(i));
        if (!owners[vertex]) {
          assert.ok(vertex < xyz.count);
          const at = xyz.offset(vertex);
          const x = data.readFloatLE(at), y = data.readFloatLE(at + 4), z = data.readFloatLE(at + 8);
          const pair = pairs.find(({ target: { bounds: b }, shelf }) =>
            x >= b.min[0] && x <= b.max[0] && y >= shelf - .0001 && y <= b.max[1]);
          assert.ok(pair, 'vertex outside shelf bounds at ' + [x, y, z]);
          const depth = z - pair.target.point[2];
          assert.ok(depth > 0 && depth < .330, pair.target.id + ' protrudes through the case');
          const shoe = depth < .1635 ? pair.front : pair.rear;
          owners[vertex] = shoe;
          shoe.x0 = Math.min(shoe.x0, x);
          shoe.x1 = Math.max(shoe.x1, x);
          shoe.y0 = Math.min(shoe.y0, y);
          shoe.y1 = Math.max(shoe.y1, y);
          shoe.z0 = Math.min(shoe.z0, z);
          shoe.z1 = Math.max(shoe.z1, z);
        }
        if (i % 3 === 0) first = owners[vertex];
        else assert.equal(owners[vertex], first, 'a triangle bridges separate shoes');
      }
    }
  }

  for (const { target, shelf, front, rear } of pairs) {
    for (const [side, shoe] of Object.entries({ front, rear })) {
      const label = target.id + ' ' + side;
      assert.ok(Math.abs(shoe.y0 - shelf) < .001, label + ' missing or off shelf');
      assert.ok(shoe.x1 - shoe.x0 > .25 && shoe.y1 - shoe.y0 > .09 && shoe.z1 - shoe.z0 > .08,
        label + ' incomplete');
    }
    assert.ok(rear.z0 - front.z1 > .003, target.id + ' needs clearance between shoes');
  }
});
