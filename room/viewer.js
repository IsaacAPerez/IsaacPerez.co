(function () {
  'use strict';

  // Static GLB renderer: material maps, punctual lights, and a cached window-light
  // shadow cube. Geometry/navigation remain independent of these lighting passes.
  const canvas = document.getElementById('room-canvas');
  const status = document.getElementById('loading-status');
  const entrance = document.getElementById('experience');
  if (!canvas) return;
  const config = window.ROOM_CONFIG || {};
  const plan = window.ROOM_PLAN;
  const runtimeMath = window.RoomRendererMath;
  const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
  const compactViewport = window.matchMedia('(max-width: 700px), (pointer: coarse)');
  const emit = (name, detail) => window.dispatchEvent(new CustomEvent(name, { detail }));
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false });
  function fail(error) {
    const message = error instanceof Error ? error.message : String(error);
    const experience = document.getElementById('experience');
    if (experience) experience.classList.remove('entered');
    if (status) { status.hidden = false; status.textContent = 'The room could not load: ' + message; }
    emit('room:error', { message });
    console.error('Room:', error);
  }
  if (!gl) { fail(new Error('This browser does not support WebGL 2.')); return; }
  if (!runtimeMath || !window.RoomWalk || !window.RoomDoors) { fail(new Error('The room renderer helpers are unavailable.')); return; }

  const identity = () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  function multiply(a, b) {
    const out = new Float32Array(16);
    for (let col = 0; col < 4; col++) for (let row = 0; row < 4; row++) {
      for (let k = 0; k < 4; k++) out[col * 4 + row] += a[k * 4 + row] * b[col * 4 + k];
    }
    return out;
  }
  function nodeMatrix(node) {
    if (node.matrix) return new Float32Array(node.matrix);
    const [x, y, z, w] = node.rotation || [0, 0, 0, 1];
    const [sx, sy, sz] = node.scale || [1, 1, 1];
    const [tx, ty, tz] = node.translation || [0, 0, 0];
    return new Float32Array([
      (1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
      2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
      2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0,
      tx, ty, tz, 1,
    ]);
  }
  function normalMatrix(m) {
    // Cofactor matrix / determinant is inverse-transpose, including nonuniform scale.
    const a = m[0], b = m[4], c = m[8], d = m[1], e = m[5], f = m[9];
    const g = m[2], h = m[6], i = m[10];
    const A = e * i - f * h, B = f * g - d * i, C = d * h - e * g;
    const determinant = a * A + b * B + c * C;
    if (Math.abs(determinant) < 1e-10) throw new Error('A room mesh has a zero scale.');
    return new Float32Array([A, c * h - b * i, b * f - c * e,
      B, a * i - c * g, c * d - a * f, C, b * g - a * h, a * e - b * d].map(v => v / determinant));
  }
  function transformPoint(m, p) {
    return [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
      m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
      m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
  }
  function viewExtent(aspect) {
    // Keep the same diagonal framing when rotating a phone.
    return Math.max(.57, Math.min(1.12, 1.27 / Math.hypot(1, aspect)));
  }
  function projection(aspect) {
    const f = 1 / viewExtent(aspect), near = 0.025, far = 60;
    return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0,
      (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0]);
  }
  function lookAt(eye, target, up) {
    const normalize = v => { const l = Math.hypot(...v) || 1; return v.map(n => n / l); };
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const z = normalize(eye.map((n, i) => n - target[i])), x = normalize(cross(up, z)), y = cross(z, x);
    const dot = v => v.reduce((sum, n, i) => sum + n * eye[i], 0);
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x), -dot(y), -dot(z), 1]);
  }

  const walk = window.RoomWalk.create(config, id => emit('room:destination', { id }), id => emit('room:travel', { id }));
  const camera = walk.camera;
  const leaf = config.entranceDoor;
  const doors = window.RoomDoors.create(leaf, walk.canSwing);
  const hinged = [], slider = [];
  let motion, movingParts = false;
  let closetMirror, panel, doorCue = '';
  const portrait = () => window.matchMedia('(orientation: portrait)').matches;
  let loaded = false, meshes = [], triangleCount = 0, nearId = null;
  let dirty = true, frameId = 0, lastTime = 0, nextFrameTime = 0, destroyed = false;
  let renderedFrames = 0, skippedFrames = 0;
  let mainDrawCalls = 0, mirrorDrawCalls = 0;
  let lights = [], shadow = null, contactTexture = null;
  let catMeshes = [], mirrors = [], shadowDirty = false, lastShadowUpdate = 0, shadowBuilds = 0;
  let sceneRevision = 0, lastDeskEvent = 0, deskNear = null;
  const lightingPresets = { day: { daylight: 1, lamps: 1, bathroom: 1, warmth: .35 },
    warm: { daylight: .22, lamps: .75, bathroom: .7, warmth: .9 },
    night: { daylight: .015, lamps: .15, bathroom: .08, warmth: 1 } };
  const lighting = { ...lightingPresets.day, preset: 'auto' };
  let adaptation=1;
  function setLighting(values, preset = null) {
    for (const key of ['daylight', 'lamps', 'bathroom', 'warmth']) {
      if (Number.isFinite(values[key])) lighting[key] = Math.max(0, Math.min(1, values[key]));
    }
    lighting.preset = preset;
    if (preset) motion?.atmosphere.reset();
    if (preset === 'auto') motion?.atmosphere.refresh();
    sceneRevision++; emit('lighting:state', { ...lighting }); invalidate();
  }
  function lightGroup(name) { return /bathroom|vanity|^Bath [|]/i.test(name) ? 'bathroom' : /window|daylight key/i.test(name) ? 'daylight' : 'lamps'; }
  function lampTint(color) {
    const t = lighting.warmth;
    return color.map((value, i) => value * ([1, 1 - .25 * t, 1 - .58 * t][i] / [1, .9125, .797][i]));
  }
  const monitor = { source: null, texture: null, pendingCanvas: null, uploads: 0, version: 0, loaded: false };
  const deskNames = ['70 inch oak standing desk', 'Keyboard base', 'Keyboard keys', 'Mouse',
    'Workbench | Desktop kit', 'R3 | articulated microphone mount', 'R3 | circular panel articulated desk mount',
    'Circular video panel black housing', 'Circular video panel diffuser',
    'Ultrawide monitor body', 'Ultrawide monitor display', 'Runtime | Monitor screen',
    'Runtime | Desk monitor arm', 'Monitor top light bar', 'Runtime | Desk upper legs', 'Runtime | Desk crossbeam', 'Runtime | Desk controller', 'Workbench | Cable basket'];
  const deskOptions = config.desk || {};
  const desk = { loaded: false, height: 0.998, initial: 0.998, target: 0.998,
    min: Number.isFinite(deskOptions.min) ? deskOptions.min : 0.748,
    max: Number.isFinite(deskOptions.max) ? deskOptions.max : 0.998,
    moving: false, blocked: false, message: '', meshes: [], topCollider: null, colliders: [] };
  const mirrorDefinitions = [
    { id: 'closet', name: 'Runtime | Closet mirror surface', normal: [-1, 0, 0] },
    { id: 'bathroom', name: 'Runtime | Bathroom mirror surface', normal: [-1, 0, 0] },
  ];
  const cats = window.createCatController ? [{ id: 'mimi', name: 'Mimi',
    route: config.catRoutes && config.catRoutes.mimi }, { id: 'charlie', name: 'Charlie',
    route: config.catRoutes && config.catRoutes.charlie }] : [];
  let catPlay = null, ballMesh = null;
  const MAX_LIGHTS = 8, SHADOW_NEAR = 0.06, SHADOW_FAR = 16;
  const bounds = config.bounds || [{ minX: 0.08, maxX: 3.94, minZ: -4.12, maxZ: -0.08 }];
  const obstacles = config.obstacles || [], hotspots = config.hotspots || [];
  for (const cat of cats) cat.controller = window.createCatController({ id: cat.id, name: cat.name, route: cat.route,
    bounds, obstacles, emit, invalidate, getPeers: () => cats.filter(peer => peer !== cat && peer.controller).map(peer => peer.controller.obstacle) });
  if (window.createCatPlay && cats.length) catPlay = window.createCatPlay({ cats, config,
    room: () => ({ position: { x: camera.x, y: camera.y, z: camera.z }, yaw: camera.yaw }),
    onState(state) { emit('cat-play:state', state); invalidate(); } });
  function viewMatrix() {
    const sy = Math.sin(camera.yaw), cy = Math.cos(camera.yaw);
    const sp = Math.sin(camera.pitch), cp = Math.cos(camera.pitch);
    const right = [cy, 0, sy], up = [-sy * sp, cp, cy * sp], forward = [sy * cp, sp, -cy * cp];
    const dotEye = v => v[0] * camera.x + v[1] * camera.y + v[2] * camera.z;
    return new Float32Array([right[0], up[0], -forward[0], 0, right[1], up[1], -forward[1], 0,
      right[2], up[2], -forward[2], 0, -dotEye(right), -dotEye(up), dotEye(forward), 1]);
  }
  function shader(type, source) {
    const result = gl.createShader(type);
    gl.shaderSource(result, source); gl.compileShader(result);
    if (!gl.getShaderParameter(result, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(result));
    return result;
  }
  const bakedTextures = new Map();
  let program, uniforms, depthProgram, depthUniforms, lens;
  try { lens = window.createRoomLens(gl, shader); }
  catch (error) { console.warn('Rendering without lens effects', error); }
  try {
    program = gl.createProgram();
    gl.attachShader(program, shader(gl.VERTEX_SHADER, `#version 300 es
      layout(location=0) in vec3 aPosition;
      layout(location=1) in vec3 aNormal;
      layout(location=2) in vec2 aUV;
      layout(location=3) in vec4 aColor;
      layout(location=4) in vec4 aTangent;
      layout(location=5) in vec2 aUV1;
      layout(location=6) in vec3 aIrradiance;
      uniform mat4 uModel, uViewProjection, uActor;
      uniform mat3 uNormal;
      uniform float uHandedness, uCurtain;
      uniform vec2 uBreeze;
      uniform vec4 uSun;
      uniform highp int uSurfaceMode;
      uniform bool uCat;
      uniform vec4 uCatFeet[4], uCatSteps[4];
      uniform vec3 uCatMotion, uCatPose;
      out vec3 vNormal, vWorld, vIrradiance, vLocal;
      out vec2 vUV, vUV1;
      out vec4 vTangent;
      out vec4 vColor;
      vec3 pawMovement(vec3 p, int i) {
        vec2 offset = p.xz - uCatFeet[i].xy;
        float c = cos(uCatSteps[i].w), s = sin(uCatSteps[i].w);
        vec2 rotated = vec2(c * offset.x + s * offset.y, -s * offset.x + c * offset.y);
        return uCatSteps[i].xyz + vec3(rotated.x - offset.x, 0.0, rotated.y - offset.y);
      }
      vec3 deformCat(vec3 p) {
        vec3 movement = vec3(0.0); float weight = 0.0, nearestDistance = 100.0; int nearest = 0;
        // Blend adjoining leg regions continuously: a nearest-paw switch makes
        // a visible crease where the legs join a single generated body mesh.
        for (int i = 0; i < 4; i++) {
          vec4 foot = uCatFeet[i];
          float distance = length(p.xz - foot.xy);
          if (distance < nearestDistance) { nearestDistance = distance; nearest = i; }
          float influence = (1.0 - smoothstep(foot.w * 0.45, foot.w, p.y))
            * (1.0 - smoothstep(foot.z * 0.55, foot.z * 1.8, distance));
          movement += pawMovement(p, i) * influence; weight += influence;
        }
        // The actual model has four disconnected lower legs. Keep each entire
        // paw rigid during contact, then blend into the soft knee/body region.
        float paw = 1.0 - smoothstep(0.025, 0.065, p.y);
        p += mix(movement / max(weight, 1.0), pawMovement(p, nearest), paw);
        p.y += uCatMotion.x * (1.0 - max(min(weight, 1.0), paw));
        float tail = (1.0 - smoothstep(uCatMotion.z - 0.16, uCatMotion.z + 0.04, p.z)) * smoothstep(0.10, 0.22, p.y);
        p.x += uCatMotion.y * tail;
        // Fold the lower legs into the chest while lowering the intact torso.
        // An anchored sole and smooth knee blend keep the loaf on its support.
        float loaf = uCatPose.x, tuck = max(loaf, uCatPose.y);
        float leg = 1.0 - smoothstep(0.045, 0.15, p.y);
        p.x = mix(p.x, p.x * 0.65, tuck * leg);
        p.z = mix(p.z, p.z * 0.58, tuck * leg);
        p.y += max(0.0, tuck - loaf) * 0.075 * leg - loaf * 0.10 * smoothstep(0.0, 0.20, p.y);
        // Curled paws sit beneath the lowered chest; the head keeps its shape.
        p.y = max(p.y, 0.006);
        p.x += loaf * tail * 0.06;
        float pitch = uCatPose.z, py = p.y - 0.15;
        p.y = 0.15 + cos(pitch) * py - sin(pitch) * p.z;
        p.z = sin(pitch) * py + cos(pitch) * p.z;
        return p;
      }
      void main() {
        vec3 point = (uModel * vec4(aPosition, 1.0)).xyz;
        vec3 normal = normalize(uNormal * aNormal), tangent = normalize(mat3(uModel) * aTangent.xyz);
        ${window.RoomBathMotion?.vertexGLSL || ''}
        if (uSurfaceMode == 52 && point.y > 1.75 && point.x < 3.) {
          float sway = uBreeze.y * (.0034 * sin(uBreeze.x*2.17+point.y*6.) + .002 * sin(uBreeze.x*3.42+point.x*8.));
          point.xz += vec2(sway,.47*sway);
        }
        if (uCat) {
          vec3 moved = deformCat(point);
          vec3 t = normalize(cross(normal, abs(normal.y) < 0.9 ? vec3(0,1,0) : vec3(1,0,0)));
          vec3 b = cross(normal, t);
          normal = normalize(cross(deformCat(point + t * 0.002) - moved, deformCat(point + b * 0.002) - moved));
          tangent = normalize(deformCat(point + tangent * 0.002) - moved);
          point = (uActor * vec4(moved, 1.0)).xyz;
          normal = mat3(uActor) * normal; tangent = mat3(uActor) * tangent;
        }
        vNormal = normal; vIrradiance = aIrradiance;
        vUV = aUV; vUV1 = aUV1; vColor = aColor;
        // Anchor close surface detail to the picked mesh while it rotates.
        vLocal = aPosition;
        if (uSurfaceMode == 54) {
          float t = uBreeze.x * .46 * aNormal.y + aNormal.x;
          point.yz -= (point.x-.02) * uSun.xy;
          point += vec3(.091*sin(t),.029*cos(t*1.4),.04*sin(t*1.6));
          gl_PointSize = 1.8 + .9*aNormal.y;
        }
        vWorld = point;
        vTangent = vec4(tangent, aTangent.w * uHandedness);
        gl_Position = uViewProjection * vec4(vWorld, 1.0);
      }`));
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER, `#version 300 es
      precision highp float;
      in vec3 vNormal, vWorld, vIrradiance, vLocal;
      in vec2 vUV, vUV1;
      in vec4 vColor, vTangent;
      uniform vec4 uBase;
      uniform int uBakedMode;
      uniform float uBakedRange;
      uniform sampler2D uBakedTexture, uStudioTexture, uReflectionTexture, uReturnsTexture;
      uniform float uDeskHeight;
      uniform vec2 uStudioRanges;
      uniform vec4 uPlanDoor;
      uniform vec4 uCatShadow[2], uCatPaws[8];
      uniform vec2 uCatSupport;
      uniform vec4 uRoomLight;
      uniform vec3 uEmissive, uCamera;
      uniform bool uUnlit, uHasTangent, uCat;
      uniform float uAlphaCutoff, uRoughness, uMetallic, uNormalScale, uOcclusionStrength;
      uniform int uMapMask, uUVSets[5], uLightCount, uShadowIndex;
      uniform mat3 uUVTransforms[5];
      uniform vec4 uLightPosition[8], uLightColor[8], uLightDirection[8];
      uniform vec2 uLightCones[8];
      uniform sampler2D uTexture, uNormalTexture, uMRTexture, uEmissiveTexture, uOcclusionTexture, uContactTexture;
      uniform samplerCube uShadowCube;
      uniform bool uClipEnabled;
      uniform vec4 uClipPlane, uDisplayBounds;
      uniform highp int uSurfaceMode;
      uniform float uTime, uInspection, uChairTravel;
      uniform sampler2D uSurfaceTexture;
      uniform mat4 uSurfaceProjection;
      uniform vec2 uShadowPlanes;
      out vec4 outColor;
      const float PI = 3.14159265;
      vec2 uv(int slot) { return (uUVTransforms[slot] * vec3(uUVSets[slot] == 1 ? vUV1 : vUV, 1.0)).xy; }
      vec3 linearColor(vec3 color) { return pow(max(color, vec3(0.0)), vec3(2.2)); }
      // AgX transfer from Three.js (MIT); see /room/lighting/THREE-LICENSE.txt.
      const mat3 LINEAR_REC2020_TO_LINEAR_SRGB = mat3(
        vec3( 1.6605, - 0.1246, - 0.0182 ),
        vec3( - 0.5876, 1.1329, - 0.1006 ),
        vec3( - 0.0728, - 0.0083, 1.1187 )
      );
      const mat3 LINEAR_SRGB_TO_LINEAR_REC2020 = mat3(
        vec3( 0.6274, 0.0691, 0.0164 ),
        vec3( 0.3293, 0.9195, 0.0880 ),
        vec3( 0.0433, 0.0113, 0.8956 )
      );
      vec3 agxDefaultContrastApprox( vec3 x ) {
        vec3 x2 = x * x;
        vec3 x4 = x2 * x2;
        return + 15.5 * x4 * x2
          - 40.14 * x4 * x
          + 31.96 * x4
          - 6.868 * x2 * x
          + 0.4298 * x2
          + 0.1191 * x
          - 0.00232;
      }
      vec3 AgXToneMapping( vec3 color ) {
        const mat3 AgXInsetMatrix = mat3(
          vec3( 0.856627153315983, 0.137318972929847, 0.11189821299995 ),
          vec3( 0.0951212405381588, 0.761241990602591, 0.0767994186031903 ),
          vec3( 0.0482516061458583, 0.101439036467562, 0.811302368396859 )
        );
        const mat3 AgXOutsetMatrix = mat3(
          vec3( 1.1271005818144368, - 0.1413297634984383, - 0.14132976349843826 ),
          vec3( - 0.11060664309660323, 1.157823702216272, - 0.11060664309660294 ),
          vec3( - 0.016493938717834573, - 0.016493938717834257, 1.2519364065950405 )
        );
        const float AgxMinEv = - 12.47393;  const float AgxMaxEv = 4.026069;
        color *= 1.148698355;
        color = LINEAR_SRGB_TO_LINEAR_REC2020 * color;
        color = AgXInsetMatrix * color;
        color = max( color, 1e-10 );  color = log2( color );
        color = ( color - AgxMinEv ) / ( AgxMaxEv - AgxMinEv );
        color = clamp( color, 0.0, 1.0 );
        color = agxDefaultContrastApprox( color );
        color = AgXOutsetMatrix * color;
        color = pow( max( vec3( 0.0 ), color ), vec3( 2.2 ) );
        color = LINEAR_REC2020_TO_LINEAR_SRGB * color;
        color = clamp( color, 0.0, 1.0 );
        return color;
      }

      ${window.ROOM_INTERIOR_GLSL}

      // Blender receivers are defined in metres and texels in walnut_bake.py.
      // Use world X, -Z for horizontal surfaces so the desk can move vertically.
      vec3 studioUV(vec2 coord, vec4 rect) {
        vec2 pixels = rect.xy + clamp(coord, 0., 1.) * rect.zw;
        vec3 light = texture(uStudioTexture, pixels / 2048., .55).rgb;
        return light * light * uStudioRanges.x;
      }
      vec3 returnLight(vec2 p, vec4 rect) {
        vec2 st = (rect.xy + clamp(p,0.,1.)*rect.zw) / 1024.;
        vec3 v = texture(uReturnsTexture, st, .28).rgb;
        return v*v*8.;
      }
      float grain(vec2 p) {
        // Quarter-sawn grain with a gentle wandering line and a fine pore band.
        // Derivative filtering suppresses flicker as the slats recede.
        float across = p.x * 1380. + 3.8*sin(p.y*5.3 + p.x*75.) + sin(p.y*19.+p.x*52.);
        float weight = 1. - smoothstep(.75,3.25,fwidth(across));
        float bands = sin(across) + .45*sin(2.75*across+p.y*11.);
        return 1. + .062*weight*bands + .036*sin(across*.29);
      }
      ${window.RoomBath.glsl}
      ${window.ROOM_AIR_GLSL}
      vec3 studioLight(vec3 original, vec3 n) {
        vec2 plan = vec2(vWorld.x, -vWorld.z);
        if (uSurfaceMode == 27 || uSurfaceMode == 21) {
          if (abs(plan.x)<.001 && n.x>.86)
            return returnLight(vec2((plan.y-.49)/3.71, vWorld.y/2.65), vec4(6,6,545,389));
          if (abs(plan.y-.49)<.001 && n.z<-.86)
            return returnLight(vec2(1.-plan.x/4.,vWorld.y/2.65),vec4(6,405,545,361));
          if (abs(plan.x-4.)<.001 && n.x<-.86) {
            // The narrow return beside the jamb used to be permanently
            // shaded by the coats. Soften the shade as the leaf moves away.
            if (plan.y < .84 && vWorld.y < 2.26) {
              float open = smoothstep(.22,.95,uPlanDoor.w);
              float height = smoothstep(.06,2.26,vWorld.y);
              vec3 bounce = returnLight(vec2((3.22-.61)/2.73,2.21/2.65), vec4(563,6,454,440));
              float edge = smoothstep(.49,.59,plan.y) * (1.-smoothstep(.72,.825,plan.y));
              return bounce * (.71+.29*edge) * mix(.48,1.,height) * mix(1.,.14+.86*height*height,open);
            }
            // The old oversized bags occluded the header in the light bake.
            // Extend the clean wall light down just across that patch.
            float patchWeight = (1.-smoothstep(.26,.39,abs(plan.y-1.46))) * smoothstep(2.19,2.26,vWorld.y);
            float h = mix(vWorld.y,max(vWorld.y,2.405),patchWeight);
            return returnLight(vec2((3.22-plan.y)/2.73, h/2.65), vec4(563,6,454,440));
          }
          if (abs(plan.y+2.04)<.001 && n.z<-.86)
            return returnLight(vec2((plan.x-1.88)/3.12,vWorld.y/2.65),vec4(6,778,282,239));
          if (n.y>.85 && vWorld.y<.002 && plan.y<0.)
            return returnLight(vec2((plan.x-1.85)/3.2,1.+plan.y/2.04),vec4(563,457,454,289));
        }
        if (uSurfaceMode == 3) {
          if (n.y > .68) return studioUV((plan - vec2(2.111,3.45)) / vec2(1.778,.68), vec4(8,758,1100,423));
          if (n.z > .68) return studioUV(vec2((vWorld.x-2.111)/1.778,1.+(vWorld.y-uDeskHeight)/.062), vec4(742,1870,300,12));
        }
        if (uSurfaceMode == 4 && n.z > .65) return studioUV(vWorld.xy / vec2(4.,2.65), vec4(8,8,1100,730));
        if (uSurfaceMode == 5 && n.z > .65) {
          vec2 board = (vWorld.xy-vec2(2.2,1.285))/vec2(1.6,.56);
          float drop = clamp(.998-uDeskHeight,0.,.25);
          // Move the shadow with the monitor, fading the offset to zero
          // near the fixed shelf light. Both endpoints are Cycles bakes.
          float shift = drop * (1.-smoothstep(1.52,1.84,vWorld.y));
          vec3 high = studioUV(board+vec2(0.,shift/.56),vec4(1120,984,916,320));
          vec3 low = returnLight(board,vec4(585,778,432,152));
          return mix(high,low,smoothstep(0.,.25,drop));
        }
        if (uSurfaceMode == 6 || uSurfaceMode == 15) {
          if (plan.y >= 3.22 && plan.x > 3.875) {
            vec3 spill = bathFloorLight(plan);
            if (plan.x >= 3.95) return spill;
            vec3 edge = studioUV(plan/vec2(4.,4.2),vec4(1120,8,916,962));
            return mix(edge,spill,smoothstep(3.875,3.95,plan.x));
          }
          if (plan.x > 4.) {
            float depth = smoothstep(4.,4.57,plan.x);
            return studioUV(vec2(3.4,plan.y)/vec2(4.,4.2),vec4(1120,8,916,962)) * mix(.46,.13,depth);
          }
          // Replace the fixed wedge under the old open leaf with nearby
          // floor illumination and a moving contact shadow in hinge space.
          float weight = smoothstep(3.40,3.55,plan.x) * (1.-smoothstep(1.33,1.64,plan.y));
          vec2 samplePoint = vec2(mix(plan.x,3.4,weight),plan.y);
          samplePoint.y += uChairTravel*(1.-smoothstep(.38,.68,length(plan-vec2(2.96,3.06-uChairTravel))));
          vec3 light = studioUV(samplePoint/vec2(4.,4.2), vec4(1120,8,916,962));
          vec2 d = uPlanDoor.xy-vWorld.xz;
          float along = clamp(dot(d,uPlanDoor.zw),0.,.835);
          float gap = length(d-along*uPlanDoor.zw);
          return light * (1.-.48*exp(-16.*gap)-.27*exp(-3.5*gap)) * (1.-.28*weight);
        }
        if (uSurfaceMode == 7 && vWorld.z < -4.176 && vWorld.z > -4.18)
          return studioUV((vWorld.xy-vec2(2.17,.74))/vec2(1.66,1.91), vec4(8,1200,720,830)) * (.35+.65*max(n.z,0.));
        // The bedroom ceiling atlas ends at x=4. Keep the bathroom's warm
        // ceiling bounce independent of the texels at that boundary.
        if (uSurfaceMode == 8 && plan.x > 4.75) return bathCeiling(plan);
        if (uSurfaceMode == 27 && abs(plan.x-4.85)<.001 && n.x>.8) {
          float falloff = smoothstep(.12,1.95,vWorld.y);
          return vec3(.61,.54,.47)*(.56+.44*falloff)*(.77+.23*smoothstep(2.55,3.52,plan.y));
        }
        if (uSurfaceMode == 8 && n.y < -.7) return studioUV(vec2(vWorld.x,4.2+vWorld.z)/vec2(4.,4.2), vec4(1058,1320,675,710));
        if (uSurfaceMode == 9 && n.y > .7 && vWorld.y > .779)
          return studioUV((plan-vec2(1.735,3.505))/vec2(.4,.59), vec4(742,1350,300,442));
        if (uSurfaceMode == 10 && n.z > .7 && vWorld.z < -4.116 && vWorld.x < 1.71)
          return studioUV((vWorld.xy-vec2(.081,.306))/vec2(1.628,.64), vec4(742,1898,300,118));
        if (uSurfaceMode == 11 && n.y > .7 && abs(vWorld.y-uDeskHeight-.012)<.0005 &&
            all(lessThan(abs(plan-vec2(3.066,3.692)),vec2(.414,.156))))
          return studioUV((plan-vec2(2.6525,3.537))/vec2(.827,.31), vec4(742,1200,360,135));
        if (uSurfaceMode == 12 && n.y > .7 && abs(vWorld.y-.74)<.001)
          return studioUV((plan-vec2(.06,.97))/vec2(.38,1.03), vec4(1750,1320,250,678));
        if (uSurfaceMode == 13 && n.y > .7)
          return studioUV((plan-vec2(2.17,3.95))/vec2(1.66,.25), vec4(742,1806,300,45));
        return original;
      }
      vec3 studioReflection(vec3 ray, float roughness) {
        // Parallax correction against the room shell keeps the window and
        // shelf glints in place as the viewer approaches the workstation.
        vec3 plane = mix(vec3(0,0,-4.2), vec3(4,2.65,-.49), step(vec3(0.), ray));
        vec3 t = (plane-vWorld) / mix(ray,vec3(.0001),lessThan(abs(ray),vec3(.0001)));
        float hit = max(0.,min(t.x,min(t.y,t.z)));
        vec3 d = normalize(vWorld + hit*ray - vec3(2.42,1.38,-2.55));
        vec2 env = vec2(atan(d.x,-d.z)*.5, asin(clamp(d.y,-1.,1.))) / PI + .5;
        vec3 value = textureLod(uReflectionTexture, env, .6 + 7.8*roughness).rgb;
        return value * value * uStudioRanges.y;
      }
      vec3 fresnel(float cosine, vec3 f0) { return f0 + (1.0 - f0) * pow(1.0 - cosine, 5.0); }
      float shadowVisibility(vec3 direction, float nDotL) {
        float major = max(max(abs(direction.x), abs(direction.y)), abs(direction.z));
        float near = uShadowPlanes.x, far = uShadowPlanes.y;
        float reference = far / (far - near) - far * near / ((far - near) * max(major, near));
        if (major >= far || major <= near) return 1.0;
        float bias = 0.00008 + 0.00010 * (1.0 - nDotL);
        float radius = 0.007 * length(direction);
        vec3 offsets[5] = vec3[5](vec3(0), vec3(1,0,0), vec3(-1,0,0), vec3(0,1,0), vec3(0,-1,0));
        float visibility = 0.0;
        for (int i = 0; i < 5; i++) visibility += step(reference - bias, texture(uShadowCube, direction + offsets[i] * radius).r);
        return visibility / 5.0;
      }
      vec3 mappedNormal(vec3 n) {
        if ((uMapMask & 2) == 0) return n;
        vec2 coords = uv(1);
        vec3 map = texture(uNormalTexture, coords).xyz * 2.0 - 1.0;
        map.xy *= uNormalScale;
        vec3 t, b;
        if (uHasTangent) {
          t = normalize(vTangent.xyz - n * dot(n, vTangent.xyz));
          b = cross(n, t) * vTangent.w;
        } else {
          vec3 dx = dFdx(vWorld), dy = dFdy(vWorld);
          vec2 tx = dFdx(coords), ty = dFdy(coords);
          vec3 p = cross(dy, n), q = cross(n, dx);
          t = p * tx.x + q * ty.x; b = p * tx.y + q * ty.y;
          float scale = inversesqrt(max(max(dot(t,t), dot(b,b)), 0.0000001));
          t *= scale; b *= scale;
        }
        return normalize(mat3(t, b, n) * map);
      }
      void main() {
        if (uClipEnabled && dot(uClipPlane, vec4(vWorld, 1.0)) < 0.002) discard;
        if (uSurfaceMode == 54) {
          float falloff = 1.-smoothstep(.02,.25,r2(gl_PointCoord-.5));
          float edge = smoothstep(.55,.94,vWorld.y) * (1.-smoothstep(2.,2.3,vWorld.x));
          outColor = vec4(uBase.rgb, uBase.a * uSun.w * uRoomLight.x * falloff * edge);
          return;
        }
        // Capture textures already contain the display-referred room result.
        // Return them directly, avoiding a second lighting/exposure/gamma pass.
        if (uSurfaceMode == 1) {
          vec4 projected = uSurfaceProjection * vec4(vWorld, 1.0);
          vec2 coords = projected.xy / max(projected.w, 0.00001) * 0.5 + 0.5;
          vec3 reflected = texture(uSurfaceTexture, clamp(coords, 0.0, 1.0)).rgb;
          vec2 glass = vWorld.zy;
          vec2 wipe = texture(uInteriorTexture,glass*.83).gb-.5;
          vec2 ridge = glass-vec2(-2.17,1.32);
          float fingerprint = exp(-r2(ridge*vec2(88.,57.))) * (.55+.45*sin(length(ridge)*928.));
          float haze = .006+.015*wipe.x+.021*fingerprint+.009*wipe.y;
          reflected = mix(reflected,vec3(.86,.83,.75),max(.0,haze));
          outColor = vec4(reflected * vec3(.971,.985,.981) * (1.-.67*uInspection), 1.);

          return;
        }
        if (uSurfaceMode == 2) {
          vec2 coords = (vWorld.xy - uDisplayBounds.xy) / uDisplayBounds.zw;
          vec3 front = normalize(uCamera-vWorld);
          vec3 glare = studioReflection(reflect(-front,normalize(vNormal)),.19);
          vec3 display = texture(uSurfaceTexture, clamp(coords, 0.0, 1.0)).rgb;
          outColor = vec4((display * .92 + .016 + glare * .027) * (1.-.62*uInspection), 1.0);
          return;
        }
        vec4 base = uBase * vColor;
        if ((uMapMask & 1) != 0) {
          vec4 texel = texture(uTexture, uv(0));
          base *= vec4(linearColor(texel.rgb), texel.a);
        }
        if (base.a < uAlphaCutoff) discard;
        vec3 geo = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
        vec3 n = (uSurfaceMode == 6 || uSurfaceMode == 15 || uSurfaceMode == 3) ? geo : mappedNormal(geo);
        vec3 v = normalize(uCamera - vWorld), emission = uEmissive;
        if ((uMapMask & 8) != 0) emission *= linearColor(texture(uEmissiveTexture, uv(3)).rgb);
        if (uSurfaceMode == 51 && geo.z>.85) {
          vec2 page=(vWorld.xy-vec2(.545,1.411))/vec2(1.065,.901);
          base.rgb=linearColor(texture(uTexture,page).rgb)*1.2;
        }
        if (uSurfaceMode == 53) {
          vec3 vista = horizon(-v);
          outColor = vec4(pow(AgXToneMapping(vista * vec3(1.65,1.39,1.25)),vec3(.48)) * (1.-.61*uInspection),1.);
          return;
        }
        if (uSurfaceMode == 14) {
          float rim = length(vWorld.xy - vec2(3.83, .992+uDeskHeight))/.266;
          emission *= vec3(1.67,.97,.56) * (1.18-.48*rim*rim);
        }
        float roughness = uRoughness, metallic = uMetallic;
        if ((uMapMask & 4) != 0) { vec4 mr = texture(uMRTexture, uv(2)); roughness *= mr.g; metallic *= mr.b; }
        roughness = clamp(roughness, 0.075, 1.0); metallic = clamp(metallic, 0.0, 1.0);
        ${window.RoomBathMotion?.fragmentGLSL || ''}
        if (uSurfaceMode == 5) roughness = .76;
        int finish = (uSurfaceMode == 6 || (uSurfaceMode == 21 && n.y>.9 && vWorld.y<.002)) ? 1 : (uSurfaceMode == 4 || uSurfaceMode == 27) ? 2 :
          uSurfaceMode == 8 ? 3 : uSurfaceMode == 15 ? 4 : uSurfaceMode == 3 ? 5 : uSurfaceMode == 7 ? 6 : 0;
        if (finish != 0) {
          vec3 pigment = base.rgb;
          interiorFinish(finish, vWorld - vec3(0., finish == 5 ? uDeskHeight : 0., 0.), pigment, n, roughness);
          base.rgb = pigment;
        } else if (uSurfaceMode >= 34 && uSurfaceMode < 50) {
          vec3 pigment = base.rgb;
          bathFinish(uSurfaceMode,vWorld,pigment,n,roughness,emission);
          base.rgb = pigment;
        } else if (uSurfaceMode == 10 && vWorld.x < 1.71) {
          base.rgb *= grain(vWorld.yx);
        } else if (uSurfaceMode == 22) {
          metallic = .16; roughness = .4;
          base.rgb = mix(vec3(.25,.245,.24),vec3(.78,.764,.72),smoothstep(.29,.34,vWorld.y));
        } else if (uSurfaceMode == 16) {
          float fabric = texture(uInteriorTexture,vWorld.zy*1.6).g;
          base.rgb = vec3(.85,.806,.729) * (.92+.16*fabric);
          emission = vec3(.32,.405,.54) * uRoomLight.x;
        } else if (uSurfaceMode == 20) {
          emission *= vec3(4.,3.45,2.74);
        } else if (uSurfaceMode == 17 || uSurfaceMode == 18 || uSurfaceMode == 19) {
          roughness = .176;
          metallic = .06;
          base.rgb = vec3(.73,.79,.83);
        }
        float ao = (uMapMask & 16) != 0 ? mix(1.0, texture(uOcclusionTexture, uv(4)).r, uOcclusionStrength) : 1.0;
        vec2 floorUV = (vWorld.xz - vec2(-0.2, -5.0+uChairTravel*(1.-smoothstep(.36,.61,length(vWorld.xz-vec2(2.96,-3.06+uChairTravel)))))) / vec2(7.6, 5.4);
        float contact = mix(1.0, texture(uContactTexture, floorUV).r,
          exp(-max(vWorld.y, 0.0) * 12.0) * smoothstep(0.3, 0.95, n.y));
        for (int actor = 0; actor < 2; actor++) {
          vec2 catDelta = vWorld.xz - uCatShadow[actor].xy;
          float catCos = cos(uCatShadow[actor].z), catSin = sin(uCatShadow[actor].z);
          vec2 catLocal = vec2(catCos * catDelta.x - catSin * catDelta.y, catSin * catDelta.x + catCos * catDelta.y) / vec2(0.15, 0.27);
          float catContact = exp(-dot(catLocal, catLocal)) * exp(-abs(vWorld.y - uCatSupport[actor]) * 24.0) * smoothstep(0.3, 0.95, n.y);
          contact *= 1.0 - 0.42 * catContact * uCatShadow[actor].w;
        }
        float pawContact = 0.0;
        for (int i = 0; i < 8; i++) {
          vec2 offset = (vWorld.xz - uCatPaws[i].xz) / 0.026;
          pawContact += exp(-dot(offset, offset)) * exp(-abs(vWorld.y - uCatPaws[i].y) * 40.0) * uCatPaws[i].w;
        }
        contact *= 1.0 - 0.48 * min(pawContact, 1.0) * smoothstep(0.3, 0.95, n.y);
        vec3 f0 = mix(vec3(0.04), base.rgb, metallic), color = vec3(0.0);
        vec3 baked = vIrradiance;
        if (uBakedMode == 1) {
          vec4 encoded = texture(uBakedTexture, vUV1);
          baked = encoded.rgb * encoded.rgb * encoded.a * uBakedRange;
        }
        if (uSurfaceMode >= 3) baked = studioLight(baked, n);
        if (uSurfaceMode == 51) baked = vec3(.79,.71,.66)*(.81+.24*(vWorld.y-1.41));
        if (uSurfaceMode == 16) {
          float slat = .5+.5*cos((vWorld.z + .987)*86.);
          baked = vec3(1.03,1.07,1.11) * (.76+.36*slat) * (.9+.14*n.z);
        }
        if (uSurfaceMode == 17 || uSurfaceMode == 18 || uSurfaceMode == 19) {
          baked = vec3(.62,.68,.76)*(.58+.45*abs(n.y));
          if (uSurfaceMode == 18 && n.y > .6 && vWorld.y < (vWorld.x < 1.978 ? 1.97 : 1.2)) {
            float along = fract((vWorld.x/.86-.075)/.37);
            float across = min(abs(vWorld.z+.755),abs(vWorld.z+.626));
            vec2 e = vec2(max(0.,abs(along-.5)-.27)*.317,across);
            float shadow = exp(-dot(e,e)*308.);
            base.rgb *= 1.-.92*shadow;
            base.a += .49*shadow;
            baked *= 1.-.88*shadow;
          }
          if(uSurfaceMode == 19) {
            vec2 cell = vec2((vWorld.x / .86 - .075)/.37,(vWorld.y-.075)/.248);
            vec2 rim = min(fract(cell),1.-fract(cell));
            float edge = 1.-smoothstep(.008,.026,min(rim.x,rim.y));
            // Light catches on the little rounded finger pulls. A shallow
            // bevel leaves a different highlight above and below the slot.
            vec2 slot = vec2((fract(cell.x)-.5)*.3182,(fract(cell.y)-.837)*.248);
            vec2 nearest = slot-clamp(slot,vec2(-.021,-.006),vec2(.021,.006));
            float d = length(nearest);
            float aa = max(.0006,fwidth(d));
            float lip = 1.-smoothstep(.0006,.0016+aa,abs(d-.0065));
            lip *= min(1.,.0016/aa);
            float shine = max(0.,dot(nearest,vec2(-.41,.87))/max(d,.001));
            base.a += .47*edge+.17*pow(1.-abs(dot(n,v)),2.)+.46*lip;
            baked += 1.16*edge+lip*(.31+1.82*shine);
          }
        }
        if (uSurfaceMode == 6) {
          vec2 q = abs(vWorld.xz-vec2(2.086,-1.595)) - vec2(1.107,.609);
          float gap = length(max(q,0.));
          baked *= 1.-.58*exp(-gap*91.);
        }
        // Screen the window light at the edges of the blind recess.
        if (uSurfaceMode == 16) {
          float t = smoothstep(.83,1.035,vWorld.y) * (1. - smoothstep(2.05,2.26,vWorld.y));
          emission *= .64+.53*t;
          baked *= .83+.21*t;
        }
        if (uSurfaceMode == 23) {
          // The clear bins transmit most light. Occlude the back shoe, the
          // contact with the shelf and the edges under the moulded lip.
          vec2 cell = fract(vec2((vWorld.x/.86-.075)/.37,(vWorld.y-.075)/.248));
          float edge = min(cell.x,1.-cell.x);
          float shade = smoothstep(0.,.12,edge) * smoothstep(.015,.18,cell.y);
          baked *= (.49+.51*shade) * (.66+.39*smoothstep(.613,.815,-vWorld.z));
          vec2 stitch = vWorld.xy + vWorld.zz * vec2(.47,.73);
          vec2 fleck = texture(uInteriorTexture,stitch*5.1).gb - .5;
          float knit = smoothstep(.76,.89,roughness);
          float grainScale = mix(.26,.8,knit);
          base.rgb *= 1. + fleck.x * grainScale;
          roughness = clamp(roughness - .09 + fleck.y * .23,.27,.96);
          n = normalize(n + vec3(fleck.xy,fleck.x * -.5)*(.26*grainScale));
        }
        if (uSurfaceMode == 50) {
          // Fine pores and a subdued grain on the actual held material.
          // Texture derivatives filter the weave as it turns edge-on.
          vec2 st = vec2(vLocal.x+.54*vLocal.z,vLocal.y-.68*vLocal.z);
          vec3 grain = texture(uInteriorTexture,st*vec2(3.1,4.7)).rgb-.5;
          float textile = smoothstep(.54,.91,roughness);
          float tooth = mix(grain.b*.23,grain.g*.56,textile);
          base.rgb *= 1.+tooth;
          roughness = clamp(roughness+.115*grain.g,.095,1.);
          n = normalize(n + vec3(grain.bg,grain.r)*mix(.042,.147,textile));
        }
        if (uSurfaceMode == 26) {
          // A softer clear coat on the moulded rim and the wheel hubs.
          roughness *= .8;
        }
        if (uSurfaceMode == 30) {
          // The seat curves down at the front. Use its short arc in the
          // weave mapping and integrate distant threads to avoid moire.
          bool seat = vWorld.y < .59;
          float along = seat ? vWorld.z + .33*vWorld.y : vWorld.y + .18*vWorld.z;
          vec2 uv = vec2(vWorld.x,along)*vec2(318.,410.);
          vec2 blur = fwidth(uv);
          vec2 thread = smoothstep(vec2(.21),vec2(.42),abs(fract(uv)-.5));
          thread = mix(thread,vec2(.37,.32),smoothstep(vec2(.27),vec2(1.16),blur));
          float reinforcement = seat ? .5 : smoothstep(.014,.045,.09-abs(vWorld.y-.704))
            + .5*smoothstep(.97,1.09,vWorld.y);
          base.a = .145 + .57*thread.x + .405*thread.y - .20*thread.x*thread.y;
          base.a = min(.96,base.a + .11*reinforcement + .23*pow(1.-abs(dot(v,n)),3.));
          base.rgb *= .88+.32*thread.x-.20*thread.y-.22*reinforcement;
          baked = .64*baked + vec3(.31,.30,.29);
        }
        if (uSurfaceMode == 32) {
          float rim = pow(1. - abs(dot(n,v)),3.);
          base.a = .036+.33*rim;
          baked = vec3(.68,.74,.8);
        }
        if (uSurfaceMode == 33 || (uSurfaceMode == 31 && roughness > .87)) {
          // Short pile glows at grazing angles, especially around the rolled
          // pillow edges. Keep the original normal maps in the centre.
          float grazing = pow(1.-clamp(dot(v,n),0.,1.),3.);
          vec2 fuzz = texture(uInteriorTexture,(vWorld.xy+vWorld.z*vec2(.33,.91))*5.).gb-.5;
          base.rgb *= 1.+fuzz.x*.46;
          vec2 st = abs(n.y)>.6 ? vWorld.xz : vec2(vWorld.x+vWorld.z,vWorld.y);
          float threads = sin(1430.*st.x+3.*fuzz.y)*sin(1800.*st.y);
          float relief = 1.-smoothstep(.00055,.0028,length(fwidth(st)));
          base.rgb *= 1.+.18*relief*threads;
          n=normalize(n+.10*vec3(fuzz.xy,fuzz.x)*(.35+.65*relief));
          baked *= .96+grazing*.44;
          base.rgb += (.009+.02*grazing)*grazing;
        }
        if (uSurfaceMode == 28 || uSurfaceMode == 29) {
          if (uSurfaceMode == 28) base.rgb = vec3(.90,.082,.012);
          if (vWorld.y > 1.34) baked = vec3(.89,.84,.81)*(.81+.22*(vWorld.y-1.35));
        }
        if (uSurfaceMode == 24) {
          float along = dot(uPlanDoor.xy-vWorld.xz,uPlanDoor.zw);
          vec3 doorLight = returnLight(vec2(1.-along/.835, vWorld.y/2.14),vec4(477,778,96,239));
          baked = (.052 + .84 * doorLight) * (.65+.21*n.y+.35*max(-n.x,0.));
          float u = abs(along-.4175);
          float panelX = min(.335-u, u-.052);
          float panelY = max(.374-abs(vWorld.y-.596),max(.319-abs(vWorld.y-1.409),.108-abs(vWorld.y-1.894)));
          float edge = min(panelX,panelY);
          float bevel = min(.006,fwidth(edge));
          float groove = smoothstep(-bevel,.006,edge) - smoothstep(.009,.021,edge);
          baked *= 1.-.49*groove+.1*exp(-abs(edge-.024)*350.);
          roughness = .48;

        }
        // The v6 prop atlas predates the warm shelf light. Use a soft key on
        // its figures, retaining the original contact and occlusion detail.
        if (uSurfaceMode == 0 && vWorld.y > 2.105 && vWorld.y < 2.56 && vWorld.x > 2.16 && vWorld.x < 3.84 && vWorld.z < -3.91 && vWorld.z > -4.167) {
          float shape = max(0.,dot(n,normalize(vec3(-.37,.4,.85))));
          baked += (vec3(.12,.115,.095) + vec3(.7,.535,.36)*shape) * ao;
        }
        float nv = max(dot(n, v), 0.001), alpha = roughness * roughness;
        for (int i = 0; i < 8; i++) {
          if (i >= uLightCount) break;
          bool directional = uLightDirection[i].w > 0.5 && uLightDirection[i].w < 1.5;
          vec3 delta = uLightPosition[i].xyz - vWorld;
          float distance2 = dot(delta, delta);
          vec3 l = directional ? -uLightDirection[i].xyz : delta / max(sqrt(distance2), 0.001);
          float attenuation = directional ? 1.0 : 1.0 / max(distance2, 0.08);
          float range = uLightPosition[i].w;
          if (!directional && range > 0.0) attenuation *= max(0.0, 1.0 - pow(sqrt(distance2) / range, 4.0));
          if (uLightDirection[i].w > 1.5) attenuation *= smoothstep(uLightCones[i].y, uLightCones[i].x, dot(-l, uLightDirection[i].xyz));
          float nl = max(dot(n, l), 0.0);
          if (nl <= 0.0) continue;
          vec3 h = normalize(v + l), f = fresnel(max(dot(h, v), 0.0), f0);
          float nh = max(dot(n, h), 0.0), a2 = alpha * alpha;
          float d = a2 / max(PI * pow(nh * nh * (a2 - 1.0) + 1.0, 2.0), 0.00001);
          float k = pow(roughness + 1.0, 2.0) / 8.0;
          float g = nv / (nv * (1.0 - k) + k) * nl / (nl * (1.0 - k) + k);
          vec3 specular = d * g * f / max(4.0 * nv * nl, 0.001);
          float visibility = i == uShadowIndex ? shadowVisibility(-delta, nl) : 1.0;
          vec3 radiance = uLightColor[i].rgb * uLightColor[i].a * attenuation;
          color += ((uBakedMode == 0 ? (1.0 - f) * (1.0 - metallic) * base.rgb / PI : vec3(0)) + specular) * radiance * nl * visibility;
        }
        vec3 directSpecular = color;
        // The bathroom is outside the bounds of the bedroom reflection capture.
        float windowReach = (1.0 - smoothstep(0.35, 4.1, vWorld.x)) * uRoomLight.x;
        vec3 reflected = reflect(-v, n);
        vec3 environment = mix(vec3(0.11,0.085,0.065), vec3(0.38,0.36,0.32), reflected.y * 0.5 + 0.5)
          + vec3(0.16,0.22,0.29) * max(-reflected.x, 0.0) * windowReach;
        if (uSurfaceMode == 38 || uSurfaceMode == 39 || uSurfaceMode == 43) {
          environment = bathReflection(vWorld,reflected,roughness);
        } else if (vWorld.x < 4.0 && vWorld.z >= -4.2 && vWorld.z <= 0.) {
          vec3 probe = studioReflection(reflected,roughness);
          float coverage = uBakedMode > 0 ? smoothstep(.0,.31,baked.g) : 1.;
          float reach = uSurfaceMode == 6 && vWorld.z < -3.22 ? 1.-smoothstep(3.84,4.,vWorld.x) : 1.;
          environment = mix(environment,probe * mix(.22,1.,coverage) + vec3(.035,.032,.03), reach);
        }
        float sky = clamp(n.y * 0.5 + 0.5, 0.0, 1.0);
        float windowBounce = max(dot(n, vec3(-0.72,0.68,0.12)), 0.0) * windowReach;
        float lowerWallShade = uCat ? 1.0 : 1.0 - 0.12 * (1.0 - smoothstep(0.04, 0.55, vWorld.y)) * (1.0 - smoothstep(0.1, 0.8, n.y));
        vec3 ambient = base.rgb * (1.0 - metallic) *
          (vec3(mix(0.14, 0.20, sky)) + vec3(0.18,0.20,0.22) * windowBounce) * lowerWallShade
          + environment * fresnel(nv, f0) * (1.0 - roughness * 0.55);
        float bathroom = smoothstep(4.8, 5.6, vWorld.x);
        float ambientLevel = .008 + mix(.72*uRoomLight.x + .272*uRoomLight.y,
                                          .20*uRoomLight.x + .792*uRoomLight.z, bathroom);
        vec3 ambientTint = mix(vec3(1), vec3(1.04,0.92,0.76), uRoomLight.w * (1.0 - uRoomLight.x));
        color = color * mix(0.60 + 0.40 * contact, 1.0, metallic) + ambient * ambientLevel * ambientTint * ao * contact + emission;
        if (uBakedMode > 0) {
          color = directSpecular + base.rgb * (1.0 - metallic) * baked * ambientLevel * ambientTint * mix(1.0, contact, .25)
            + environment * fresnel(nv, f0) * (1.0 - roughness * .55) * ambientLevel + emission;
        }
        if (uSurfaceMode != 50 && vWorld.x < 4.2) {
          color = practicals(color,vWorld);
          float flux = beam(vWorld,n) * uRoomLight.x;
          vec3 sun = mix(vec3(1.,.87,.69),vec3(1.,.58,.27),uRoomLight.w);
          color += (base.rgb*(1.-metallic)*2.9 + .025*environment)*sun*flux*contact;
          if (uSurfaceMode == 19 || uSurfaceMode == 32) {
            float rim=pow(1.-nv,3.);
            float smudge=texture(uInteriorTexture,vWorld.xy*1.7).b-.5;
            color += environment*(.098+.44*rim+smudge*.15)*ambientLevel;
            base.a+=.03*rim;
          }
        }
        // Approximate the long reflection of the two bedside practicals
        // on the planks. Intersect the view ray with each virtual light's
        // depth, broadening the reflection with the local board roughness.
        if (uSurfaceMode == 6 && n.y > .85 && vWorld.z < -.5) {
          vec2 direction = reflected.xz;
          float slope = max(.16,reflected.y);
          vec2 point = vWorld.xz + direction * (.15/slope);
          vec2 longAxis = direction / max(.01,length(direction));
          vec2 side = vec2(-longAxis.y,longAxis.x);
          vec2 toBar = vec2(3.979,-3.98) - point;
          float along = dot(toBar,longAxis);
          float spread = (.052+.185*max(.0,along))*roughness*2.;
          float sideOffset = dot(side,toBar)/spread;
          float bar = exp(-sideOffset*sideOffset) * smoothstep(-.26,.12,along)
            * exp(-max(0.,along)*1.95) * (1. - smoothstep(.4,1.68,along*slope));
          vec2 toLamp = vec2(1.92,-3.91) - vWorld.xz - direction * (.82/slope);
          float shade = exp(-dot(toLamp,toLamp)*4.);
          color += vec3(1.,.67,.39) * (bar*1.25*uFixtures.w+shade*.26*uFixtures.x) * uRoomLight.y
            * (1. - smoothstep(.24,.5,roughness)) * smoothstep(.023,.49,baked.g);
        }
        if (uSurfaceMode == 6) {
          // Catch the diffuse penumbra beneath the chair.
          vec2 offset = (vWorld.xz-vec2(2.96,-3.06+uChairTravel))*vec2(2.84,2.59);
          color *= 1.-.27*exp(-dot(offset,offset));
        }
        // The softbox warms the ceiling. Grazing light from the floor bar
        // falls off over the jamb, and the screen casts a cool spill across
        // the black panel as it rises with the desktop.
        if (uSurfaceMode == 8) {
          vec2 offset = (vWorld.xz-vec2(3.55,-3.6))*vec2(.88,1.14);
          color += vec3(.34,.145,.053)*exp(-dot(offset,offset))*uRoomLight.y*uFixtures.z;
        }
        if (uSurfaceMode == 4 || uSurfaceMode == 27) {
          vec3 offset = vWorld-vec3(3.979,clamp(vWorld.y,.22,1.56),-3.976);
          color += base.rgb * vec3(.16,.088,.035)*uRoomLight.y*uFixtures.w*max(0.,dot(-offset,n))
            / pow(.031+dot(offset,offset),1.5);
        }
        if (uSurfaceMode == 5 || uSurfaceMode == 7) {
          float mask = 1.-smoothstep(.44,.69,abs(vWorld.x-3.));
          float rise = abs(vWorld.y-uDeskHeight-.34);
          color += vec3(.018,.017,.054)*mask*(1.-smoothstep(.08,.34,rise));
        }
        if (uSurfaceMode == 5) {
          // The source mesh omitted slots hidden by the raised display.
          // Continue its staggered pattern across the newly exposed rows.
          float row = round((vWorld.y-1.305)/.04);
          float col = (vWorld.x-2.213838)/.04324324 - .36*mod(row,2.);
          float side = (col-round(col))*.04324324;
          float up = vWorld.y-(1.305+.04*row);
          float edge = length(vec2(side,max(abs(up)-.00415,0.)))-.00346;
          float aa = max(.0003,.54*max(fwidth(vWorld.x),fwidth(vWorld.y)));
          if (row >= 1. && row <= 9. && col > 4.5 && col < 31.5) {
            float slot = 1.-smoothstep(-aa, aa, edge);
            float lip = 1.-smoothstep(.0,aa+.0005,abs(edge));
            color *= 1.-.94*slot+.19*lip*step(up,0.);
          }
        }
        // The diffuse map already includes the warm practical lights.
        if (uUnlit) color = base.rgb + emission;
        if (uSurfaceMode == 50) {
          vec3 studio = base.rgb * (.44 + .98*max(0.,dot(n,normalize(vec3(-.5,.8,.5)))) + .33*nv)
            + environment * fresnel(nv, f0) * .55 + emission;
          vec3 rim = vec3(.105,.12,.14) * pow(1.-nv,3.) * (.38+roughness);
          color = mix(color, studio+rim, uInspection);
        } else color *= 1. - .94*uInspection;
        // Smooth adaptation to the brightest local source, before the film curve.
        color *= uAdapt;
        color = AgXToneMapping(color * vec3(1.49,1.11,.85));
        // Match the contrast of the Studio.blend preview.
        color = pow(max(color,vec3(0.)), vec3(1.15));
        if (uSurfaceMode == 23) {
          // Restore some dye chroma lost in the filmic roll-off and the
          // translucent door. Keep white midsoles and neutral leather neutral.
          float luma = dot(color,vec3(.2126,.7152,.0722));
          color = max(vec3(0.),mix(vec3(luma),color,1.23));
        }
        outColor = vec4(pow(color, vec3(1.0 / 2.2)), base.a);
      }`));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    uniforms = Object.fromEntries(['Model', 'ViewProjection', 'Normal', 'Base', 'Emissive', 'Camera', 'Handedness', 'HasTangent',
      'Unlit', 'AlphaCutoff', 'Texture', 'NormalTexture', 'MRTexture', 'EmissiveTexture', 'OcclusionTexture', 'ContactTexture',
      'Roughness', 'Metallic', 'NormalScale', 'OcclusionStrength', 'MapMask', 'UVSets', 'UVTransforms', 'LightCount',
      'LightPosition', 'LightColor', 'LightDirection', 'LightCones', 'ShadowIndex', 'ShadowCube', 'ShadowPlanes',
      'Actor', 'Cat', 'CatFeet', 'CatSteps', 'CatMotion', 'CatPose', 'CatShadow', 'CatPaws', 'CatSupport', 'RoomLight',
      'StudioTexture', 'ReturnsTexture', 'InteriorTexture', 'ReflectionTexture', 'StudioRanges', 'DeskHeight', 'PlanDoor',
      'BakedMode', 'BakedTexture', 'BakedRange', 'ClipEnabled', 'ClipPlane', 'DisplayBounds', 'SurfaceMode', 'SurfaceTexture', 'SurfaceProjection','Inspection','Time','Curtain','Cabinet','ChairTravel','Breeze','Sun','Fixtures','Adapt']
      .map(name => [name, gl.getUniformLocation(program, 'u' + name)]));
    gl.useProgram(program);
    depthProgram = gl.createProgram();
    gl.attachShader(depthProgram, shader(gl.VERTEX_SHADER, `#version 300 es
      layout(location=0) in vec3 aPosition;
      uniform mat4 uModel, uViewProjection;
      void main() { gl_Position = uViewProjection * uModel * vec4(aPosition, 1.0); }`));
    gl.attachShader(depthProgram, shader(gl.FRAGMENT_SHADER, `#version 300 es
      precision highp float;
      void main() { }`));
    gl.linkProgram(depthProgram);
    if (!gl.getProgramParameter(depthProgram, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(depthProgram));
    depthUniforms = { model: gl.getUniformLocation(depthProgram, 'uModel'), view: gl.getUniformLocation(depthProgram, 'uViewProjection') };
  } catch (error) { fail(error); return; }

  function parseGLB(buffer) {
    const view = new DataView(buffer);
    if (buffer.byteLength < 20 || view.getUint32(0, true) !== 0x46546c67) throw new Error('The room file is not a GLB.');
    if (view.getUint32(4, true) !== 2) throw new Error('The room needs glTF version 2.');
    const length = view.getUint32(8, true);
    if (length > buffer.byteLength) throw new Error('The room download is incomplete.');
    let json, binary;
    for (let offset = 12; offset + 8 <= length;) {
      const size = view.getUint32(offset, true), type = view.getUint32(offset + 4, true);
      offset += 8;
      if (offset + size > length) throw new Error('The GLB contains an incomplete chunk.');
      if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, offset, size)).replace(/\0+$/, ''));
      if (type === 0x004e4942) binary = buffer.slice(offset, offset + size);
      offset += size;
    }
    if (!json || !binary) throw new Error('The room GLB needs embedded geometry.');
    if ((json.extensionsRequired || []).some(name => ['KHR_draco_mesh_compression', 'EXT_meshopt_compression'].includes(name))) {
      throw new Error('Export the layout as an uncompressed GLB.');
    }
    return { json, binary };
  }
  const componentInfo = {
    5120: { bytes: 1, read: 'getInt8', max: 127 }, 5121: { bytes: 1, read: 'getUint8', max: 255 },
    5122: { bytes: 2, read: 'getInt16', max: 32767 }, 5123: { bytes: 2, read: 'getUint16', max: 65535 },
    5125: { bytes: 4, read: 'getUint32', max: 4294967295 }, 5126: { bytes: 4, read: 'getFloat32' },
  };
  const componentCount = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };
  function accessor(json, binary, index) {
    const a = json.accessors[index], info = componentInfo[a.componentType], count = componentCount[a.type];
    if (!info || !count) throw new Error('Unsupported room vertex format.');
    const result = new Float64Array(a.count * count), data = new DataView(binary);
    const read = offset => {
      const value = data[info.read](offset, true);
      return a.normalized && info.max ? Math.max(-1, value / info.max) : value;
    };
    if (a.bufferView !== undefined) {
      const bv = json.bufferViews[a.bufferView];
      if (bv.buffer !== 0) throw new Error('Room geometry must be embedded in its GLB.');
      const stride = bv.byteStride || count * info.bytes, offset = (bv.byteOffset || 0) + (a.byteOffset || 0);
      for (let i = 0; i < a.count; i++) for (let c = 0; c < count; c++) result[i * count + c] = read(offset + i * stride + c * info.bytes);
    }
    if (a.sparse) {
      const sparse = a.sparse, indices = sparse.indices, values = sparse.values;
      const ib = json.bufferViews[indices.bufferView], vb = json.bufferViews[values.bufferView];
      const ii = componentInfo[indices.componentType];
      for (let i = 0; i < sparse.count; i++) {
        const target = data[ii.read]((ib.byteOffset || 0) + (indices.byteOffset || 0) + i * ii.bytes, true);
        for (let c = 0; c < count; c++) result[target * count + c] = read((vb.byteOffset || 0) + (values.byteOffset || 0) + (i * count + c) * info.bytes);
      }
    }
    return { data: result, count: a.count, components: count, componentType: a.componentType };
  }
  function generatedNormals(positions, indices) {
    const normals = new Float32Array(positions.length), length = indices ? indices.length : positions.length / 3;
    for (let i = 0; i + 2 < length; i += 3) {
      const a = (indices ? indices[i] : i) * 3, b = (indices ? indices[i + 1] : i + 1) * 3;
      const c = (indices ? indices[i + 2] : i + 2) * 3;
      const u = [positions[b] - positions[a], positions[b + 1] - positions[a + 1], positions[b + 2] - positions[a + 2]];
      const v = [positions[c] - positions[a], positions[c + 1] - positions[a + 1], positions[c + 2] - positions[a + 2]];
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      for (const base of [a, b, c]) for (let k = 0; k < 3; k++) normals[base + k] += n[k];
    }
    for (let i = 0; i < normals.length; i += 3) {
      const length = Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1;
      for (let k = 0; k < 3; k++) normals[i + k] /= length;
    }
    return normals;
  }
  async function textureFromImage(json, binary, textureIndex) {
    const definition = json.textures[textureIndex], image = json.images[definition.source];
    let blob;
    if (image.bufferView !== undefined) {
      const bv = json.bufferViews[image.bufferView];
      blob = new Blob([binary.slice(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength)], { type: image.mimeType });
    } else if (image.uri && image.uri.startsWith('data:')) {
      blob = await (await fetch(image.uri)).blob();
    } else throw new Error('Room textures must be embedded in the GLB.');
    let bitmap, objectURL;
    if (window.createImageBitmap) bitmap = await createImageBitmap(blob, { colorSpaceConversion: 'none' });
    else {
      objectURL = URL.createObjectURL(blob);
      bitmap = await new Promise((resolve, reject) => {
        const img = new Image(); img.onload = () => resolve(img); img.onerror = () => reject(new Error('A room texture could not be decoded.')); img.src = objectURL;
      });
    }
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
    const sampler = (json.samplers || [])[definition.sampler] || {};
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, sampler.wrapS || gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, sampler.wrapT || gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, sampler.magFilter || gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, sampler.minFilter || gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    if (bitmap.close) bitmap.close();
    if (objectURL) URL.revokeObjectURL(objectURL);
    return texture;
  }
  // Keep the lightmapped room intact on disk. Replace only the old props and
  // apply the new layout before computing bounds, mirror planes and collisions.
  const retiredProps = new Set([
    ...(config.bathUrl ? window.RoomBath.retired : []),
    ...plan.retire, 'Closed laptop', 'Desk catchall', 'Fabric in desk catchall', 'Desk large mat',
    'Desk small speaker', 'Desk small speaker.001', 'Desk pegboard trays and tools',
    'R3 | Desk small speaker driver and badge', 'R3 | Desk small speaker.001 driver and badge',
    'Bedside details', 'Bedside tray', 'Runtime | Desk fixed power cable',
    'Runtime | Desk cable tray', 'Runtime | Desk suspended cables',
    'Grey quilt rumpled across foot', 'Olive duvet with edge drape', 'Olive pillow', 'Olive pillow.001',
  ]);
  const studioSurfaces = new Map([
    ['South wall', 27], ['West above window', 27], ['West below window', 27], ['Light grey area rug', 15], ['Window blinds', 16],
    ['Sneaker case frame', 17], ['Sneaker shelves', 18], ['Sneaker clear doors', 19],
    ['Walnut | Corner light', 20], ['Walnut | Entry and trim', 21],
    ['Fan cylindrical base', 22], ['Bladeless fan oval', 22],
    ['Orange sneaker poster backing', 28], ['Sneaker poster type', 29],
    ['Entrance open door', 24],
    ['Walnut | Project trays', 25], ['Atelier | Chair', 26], ['Atelier | Suspension', 30],
    ['Atelier | Gallery', 31], ['Atelier | Acrylic', 32],
    ['Atelier | Sneakers 1', 23], ['Atelier | Sneakers 2', 23], ['Atelier | Sneakers 3', 23],
    ['Olive duvet with edge drape', 33], ['Grey quilt rumpled across foot', 33],
    ['Olive pillow', 33], ['Olive pillow.001', 33],
    ['70 inch oak standing desk', 3], ['North wall', 4], ['Desk wall pegboard', 5],
    ['Bathtub', 38], ['Black bathroom hamper', 41], ['Hamper lid', 41], ['Bathroom ceiling', 8],
    ...window.RoomBath.flooring.map(([name]) => [name, 6]),
    ['Bedroom floorboards', 6], ['Runtime | Closet floor', 6], ['Walnut | Slats and shelf light', 7], ['Bedroom ceiling', 8],
    ['Bedside black drawers', 9], ['Walnut | Bedside', 10], ['Workbench | Desktop kit', 11],
    ['Circular video panel diffuser', 14], ['Window low bookcase', 12], ['Walnut | Printer', 12], ['Desk collectible shelf', 13],
  ]);
  const adjustments = new Map();
  for (const [names, [x,y,z,tx,ty,tz,yaw = 0]] of plan.move) {
    const pose = multiply(rotationY(yaw, [tx,ty,tz]), nodeMatrix({scale: [x,y,z]}));
    for (const name of names) adjustments.set(name, pose);
  }
  // Apply this to the hinge parent once, so the hooks, handle, coats and leaf
  // share the same transform. The original leaf is 30 degrees out of square.
  function rotationY(angle, translation) {
    const half = angle * Math.PI / 360;
    return nodeMatrix({rotation: [0, Math.sin(half), 0, Math.cos(half)], translation});
  }
  function placeFurnishing(name, model) {
    if (adjustments.has(name)) model.set(multiply(adjustments.get(name), model));
    if (name === 'R4 | Entrance open door hinge') {
      const { hinge, angle } = plan.entrance;
      model.set(rotationY(-30-angle, [hinge[0],0,-hinge[1]]));
    } else if (name === 'R4 | entrance jamb stops and casing') {
      model.set(multiply(rotationY(-90, [2.83,0,-4-plan.entrance.wall]), model));
    }

    if (name === 'Desk wall pegboard') {
      // Scale about the board center and keep the lower edge above the seated display.
      model[0] = 1.6 / 1.85; model[12] = 3 * (1 - model[0]);
      model[5] = .56 / .74; model[13] = 1.565 - 1.46 * model[5];
    } else if (name === 'R3 | articulated microphone mount' || name === 'R3 | circular panel articulated desk mount'
        || name === 'Circular video panel black housing' || name === 'Circular video panel diffuser') {
      model[14] += .125;
    } else if (name === 'Mouse') {
      model[13] -= .02;
    }
  }
  // Count completed work, including decoding/upload and a real first frame.
  // The cats load separately and never gate entry.
  let progress = 0;
  function completed(weight) {
    progress += weight;
    emit('room:progress', { value: Math.min(1, progress / 100) });
  }
  async function importModel(url, anatomy = false, weight = 0) {
    const imported = [], importedLights = [], samples = [];
    let triangles = 0;
    const response = await fetch(url, { cache: 'no-cache' });
    if (!response.ok) throw new Error('Room model returned HTTP ' + response.status + '.');
    const { json, binary } = parseGLB(await response.arrayBuffer());
    if (weight) completed(weight * .75);
    const materialDefinitions = json.materials || [];
    const textures = new Map();
    const mapInfos = m => [m.pbrMetallicRoughness && m.pbrMetallicRoughness.baseColorTexture, m.normalTexture,
      m.pbrMetallicRoughness && m.pbrMetallicRoughness.metallicRoughnessTexture, m.emissiveTexture, m.occlusionTexture];
    for (const m of materialDefinitions) {
      for (const texture of mapInfos(m)) if (texture && !textures.has(texture.index)) {
        textures.set(texture.index, await textureFromImage(json, binary, texture.index));
      }
    }
    const materials = materialDefinitions.map(m => {
      const pbr = m.pbrMetallicRoughness || {}, infos = mapInfos(m);
      const strength = m.extensions && m.extensions.KHR_materials_emissive_strength;
      const transforms = infos.map(info => {
        const t = info && info.extensions && info.extensions.KHR_texture_transform || {};
        const [sx, sy] = t.scale || [1, 1], [x, y] = t.offset || [0, 0], c = Math.cos(t.rotation || 0), s = Math.sin(t.rotation || 0);
        return [c * sx, s * sx, 0, -s * sy, c * sy, 0, x, y, 1];
      });
      return { base: pbr.baseColorFactor || [1, 1, 1, 1], maps: infos.map(info => info ? textures.get(info.index) : null),
        mapMask: infos.reduce((mask, info, i) => mask | (info ? 1 << i : 0), 0), transforms: new Float32Array(transforms.flat()),
        uvSets: new Int32Array(infos.map(info => { const t = info && info.extensions && info.extensions.KHR_texture_transform;
          return t && t.texCoord !== undefined ? t.texCoord : info && info.texCoord || 0; })),
        roughness: pbr.roughnessFactor === undefined ? 1 : pbr.roughnessFactor,
        metallic: pbr.metallicFactor === undefined ? 1 : pbr.metallicFactor,
        normalScale: m.normalTexture && m.normalTexture.scale !== undefined ? m.normalTexture.scale : 1,
        occlusionStrength: m.occlusionTexture && m.occlusionTexture.strength !== undefined ? m.occlusionTexture.strength : 1,
        emissive: (m.emissiveFactor || [0, 0, 0]).map(v => v * (strength ? strength.emissiveStrength : 1)),
        blend: m.alphaMode === 'BLEND', cutoff: m.alphaMode === 'MASK' ? (m.alphaCutoff === undefined ? 0.5 : m.alphaCutoff) : -1,
        bakedGroup: m.extras && m.extras.r4LightGroup, vertexLight: !!(m.extras && m.extras.r5VertexLight),
        unlit: !!(m.extensions && m.extensions.KHR_materials_unlit), doubleSided: !!m.doubleSided };
    });
    const fallback = { base: [0.7, 0.7, 0.7, 1], emissive: [0, 0, 0], cutoff: -1, maps: [], mapMask: 0, roughness: 0.8, metallic: 0,
      normalScale: 1, occlusionStrength: 1, uvSets: new Int32Array(5), transforms: new Float32Array(Array(5).fill([1,0,0,0,1,0,0,0,1]).flat()) };
    function addPrimitive(primitive, model, name, onHinge) {
      if (primitive.mode !== undefined && primitive.mode !== 4) throw new Error('The layout exporter must use triangle meshes.');
      const attrs = primitive.attributes, material = materials[primitive.material] || fallback;
      const position = accessor(json, binary, attrs.POSITION);
      // The orange print has five rows of tall condensed lettering. Local
      // positive Z points down the page. Leave the label below it untouched.
      if (name === 'Sneaker poster type') {
        const pts = position.data, print = plan.poster;
        for (let i = 0; i < pts.length; i += 3) {
          if (pts[i + 2] > .55) continue;
          const row = print.top + Math.round((pts[i + 2] - print.top) / print.pitch) * print.pitch;
          pts[i] = print.left + (pts[i] - print.left) * print.widthScale;
          pts[i + 2] = row + (pts[i + 2] - row) * print.heightScale;
        }
      }
      const index = primitive.indices === undefined ? null : accessor(json, binary, primitive.indices);
      if (config.bathUrl && name === 'Plants') window.RoomBath.keepPlants(index, position.data, model);
      const normal = attrs.NORMAL === undefined ? generatedNormals(position.data, index && index.data) : accessor(json, binary, attrs.NORMAL).data;
      const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      const buffers = new Map(), sizes = [];
      let element;
      function attribute(location, data, components) {
        const buffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        buffers.set(location, buffer);
        sizes[location] = components;
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(location); gl.vertexAttribPointer(location, components, gl.FLOAT, false, 0, 0);
      }
      attribute(0, position.data, 3); attribute(1, normal, 3);
      for (const [set, location] of [[0, 2], [1, 5]]) {
        const index = attrs['TEXCOORD_' + set];
        if (index !== undefined) attribute(location, accessor(json, binary, index).data, 2);
        else { gl.disableVertexAttribArray(location); gl.vertexAttrib2f(location, 0, 0); }
      }
      if (attrs.TANGENT !== undefined) attribute(4, accessor(json, binary, attrs.TANGENT).data, 4);
      else { gl.disableVertexAttribArray(4); gl.vertexAttrib4f(4, 1, 0, 0, 1); }
      if (attrs.COLOR_0 !== undefined) { const color = accessor(json, binary, attrs.COLOR_0); attribute(3, color.data, color.components); }
      else { gl.disableVertexAttribArray(3); gl.vertexAttrib4f(3, 1, 1, 1, 1); }
      if (attrs._R5_IRRADIANCE !== undefined) attribute(6, accessor(json, binary, attrs._R5_IRRADIANCE).data, 3);
      else { gl.disableVertexAttribArray(6); gl.vertexAttrib3f(6, 0, 0, 0); }
      if (material.vertexLight && attrs._R5_IRRADIANCE === undefined) throw new Error('Missing mesh lighting on ' + name);
      if (material.bakedGroup && attrs.TEXCOORD_1 === undefined) throw new Error('Missing light UVs on ' + name);
      if (/^(Bathroom large mirror|Closet mirror panel)$/.test(name)) {
        material.blend = false; material.base = [.32, .34, .35, 1]; material.metallic = .65;
      }
      if (/^Sneaker (case frame|clear doors|shelves)$/.test(name)) {
        material.depthWrite = true;
        material.base = [...material.base.slice(0,3), name === 'Sneaker case frame' ? .48 : name === 'Sneaker shelves' ? .25 : .068];
      }
      let indexType;
      if (index) {
        const constructors = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array };
        if (!constructors[index.componentType]) throw new Error('Unsupported triangle index format.');
        const buffer = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new constructors[index.componentType](index.data), gl.STATIC_DRAW);
        element = buffer;
        indexType = index.componentType;
      }
      const center = [0, 0, 0];
      for (let i = 0; i < position.data.length; i++) center[i % 3] += position.data[i] / position.count;
      const count = index ? index.count : position.count;
      const worldBounds = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
      const local = onHinge && { min: worldBounds.min.slice(), max: worldBounds.max.slice() };
      for (let i = 0; i < position.data.length; i += 3) {
        const p = transformPoint(model, position.data.subarray(i, i + 3));
        if (onHinge) window.RoomDoors.local(p, leaf).forEach((v, axis) => {
          local.min[axis] = Math.min(local.min[axis], v);
          local.max[axis] = Math.max(local.max[axis], v);
        });
        p.forEach((v, axis) => { worldBounds.min[axis] = Math.min(worldBounds.min[axis], v); worldBounds.max[axis] = Math.max(worldBounds.max[axis], v); });
      }
      const finish = url === config.bathUrl && window.RoomBath.finishes[materialDefinitions[primitive.material].name];
      const fillMode = finish || studioSurfaces.get(name) || (/wall|return|soffit|lintel/i.test(name) ? 27 : 0);
      imported.push({ name, fillMode, materialName: materialDefinitions[primitive.material]?.name,
        geometry: anatomy ? null : { position: new Float32Array(position.data), index: index ? new Uint32Array(index.data) : null, buffers, sizes, element }, bounds: worldBounds, originalBounds: { min: worldBounds.min.slice(), max: worldBounds.max.slice() },
        originalModel: new Float32Array(model), vao, material, model: model.slice(), normal: normalMatrix(model), indexType, count, hasTangent: attrs.TANGENT !== undefined, center: transformPoint(model, center),
        cullRadius: Math.hypot(worldBounds.max[0] - worldBounds.min[0], worldBounds.max[1] - worldBounds.min[1],
          worldBounds.max[2] - worldBounds.min[2]) * .5,
        mirrored: model[0] * (model[5] * model[10] - model[6] * model[9]) - model[4] * (model[1] * model[10] - model[2] * model[9]) + model[8] * (model[1] * model[6] - model[2] * model[5]) < 0 });
      if (onHinge) {
        const mesh = imported[imported.length - 1];
        hinged.push({ mesh, ...local, center: mesh.center.slice() });
      }
      triangles += Math.floor(count / 3);
      if (anatomy) for (let i = 0; i < position.data.length; i += 3) samples.push(transformPoint(model, position.data.subarray(i, i + 3)));
    }
    const visit = (index, parent, onHinge = false) => {
      const node = json.nodes[index], model = multiply(parent, nodeMatrix(node));
      if (url === config.modelUrl && config.workbenchUrl) {
        if (retiredProps.has(node.name)) return;
        placeFurnishing(node.name, model);
        if (node.name === 'R4 | Entrance open door hinge') onHinge = true;
      }
      if (node.mesh !== undefined) {
        const primitives = json.meshes[node.mesh].primitives;
        for (const primitive of primitives) addPrimitive(primitive, model, node.name || '', onHinge);
        // The original floor stopped at the mirror track, and the rail behind
        // the fixed panel had no supports. Reuse the floor quad and chrome
        // tube so opening the left bay doesn't reveal the void or a floating rod.
        if (node.name === 'Bedroom floorboards') {
          addPrimitive(primitives[0], nodeMatrix({translation: [4,0,-.82], scale: [.58/4,1,2.38/4.2]}),
            'Runtime | Closet floor');
          if (config.bathUrl) for (const [name,x0,x1,z0,z1] of window.RoomBath.flooring) {
            addPrimitive(primitives[0], nodeMatrix({translation: [x0,0,-z0], scale: [(x1-x0)/4,1,(z1-z0)/4.2]}), name);
          }
        } else if (node.name === 'Closet fittings') {
          for (const z of [-3.11, -2.30]) {
            addPrimitive(primitives[0], nodeMatrix({rotation: [0,0,Math.SQRT1_2,Math.SQRT1_2],
              translation: [4.45,1.95,z], scale: [.75,.3,.75]}), 'Runtime | Closet rail bracket');
          }
        }
      }
      const reference = node.extensions && node.extensions.KHR_lights_punctual;
      if (reference && json.extensions && json.extensions.KHR_lights_punctual) {
        const light = json.extensions.KHR_lights_punctual.lights[reference.light];
        const direction = [-model[8], -model[9], -model[10]], length = Math.hypot(...direction) || 1;
        importedLights.push({ name: light.name || node.name || '', position: transformPoint(model, [0, 0, 0]),
          direction: direction.map(v => v / length), type: light.type === 'directional' ? 1 : light.type === 'spot' ? 2 : 0,
          intensity: light.intensity === undefined ? 1 : light.intensity, color: light.color || [1, 1, 1], range: light.range || 0,
          cones: [Math.cos(light.spot && light.spot.innerConeAngle || 0), Math.cos(light.spot && light.spot.outerConeAngle || Math.PI / 4)] });
      }
      for (const child of node.children || []) visit(child, model, onHinge);
    };
    const scene = json.scenes && json.scenes[json.scene || 0];
    if (!scene) throw new Error('The room GLB has no scene.');
    for (const root of scene.nodes || []) visit(root, identity());
    if (!imported.length) throw new Error('The GLB contains no visible meshes.');
    if (weight) completed(weight * .25);
    return { meshes: imported, lights: importedLights, triangles, samples };
  }
  function makeBallMesh() {
    const radius = .057, vertices = [], normals = [];
    const rings = 8, slices = 12;
    const spherePoint = (latitude, longitude) => {
      const phi = latitude * Math.PI / rings, theta = longitude * 2 * Math.PI / slices;
      return [Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta)];
    };
    function vertex(point) { vertices.push(...point.map(value => value * radius)); normals.push(...point); }
    for (let latitude = 0; latitude < rings; latitude++) for (let longitude = 0; longitude < slices; longitude++) {
      const a = spherePoint(latitude, longitude), b = spherePoint(latitude + 1, longitude),
        c = spherePoint(latitude + 1, longitude + 1), d = spherePoint(latitude, longitude + 1);
      vertex(a); vertex(b); vertex(c); vertex(a); vertex(c); vertex(d);
    }
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    for (const [slot, values] of [[0, vertices], [1, normals]]) {
      const buffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(values), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(slot); gl.vertexAttribPointer(slot, 3, gl.FLOAT, false, 0, 0);
    }
    for (const slot of [2, 3, 4, 5, 6]) gl.disableVertexAttribArray(slot);
    gl.vertexAttrib2f(2, 0, 0); gl.vertexAttrib4f(3, 1, 1, 1, 1);
    gl.vertexAttrib4f(4, 1, 0, 0, 1); gl.vertexAttrib2f(5, 0, 0);
    gl.bindVertexArray(null);
    return { name: 'Runtime | Cat play ball', vao, model: identity(), normal: new Float32Array([1,0,0,0,1,0,0,0,1]),
      center: [0,0,0], bounds: { min: [-radius,-radius,-radius], max: [radius,radius,radius] },
      material: { base: [.93,.31,.19,1], emissive: [0,0,0], cutoff: -1, maps: [], mapMask: 0,
        roughness: .62, metallic: 0, normalScale: 1, occlusionStrength: 1, unlit: false,
        blend: false, doubleSided: false, uvSets: new Int32Array(5),
        transforms: new Float32Array(Array(5).fill([1,0,0,0,1,0,0,0,1]).flat()) },
      indexType: null, count: vertices.length / 3, hasTangent: false, mirrored: false };
  }
  let reflection;
  async function loadBakedLighting() {
    if (!config.lightingUrl) return;
    const response = await fetch(config.lightingUrl);
    if (!response.ok) throw new Error('Room lighting could not load.');
    const manifest = await response.json();
    // Only the legacy 4K maps have half-size phone variants. Decode one
    // bitmap at a time to bound peak memory during the initial upload.
    const compact = compactViewport.matches;
    const atlases = Object.entries({ ...manifest.groups, reflection: manifest.reflection, interior: manifest.interior });
    for (const [group, definition] of atlases) {
      // The WebP URLs are stable across re-bakes. Revalidate against the current GLBs.
      const image = await fetch(compact && definition.compactUrl || definition.url, { cache: 'no-cache' });
      if (!image.ok) throw new Error('Room light atlas could not load.');
      // RGBM alpha carries HDR magnitude, so decoding must preserve straight RGB.
      const bitmap = await createImageBitmap(await image.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
      const texture = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap); bitmap.close();
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (group === 'interior') {
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.generateMipmap(gl.TEXTURE_2D);
        const af = gl.getExtension('EXT_texture_filter_anisotropic');
        if (af) gl.texParameterf(gl.TEXTURE_2D, af.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(4, gl.getParameter(af.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
      }
      if (group === 'studio' || group === 'returns') {
        // The fifth lightmap has 5 texels of padding between UV islands.
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 2);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.generateMipmap(gl.TEXTURE_2D);
      }
      if (group === 'reflection') {
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.generateMipmap(gl.TEXTURE_2D);
        reflection = { texture, range: definition.rgbmRange };
      } else bakedTextures.set(group, { texture, range: definition.rgbmRange });
      completed(28 / atlases.length);
    }
  }
  async function loadModel() {
    const [model, workbench, cloth, bath] = await Promise.all([
      importModel(config.modelUrl || '/room/room-cat-furniture.glb', false, 35),
      config.workbenchUrl ? importModel(config.workbenchUrl, false, 21) : null,
      config.textilesUrl ? importModel(config.textilesUrl, false, 6) : null,
      config.bathUrl ? importModel(config.bathUrl, false, 3) : null,
      loadBakedLighting(),
    ]);
    meshes = model.meshes; lights = model.lights; triangleCount = model.triangles;
    for (const addition of [workbench, cloth, bath]) if (addition) {
      meshes.push(...addition.meshes);
      triangleCount += addition.triangles;
    }
    if (!lights.length) lights = [{ name: 'Window fallback', position: [0.2, 1.75, -1.3], direction: [0, -1, 0], type: 0,
      intensity: 9, color: [0.84, 0.91, 1], range: 0, cones: [1, 0] }];
    lights = lights.slice(0, MAX_LIGHTS).map(light => ({ ...light,
      fill: /Bedroom ceiling soft fill/i.test(light.name) ? 0.8 : 1 }));
    initializeRuntimeSurfaces();
    motion = window.createSceneMotion({ gl, meshes, camera, desk, doors, config, canvas, multiply, identity, nodeMatrix,
      normalMatrix, transformPoint, rotationY, viewExtent, sit, toggleDoor, canSwing: walk.canSwing, seated: () => walk.seated, lighting,
      invalidate() { sceneRevision++; invalidate(); }
    });
    if (catPlay) ballMesh = makeBallMesh();
    buildContactTexture(); buildShadowCube();
    gl.bindVertexArray(null);
    loaded = true;
    camera.yaw = portrait() ? config.spawn.portraitYaw : config.spawn.yaw;
    render();
    completed(7);
    emit('room:ready', { meshes: meshes.length, triangles: triangleCount });
    emit('room:destination', { id: walk.destination });
    notifyDesk(true);
    updateProximity(true); invalidate();
    await Promise.all(cats.map(cat => loadCat(cat).catch(error => {
      emit(cat.id + ':error', { message: error.message }); console.warn(cat.name + ':', error.message);
    })));
  }
  async function loadCat(cat) {
    const response = await fetch('/room/' + cat.id + '/asset.json', { cache: 'no-store' });
    if (!response.ok) throw new Error(cat.name + '’s 3D model is not ready yet.');
    const manifest = await response.json();
    if (manifest.status === 'pending') { emit(cat.id + ':pending', { message: manifest.message || cat.name + '’s 3D model is being prepared.' }); return; }
    if (manifest.status !== 'ready') throw new Error(manifest.message || cat.name + '’s model is unavailable.');
    const model = await importModel(manifest.modelUrl || '/room/' + cat.id + '/' + cat.id + '.glb', true);
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    model.samples.forEach(p => p.forEach((v, i) => { min[i] = Math.min(min[i], v); max[i] = Math.max(max[i], v); }));
    const height = max[1] - min[1], low = model.samples.filter(p => p[1] < min[1] + height * 0.10);
    let feet = manifest.feet;
    if (!feet) {
      const xs = low.map(p => p[0]).sort((a, b) => a - b), zs = low.map(p => p[2]).sort((a, b) => a - b);
      const quantile = (a, f) => a[Math.min(a.length - 1, Math.floor(a.length * f))];
      feet = [[quantile(xs,.2),0,quantile(zs,.8)], [quantile(xs,.8),0,quantile(zs,.8)],
        [quantile(xs,.2),0,quantile(zs,.2)], [quantile(xs,.8),0,quantile(zs,.2)]];
      for (let pass = 0; pass < 12; pass++) {
        const totals = feet.map(() => [0, 0, 0]);
        for (const p of low) {
          let nearest = 0, distance = Infinity;
          feet.forEach((foot, i) => { const d = Math.hypot(p[0] - foot[0], p[2] - foot[2]); if (d < distance) { distance = d; nearest = i; } });
          totals[nearest][0] += p[0]; totals[nearest][1] += p[2]; totals[nearest][2]++;
        }
        feet = totals.map((sum, i) => sum[2] ? [sum[0] / sum[2], 0, sum[1] / sum[2]] : feet[i]);
      }
      feet.sort((a, b) => b[2] - a[2]);
      feet = [...feet.slice(0, 2).sort((a, b) => a[0] - b[0]), ...feet.slice(2).sort((a, b) => a[0] - b[0])];
    }
    cat.controller.ready({ min, max, feet, rootHeight: manifest.rootHeight, legRadius: manifest.legRadius });
    cat.triangles = model.triangles;
    catMeshes.push(...model.meshes.map(mesh => ({ ...mesh, cat })));
    updateProximity(true); invalidate();
  }

  function sceneSuspended() {
    const refs = document.getElementById('references');
    return document.hidden || !!document.querySelector('dialog[open]') || !!(refs && !refs.hidden);
  }
  function deskState() {
    return { loaded: desk.loaded, height: desk.height, target: desk.target, min: desk.min, max: desk.max,
      moving: desk.moving, blocked: desk.blocked, message: desk.message, offset: desk.height - desk.initial,
      movingMeshes: [...new Set(desk.meshes.map(mesh => mesh.name))],
      bounds: desk.meshes.map(mesh => ({ name: mesh.name, min: mesh.bounds.min.slice(), max: mesh.bounds.max.slice() })) };
  }
  function notifyDesk(force = false) {
    const now = performance.now();
    if (force || now - lastDeskEvent > 100) { lastDeskEvent = now; emit('desk:state', deskState()); }
  }
  function initializeRuntimeSurfaces() {
    for (const definition of mirrorDefinitions) {
      const surfaces = meshes.filter(mesh => mesh.name === definition.name);
      if (!surfaces.length) continue;
      const min = [0, 1, 2].map(i => Math.min(...surfaces.map(mesh => mesh.bounds.min[i])));
      const max = [0, 1, 2].map(i => Math.max(...surfaces.map(mesh => mesh.bounds.max[i])));
      const point = min.map((v, i) => (v + max[i]) / 2);
      const mirror = { ...definition, ...runtimeMath.reflection(point, definition.normal), point, min, max,
        corners: [[point[0],min[1],min[2]], [point[0],min[1],max[2]], [point[0],max[1],min[2]], [point[0],max[1],max[2]]],
        captures: 0, lastTime: 0, width: 0, height: 0, target: null, visible: false, reason: 'not rendered', signature: '' };
      mirrors.push(mirror); surfaces.forEach(mesh => { mesh.mirror = mirror; });
    }
    closetMirror = mirrors.find(m => m.id === 'closet');
    panel = meshes.find(m => m.name === 'Closet mirror panel');
    if (closetMirror && panel) {
      for (const mesh of meshes) if (mesh === panel || mesh.mirror === closetMirror) {
        slider.push({ mesh, centerZ: mesh.center[2] });
      }
      closetMirror.start = [closetMirror.min[2], closetMirror.max[2]];
    }
    meshes.filter(mesh => mesh.name === 'Runtime | Monitor screen').forEach(mesh => { mesh.screen = true; });
    const desktop = meshes.find(mesh => mesh.name === '70 inch oak standing desk');
    desk.loaded = !!desktop && meshes.some(mesh => mesh.name === 'Runtime | Desk upper legs');
    if (desk.loaded) {
      desk.initial = Math.round(desktop.bounds.max[1] * 1000) / 1000;
      desk.height = desk.target = desk.initial;
      desk.meshes = meshes.filter(mesh => deskNames.includes(mesh.name));
      desk.meshes.forEach(mesh => { mesh.originalCenter = mesh.center.slice(); });
      for (const box of obstacles) if (/^Desk (top|left leg|right leg)$/i.test(box.name || '')) {
        desk.colliders.push({ box, minY: box.minY || 0, maxY: box.maxY });
        if (box.name === 'Desk top') desk.topCollider = { ...box };
      }
    }
    if (window.createMonitorScreen && meshes.some(mesh => mesh.screen)) {
      monitor.source = window.createMonitorScreen({ onChange(painted) { monitor.pendingCanvas = painted; invalidate(); } });
      monitor.pendingCanvas = monitor.source.canvas;
      monitor.source.ready.then(() => { monitor.pendingCanvas = monitor.source.canvas; invalidate(); });
    }
  }
  function uploadMonitor() {
    if (!monitor.pendingCanvas) return;
    if (!monitor.texture) {
      monitor.texture = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, monitor.texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    gl.bindTexture(gl.TEXTURE_2D, monitor.texture); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, monitor.pendingCanvas);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    monitor.pendingCanvas = null; monitor.uploads++; monitor.version++; monitor.loaded = true; sceneRevision++;
  }
  function deskClear(height) {
    return !desk.topCollider || runtimeMath.deskClearance(desk.topCollider, height - desk.initial, camera);
  }
  // Always derive the hardware, hooks, clothes and panel from their loaded
  // transforms. Incremental rotations would slowly move them off the hinge.
  function rotateDoor(delta) {
    const [x, y] = leaf.hinge, [east, north] = leaf.direction;
    const rotation = multiply(rotationY(delta, [x, 0, -y]), nodeMatrix({translation: [-x, 0, y]}));
    for (const { mesh, center, min, max } of hinged) {
      if (delta === 0) {
        // Restore the tight vertex bounds at rest, especially on curved hooks.
        mesh.model = mesh.originalModel;
        mesh.normal = normalMatrix(mesh.model);
        mesh.center = center;
        mesh.bounds.min = mesh.originalBounds.min.slice();
        mesh.bounds.max = mesh.originalBounds.max.slice();
        continue;
      }
      mesh.model = multiply(rotation, mesh.originalModel);
      mesh.normal = normalMatrix(mesh.model);
      mesh.center = transformPoint(rotation, center);
      // Bound the oriented box in XZ. East is negative, north is positive.
      mesh.bounds.min[0] = x + east * max[0] + north * min[2];
      mesh.bounds.max[0] = x + east * min[0] + north * max[2];
      mesh.bounds.min[2] = -y - north * max[0] + east * max[2];
      mesh.bounds.max[2] = -y - north * min[0] + east * min[2];
    }
  }
  function slideMirror(offset) {
    for (const { mesh, centerZ } of slider) {
      mesh.model[14] = mesh.originalModel[14] + offset;
      mesh.center[2] = centerZ + offset;
      mesh.bounds.min[2] = mesh.originalBounds.min[2] + offset;
      mesh.bounds.max[2] = mesh.originalBounds.max[2] + offset;
    }
    // Moving parallel to the mirror leaves the reflection plane unchanged.
    const m = closetMirror;
    m.min[2] = m.start[0] + offset; m.max[2] = m.start[1] + offset;
    m.point[2] = (m.min[2] + m.max[2]) / 2;
    m.corners.forEach((p, i) => { p[2] = i % 2 ? m.max[2] : m.min[2]; });
  }
  function stepDoors(dt, instant = motionPreference.matches) {
    if (!doors.moving) return;
    doors.step(dt, instant, rotateDoor, slideMirror);
    sceneRevision++; shadowDirty = true; dirty = true;
    if (!doors.moving) updateProximity();
  }
  function toggleDoor(id) {
    if (inputBlocked() || !slider.length || !hinged.length || !['door', 'mirror'].includes(id)) return false;
    motion.furniture?.resetDrawers?.();
    if (!doors.toggle(id)) return goTo('closet');
    if (id === 'door') stopInput();
    stepDoors(0);
    updateProximity(); invalidate();
    return true;
  }
  function applyDeskHeight(height) {
    desk.height = height;
    const offset = height - desk.initial;
    for (const mesh of desk.meshes) {
      mesh.model[13] = mesh.originalModel[13] + offset;
      mesh.center[1] = mesh.originalCenter[1] + offset;
      mesh.bounds.min[1] = mesh.originalBounds.min[1] + offset; mesh.bounds.max[1] = mesh.originalBounds.max[1] + offset;
    }
    for (const { box, minY, maxY } of desk.colliders) {
      box.minY = box.name === 'Desk top' ? minY + offset : minY;
      box.maxY = maxY + offset;
    }
    sceneRevision++; shadowDirty = true; dirty = true;
  }
  function setDeskHeight(value) {
    const height = runtimeMath.deskHeight(value, desk.min, desk.max);
    if (!desk.loaded || height === null) return false;
    desk.blocked = height < desk.height && !deskClear(height);
    if (desk.blocked) {
      desk.target = desk.height; desk.moving = false; desk.message = 'Move out from under the desk before lowering it.';
      notifyDesk(true); return false;
    }
    desk.message = ''; desk.target = height; desk.moving = Math.abs(height - desk.height) > 0.00001;
    notifyDesk(true); invalidate(); return true;
  }
  function stepDesk(dt) {
    if (!desk.moving || sceneSuspended()) return;
    const height = runtimeMath.deskStep(desk.height, desk.target, dt, motionPreference.matches);
    if (height < desk.height && !deskClear(height)) {
      desk.target = desk.height; desk.moving = false; desk.blocked = true;
      desk.message = 'Move out from under the desk before lowering it.'; notifyDesk(true); return;
    }
    applyDeskHeight(height);
    desk.moving = Math.abs(desk.target - height) > 0.00001;
    notifyDesk(!desk.moving);
  }
  function mirrorState() {
    return mirrors.map(mirror => ({ name: mirror.name, plane: Array.from(mirror.plane), min: mirror.min.slice(), max: mirror.max.slice(),
      captures: mirror.captures, width: mirror.width, height: mirror.height, visible: mirror.visible, reason: mirror.reason,
      lastCaptureCamera: mirror.lastCaptureCamera, reflectedEye: mirror.reflectedEye, sceneRevision: mirror.sceneRevision }));
  }
  function mirrorTarget(mirror, width, height) {
    const limit = mirror.id === 'bathroom' ? (compactViewport.matches ? 1024 : 1728) : (compactViewport.matches ? 640 : 1344);
    const scale = Math.min(limit / width, limit / height, 1), w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale));
    if (mirror.target && mirror.width === w && mirror.height === h) return;
    if (mirror.target) { gl.deleteTexture(mirror.target.texture); gl.deleteRenderbuffer(mirror.target.depth); gl.deleteFramebuffer(mirror.target.framebuffer); }
    const texture = gl.createTexture(), depth = gl.createRenderbuffer(), framebuffer = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, texture); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0); gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('The browser could not allocate a mirror capture.');
    mirror.target = { texture, depth, framebuffer }; mirror.width = w; mirror.height = h; mirror.signature = '';
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  function buildContactTexture() {
    // A small static floor-occlusion field adds contact at furniture feet without
    // a screen-space pass. It affects only upward surfaces near floor height.
    const size = 256, data = new Uint8Array(size * size);
    const feet = obstacles.filter(b => b.name !== 'Open entrance door' && (b.minY || 0) < 0.07 && (b.maxY || 3) > 0.15);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const px = -0.2 + (x + 0.5) / size * 7.6, pz = -5 + (y + 0.5) / size * 5.4;
      let occlusion = 1;
      for (const b of feet) {
        const dx = Math.max(b.minX - px, 0, px - b.maxX), dz = Math.max(b.minZ - pz, 0, pz - b.maxZ);
        occlusion = Math.min(occlusion, 1 - 0.52 * Math.exp(-(dx * dx + dz * dz) / 0.022));
      }
      data[y * size + x] = Math.round(occlusion * 255);
    }
    contactTexture = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, contactTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, size, size, 0, gl.RED, gl.UNSIGNED_BYTE, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
  function buildShadowCube() {
    let lightIndex = lights.findIndex(light => /window|daylight/i.test(light.name) && light.type !== 1);
    if (lightIndex < 0) lightIndex = lights.findIndex(light => light.type !== 1);
    if (lightIndex < 0) return;
    const size = shadow ? shadow.size : canvas.clientWidth < 700 ? 512 : 1024;
    const texture = shadow ? shadow.texture : gl.createTexture(), framebuffer = shadow ? shadow.framebuffer : gl.createFramebuffer();
    if (!shadow) {
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, texture);
      for (let face = 0; face < 6; face++) gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + face, 0, gl.DEPTH_COMPONENT24, size, size, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
      for (const parameter of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_CUBE_MAP, parameter, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    const near = SHADOW_NEAR, far = SHADOW_FAR;
    const perspective = new Float32Array([1,0,0,0, 0,1,0,0, 0,0,-(far+near)/(far-near),-1, 0,0,-2*far*near/(far-near),0]);
    const faces = [[1,0,0, 0,-1,0], [-1,0,0, 0,-1,0], [0,1,0, 0,0,1], [0,-1,0, 0,0,-1], [0,0,1, 0,-1,0], [0,0,-1, 0,-1,0]];
    const eye = lights[lightIndex].position;
    gl.useProgram(depthProgram); gl.viewport(0, 0, size, size); gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.colorMask(false, false, false, false);
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1, 2);
    for (let face = 0; face < 6; face++) {
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_CUBE_MAP_POSITIVE_X + face, texture, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('The browser could not allocate the room shadow map.');
      gl.clear(gl.DEPTH_BUFFER_BIT);
      const axis = faces[face], view = lookAt(eye, eye.map((v, i) => v + axis[i]), axis.slice(3));
      gl.uniformMatrix4fv(depthUniforms.view, false, multiply(perspective, view));
      for (const mesh of meshes) {
        // Transparent display cases and luminous bulbs must not become opaque occluders.
        if (mesh.hidden || mesh.fillMode === 50 || mesh.mirror || mesh.screen || mesh.material.blend || mesh.material.unlit || mesh.material.base[3] < 0.5) continue;
        gl.bindVertexArray(mesh.vao); gl.uniformMatrix4fv(depthUniforms.model, false, mesh.model);
        if (mesh.indexType) gl.drawElements(gl.TRIANGLES, mesh.count, mesh.indexType, 0); else gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
      }
    }
    gl.disable(gl.POLYGON_OFFSET_FILL); gl.colorMask(true, true, true, true);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    shadow = { texture, lightIndex, size, framebuffer }; shadowDirty = false; lastShadowUpdate = performance.now(); shadowBuilds++;
  }

  function rayBox(origin, target, min, max) {
    const vector = target.map((value, i) => value - origin[i]);
    let entry = 0, exit = 1;
    for (let i = 0; i < 3; i++) {
      if (Math.abs(vector[i]) < 1e-8) {
        if (origin[i] < min[i] || origin[i] > max[i]) return null;
      } else {
        const a = (min[i] - origin[i]) / vector[i], b = (max[i] - origin[i]) / vector[i];
        entry = Math.max(entry, Math.min(a, b)); exit = Math.min(exit, Math.max(a, b));
        if (entry > exit) return null;
      }
    }
    return entry;
  }
  function visibility(point, options = {}) {
    if (!loaded || !Array.isArray(point) || point.length !== 3 || !point.every(Number.isFinite))
      return { visible: false, reason: 'The view is not ready.' };
    const origin = [camera.x, camera.y, camera.z], delta = point.map((value, i) => value - origin[i]);
    const distance = Math.hypot(...delta);
    if (distance < .05 || distance > (options.maxDistance || 5.5)) return { visible: false, reason: 'Move closer to the subject.' };
    const targetYaw = Math.atan2(delta[0], -delta[2]);
    const yawDifference = Math.atan2(Math.sin(targetYaw - camera.yaw), Math.cos(targetYaw - camera.yaw));
    const targetPitch = Math.atan2(delta[1], Math.hypot(delta[0], delta[2]));
    if (Math.abs(yawDifference) > (options.horizontalAngle || .76) || Math.abs(targetPitch - camera.pitch) > (options.verticalAngle || .72))
      return { visible: false, reason: 'Turn toward the subject so it appears in the view.' };
    const ignored = new Set(options.ignoreNames || []);
    // AABBs are conservative: use only structural opaque meshes so a batched
    // shelf of tiny figures never hides its own target.
    const blocker = /^(north wall|south wall|bathroom .*wall|bathroom open door|east closet .*return|closet side wall|closet back wall|closet mirror panel|entrance open door|bed black platform|queen mattress.*|olive duvet.*|grey quilt.*|70 inch oak standing desk|desk collectible shelf|bedroom ceiling)$/i;
    for (const mesh of meshes) {
      if (mesh.hidden || ignored.has(mesh.name) || !blocker.test(mesh.name) || mesh.material.blend) continue;
      if (point.every((value, i) => value >= mesh.bounds.min[i] - .01 && value <= mesh.bounds.max[i] + .01)) continue;
      const hit = rayBox(origin, point, mesh.bounds.min, mesh.bounds.max);
      if (hit !== null && hit > .002 && hit < .965) return { visible: false, reason: 'An object is between you and the subject.' };
    }
    return { visible: true, distance };
  }
  function photoAim(point) {
    if (!loaded || !Array.isArray(point) || point.length !== 3 || !point.every(Number.isFinite) || !walk.aim(point)) return false;
    updateProximity(); invalidate(); return true;
  }
  function photoVisible(target) {
    if (!target || !target.point) return { visible: false, reason: 'Choose a subject first.' };
    const ignored = target.id === 'sneakers' ? ['Sneaker case frame', 'Sneaker clear doors', 'Sneaker shelves']
      : target.id === 'desk' ? deskNames : [];
    const aspect = Math.max(.1, canvas.width / Math.max(1, canvas.height));
    const extent = viewExtent(aspect);
    const horizontal = Math.max(.12, Math.atan(extent * aspect) - .035);
    return visibility(target.point, { ignoreNames: ignored, horizontalAngle: horizontal,
      verticalAngle: Math.atan(extent) - .035, maxDistance: 3.7 });
  }
  function captureFrame() {
    if (!loaded || destroyed) throw new Error('The room camera is unavailable.');
    render(true);
    const width = canvas.width, height = canvas.height;
    const raw = new Uint8Array(width * height * 4), upright = new Uint8ClampedArray(raw.length);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, raw);
    if (gl.getError() !== gl.NO_ERROR) throw new Error('The room image could not be read.');
    for (let y = 0; y < height; y++)
      upright.set(raw.subarray((height - y - 1) * width * 4, (height - y) * width * 4), y * width * 4);
    const result = document.createElement('canvas'); result.width = width; result.height = height;
    const context = result.getContext('2d');
    if (!context) throw new Error('The browser could not prepare the room image.');
    context.putImageData(new ImageData(upright, width, height), 0, 0);
    return result;
  }
  function stand() {
    if (!walk.stand(motionPreference.matches)) return false;
    updateProximity(); invalidate();
    return true;
  }
  function updateProximity(force = false) {
    // Two walls can be within reach of the same spot. Offer controls only
    // for the wall in view and keep passing cats out of the edge of the UI.
    const view = viewMatrix(), aspect = canvas.width / Math.max(1, canvas.height);
    const extent = viewExtent(aspect);
    function inView(x, y, z, fraction) {
      const [u, v, depth] = transformPoint(view, [x, y, z]);
      const limit = -depth * extent * fraction;
      return Math.abs(u) < limit * aspect && Math.abs(v) < limit;
    }
    const near = desk.loaded && entrance?.classList.contains('entered')
      && Math.hypot(camera.x - 3, camera.z + 3.65) < 1.8 && inView(3, 1.35, -3.65, .88);
    if (force || near !== deskNear) { deskNear = near; emit('desk:proximity', { near }); }
    let nearest = null, distance = Infinity;
    for (const spot of hotspots) {
      const d = Math.hypot(camera.x - spot.x, camera.z - spot.z);
      if (d <= (spot.radius || 1.1) && d < distance && inView(spot.x, spot.y, spot.z, .8)) { nearest = spot.id; distance = d; }
    }
    for (const cat of cats) {
      const p = cat.controller.obstacle;
      if (!p.loaded) continue;
      const d = Math.hypot(camera.x - p.x, camera.z - p.z);
      if (d < 1.05 && d < distance && inView(p.x, p.y + p.height * .5, p.z, .44)) { nearest = cat.id; distance = d; }
    }
    if (slider.length && hinged.length) {
      const state = doors.state;
      const closet = walk.destination === 'closet';
      const nearby = !near && !nearest && camera.x < 3.99 && camera.z > -3.25;
      const door = closet || (nearby && inView(3.84 + leaf.direction[0] * .45, 1.3, -.5 - leaf.direction[1] * .45, .62));
      const mirror = closet || (nearby && inView(...closetMirror.point, .72));
      const blocked = door && !doors.swinging && !walk.canSwing(state.open ? 0 : plan.entrance.angle);
      const cue = [door, mirror, blocked, state.open, state.right].join();
      if (force || doorCue !== cue) {
        doorCue = cue;
        emit('room:doors', { door, mirror, blocked, ...state });
      }
    }
    entrance.classList.toggle('seated', !!walk.seated);
    document.getElementById('stand-up').hidden = !walk.seated;
    if (force || nearest !== nearId) { nearId = nearest; emit('room:proximity', { id: nearId }); }
  }
  function goTo(id) {
    if (doors.swinging) stepDoors(0, true);
    if (!loaded || destroyed || !walk.goTo(id, portrait(), motionPreference.matches)) return false;
    dragging = null;
    updateProximity(); invalidate();
    return true;
  }
  function reset() { return goTo('entrance'); }
  function inputBlocked() {
    return !loaded || destroyed || sceneSuspended() || canvas.inert ||
      (entrance && (!entrance.classList.contains('entered') || entrance.matches('.menu-open, .places-open, .help-open'))) ||
      !!document.querySelector('#ambience:not([hidden]), #desk-controls:not([hidden]), #cat-play-panel:not([hidden])');
  }
  let pendingMirror = false;
  function catPoseChanged(cat) {
    const pose = cat.controller.pose, previous = cat.visualPose;
    cat.pose = pose;
    const values = [pose.x, pose.y, pose.z, pose.yaw, pose.loaf, pose.tuck, pose.pitch,
      pose.bob, pose.tail, pose.back, Number(pose.airborne)];
    let changed = !previous || values.some((value, index) => Math.abs(value - previous.values[index]) > .0001);
    if (!changed) for (let i = 0; i < pose.steps.length; i++) {
      if (Math.abs(pose.steps[i] - previous.steps[i]) > .0001) { changed = true; break; }
    }
    if (changed) {
      if (previous) { previous.values = values; previous.steps.set(pose.steps); }
      else cat.visualPose = { values, steps: new Float32Array(pose.steps) };
    }
    return changed;
  }
  function prepareCats() {
    const shadows = new Float32Array(8), paws = new Float32Array(32), support = new Float32Array(2);
    cats.forEach((cat, actorIndex) => {
      if (!cat.controller.obstacle.loaded) return;
      const pose = cat.pose || cat.controller.pose, c = Math.cos(pose.yaw), s = Math.sin(pose.yaw);
      cat.pose = pose;
      const y = Number.isFinite(pose.y) ? pose.y : 0.026;
      cat.actor = nodeMatrix({ translation: [pose.x, y, pose.z], rotation: [0, Math.sin(pose.yaw / 2), 0, Math.cos(pose.yaw / 2)] });
      support[actorIndex] = y;
      shadows.set([pose.x, pose.z, pose.yaw, pose.airborne ? 0 : 1], actorIndex * 4);
      for (let i = 0; i < 4; i++) {
        const x = pose.anchors[i * 4] + pose.steps[i * 4], z = pose.anchors[i * 4 + 1] + pose.steps[i * 4 + 2];
        paws.set([pose.x + c * x + s * z, y + pose.steps[i * 4 + 1], pose.z - s * x + c * z, pose.airborne || pose.loaf > .1 ? 0 : 1], (actorIndex * 4 + i) * 4);
      }
    });
    return { shadows, paws, support };
  }
  function drawPass(viewProjection, eye, catData, reflected = false, clipPlane = null, capture = false) {
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.useProgram(program);
    gl.uniform4f(uniforms.PlanDoor, leaf.hinge[0], -leaf.hinge[1], -leaf.direction[0], leaf.direction[1]);
    gl.uniformMatrix4fv(uniforms.ViewProjection, false, viewProjection); gl.uniform3fv(uniforms.Camera, eye);
    gl.uniform1i(uniforms.ClipEnabled, !!clipPlane);
    if (clipPlane) gl.uniform4fv(uniforms.ClipPlane, clipPlane);
    const air=motion.atmosphere.state();
    gl.uniform4f(uniforms.Sun,air.slope,air.drift,air.blinds,air.window);
    gl.uniform2f(uniforms.Breeze,air.phase,Math.max(air.window,air.fan));
    gl.uniform4f(uniforms.Fixtures,air.bedside,air.shelf,air.panel,air.corner);
    gl.uniform1f(uniforms.Adapt,adaptation);
    gl.uniform1f(uniforms.Cabinet, motion?.bath?.state().cabinet || 0);
    gl.uniform1f(uniforms.ChairTravel, motion?.furniture?.travel?.() || 0);
    gl.uniform1f(uniforms.Curtain, motion?.bath?.state().curtain || 0);
    gl.uniform1f(uniforms.Time, motionPreference.matches ? 0 : (performance.now() / 1000) % 3600);
    gl.uniform1f(uniforms.Inspection, capture ? 0 : window.RoomInspection?.fade || 0);
    gl.uniform1i(uniforms.LightCount, lights.length);
    gl.uniform4fv(uniforms.LightPosition, new Float32Array(lights.flatMap(light => [...light.position, light.range])));
    gl.uniform4fv(uniforms.LightColor, new Float32Array(lights.flatMap(light => {
      const group = lightGroup(light.name);
      // The broad ceiling bulb is fill; leave the window and shelf practicals
      // as keys so furniture does not lose its shape under uniform brightness.
      return [...(group === 'daylight' ? light.color : lampTint(light.color)), light.intensity * lighting[group] * light.fill];
    })));
    const studio = bakedTextures.get('studio');
    gl.uniform1i(uniforms.ReturnsTexture, 12); gl.activeTexture(gl.TEXTURE12);
    gl.bindTexture(gl.TEXTURE_2D, bakedTextures.get('returns').texture);
    gl.uniform1i(uniforms.InteriorTexture, 11); gl.activeTexture(gl.TEXTURE11);
    gl.bindTexture(gl.TEXTURE_2D, bakedTextures.get('interior').texture);
    gl.uniform1i(uniforms.StudioTexture, 9); gl.activeTexture(gl.TEXTURE9);
    gl.bindTexture(gl.TEXTURE_2D, studio.texture);
    gl.uniform1i(uniforms.ReflectionTexture, 10); gl.activeTexture(gl.TEXTURE10);
    gl.bindTexture(gl.TEXTURE_2D, reflection.texture);
    gl.uniform2f(uniforms.StudioRanges, studio.range, reflection.range);
    gl.uniform1f(uniforms.DeskHeight, desk.height);
    gl.uniform4f(uniforms.RoomLight, lighting.daylight, lighting.lamps, lighting.bathroom*air.vanity, lighting.warmth);
    gl.uniform4fv(uniforms.LightDirection, new Float32Array(lights.flatMap(light => [...light.direction, light.type])));
    gl.uniform2fv(uniforms.LightCones, new Float32Array(lights.flatMap(light => light.cones)));
    ['Texture', 'NormalTexture', 'MRTexture', 'EmissiveTexture', 'OcclusionTexture', 'ContactTexture', 'ShadowCube', 'SurfaceTexture']
      .forEach((name, unit) => gl.uniform1i(uniforms[name], unit));
    gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, contactTexture);
    gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_CUBE_MAP, shadow ? shadow.texture : null);
    gl.uniform1i(uniforms.ShadowIndex, shadow ? shadow.lightIndex : -1); gl.uniform2f(uniforms.ShadowPlanes, SHADOW_NEAR, SHADOW_FAR);
    gl.uniform4fv(uniforms.CatShadow, catData.shadows); gl.uniform4fv(uniforms.CatPaws, catData.paws);
    gl.uniform2fv(uniforms.CatSupport, catData.support);
    const distance = mesh => mesh.cat ? Math.hypot(mesh.cat.pose.x - eye[0], mesh.cat.pose.z - eye[2])
      : Math.hypot(mesh.center[0] - eye[0], mesh.center[1] - eye[1], mesh.center[2] - eye[2]);
    const frustum = runtimeMath.frustumPlanes(viewProjection);
    const visible = meshes.filter(mesh => !mesh.hidden && !(capture && mesh.mirror)
      && runtimeMath.sphereVisible(mesh.bounds, frustum, mesh.cullRadius)).concat(catMeshes);
    if (ballMesh && catPlay && catPlay.state.ball && catPlay.state.ball.visible) {
      const ball = catPlay.state.ball;
      ballMesh.model[12] = ball.x; ballMesh.model[13] = ball.y; ballMesh.model[14] = ball.z;
      ballMesh.center[0] = ball.x; ballMesh.center[1] = ball.y; ballMesh.center[2] = ball.z;
      visible.push(ballMesh);
    }
    if (capture) mirrorDrawCalls += visible.length;
    else mainDrawCalls = visible.length;
    const transparent = visible.filter(mesh => mesh.material.blend).sort((a, b) => distance(b) - distance(a));
    function draw(mesh) {
      const m = mesh.material;
      const baked = bakedTextures.get(m.bakedGroup);
      gl.uniform1i(uniforms.BakedMode, m.vertexLight ? 2 : baked ? 1 : 0);
      gl.uniform1f(uniforms.BakedRange, baked ? baked.range : 1);
      gl.uniform1i(uniforms.BakedTexture, 8); gl.activeTexture(gl.TEXTURE8);
      gl.bindTexture(gl.TEXTURE_2D, baked ? baked.texture : null);
      gl.depthMask(!m.blend || !!m.depthWrite);
      gl.uniform1i(uniforms.Cat, !!mesh.cat);
      if (mesh.cat) {
        const pose = mesh.cat.pose;
        gl.uniformMatrix4fv(uniforms.Actor, false, mesh.cat.actor);
        gl.uniform4fv(uniforms.CatFeet, pose.anchors); gl.uniform4fv(uniforms.CatSteps, pose.steps);
        gl.uniform3f(uniforms.CatMotion, pose.bob, pose.tail, pose.back);
        gl.uniform3f(uniforms.CatPose, pose.loaf || 0, pose.tuck || 0, pose.pitch || 0);
      }
      if (m.doubleSided) gl.disable(gl.CULL_FACE); else gl.enable(gl.CULL_FACE);
      gl.frontFace(!!mesh.mirrored !== !!reflected ? gl.CW : gl.CCW);
      gl.bindVertexArray(mesh.vao);
      gl.uniformMatrix4fv(uniforms.Model, false, mesh.model); gl.uniformMatrix3fv(uniforms.Normal, false, mesh.normal);
      gl.uniform4fv(uniforms.Base, m.base);
      gl.uniform3fv(uniforms.Emissive, lampTint(m.emissive).map(value => value * lighting[lightGroup(mesh.name)] * (air[mesh.switch] ?? 1)));
      gl.uniform1i(uniforms.Unlit, !!m.unlit); gl.uniform1f(uniforms.AlphaCutoff, m.cutoff);
      gl.uniform1f(uniforms.Handedness, mesh.mirrored ? -1 : 1); gl.uniform1i(uniforms.HasTangent, mesh.hasTangent);
      gl.uniform1f(uniforms.Roughness, m.roughness); gl.uniform1f(uniforms.Metallic, m.metallic);
      gl.uniform1f(uniforms.NormalScale, m.normalScale); gl.uniform1f(uniforms.OcclusionStrength, m.occlusionStrength);
      gl.uniform1i(uniforms.MapMask, m.mapMask); gl.uniform1iv(uniforms.UVSets, m.uvSets); gl.uniformMatrix3fv(uniforms.UVTransforms, false, m.transforms);
      for (let unit = 0; unit < 5; unit++) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, m.maps[unit] || null); }
      const mirror = !capture && mesh.mirror && mesh.mirror.captures ? mesh.mirror : null;
      const screen = mesh.screen && monitor.loaded;
      gl.uniform1i(uniforms.SurfaceMode, mirror ? 1 : screen ? 2 : mesh.fillMode || 0);
      gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, mirror ? mirror.target.texture : screen ? monitor.texture : null);
      if (mirror) gl.uniformMatrix4fv(uniforms.SurfaceProjection, false, mirror.viewProjection);
      if (screen) gl.uniform4f(uniforms.DisplayBounds, mesh.bounds.min[0], mesh.bounds.min[1],
        mesh.bounds.max[0] - mesh.bounds.min[0], mesh.bounds.max[1] - mesh.bounds.min[1]);
      if (mesh.indexType) gl.drawElements(mesh.fillMode === 54 ? gl.POINTS : gl.TRIANGLES, mesh.count, mesh.indexType, 0);
      else gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
    }
    gl.disable(gl.BLEND); gl.depthMask(true);
    for (const mesh of visible) if (!mesh.material.blend) draw(mesh);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    for (const mesh of transparent) draw(mesh);
    gl.depthMask(true); gl.disable(gl.BLEND); gl.bindVertexArray(null);
  }
  function render(capture = false) {
    const rect = canvas.getBoundingClientRect(), ratio = Math.min(window.devicePixelRatio || 1, compactViewport.matches ? 1.25 : 1.5);
    const width = Math.max(1, Math.round(rect.width * ratio)), height = Math.max(1, Math.round(rect.height * ratio));
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
    if (!loaded) { gl.viewport(0, 0, width, height); gl.clearColor(0.075, 0.081, 0.09, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); return; }
    uploadMonitor();
    if (shadowDirty && (!(desk.moving || doors.moving) || performance.now() - lastShadowUpdate > 200)) buildShadowCube();
    const view = viewMatrix(), perspective = projection(width / height), mainVP = multiply(perspective, view);
    const eye = [camera.x, camera.y, camera.z], catData = prepareCats(), now = performance.now();
    const signature = [...eye, camera.yaw, camera.pitch, width, height, sceneRevision].join(',');
    pendingMirror = false; mirrorDrawCalls = 0;
    for (const mirror of mirrors) {
      // The approved east wall only opens onto the bathroom corridor at
      // z=-4.2..-3.25. Test that aperture instead of capturing through the closet.
      const throughDoorway = mirror.id !== 'bathroom' || runtimeMath.portalVisibleX(eye, mirror.corners, 4, -4.2, -3.25);
      mirror.visible = throughDoorway && Math.hypot(...eye.map((v, i) => v - mirror.point[i])) < 12
        && runtimeMath.visible(mirror.corners, mainVP, mirror.plane, eye);
      mirror.reason = sceneSuspended() ? 'suspended' : mirror.visible ? 'visible' : !throughDoorway ? 'occluded by bedroom wall' : 'outside visible front face';
      if (!mirror.visible || (sceneSuspended() && !capture)) continue;
      mirrorTarget(mirror, width, height);
      if (mirror.signature === signature) continue;
      // A sharp turn can expose pixels outside the last reflected frustum.
      // Keep the idle update cap, but refresh on a new view or photo capture.
      const smallMotion = mirror.signature && Math.abs(camera.yaw - mirror.yaw) < .04
        && Math.abs(camera.pitch - mirror.pitch) < .04
        && Math.hypot(...eye.map((v, i) => v - mirror.lastCaptureCamera[i])) < .05;
      if (!capture && smallMotion && now - mirror.lastTime < 100) { pendingMirror = true; continue; }
      const reflectedEye = transformPoint(mirror.matrix, eye), reflectedVP = multiply(mainVP, mirror.matrix);
      // A reflected view reverses handedness. Front-face winding is reversed in
      // drawPass; world clipping removes the geometry behind the silvered plane.
      // No mirror texture is sampled while a capture framebuffer is bound.
      gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, mirror.target.framebuffer); gl.viewport(0, 0, mirror.width, mirror.height);
      gl.depthMask(true); gl.clearColor(0.075, 0.081, 0.09, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      drawPass(reflectedVP, reflectedEye, catData, true, mirror.plane, true);
      mirror.viewProjection = reflectedVP; mirror.lastTime = now; mirror.signature = signature; mirror.captures++;
      mirror.yaw = camera.yaw; mirror.pitch = camera.pitch;
      mirror.lastCaptureCamera = eye.slice(); mirror.reflectedEye = reflectedEye; mirror.sceneRevision = sceneRevision;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, width, height);
    const useLens = lens && lens.begin(width, height);
    gl.depthMask(true); gl.clearColor(0.075, 0.081, 0.09, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    drawPass(mainVP, eye, catData);
    if (useLens) lens.finish(perspective, window.RoomInspection?.fade || 0);
    renderedFrames++;
  }
  function frame(time) {
    frameId = 0;
    if (document.hidden || destroyed) { lastTime = 0; nextFrameTime = 0; return; }
    // Follow the display clock while limiting work to 60 Hz on desktop and
    // 30 Hz on touch or narrow screens. Keep the fractional phase for 90/144 Hz
    // displays, but never run catch-up frames after a background/slow frame.
    const interval = 1000 / (compactViewport.matches ? 30 : 60);
    if (nextFrameTime && time + 1 < nextFrameTime) {
      skippedFrames++; frameId = requestAnimationFrame(frame); return;
    }
    nextFrameTime = nextFrameTime ? nextFrameTime + interval : time + interval;
    if (nextFrameTime < time) nextFrameTime = time + interval;
    const dt = lastTime ? Math.min((time - lastTime) / 1000, 0.05) : 0;
    lastTime = time;
    if (loaded) {
      if (walk.active() && inputBlocked()) stopInput();
      const previousX = camera.x, previousZ = camera.z, wasSeated = walk.seated;
      if (walk.step(dt, motionPreference.matches)) {
        dirty = true; updateProximity();
        // Looking around, sitting and blocked movement are not footsteps.
        if (!wasSeated && !walk.seated && (camera.x !== previousX || camera.z !== previousZ)) {
          emit('room:footstep', { support: 'floor', x: camera.x, z: camera.z });
        }
      }
      stepDesk(dt);
      if (doors.moving && !sceneSuspended()) stepDoors(dt);
      const wasMoving = movingParts;
      movingParts = motion.step(dt,motionPreference.matches);
      // Redraw the six shadow faces once when furniture comes to rest.
      if (motion.refreshShadows) shadowDirty=true;
      const lit=motion.atmosphere.lights;
      const bathWeight=Math.max(0,Math.min(1,(camera.x-4.1)/1.3));
      const roomLevel=lighting.daylight*.63+lighting.lamps*.0925*(lit.bedside+lit.shelf+lit.panel+lit.corner);
      const adaptationTarget=1.04+.43*(1-roomLevel)*(1-bathWeight)+bathWeight*(.40-.46*lighting.bathroom*lit.vanity);
      if (Math.abs(adaptationTarget-adaptation)>.002) {
        adaptation+= (adaptationTarget-adaptation)*(motionPreference.matches?1:1-Math.exp(-dt*4.6));
        movingParts=true;
      }
      if (movingParts || wasMoving) { dirty = true; sceneRevision++; }
    }
    let catChanged = false;
    for (const cat of cats) {
      if (cat.controller.step(dt) && catPoseChanged(cat)) catChanged = true;
    }
    if (catChanged) { dirty = true; sceneRevision++; updateProximity(); }
    if (catPlay && catPlay.step(dt)) { dirty = true; sceneRevision++; }
    if (dirty || pendingMirror) { render(); dirty = false; }
    if (movingParts || walk.active() || (catPlay && catPlay.active) || cats.some(cat => cat.controller.active) || (!sceneSuspended() && (desk.moving || doors.moving || pendingMirror))) frameId = requestAnimationFrame(frame);
    else { lastTime = 0; nextFrameTime = 0; }
  }
  function invalidate() {
    dirty = true;
    if (!frameId && !document.hidden && !destroyed) frameId = requestAnimationFrame(frame);
  }
  function sit(id) {
    if (!walk.sit?.(id, motionPreference.matches)) return false;
    motion.furniture?.resetChair?.();
    if (id === 'chair') setDeskHeight(desk.min);
    updateProximity(true); invalidate();
    return true;
  }
  function interaction(origin, direction) {
    const end = direction.map((d, i) => origin[i] + 5 * d);
    const door = slider.length && window.RoomDoors.pick(origin, end, leaf, hinged, panel.bounds, rayBox);
    let best = door ? Math.hypot(...door.point.map((x,i) => x - origin[i])) / 5 : 1;
    let action;
    const targets = motion.targets();
    targets.push({ min: [.08,.18,-4.10], max: [1.72,.72,-2.07], act: () => sit('bed') });
    for (const target of targets) {
      const hit = rayBox(origin, end, target.min, target.max);
      if (hit == null || hit < .01 || hit >= best) continue;
      const point = origin.map((v,i) => v + hit*5*direction[i]);
      if (!visibility(point, { horizontalAngle: Math.PI, verticalAngle: Math.PI,
        ignoreNames: ['Entrance open door', 'Closet mirror panel', 'Desk collectible shelf'] }).visible) continue;
      best = hit;
      action = () => target.act({point});
    }
    return { action, distance:best*5 };
  }
  function tap({ clientX, clientY }) {
    const rect = canvas.getBoundingClientRect();
    const focalLength = rect.height / (2 * viewExtent(rect.width / rect.height));
    const direction = window.RoomWalk.ray(camera, clientX - rect.left - rect.width / 2,
      clientY - rect.top - rect.height / 2, focalLength);
    // A direct hit on an object has priority over the floor behind it.
    const detail = { clientX, clientY, focalLength, direction, origin: [camera.x, camera.y, camera.z] };
    // A case in the background must not intercept the fan in front of it.
    const hit = !entrance.classList.contains('photo-open') && interaction(detail.origin, direction);
    if (hit) detail.maxDistance = hit.distance;
    if (!window.dispatchEvent(new CustomEvent('room:tap', { detail, cancelable: true }))) return;
    if (hit && hit.action) {
      hit.action(); sceneRevision++; invalidate();
      return;
    }
    if (slider.length && !entrance.classList.contains('photo-open')) {
      const target = direction.map((d, i) => detail.origin[i] + 5 * d);
      const hit = window.RoomDoors.pick(detail.origin, target, leaf, hinged, panel.bounds, rayBox);
      if (hit && visibility(hit.point, { horizontalAngle: Math.PI, verticalAngle: Math.PI,
        ignoreNames: ['Entrance open door', 'Closet mirror panel'] }).visible && toggleDoor(hit.id)) return;
    }
    if (doors.swinging) stepDoors(0, true);
    if (walk.walkTo(direction, motionPreference.matches)) {
      emit('room:walk-target', { clientX, clientY });
      emit('room:land', { support: walk.seated || 'floor', x: camera.x, z: camera.z });
      updateProximity(); invalidate();
    }
  }
  let dragging = null, pendingTap = null;
  function stopInput() {
    const seat = walk.seated;
    walk.cancel(); dragging = pendingTap = null;
    if (seat && loaded) { updateProximity(); invalidate(); }
  }
  canvas.style.touchAction = 'none';
  if (!canvas.hasAttribute('tabindex')) canvas.tabIndex = 0;
  canvas.addEventListener('pointerdown', event => {
    if (!event.isPrimary) { dragging = null; return; }
    if (event.button !== 0 || inputBlocked()) return;
    stopInput();
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(event.pointerId);
    const width = canvas.clientWidth, height = canvas.clientHeight;
    const scale = Math.min(.006, Math.max(.0015, 2 * viewExtent(width / height) / height));
    dragging = { id: event.pointerId, x: event.clientX, y: event.clientY, scale, moved: false };
  });
  function drag(event) {
    if (!dragging || dragging.id !== event.pointerId || inputBlocked()) return;
    const dx = event.clientX - dragging.x, dy = event.clientY - dragging.y;
    if (!dragging.moved && Math.hypot(dx, dy) < (event.pointerType === 'touch' ? 8 : 4)) return;
    dragging.moved = true;
    walk.drag(dx * dragging.scale, dy * dragging.scale);
    dragging.x = event.clientX; dragging.y = event.clientY;
    invalidate();
  }
  canvas.addEventListener('pointermove', drag);
  canvas.addEventListener('pointerup', event => {
    if (!dragging || dragging.id !== event.pointerId) return;
    drag(event);
    pendingTap = dragging.moved ? null : { clientX: event.clientX, clientY: event.clientY };
    dragging = null;
  });
  // Opening a dialog during pointerup would put its backdrop under the
  // synthetic touch click, immediately dismissing the object just selected.
  canvas.addEventListener('click', () => {
    const point = pendingTap;
    pendingTap = null;
    if (point && !inputBlocked()) tap(point);
  });
  const endDrag = event => { if (dragging && dragging.id === event.pointerId) dragging = null; };
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('lostpointercapture', endDrag);

  const moveKeys = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'pageup', 'pagedown'];
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || inputBlocked()) return;
    if (document.activeElement?.closest('input, textarea, select, [contenteditable="true"]')) return;
    const key = event.key.toLowerCase();
    if (key === 'escape') { stopInput(); stand(); }
    if (moveKeys.includes(key)) {
      if (doors.swinging) stepDoors(0, true);
      event.preventDefault(); walk.keyDown(key); invalidate(); return;
    }
    if (key === 'e' && !event.repeat) {
      const handled = window.roomObjectPlay && window.roomObjectPlay.use && window.roomObjectPlay.use();
      if (handled || nearId) { event.preventDefault(); if (!handled) emit('room:interact', { id: nearId }); }
    }
  });
  document.addEventListener('keyup', event => walk.keyUp(event.key.toLowerCase()));
  window.addEventListener('blur', stopInput);
  document.addEventListener('site-voice-open', stopInput);
  document.addEventListener('visibilitychange', () => {
    stopInput(); lastTime = 0; nextFrameTime = 0;
    if (document.hidden) { cancelAnimationFrame(frameId); frameId = 0; }
    else invalidate();
  });
  motionPreference.addEventListener('change', invalidate);
  const runtimeObserver = new MutationObserver(() => { updateProximity(); invalidate(); });
  for (const element of [document.getElementById('references'), document.getElementById('experience'), ...document.querySelectorAll('dialog')]) {
    if (element) runtimeObserver.observe(element, { attributes: true, attributeFilter: ['hidden', 'open', 'class'] });
  }
  window.addEventListener('resize', () => {
    if (walk.destination === 'entrance') camera.yaw = portrait() ? config.spawn.portraitYaw : config.spawn.yaw;
    updateProximity(); invalidate();
  });
  if (window.ResizeObserver) new ResizeObserver(invalidate).observe(canvas);
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault(); destroyed = true; cancelAnimationFrame(frameId);
    fail(new Error('The graphics context was interrupted. Reload the page to continue.'));
  });
  // The visitor controls the camera; each cat owns its pause and motion preference.
  window.RoomPreview = {
    get state() { return { position: { x: camera.x, y: camera.y, z: camera.z }, yaw: camera.yaw, pitch: camera.pitch,
      height: camera.y, mode: 'human', loaded, fidelity: config.lightingUrl ? 8 : 0, bakedAtlases: bakedTextures.size, meshes: meshes.length, triangles: triangleCount, lights: lights.length,
      shadowMapSize: shadow ? shadow.size : 0, shadowBuilds, mirrors: mirrorState(), desk: deskState(), doors: doors.state,
      lighting: { ...lighting }, motion: motion?.state(), seated: walk.seated,
      monitor: { loaded: monitor.loaded, uploads: monitor.uploads, source: monitor.source ? monitor.source.state : null },
      catPlay: catPlay ? catPlay.state : null,
      mimi: cats[0] ? cats[0].controller.state : null, charlie: cats[1] ? cats[1].controller.state : null,
      cats: cats.map(cat => ({ ...cat.controller.state, triangles: cat.triangles || 0 })),
      performance: { renderedFrames, skippedFrames, targetFps: compactViewport.matches ? 30 : 60,
        pixelRatio: Math.min(window.devicePixelRatio || 1, compactViewport.matches ? 1.25 : 1.5),
        mainDrawCalls, mirrorDrawCalls, lens: !!lens?.active } }; },
    get cameraState() { return { position: { x: camera.x, y: camera.y, z: camera.z }, yaw: camera.yaw,
      pitch: camera.pitch, mode: 'human', destination: walk.destination, moving: walk.active(), loaded, deskHeight: desk.height }; },
    reset, goTo, sit, stand, toggleDoor, canStand: walk.canStand, visibility, photoVisible, photoAim, captureFrame,
    get sceneObjects() { return meshes.map(mesh => ({ name: mesh.name, min: mesh.bounds.min.slice(), max: mesh.bounds.max.slice() })); },
    get catPlay() { return catPlay; },
    desk: { setHeight: setDeskHeight, get state() { return deskState(); } },
    lighting: { set: setLighting, preset(name) { if (name==='auto' || Object.hasOwn(lightingPresets,name)) setLighting(lightingPresets[name] || {},name); }, get state() { return { ...lighting }; } },
    get mirrors() { return mirrorState(); },
    ...Object.fromEntries(cats.map(cat => [cat.id, { toggle() { cat.controller.toggle(); }, get state() { return cat.controller.state; } }])),
  };
  loadModel().catch(fail);
})();
