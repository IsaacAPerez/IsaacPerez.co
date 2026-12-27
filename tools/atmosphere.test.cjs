const assert = require('node:assert/strict');
const { test } = require('node:test');
const { month, sky } = require('../room/atmosphere.js');

test('local wall calendar covers leap years, Monday starts and six-week months', () => {
  assert.deepEqual(month(new Date(2024,1,29)),{name:'February 2024',start:3,count:29,today:29});
  assert.equal(month(new Date(2026,5,1)).start,0);
  const end=month(new Date(2026,2,31));
  assert.equal(Math.ceil((end.start+end.count)/7),6);
  assert.equal(month(new Date(2027,1,1)).count,28);
});

test('automatic illumination is bounded, gradual, and uses warmer lamps after dusk', () => {
  let last=sky(0);
  for (let minute=1; minute<=1440; minute++) {
    const next=sky(minute/60);
    for (const [name,value] of Object.entries(next)) {
      assert.ok(value>=0 && value<=1,name);
      assert.ok(Math.abs(value-last[name])<.01,name);
    }
    last=next;
  }
  assert.ok(sky(13).daylight>sky(7).daylight);
  assert.ok(sky(13).slope>sky(17).slope);
  assert.ok(sky(19).warmth>sky(13).warmth);
  assert.ok(sky(23).lamps>sky(13).lamps);
});
