(function () {
  'use strict';

  // The leaf and the glass have independent tracks. Interpolate from the
  // current pose so a second tap can reverse either motion without a jump.
  function create(leaf, canSwing) {
    const open = leaf.angle;
    const swing = { value: open, target: open, extent: open, seconds: .79 };
    // The left edge starts at -3.180. Leave a reveal at the opposite jamb.
    const slide = { value: 0, target: 0, extent: 1.19, seconds: .87 };
    function toggle(id) {
      const track = id === 'door' ? swing : slide;
      const target = track.target ? 0 : track.extent;
      if (track === swing && !canSwing(target)) return false;
      track.start = track.value;
      track.target = target;
      track.time = 0;
      track.duration = track.seconds * Math.sqrt(Math.abs(target - track.start) / track.extent);
      return true;
    }
    function advance(track, dt, instant) {
      if (track.target === track.value) return false;
      track.time += dt;
      const t = instant ? 1 : Math.min(track.time / track.duration, 1);
      track.value = t === 1 ? track.target : track.start + (track.target - track.start) * t * t * (3 - 2 * t);
      return true;
    }
    function step(dt, instant, applyLeaf, applyGlass) {
      if (advance(swing, dt, instant)) {
        leaf.angle = swing.value;
        const radians = leaf.angle * Math.PI / 180;
        leaf.direction[0] = -Math.cos(radians);
        leaf.direction[1] = Math.sin(radians);
        applyLeaf(open - leaf.angle);
      }
      if (advance(slide, dt, instant)) applyGlass(slide.value);
    }
    return {
      toggle, step,
      get swinging() { return swing.value !== swing.target; },
      get moving() { return this.swinging || slide.value !== slide.target; },
      get state() { return { angle: leaf.angle, offset: slide.value, open: !!swing.target,
        right: !!slide.target, moving: this.moving }; },
    };
  }

  // Change basis from glTF world coordinates to the leaf's own frame.
  // A world-aligned box around an angled door would block taps on the glass.
  function local(point, leaf) {
    const x = point[0] - leaf.hinge[0], z = point[2] + leaf.hinge[1];
    const [east, north] = leaf.direction;
    return [x * east - z * north, point[1], x * north + z * east];
  }
  function pick(origin, target, leaf, parts, panel, rayBox) {
    const from = local(origin, leaf), to = local(target, leaf);
    const glass = rayBox(origin, target, panel.min, panel.max);
    let nearest = glass ?? Infinity, hit = glass === null ? null : 'mirror';
    for (const part of parts) {
      const t = rayBox(from, to, part.min, part.max);
      if (t !== null && t < nearest) { nearest = t; hit = 'door'; }
    }
    if (!hit) return null;
    return { id: hit, point: origin.map((v, i) => v + (target[i] - v) * nearest) };
  }
  window.RoomDoors = Object.freeze({ create, local, pick });
}());
