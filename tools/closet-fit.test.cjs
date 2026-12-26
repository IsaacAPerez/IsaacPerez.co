const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const context = { window: {} };
for (const file of ['plan.js', 'room-config.js']) {
  vm.runInNewContext(fs.readFileSync(path.join(root, 'room', file), 'utf8'), context);
}
const { ROOM_CONFIG, ROOM_PLAN } = context.window;
const moves = new Map();
for (const [names, move] of ROOM_PLAN.move) for (const name of names) moves.set(name, move);

// Use the actual vertices. The shelf shares a mesh with the hall and the
// closet header trim shares one with the side jambs and bottom track.
function readModel(url) {
  const data = fs.readFileSync(path.join(root, url));
  const bin = 28 + data.readUInt32LE(12);
  const doc = JSON.parse(data.subarray(20, bin - 8));
  return function bounds(name, include = () => true) {
    const node = doc.nodes.find(n => n.name === name);
    assert.ok(node && node.mesh !== undefined && !node.matrix, name);
    const [sx,sy,sz,tx,ty,tz,yaw = 0] = moves.get(name) || [1,1,1,0,0,0];
    const c = Math.cos(yaw * Math.PI / 180), s = Math.sin(yaw * Math.PI / 180);
    const t = node.translation || [0,0,0], scale = node.scale || [1,1,1];
    const [a,b,d,w] = node.rotation || [0,0,0,1];
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (const p of doc.meshes[node.mesh].primitives) {
      const attr = doc.accessors[p.attributes.POSITION], view = doc.bufferViews[attr.bufferView];
      assert.equal(attr.componentType, 5126);
      const start = bin + (view.byteOffset || 0) + (attr.byteOffset || 0);
      for (let i = 0; i < attr.count; i++) {
        const offset = start + i * (view.byteStride || 12);
        const [u,v,r] = scale.map((n, j) => n * data.readFloatLE(offset + j * 4));
        // Rotate the scaled vertex by the glTF node's quaternion before the room move.
        const k = 2*(b*r-d*v), l = 2*(d*u-a*r), m = 2*(a*v-b*u);
        const east = sx*(t[0] + u + w*k + b*m - d*l);
        const up = sy*(t[1] + v + w*l + d*k - a*m);
        const south = sz*(t[2] + r + w*m + a*l - b*k);
        const x = c*east + s*south + tx, y = up + ty, z = c*south - s*east + tz;
        if (!include(x,y,z)) continue;
        x0 = Math.min(x0,x); y0 = Math.min(y0,y); z0 = Math.min(z0,z);
        x1 = Math.max(x1,x); y1 = Math.max(y1,y); z1 = Math.max(z1,z);
      }
    }
    assert.ok(x0 <= x1, name + ' missing geometry');
    return { x0, y0, z0, x1, y1, z1 };
  };
}

const room = readModel(ROOM_CONFIG.modelUrl), kit = readModel(ROOM_CONFIG.workbenchUrl);
const shelf = kit('Walnut | Entry and trim', (x,y,z) => x > 4 && y > 1.8 && y < 2.2 && z < -.84 && z > -2);
const trays = kit('Walnut | Project trays');
const bags = ['Black floor backpack', 'Black floor backpack.001'];

test('both packs rest side by side on the shelf, including straps and hardware below the header', () => {
  const top = room('Closet trim', (x,y) => y > 2.2);
  const header = room('East closet upper wall');
  const [left, right] = bags.map(name => room(name));
  assert.ok(left.z1 < right.z0 || right.z1 < left.z0, 'bags overlap along the shelf');
  for (const bag of [left, right]) assert.ok(Math.abs(bag.y0 - shelf.y1) < .001, 'bag off shelf');
  for (const name of [...bags, ...bags.map(n => 'R6 | ' + n + ' seams and straps'), 'Bag details']) {
    const item = room(name);
    assert.ok(item.x0 > shelf.x0 && item.x1 < shelf.x1, name + ' overhangs shelf depth');
    assert.ok(item.z0 > shelf.z0 && item.z1 < shelf.z1, name + ' overhangs shelf width');
    assert.ok(item.y0 >= shelf.y1 - .001 && item.y1 < Math.min(top.y0, header.y0), name + ' crosses trim');
  }
});

test('the mirror can slide past both bays without hitting the storage or its hardware', () => {
  const mirror = room('Closet mirror panel'), back = room('Closet back wall');
  const left = room('East passage return'), right = room('Closet side wall');
  assert.ok(trays.y1 < shelf.y0, 'top bins collide with shelf');
  const contents = ['Closet interior chest', 'Closet fittings', 'Closet clothes', 'R4 | closet shaped hangers'];
  for (const [name, box] of [['shelf', shelf], ['trays', trays], ...contents.map(n => [n, room(n)])]) {
    assert.ok(box.x0 > mirror.x1 && box.x1 < back.x0, name + ' crosses mirror or back wall');
    assert.ok(box.z0 > left.z1 && box.z1 < right.z0, name + ' crosses side return');
  }
});
