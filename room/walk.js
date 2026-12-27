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
    const aisles = config.aisles.map(([x, z]) => ({ x, z }));
    const start = entrancePoint();
    const camera = { x: start.x, y: height, z: start.z, yaw: spawn.yaw, pitch: spawn.pitch };
    const keys = new Set();
    // Seats are the only legal exceptions to floor collision. Always approach
    // and exit through the same clear spot, even if a flight is interrupted.
    const seats = {
      chair: { x:2.96, z:-3.05, y:1.22, yaw:.035, pitch:-.18, aisle:{ x:2.96, z:-2.27 } },
      bed: { x:1.03, z:-2.39, y:1.36, yaw:2.83, pitch:-.18, aisle:{ x:1.03, z:-1.78 } }
    };
    let seat = null, pose = null;
    function sit(id, reduced) {
      if (seat || !Object.hasOwn(seats,id)) return false;
      const target = seats[id];
      if (!glide(target.aisle, target.yaw, -.08, null, false)) return false;
      flight.seat = id;
      if (reduced) advance(0,true);
      return true;
    }
    function stand(reduced) {
      if (!seat) return false;
      // Another tap or a new destination can arrive during the same rise.
      // Keep the aisle approach, replacing only the queued destination.
      if (pose?.rising) {
        finish();
        if (reduced) settle(0,true);
        return true;
      }
      cancel();
      pose = { target: { ...seats[seat].aisle, y:height, pitch:-.13, yaw:camera.yaw },
        from: {...camera}, time:0, rising:true };
      if (reduced) settle(0,true);
      return true;
    }
    function settle(dt,reduced) {
      pose.time += dt;
      const t = reduced ? 1 : Math.min(1,pose.time/.72);
      for (const k of ['x','z','y','pitch']) {
        const f = k === 'y' ? (pose.rising ? Math.min(1,t*1.5) : Math.max(0,1.5*t-.5)) : t;
        camera[k] = pose.from[k]+(pose.target[k]-pose.from[k])*f*f*(3-2*f);
      }
      if (t >= 1) {
        if (pose.rising) seat = null;
        pose = null;
      }
    }
    let flight = null, destination = 'entrance', look = null, forward = 0, right = 0, turn = 0, tilt = 0;

    function entrancePoint() {
      // The coats occupy the usual start when shut. Keep the same view from
      // the nearest aisle, where there is also space to reopen the door.
      if (canStand(spawn.x, spawn.z)) return spawn;
      return aisles.reduce((a, b) => distance(a, spawn) < distance(b, spawn) ? a : b);
    }

    function hitsDoor(x, z, east, north, pad) {
      const dx = x - door.hinge[0], dy = -z - door.hinge[1];
      const u = dx * east + dy * north, v = dy * east - dx * north;
      return (u > -pad && u < door.width + pad && Math.abs(v) < .019 + pad) ||
        (u > -.03 - pad && u < door.width + .03 + pad && v > -.38 - pad && v < .01 + pad);
    }

    // Pure preflight in degrees. Keep the visitor in place during an accepted
    // swing and update door.angle and door.direction together on each frame.
    function canSwing(toAngle) {
      if (!Number.isFinite(toAngle) || toAngle < 0 || toAngle > 90) return false;
      const delta = toAngle - door.angle, count = Math.max(1, Math.ceil(Math.abs(delta) * 2));
      // Cover even a grazing contact between samples. In door coordinates
      // the visitor moves along an arc of this radius about the hinge.
      const r = Math.hypot(camera.x - door.hinge[0], -camera.z - door.hinge[1]);
      const pad = radius + r * Math.abs(delta) * Math.PI / (360 * count);
      for (let i = 0; i <= count; i++) {
        const a = (door.angle + delta * i / count) * Math.PI / 180;
        if (hitsDoor(camera.x, camera.z, -Math.cos(a), Math.sin(a), pad)) return false;
      }
      return true;
    }

    function canStand(x, z) {
      // Use the union of the rooms so the camera can cross each threshold.
      for (const [dx, dz] of rim) {
        if (!bounds.some(b => x + dx >= b.minX && x + dx <= b.maxX && z + dz >= b.minZ && z + dz <= b.maxZ)) return false;
      }
      if (hitsDoor(x, z, door.direction[0], door.direction[1], radius)) return false;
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
    // gap between the desk and the closet. Reuse links until the leaf moves.
    const links = new Map();
    let linkAngle = door.angle;
    function route(start, end) {
      if (clear(start, end)) return [start, end];
      if (linkAngle !== door.angle) { links.clear(); linkAngle = door.angle; }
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
      if (pose) settle(0,true);
      finish(); look = null; keys.clear();
      forward = right = turn = tilt = 0;
    }

    function glide(end, yaw, pitch, id, reduced, maxLength = Infinity) {
      if (!canStand(end.x, end.z)) return false;
      const start = seat ? seats[seat].aisle : { x:camera.x, z:camera.z };
      const path = route(start, end);
      if (!path || (Number.isFinite(maxLength) && path.slice(1).reduce((sum, p, i) => sum + distance(path[i], p), 0) > maxLength)) return false;
      if (seat) stand(reduced);
      const points = smooth(path), lengths = [0];
      for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1] + distance(points[i - 1], points[i]));
      const length = lengths[lengths.length - 1], angle = shortTurn(yaw - camera.yaw);
      if (!pose) cancel();
      flight = { points, lengths, length, angle, id, elapsed: 0,
        yaw: camera.yaw, pitch: pose ? pose.target.pitch : camera.pitch, tilt: pitch - (pose ? pose.target.pitch : camera.pitch),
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
      if (t === 1) {
        finish(true);
        if (f.seat) {
          seat = f.seat;
          pose = {target:seats[seat], from:{...camera}, time:0};
          if (reduced) settle(0,true);
        }
      }
    }
    function goTo(id, portrait, reduced) {
      if (id === 'entrance') return glide(entrancePoint(), portrait ? spawn.portraitYaw : spawn.yaw, spawn.pitch, id, reduced);
      if (!Object.hasOwn(stops, id)) return false;
      const preset = stops[id], stop = portrait && preset.portrait ? preset.portrait : preset;
      const [x, y, z] = stop.aim;
      const dx = x - stop.x, dz = z - stop.z;
      return glide(stop, Math.atan2(dx, -dz), Math.atan2(y - height, Math.hypot(dx, dz)), id, reduced);
    }
    function walkTo(direction, reduced) {
      if (seat) return direction[1] < -.12 && stand(reduced);
      if (direction[1] >= -.12) return false;
      const t = -height / direction[1];
      const end = { x: camera.x + direction[0] * t, z: camera.z + direction[2] * t };
      // A tap close to a furniture edge should take us to the near side of
      // it. Never send a visitor on a detour because they touched a wall.
      const length = distance(camera, end);
      if (length > 7) return false;
      // A touch just beyond the desk corner can graze the clearance radius
      // even when the floor is visible. Allow a short bend through the aisle
      // on either approach, never a trip around a wall or through the desk.
      if (length > .04 && canStand(end.x, end.z) &&
          Math.min(camera.x, end.x) > 3.32 && Math.max(camera.x, end.x) < 5.49 &&
          Math.max(camera.z, end.z) < -2.5 && (end.x - 3.95)*(camera.x - 3.95) <= 0) {
        if (glide(end, camera.yaw, camera.pitch, null, reduced, length + .31)) return true;
      }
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
      const dx = point[0] - camera.x, dy = point[1] - camera.y, dz = point[2] - camera.z;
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
    function active() { return !!(pose || flight || look || keys.size || forward || right || turn || tilt); }
    function step(dt, reduced) {
      if (!active()) return false;
      if (pose) { settle(dt,reduced); return true; }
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
      if (seat && (forward || right)) { stand(reduced); return true; }
      const stepSize = dt * 1.28 / Math.max(1, Math.hypot(forward, right));
      const dx = stepSize * (Math.sin(camera.yaw) * forward + Math.cos(camera.yaw) * right);
      const dz = stepSize * (-Math.cos(camera.yaw) * forward + Math.sin(camera.yaw) * right);
      if (dx && canStand(camera.x + dx, camera.z)) camera.x += dx;
      if (dz && canStand(camera.x, camera.z + dz)) camera.z += dz;
      return true;
    }
    return { camera, sit, stand, get seated() { return seat; }, canStand, canSwing, goTo, walkTo, aim, cancel, drag, keyDown, keyUp, active, step,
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
