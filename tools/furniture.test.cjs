const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

// State and interaction contracts run without a GL context or model download.
function room() {
  const noop = () => {};
  const ctx = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }) }, {
    get: (obj,key) => obj[key] ?? noop
  });
  const sandbox = { window: {}, document: { createElement: () => ({ getContext: () => ctx }) } };
  for (const src of ['plan','room-config','furniture'])
    vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../room',src+'.js'),'utf8'), sandbox);
  const api = {
    config:sandbox.window.ROOM_CONFIG, camera:{x:2.8,z:-2}, desk:{initial:.998,height:.998},
    gl:new Proxy({}, {get:()=>noop}), meshes:[], nodeMatrix:()=>new Float32Array(16),
    place:noop, multiply:m=>m, rotationY:noop, box:()=>({bounds:{min:[],max:[]}}),
    doors:{state:{right:false,open:true,offset:0},moving:false},
    canSwing:()=>true, toggleDoor:()=>{ api.doors.state.open=false; return api.doors.moving=true; },
    sit:id=>api.seat=id, seated:()=>api.seat
  };
  const f = sandbox.window.RoomFurniture(api);
  const tap = id=>f.targets().find(target=>target.id===id).act();
  f.step(0,true);
  return { api,f,tap };
}

test('the chair rolls back under the visitor and releases its aisle', () => {
  const {api,f,tap}=room();
  const chair=api.config.obstacles.find(o=>o.name==='Chair'), original=chair.maxZ;
  tap('chair'); f.step(.31,false);
  assert.ok(f.travel()>0 && f.travel()<.21);
  assert.equal(chair.maxZ,original+f.travel());
  tap('chair'); f.step(0,true);
  assert.equal(api.seat,'chair');
  assert.equal(chair.maxZ,original);
  assert.ok(!f.targets().some(t=>t.id==='chair'));
});

test('right-side drawers respect door swing, wait for clearance and retire behind glass', () => {
  const {api,f,tap}=room();
  api.canSwing=()=>false; tap('drawer-1'); f.step(0,true);
  assert.equal(f.state().drawers[0],0);
  assert.equal(api.doors.state.open,true);
  api.canSwing=()=>true; tap('drawer-1'); f.step(0,true);
  assert.equal(f.state().drawers[0],0);
  assert.equal(api.doors.state.open,false);
  api.doors.moving=false;
  for(let i=1;i<=5;i++){
    if (i>1) tap('drawer-'+i);
    f.step(0,true);
    assert.equal(f.state().drawers[i-1],1);
    assert.equal(f.state().drawers.filter(Boolean).length,1);
  }
  Object.assign(api.doors.state,{right:true,offset:1.19}); f.step(0,true);
  assert.ok(!f.state().drawers.some(Boolean));
  assert.ok(!f.targets().some(t=>t.id.startsWith('drawer-')));
});

test('a second device waits for the first to stow and reduced motion settles immediately', () => {
  const {api,f,tap}=room();
  tap('laptop'); f.step(.53,false);
  assert.equal(f.state().progress,.5);
  tap('ipad'); f.step(.265,false);
  assert.equal(f.state().device,'laptop');
  assert.equal(f.state().progress,.25);
  api.desk.height=.748; f.step(0,true);
  assert.equal(f.state().device,'ipad');
  assert.equal(f.state().progress,1);
  tap('notebook'); f.step(0,true);
  assert.equal(f.state().device,'notebook');
  tap('keyboard'); f.step(0,true);
  assert.equal(f.state().greeting,'Hello, world.');
  tap('notebook'); f.step(0,true);
  assert.equal(f.state().device,null);
});
