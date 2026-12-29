'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');

function fixture({ reduced = false, legacy = false } = {}) {
  function element() {
    const listeners = new Map(), classes = new Set();
    return {
      classList: { contains: name => classes.has(name), add: name => classes.add(name), remove: (...names) => names.forEach(name => classes.delete(name)) },
      addEventListener: (name, fn) => listeners.set(name, fn),
      removeEventListener: name => listeners.delete(name),
      fire: (name, event = {}) => listeners.get(name)?.(event),
    };
  }
  const root = element(), enter = legacy ? element() : null, window = element();
  const document = { ...element(), hidden: false, getElementById: id => id === 'experience' ? root : enter, querySelector: () => null };
  window.matchMedia = () => ({ matches: reduced });
  const timers = new Map();
  vm.runInNewContext(fs.readFileSync(require.resolve('../room/toy-feedback.js'), 'utf8'), {
    window, document, setTimeout: fn => { timers.set(1, fn); return 1; }, clearTimeout: id => timers.delete(id),
  });
  return { root, enter, window, document, timers, feedback: window.roomToyFeedback };
}

test('surface classification uses the rug bounds and explicit furniture support', () => {
  const classify = fixture().window.createToyFeedback.surfaceForStep;
  for (const support of ['bed', 'chair', 'desk']) assert.equal(classify({ support, x: 2, z: -1 }), support);
  for (const [x, z] of [[1.015, -2.22], [3.385, -.72], [2, -1]]) assert.equal(classify({ support: 'floor', x, z }), 'rug');
  for (const [x, z] of [[1.014, -1], [3.386, -1], [2, -2.221], [2, -.719]]) assert.equal(classify({ support: 'floor', x, z }), 'floor');
  assert.equal(classify(), 'floor');
  assert.equal(classify({ support: 'unknown' }), 'floor');
});

test('automatic entry waits for a real gesture after the room loads', () => {
  for (const type of ['click', 'keydown']) {
    const { root, document, feedback } = fixture();
    const target = type === 'keydown' ? document : root;
    target.fire(type, { isTrusted: true });
    assert.equal(feedback.state.entered, false);
    root.classList.add('entered');
    target.fire(type, { isTrusted: false });
    assert.equal(feedback.state.entered, false);
    target.fire(type, { isTrusted: true });
    assert.equal(feedback.state.entered, true);
    assert.equal(feedback.state.contextState, 'uninitialized'); // No Web Audio in this fixture.
    assert.equal(feedback.state.available, false);
  }
});

test('legacy entry remains supported and dispose removes automatic-entry listeners', () => {
  const old = fixture({ legacy: true });
  old.enter.fire('click');
  assert.equal(old.feedback.state.entered, true);
  const { root, document, feedback } = fixture();
  root.classList.add('entered');
  feedback.dispose();
  root.fire('click', { isTrusted: true });
  document.fire('keydown', { isTrusted: true });
  assert.equal(feedback.state.entered, false);
});

test('landing works without audio, respects reduced motion and clears on disposal', () => {
  for (const reduced of [false, true]) {
    const { root, window, feedback, timers } = fixture({ reduced });
    root.classList.add('entered');
    root.fire('click', { isTrusted: true });
    window.fire('room:land', { detail: { support: 'floor', x: 0, z: 0 } });
    assert.equal(root.classList.contains('toy-landing'), !reduced);
    assert.equal(timers.size, Number(!reduced));
    feedback.dispose();
    assert.equal(root.classList.contains('toy-landing'), false);
    assert.equal(timers.size, 0);
  }
});
