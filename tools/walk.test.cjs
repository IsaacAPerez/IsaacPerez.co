const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const context = { window: {} };
for (const file of ['plan.js', 'room-config.js', 'walk.js'])
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../room', file), 'utf8'), context);
const { RoomWalk, ROOM_CONFIG: config } = context.window;
const stops = ['entrance', 'desk', 'bed', 'printer', 'sneakers', 'closet'];
const make = (events = []) => RoomWalk.create(config,
  id => events.push(['destination', id]), id => events.push(['travel', id]));

function follow(walk, fps = 60) {
  const { camera } = walk;
  for (let frame = 0; frame < fps * 6 && walk.active(); frame++) {
    const { x, z, yaw } = camera;
    walk.step(1 / fps, false);
    assert.equal(camera.y, 1.55);
    assert.ok(walk.canStand(camera.x, camera.z), 'travel crossed a wall or furniture');
    assert.ok(Math.hypot(camera.x - x, camera.z - z) < 3 / fps, 'camera position jumped');
    assert.ok(Math.abs(camera.yaw - yaw) < 3 / fps, 'camera spun at an angle wrap');
  }
  assert.ok(!walk.active());
}

test('every pair of guided views connects at eye level at both render rates', () => {
  const walk = make();
  for (const fps of [30, 60]) for (const source of stops) for (const target of stops) {
    assert.ok(walk.goTo(source, false, true));
    assert.ok(walk.goTo(target, false, false));
    follow(walk, fps);
    assert.equal(walk.destination, target);
    const stop = target === 'entrance' ? config.spawn : config.stops[target];
    assert.ok(Math.hypot(walk.camera.x - stop.x, walk.camera.z - stop.z) < .001);
  }
});

test('return to the entrance through the bathroom passage and from tight corners', () => {
  const walk = make();
  for (const [x, z] of [[6.25, -4.41], [.45, -1.06], ...config.aisles]) {
    assert.ok(walk.canStand(x, z));
    Object.assign(walk.camera, { x, z });
    assert.ok(walk.goTo('entrance', true, false));
    follow(walk);
    assert.equal(walk.destination, 'entrance');
    assert.ok(Math.abs(walk.camera.yaw - config.spawn.portraitYaw) < .001);
  }
});

test('actions interrupt a glide and reduced motion skips interpolation, even mid-trip', () => {
  const events = [], walk = make(events);
  assert.ok(!walk.goTo('toy') && !walk.goTo('overview') && !walk.goTo('constructor'));
  walk.goTo('sneakers', false, false);
  walk.step(.03, false);
  walk.drag(.1, .2);
  assert.deepEqual(events, [['travel', 'sneakers'], ['destination', null], ['travel', null]]);
  const { x, z, yaw } = walk.camera;
  walk.step(.03, true);
  assert.ok(!walk.active());
  assert.equal(walk.camera.yaw, yaw - .1);
  assert.equal(walk.camera.x, x);
  assert.equal(walk.camera.z, z);
  assert.ok(walk.goTo('desk', false, true));
  assert.equal(walk.destination, 'desk');
  assert.ok(!walk.active());
  walk.goTo('bed', false, false);
  walk.step(.03, true);
  assert.equal(walk.destination, 'bed');
  assert.ok(!walk.active());
});

test('touch projection puts the visitor on the corresponding floor point, never in furniture', () => {
  const walk = make();
  const { x, y, z, yaw } = walk.camera;
  const ray = RoomWalk.ray(walk.camera, 0, 230, 310);
  assert.ok(Math.abs(Math.hypot(...ray) - 1) < 1e-8);
  assert.ok(!walk.walkTo(RoomWalk.ray(walk.camera, 0, -100, 310), true));
  assert.ok(walk.walkTo(ray, false));
  follow(walk);
  assert.ok(Math.abs(walk.camera.x - (x - y * ray[0] / ray[1])) < .001);
  assert.ok(Math.abs(walk.camera.z - (z - y * ray[2] / ray[1])) < .001);
  assert.equal(walk.camera.yaw, yaw);
  assert.equal(walk.destination, null);
  assert.ok(!walk.canStand(1, -3) && !walk.canStand(3, -3) && !walk.canStand(3.75, -.78));
});

test('keyboard motion accelerates and settles without entering the chair', () => {
  const walk = make();
  walk.goTo('desk', false, true);
  walk.keyDown('arrowup');
  const start = walk.camera.z;
  walk.step(1 / 60, false);
  const first = start - walk.camera.z;
  assert.ok(first > 0 && first < .01);
  for (let i = 0; i < 90; i++) walk.step(1 / 60, false);
  assert.ok(walk.camera.z > -2.6 && walk.camera.z < -2.5);
  walk.keyUp('arrowup');
  follow(walk);
  const yaw = walk.camera.yaw;
  walk.keyDown('arrowright');
  walk.step(.04, true);
  walk.keyUp('arrowright');
  walk.step(.04, true);
  assert.ok(walk.camera.yaw > yaw && !walk.active());
});
