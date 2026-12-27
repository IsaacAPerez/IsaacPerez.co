const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { select } = require('../room/inspection.js');
const { buildTargets } = require('../room/object-play.js');

// Read the same packed GLB attributes and material names used in the viewer.
// This guards against a re-export silently changing which pieces we lift.
function batches(url) {
  const bytes = readFileSync(join(__dirname, '..', url.split('?')[0]));
  const bin = 28 + bytes.readUInt32LE(12);
  const doc = JSON.parse(bytes.subarray(20, bin - 8));
  function accessor(id) {
    const a = doc.accessors[id], view = doc.bufferViews[a.bufferView];
    const Type = {5126: Float32Array, 5123: Uint16Array, 5125: Uint32Array}[a.componentType];
    const offset = bin + (view.byteOffset || 0) + (a.byteOffset || 0);
    const count = a.type === 'VEC3' ? 3 : 1;
    assert.ok(!view.byteStride || view.byteStride === count * Type.BYTES_PER_ELEMENT);
    return new Type(bytes.buffer, bytes.byteOffset + offset, count * a.count);
  }
  return doc.nodes.flatMap(({name, mesh}) => {
    if (mesh == null || !/^(Detail \| Material batch|Atelier \| (Gallery|Sneakers)|Sneaker (case frame|clear doors))/.test(name)) return [];
    return doc.meshes[mesh].primitives.map(p => ({
      name, materialName: doc.materials[p.material].name,
      index: accessor(p.indices), position: accessor(p.attributes.POSITION)
    }));
  });
}

test('every case, shelf piece and figure lifts intact from the room', t => {
  global.window = {};
  t.after(() => { delete global.window; });
  require('../room/plan.js');
  require('../room/room-config.js');
  const { modelUrl, workbenchUrl } = window.ROOM_CONFIG;
  const source = [...batches(modelUrl), ...batches(workbenchUrl)];
  const targets = buildTargets([...source, {name:'Desk collectible shelf'}, {name:'Passage collector pegboard'}]);
  assert.equal(targets.length, 63 + 15 + 23);
  for (const target of targets) {
    let heldCount = 0, panels = 0;
    for (const mesh of source) {
      const parts = select(target, mesh, mesh);
      if (!parts) continue;
      const { held, rest } = parts;
      const context = target.id + ' / ' + mesh.name;
      assert.equal(held.length + rest.length, mesh.index.length, context);
      const picked = new Uint8Array(mesh.position.length / 3);
      for (const i of held) picked[i] = 1;
      assert.ok(!rest.some(i => picked[i]), 'split surface in ' + context);
      if (mesh.name.startsWith('Sneaker ')) {
        panels++;
        continue;
      }
      heldCount += held.length;
      if (target.case) {
        assert.ok(held.every(i => mesh.position[i*3+2] < target.point[2] + .164), 'rear shoe in ' + context);
      }
      if (target.kind === 'keychain') {
        assert.ok(held.every(i => Math.abs(mesh.position[i*3] - target.point[0]) < .035 &&
          Math.abs(mesh.position[i*3+2] + 4.125) < .02), 'rack in ' + context);
      }
    }
    assert.equal(panels, target.case ? 2 : 0, target.id);
    assert.ok(heldCount >= 950 * 3, target.id);
  }
});
