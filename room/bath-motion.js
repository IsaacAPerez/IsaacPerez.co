(function () {
  'use strict';

  // Reversible travel. A tap during motion starts the return from the current
  // position. The final pose always lands exactly on 0 or 1, including Reduce Motion.
  function track(seconds, update) {
    let progress = 0, goal = 0;
    return {
      get opening() { return !!goal; },
      get position() { return progress * progress * (3 - 2 * progress); },
      toggle() { goal = 1 - goal; },
      step(dt, reduced) {
        const distance = goal - progress;
        if (!distance) return false;
        progress = reduced || dt >= seconds * Math.abs(distance)
          ? goal : progress + Math.sign(distance) * dt / seconds;
        if (update) update(this.position);
        return progress !== goal;
      },
    };
  }

  function bathMotion(api) {
    const { meshes, camera, multiply, rotationY, nodeMatrix, place } = api;
    const parts = name => meshes.filter(m => m.name === 'Bath | ' + name);
    const leaves = [parts('Cabinet left'), parts('Cabinet right')];
    const handle = parts('Cold lever');
    const stream = parts('Running tap');
    for (const mesh of stream) {
      mesh.hidden = true;
      mesh.material.blend = true;
    }
    function rotate(group, x, z, degrees) {
      const matrix = multiply(rotationY(degrees, [x, 0, z]), nodeMatrix({translation: [-x, 0, -z]}));
      for (const mesh of group) place(mesh, matrix);
    }
    const cabinet = track(.69, amount => {
      rotate(leaves[0], 6.507, -4.628, -83 * amount);
      rotate(leaves[1], 6.507, -3.812, 83 * amount);
    });
    const curtain = track(.93);
    const faucet = track(.28, amount => rotate(handle, 6.95, -4.13, -62 * amount));
    let front = 0, tail = 0;
    function flow(dt, reduced) {
      // Free fall from the spout to the basin takes ~0.216 s. Closing the
      // valve drops the trailing edge rather than retracting water upwards.
      if (faucet.opening ? front === 1 && tail === 0 : front === 0) return;
      const advance = reduced ? 1 : dt / .216;
      front = Math.min(1, front + advance);
      tail = faucet.opening ? 0 : Math.min(1, tail + advance);
      if (tail === 1) front = tail = 0;
      const scale = front*front - tail*tail;
      for (const mesh of stream) {
        mesh.hidden = scale < .012;
        if (mesh.hidden) continue;
        const offset = .985*(1-scale) - .230*tail*tail;
        place(mesh, nodeMatrix({translation: [0, offset, 0], scale: [1, scale, 1]}));
      }
    }

    function targets() {
      if (camera.x < 4.82) return [];
      const targets = [
        { id: 'faucet', min: [6.70,.88,-4.41], max: [6.99,1.15,-4.03], act: faucet.toggle },
        { id: 'curtain', min: [5.29 + 1.03*curtain.position,.51,-3.105],
          max: [6.91,2.23,-2.93], act: curtain.toggle },
        { id: 'cabinet', min: [6.442,.102,-4.64], max: [6.53,.69,-3.80], act: cabinet.toggle },
      ];
      // Both handles continue to work after the panels swing out.
      if (cabinet.position > 0) for (const mesh of leaves.flat()) {
        targets.push({ id: 'cabinet', ...mesh.bounds, act: cabinet.toggle });
      }
      return targets;
    }

    function step(dt, reduced) {
      const opening = cabinet.step(dt, reduced);
      const sliding = curtain.step(dt, reduced);
      const filling = faucet.step(dt, reduced);
      flow(dt, reduced);
      // Never keep rendering for a running tap once back in the bedroom.
      return opening || sliding || filling || tail > 0 || (!reduced && faucet.position > 0 && camera.x > 4.8);
    }
    return { targets, step,
      state: () => ({ cabinet: cabinet.position, curtain: curtain.position, faucet: faucet.position }),
    };
  }

  bathMotion.vertexGLSL = `
    if (uCurtain > .0 && (uSurfaceMode == 36 || uSurfaceMode == 42)) {
      // Gather the hanging fabric towards the far end. The lower folds fan
      // out and trail the rings. Only the cloth deforms, never the metal.
      bool ring = uSurfaceMode == 42;
      float low = 1.-smoothstep(.48,2.05,point.y);
      float amount = .78*uCurtain - low*uCurtain*(.093 + .12*(1.-uCurtain));
      float axis = point.x;
      if (ring || abs(point.y - 2.154) < .031) {
        const float hooks[12] = float[12](5.354,5.475,5.620,5.777,5.901,6.046,
          6.180,6.298,6.453,6.591,6.723,6.837);
        for (int i = 0; i < 12; i++) {
          if (abs(point.x-hooks[i]) < .013) axis = hooks[i];
        }
      }
      point.x += amount*(6.837-axis);
      if (!ring) {
        float scale = 1. + uCurtain*smoothstep(.04,.30,abs(point.y-2.154))*.20;
        point.z = (point.z+3.03)*scale - 3.03;
        normal = normalize(normal / vec3(1.-amount,1.,scale));
      }
    }
  `;

  bathMotion.fragmentGLSL = `
    if (uSurfaceMode == 43) {
      // Aerated water in the column, thin ripples at the strike point.
      vec2 offset = vWorld.xz-vec2(6.774,-4.220);
      float radius = length(offset);
      bool splash = radius > .008;
      if (splash && vWorld.y > .77) discard;
      float swirl = dot(offset,vec2(101.,302.));
      float wave = splash ? 490.*radius - 15.*uTime + .16*sin(swirl) :
        244.*vWorld.y + 25.*uTime + swirl;
      float flicker = .59*sin(wave)+.41*sin(wave*1.57 + swirl);
      n = normalize(n + .18*vec3(flicker,cos(wave),-flicker));
      float edge = pow(1.-max(0.,dot(n,v)),2.);
      float glint = smoothstep(.54,.95,flicker);
      base.a = splash ? (.30+.48*glint)*(1.-smoothstep(.014,.056,radius)) : .58+.32*edge;
      base.rgb *= .46 + .88*edge + .70*glint;
      emission += vec3(.81,.93,1.)*(.18+glint+edge)*uRoomLight.z;
    }
  `;
  window.RoomBathMotion = bathMotion;
}());
