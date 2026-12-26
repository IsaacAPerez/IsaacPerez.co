const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const context = { window: {} };
for (const file of ['plan.js', 'room-config.js', 'walk.js', 'doors.js'])
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../room', file), 'utf8'), context);
const { ROOM_CONFIG, RoomWalk, RoomDoors } = context.window;
function setup() {
  const config = structuredClone(ROOM_CONFIG);
  const walk = RoomWalk.create(config, () => {}, () => {});
  const leaf = config.entranceDoor;
  return { walk, leaf, doors: RoomDoors.create(leaf, walk.canSwing) };
}
const noop = () => {};

test('a blocked swing leaves the door and mirror controls independent', () => {
  const { doors, walk, leaf } = setup();
  const initial = leaf.angle;
  assert.equal(doors.toggle('door'), false);
  assert.equal(doors.moving, false);
  assert.ok(doors.toggle('mirror'));
  let slide;
  doors.step(0, true, assert.fail, z => { slide = z; });
  assert.equal(leaf.angle, initial);
  assert.equal(slide, 1.19);
  assert.ok(walk.goTo('closet', true, true));
  assert.ok(doors.toggle('door'));
  doors.step(0, true, delta => assert.equal(delta, initial), assert.fail);
  assert.equal(leaf.angle, 0);
  assert.equal(doors.state.right, true);
  assert.equal(doors.moving, false);
});

test('the hinge, collision direction and mirror can reverse together without drift', () => {
  const { doors, walk, leaf } = setup();
  walk.goTo('closet', false, true);
  const initial = leaf.angle;
  for (let i = 0; i < 10; ++i) {
    assert.ok(doors.toggle('door'));
    assert.ok(doors.toggle('mirror'));
    doors.step(.25, false, delta => assert.equal(leaf.angle, initial - delta), noop);
    assert.ok(leaf.angle > 0 && leaf.angle < initial);
    const midway = doors.state;
    assert.ok(midway.offset > 0 && midway.offset < 1.19);
    const [east, north] = leaf.direction;
    const end = [leaf.hinge[0] + east * leaf.width, 1, -leaf.hinge[1] - north * leaf.width];
    const local = RoomDoors.local(end, leaf);
    assert.ok(Math.abs(local[0] - leaf.width) < 1e-6 && Math.abs(local[2]) < 1e-6);
    assert.ok(doors.toggle('mirror') && doors.toggle('door'));
    doors.step(0, false, noop, noop);
    assert.equal(doors.state.angle, midway.angle);
    assert.equal(doors.state.offset, midway.offset);
    for (let j = 0; j < 60; ++j) doors.step(1/60, false, noop, noop);
    assert.equal(leaf.angle, initial);
    assert.equal(doors.state.offset, 0);
    assert.equal(doors.moving, false);
  }
});

test('only the frontmost hit moves when the open door covers the mirror', () => {
  const { leaf } = setup();
  const panel = { min: [3.981, .04, -1.99], max: [4.028, 2.22, -.862] };
  const slab = { min: [0, .012, -.019], max: [.835, 2.132, .019] };
  const eye = [1.95, 1.55, -1.79], end = [4.5, 1, -.8];
  const hit = (glass, door) => RoomDoors.pick(eye, end, leaf, [slab], panel,
    (from, to, min) => min === panel.min ? glass : door);
  assert.equal(hit(.80, .65).id, 'door');
  assert.equal(hit(.80, null).id, 'mirror');
  assert.equal(hit(null, .65).id, 'door');
  assert.equal(hit(null, null), null);
});
