(function () {
  'use strict';

  // All movement shares the same eye, floor and collision envelope. Work in
  // metres in the room's XZ plane, with negative Z facing the desk.
  const height = 1.55, radius = .10;
  const rim = Array.from({ length: 16 }, (_, i) => [Math.cos(i * Math.PI / 8) * radius, Math.sin(i * Math.PI / 8) * radius]);
  const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const lerp = (a, b, t) => ({ x: a.x + t * (b.x - a.x), z: a.z + t * (b.z - a.z) });
  const clampPitch = a => Math.max(-1.4, Math.min(1.4, a));
  const shortTurn = a => Math.atan2(Math.sin(a), Math.cos(a));

  function create(config, arrive, travel) {
    const { spawn, stops, entranceDoor: door, bounds, obstacles } = config;
    const camera = { x: spawn.x, y: height, z: spawn.z, yaw: spawn.yaw, pitch: spawn.pitch };
    const aisles = config.aisles.map(([x, z]) => ({ x, z }));
    const keys = new Set();
    let flight = null, destination = 'entrance', look = null, forward = 0, right = 0, turn = 0, tilt = 0;

    function canStand(x, z) {
      // Use the union of the rooms so the camera can cross each threshold.
      for (const [dx, dz] of rim) {
        if (!bounds.some(b => x + dx >= b.minX && x + dx <= b.maxX && z + dz >= b.minZ && z + dz <= b.maxZ)) return false;
      }
      // The entrance leaf and the hooks behind it are at an angle.
      const d = door.direction, dx = x - door.hinge[0], dy = -z - door.hinge[1];
      const u = dx * d[0] + dy * d[1], v = dx * -d[1] + dy * d[0];
      if (u > -radius && u < door.width + radius && Math.abs(v) < .019 + radius) return false;
      if (u > -.03 - radius && u < door.width + .03 + radius && v > -.38 - radius && v < .01 + radius) return false;
      for (const box of obstacles) {
        if (box.name === 'Open entrance door' || box.minY >= height + .10 || box.maxY <= .04) continue;
        const rx = Math.max(box.minX - x, 0, x - box.maxX), rz = Math.max(box.minZ - z, 0, z - box.maxZ);
        if (rx * rx + rz * rz < radius * radius) return false;
      }
      return true;
    }

    function clear(a, b) {
      const n = Math.ceil(distance(a, b) / .012);
      for (let i = 1; i < n; i++) {
        const p = lerp(a, b, i / n);
        if (!canStand(p.x, p.z)) return false;
      }
      return true;
    }

    // Almost every move is a straight shot. For a blocked path, find the
    // shortest chain of mutually visible aisle points, including the narrow
    // gap between the desk and the closet. Cache static links across taps.
    const links = new Map();
    function route(start, end) {
      if (clear(start, end)) return [start, end];
      const nodes = [start, end, ...aisles];
      const costs = nodes.map(() => Infinity), previous = [], visited = new Set();
      costs[0] = 0;
      while (true) {
        let current;
        for (let i = 0; i < nodes.length; i++) {
          if (!visited.has(i) && costs[i] < (costs[current] ?? Infinity)) current = i;
        }
        if (current === undefined) return null;
        if (current === 1) break;
        visited.add(current);
        for (let i = 1; i < nodes.length; i++) {
          if (visited.has(i)) continue;
          const a = nodes[current], b = nodes[i], cost = costs[current] + distance(a, b);
          if (cost >= costs[i]) continue;
          const key = Math.min(i, current) * nodes.length + Math.max(i, current);
          const open = links.get(key) ?? clear(a, b);
          if (i > 1 && current > 1) links.set(key, open);
          if (open) { costs[i] = cost; previous[i] = current; }
        }
      }
      const path = [end];
      for (let i = previous[1]; i !== undefined; i = previous[i]) path.unshift(nodes[i]);
      return path;
    }

    // Fillet a corner only where the complete bend stays walkable. Sample by
    // distance later, so short segments never create a burst of speed.
    function smooth(path) {
      const points = [path[0]];
      for (let i = 1; i < path.length - 1; i++) {
        const [a, b, c] = path.slice(i - 1, i + 2);
        const cut = Math.min(.32, .45 * distance(a, b), .45 * distance(b, c));
        if (!cut) continue;
        const left = lerp(b, a, cut / distance(a, b)), right = lerp(b, c, cut / distance(b, c));
        const bend = Array.from({ length: 13 }, (_, j) => {
          const t = j / 12;
          return lerp(lerp(left, b, t), lerp(b, right, t), t);
        });
        if (bend.every((p, j) => canStand(p.x, p.z) && (!j || clear(bend[j - 1], p)))) points.push(...bend);
        else points.push(b);
      }
      points.push(path[path.length - 1]);
      return points;
    }

    function mark(id) {
      if (destination !== id) { destination = id; arrive(id); }
    }
    function finish(arrived = false) {
      const guided = flight && flight.id;
      flight = null;
      if (guided && arrived) mark(guided);
      if (guided) travel(null);
    }
    function cancel() {
      finish(); look = null; keys.clear();
      forward = right = turn = tilt = 0;
    }

    function glide(end, yaw, pitch, id, reduced) {
      if (!canStand(end.x, end.z)) return false;
      const path = route({ x: camera.x, z: camera.z }, end);
      if (!path) return false;
      const points = smooth(path), lengths = [0];
      for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1] + distance(points[i - 1], points[i]));
      const length = lengths[lengths.length - 1], angle = shortTurn(yaw - camera.yaw);
      cancel();
      flight = { points, lengths, length, angle, id, elapsed: 0,
        yaw: camera.yaw, pitch: camera.pitch, tilt: pitch - camera.pitch,
        duration: Math.max(.42, .34 + length * .52, .30 + Math.hypot(angle, pitch - camera.pitch) * .54) };
      if (id) travel(id);
      mark(null);
      if (reduced) advance(0, true);
      return true;
    }
    function advance(dt, reduced) {
      const f = flight;
      f.elapsed += dt;
      const t = reduced ? 1 : Math.min(1, f.elapsed / f.duration);
      const ease = t * t * (3 - 2 * t), at = f.length * ease;
      let i = 1;
      while (i + 1 < f.points.length && f.lengths[i] < at) i++;
      const p = lerp(f.points[i - 1], f.points[i], (at - f.lengths[i - 1]) / (f.lengths[i] - f.lengths[i - 1] || 1));
      if (!canStand(p.x, p.z)) { cancel(); return; }
      camera.x = p.x; camera.z = p.z;
      camera.yaw = f.yaw + f.angle * ease;
      camera.pitch = f.pitch + f.tilt * ease;
      if (t === 1) finish(true);
    }
    function goTo(id, portrait, reduced) {
      if (id === 'entrance') return glide(spawn, portrait ? spawn.portraitYaw : spawn.yaw, spawn.pitch, id, reduced);
      if (!Object.hasOwn(stops, id)) return false;
      const stop = stops[id], [x, y, z] = stop.aim;
      const dx = x - stop.x, dz = z - stop.z;
      return glide(stop, Math.atan2(dx, -dz), Math.atan2(y - height, Math.hypot(dx, dz)), id, reduced);
    }
    function walkTo(direction, reduced) {
      if (direction[1] >= -.12) return false;
      const t = -height / direction[1];
      const end = { x: camera.x + direction[0] * t, z: camera.z + direction[2] * t };
      // A tap close to a furniture edge should take us to the near side of
      // it. Never send a visitor on a detour because they touched a wall.
      const length = distance(camera, end);
      if (length > 7) return false;
      let safe = camera;
      const n = Math.ceil(length / .025);
      for (let i = 1; i <= n; i++) {
        const p = lerp(camera, end, i / n);
        if (!canStand(p.x, p.z)) break;
        safe = p;
      }
      if (distance(safe, end) > .65 || distance(safe, camera) < .04) return false;
      return glide(safe, camera.yaw, camera.pitch, null, reduced);
    }
    function aim(point) {
      const dx = point[0] - camera.x, dy = point[1] - height, dz = point[2] - camera.z;
      if (Math.hypot(dx, dz) < .05) return false;
      cancel(); mark(null);
      camera.yaw = Math.atan2(dx, -dz); camera.pitch = clampPitch(Math.atan2(dy, Math.hypot(dx, dz)));
      return true;
    }
    function drag(dx, dy) {
      finish(); mark(null);
      if (!look) look = { yaw: camera.yaw, pitch: camera.pitch };
      look.yaw -= dx; look.pitch = clampPitch(look.pitch + dy);
    }
    function keyDown(key) { finish(); mark(null); keys.add(key); }
    function keyUp(key) { keys.delete(key); }
    function active() { return !!(flight || look || keys.size || forward || right || turn || tilt); }
    function step(dt, reduced) {
      if (!active()) return false;
      if (flight) { advance(dt, reduced); return true; }
      if (look) {
        // Exponential follow-through independent of refresh rate.
        const blend = reduced ? 1 : 1 - Math.exp(-dt / .045);
        camera.yaw += blend * (look.yaw - camera.yaw);
        camera.pitch += blend * (look.pitch - camera.pitch);
        if (Math.abs(look.yaw - camera.yaw) + Math.abs(look.pitch - camera.pitch) < .0002) {
          Object.assign(camera, look); look = null;
        }
      }
      const held = (...codes) => Number(codes.some(code => keys.has(code)));
      const approach = (speed, input) => {
        const v = reduced ? input : input + (speed - input) * Math.exp(-dt / (input ? .09 : .065));
        return Math.abs(v) < .001 ? 0 : v;
      };
      forward = approach(forward, held('w', 'arrowup') - held('s', 'arrowdown'));
      right = approach(right, held('d') - held('a'));
      turn = approach(turn, held('arrowright') - held('arrowleft'));
      tilt = approach(tilt, held('pageup') - held('pagedown'));
      if (!look) {
        camera.yaw += turn * dt * 1.65;
        camera.pitch = clampPitch(camera.pitch + tilt * dt * 1.15);
      }
      const stepSize = dt * 1.28 / Math.max(1, Math.hypot(forward, right));
      const dx = stepSize * (Math.sin(camera.yaw) * forward + Math.cos(camera.yaw) * right);
      const dz = stepSize * (-Math.cos(camera.yaw) * forward + Math.sin(camera.yaw) * right);
      if (dx && canStand(camera.x + dx, camera.z)) camera.x += dx;
      if (dz && canStand(camera.x, camera.z + dz)) camera.z += dz;
      return true;
    }
    return { camera, canStand, goTo, walkTo, aim, cancel, drag, keyDown, keyUp, active, step,
      get destination() { return destination; } };
  }

  // Invert the lens projection in CSS pixels for both inspection and walking.
  function ray(camera, x, y, focalLength) {
    const sy = Math.sin(camera.yaw), cy = Math.cos(camera.yaw);
    const sp = Math.sin(camera.pitch), cp = Math.cos(camera.pitch);
    const lx = x / focalLength, ly = -y / focalLength;
    const len = Math.hypot(lx, ly, 1);
    return [(lx * cy + sy * (cp - ly * sp)) / len, (ly * cp + sp) / len, (lx * sy - cy * (cp - ly * sp)) / len];
  }
  window.RoomWalk = Object.freeze({ create, ray });
}());
