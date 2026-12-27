const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const context = { window: {} };
for (const file of ['plan.js', 'room-config.js', 'walk.js'])
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../room', file), 'utf8'), context);
const { RoomWalk, ROOM_CONFIG: config } = context.window;
const stops = ['entrance', 'desk', 'bed', 'printer', 'sneakers', 'closet', 'bathroom'];
const make = (events = []) => RoomWalk.create(config,
  id => events.push(['destination', id]), id => events.push(['travel', id]));

function setDoor(door, angle) {
  const a = angle * Math.PI / 180;
  door.angle = angle;
  door.direction[0] = -Math.cos(a);
  door.direction[1] = Math.sin(a);
}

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

test('the entrance checks the entire swing in both directions without changing the pose', () => {
  const room = structuredClone(config), door = room.entranceDoor;
  const walk = RoomWalk.create(room, () => {}, () => {});
  const open = door.angle;
  assert.ok(walk.canStand(walk.camera.x, walk.camera.z));
  assert.ok(!walk.canSwing(0), 'the visitor starts inside the sweep');
  assert.ok(walk.canSwing(open));
  // This spot clears both endpoints, but the middle of the arc crosses it.
  const x = 3.324, z = -1.05;
  Object.assign(walk.camera, { x, z });
  assert.ok(walk.canStand(x, z));
  assert.ok(!walk.canSwing(0));
  assert.equal(door.angle, open);
  assert.deepEqual([walk.camera.x, walk.camera.z], [x, z]);
  setDoor(door, 0);
  assert.ok(walk.canStand(x, z));
  assert.ok(!walk.canSwing(open));
  setDoor(door, open / 2);
  assert.ok(!walk.canStand(x, z));
});

test('closing the entrance clears the closet approach and keeps guided views accessible', () => {
  const room = structuredClone(config), door = room.entranceDoor;
  const walk = RoomWalk.create(room, () => {}, () => {});
  const open = door.angle;
  assert.ok(!walk.canStand(3.75, -1.2));
  assert.ok(walk.goTo('closet', false, false));
  follow(walk);
  assert.ok(walk.canSwing(0));
  for (let angle = open; angle >= 0; angle--) {
    setDoor(door, angle);
    assert.ok(walk.canStand(walk.camera.x, walk.camera.z));
  }
  assert.ok(walk.canStand(3.75, -1.2));
  assert.ok(!walk.canStand(room.spawn.x, room.spawn.z));
  const start = RoomWalk.create(room, () => {}, () => {}).camera;
  assert.ok(walk.canStand(start.x, start.z));
  for (const [x, z] of [[3.75, -1.2], [6.25, -4.41]]) {
    Object.assign(walk.camera, { x, z });
    assert.ok(walk.goTo('entrance', true, false));
    follow(walk);
    assert.equal(walk.destination, 'entrance');
    assert.ok(Math.hypot(walk.camera.x - start.x, walk.camera.z - start.z) < .001);
    assert.ok(Math.abs(walk.camera.yaw - room.spawn.portraitYaw) < .001);
    assert.ok(walk.canSwing(open));
  }
  for (const id of stops) {
    assert.ok(walk.goTo(id, false, false));
    follow(walk, 30);
    assert.equal(walk.destination, id);
  }
  setDoor(door, open);
  assert.ok(walk.goTo('entrance', false, true));
  assert.ok(Math.hypot(walk.camera.x - room.spawn.x, walk.camera.z - room.spawn.z) < .001);
});

test('the portrait closet view stays outside the swing and connects to every stop', () => {
  const room = structuredClone(config), door = room.entranceDoor, open = door.angle;
  const stop = room.stops.closet.portrait;
  const walk = RoomWalk.create(room, () => {}, () => {});
  for (const angle of [open, 0]) {
    setDoor(door, angle);
    for (const source of stops) {
      assert.ok(walk.goTo(source, true, true));
      assert.ok(walk.goTo('closet', true, false));
      follow(walk, 30);
      assert.equal(walk.destination, 'closet');
      const { x, y, z } = walk.camera;
      assert.ok(Math.hypot(x - stop.x, z - stop.z) < .001);
      const ray = RoomWalk.ray(walk.camera, 0, 0, 1);
      const delta = [stop.aim[0] - x, stop.aim[1] - y, stop.aim[2] - z];
      assert.ok(ray.every((r, i) => Math.abs(r - delta[i] / Math.hypot(...delta)) < .001));
      assert.ok(walk.canSwing(angle === open ? 0 : open));
    }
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

test('floor taps round the right desk corner in either direction without clipping', () => {
  for (const fps of [30, 60]) {
    const walk = make(), c = walk.camera;
    Object.assign(c, { x: 3.65, z: -3.33 });
    for (const [x,z] of [[4.26,-3.81],[3.65,-3.33],[4.57,-3.71],[3.67,-3.318]]) {
      const yaw = c.yaw;
      assert.ok(walk.walkTo([x-c.x, -c.y, z-c.z], false));
      follow(walk, fps);
      assert.ok(Math.hypot(c.x-x, c.z-z) < .001);
      assert.equal(c.yaw, yaw);
    }
  }
});

test('both seats lower the eye smoothly and use a clear aisle to stand or visit another stop', () => {
  const walk = make();
  for (const [id, eye] of [['chair',1.22],['bed',1.36]]) {
    for (const reduced of [false,true]) {
      assert.ok(walk.sit(id,reduced));
      if (reduced) assert.ok(!walk.active());
      for (let frame=0; walk.active() && frame<300; frame++) {
        const y=walk.camera.y;
        walk.step(1/30,false);
        assert.ok(y>=walk.camera.y && y-walk.camera.y<.04);
      }
      assert.equal(walk.seated,id);
      assert.equal(walk.camera.y,eye);
      assert.equal(walk.sit(id,true),false);
      assert.ok(walk.goTo('bathroom',true,reduced));
      for (let frame=0; walk.seated && walk.active() && frame<30; frame++) walk.step(1/30,false);
      assert.ok(!walk.seated);
      assert.equal(walk.camera.y,1.55);
      assert.ok(walk.canStand(walk.camera.x,walk.camera.z));
      follow(walk);
      assert.equal(walk.destination,'bathroom');
      assert.ok(walk.sit(id,true));
      assert.ok(walk.walkTo([0,-1,0],true));
      assert.equal(walk.seated,null);
      assert.equal(walk.camera.y,1.55);
    }
  }
  assert.ok(!walk.sit('missing',true));
});

test('a second stand request or a new view can interrupt a rise', () => {
  for (const id of ['chair', 'bed']) {
    const walk=make();
    assert.ok(walk.sit(id,true));
    assert.ok(walk.stand(false));
    walk.step(.05,false);
    const y=walk.camera.y;
    assert.ok(walk.stand(false));
    assert.equal(walk.camera.y,y);
    assert.ok(walk.goTo('desk',true,false));
    walk.step(.05,false);
    assert.ok(walk.goTo('bathroom',true,false));
    for (let frame=0; walk.seated && frame<30; frame++) walk.step(1/30,false);
    follow(walk);
    assert.equal(walk.destination,'bathroom');
    assert.equal(walk.seated,null);
    assert.ok(walk.sit(id,true));
    assert.ok(walk.stand(false));
    walk.step(.1,false);
    walk.cancel();
    assert.equal(walk.seated,null);
    assert.equal(walk.camera.y,1.55);
    assert.ok(walk.canStand(walk.camera.x,walk.camera.z));
  }
});
