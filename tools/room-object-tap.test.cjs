const assert = require('node:assert/strict');
const { test } = require('node:test');
const { buildTargets, selectTarget, tappedTarget } = require('../room/object-play.js');

function ray(x = 0, focalLength = 280) {
  return { origin: [x, 1.55, 0], direction: [0, 0, -1], focalLength };
}

test('visible monitor across the room opens by tap without a persistent cue', () => {
  const [monitor] = buildTargets([{
    name: 'Runtime | Monitor screen', min: [-.4, 1.35, -3.25], max: [.4, 1.65, -3.2]
  }]);
  const center = { position: ray().origin, loaded: true, yaw: 0, pitch: 0 };
  assert.equal(selectTarget(center, [monitor]), null);
  assert.equal(tappedTarget(ray(.3), [monitor]).id, 'desk-monitor');
  assert.equal(tappedTarget(ray(.3), [monitor], () => false), null);
  assert.equal(tappedTarget(ray(.5), [monitor]), null);
  assert.equal(tappedTarget({ ...ray(), direction: [0, -1, 0] }, [monitor]), null);
});

test('a tap between small figures picks the closest visible one within a screen-space radius', () => {
  const targets = buildTargets([{ name: 'Passage collector pegboard' }]);
  const [a, b] = targets;
  // Look level with the first row. The gap between adjacent boxes is 2 mm.
  const gap = (a.bounds.max[0] + b.bounds.min[0]) / 2;
  const tap = ray(gap + .0005);
  tap.origin[1] = a.point[1];
  assert.equal(tappedTarget(tap, targets).id, b.id);
  assert.equal(tappedTarget(tap, targets.slice().reverse()).id, b.id);
  assert.equal(tappedTarget(tap, targets, (hit, item) => item === a).id, a.id);
  assert.equal(tappedTarget(tap, targets, () => false), null);
  assert.equal(tappedTarget({ ...tap, focalLength: 4000 }, targets), null);
  assert.equal(tappedTarget({ ...tap, direction: [0, 0, 1] }, targets), null);
});

test('direct figure hits take precedence over a neighbouring figure in the touch radius', () => {
  const [a, b] = buildTargets([{ name: 'Passage collector pegboard' }]);
  const tap = ray(a.bounds.max[0] - .001);
  tap.origin[1] = a.point[1];
  assert.equal(tappedTarget(tap, [b, a]).id, a.id);
  // The viewer is behind the display. Never choose a back-facing figure.
  tap.origin[2] = -4.6;
  tap.direction = [0, 0, 1];
  assert.equal(tappedTarget(tap, [b, a]), null);
});

test('a nearer movable object blocks both direct hits and forgiving taps on a shelf behind it', () => {
  const targets = buildTargets([{ name: 'Passage collector pegboard' }]);
  const [a,b] = targets;
  for (const x of [a.point[0], (a.bounds.max[0]+b.bounds.min[0])/2]) {
    const tap = ray(x);
    tap.origin[1] = a.point[1];
    assert.ok(tappedTarget(tap,targets));
    assert.equal(tappedTarget({...tap,maxDistance:1.4},targets),null);
  }
});
