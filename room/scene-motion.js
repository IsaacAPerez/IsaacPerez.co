(function () {
  'use strict';

  // Keep the large attribute buffers on the GPU. A moving part of a batched
  // prop needs only a new triangle list and transform, not a second mesh file.
  window.createSceneMotion = function (api) {
    const { gl, meshes, nodeMatrix, multiply, transformPoint, normalMatrix } = api;
    const copy = b => ({ min: b.min.slice(), max: b.max.slice() });
    function place(mesh, transform) {
      const b = mesh.originalBounds, center = b.min.map((v, i) => (v + b.max[i]) / 2);
      const half = b.max.map((v, i) => v - center[i]);
      mesh.model = multiply(transform, mesh.originalModel);
      mesh.normal = normalMatrix(mesh.model);
      mesh.center = transformPoint(transform, center);
      let squared = 0;
      for (let i = 0; i < 3; i++) {
        const width = Math.abs(transform[i]) * half[0] + Math.abs(transform[4+i]) * half[1] + Math.abs(transform[8+i]) * half[2];
        mesh.bounds.min[i] = mesh.center[i] - width;
        mesh.bounds.max[i] = mesh.center[i] + width;
        squared += width * width;
      }
      mesh.cullRadius = Math.sqrt(squared);
    }
    function triangles(mesh, list) {
      const geom = mesh.geometry;
      geom.index = new Uint32Array(list);
      mesh.indexType = gl.UNSIGNED_INT;
      mesh.count = list.length;
      gl.bindVertexArray(mesh.vao);
      if (!geom.element) geom.element = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, geom.element);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geom.index, gl.STATIC_DRAW);
      gl.bindVertexArray(null);
    }
    const point = (mesh, i) => transformPoint(mesh.originalModel, mesh.geometry.position.subarray(3*i, 3*i+3));
    function subset(src, indices) {
      if (!indices.length) return null;
      const mesh = { ...src, geometry: { ...src.geometry, element: null }, vao: gl.createVertexArray(), hidden: false,
        originalModel: src.originalModel.slice(), material: { ...src.material } };
      const b = { min: [Infinity,Infinity,Infinity], max: [-Infinity,-Infinity,-Infinity] };
      for (const index of indices) {
        const p = point(src, index);
        for (let i = 0; i < 3; i++) {
          b.min[i] = Math.min(b.min[i], p[i]);
          b.max[i] = Math.max(b.max[i], p[i]);
        }
      }
      mesh.originalBounds = b;
      mesh.bounds = copy(b);
      place(mesh, api.identity());
      mesh.originalCenter = mesh.center.slice();
      gl.bindVertexArray(mesh.vao);
      for (const [location, buffer] of src.geometry.buffers) {
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.enableVertexAttribArray(location);
        gl.vertexAttribPointer(location, src.geometry.sizes[location], gl.FLOAT, false, 0, 0);
      }
      triangles(mesh, indices);
      mesh.ownedElement = mesh.geometry.element;
      meshes.push(mesh);
      return mesh;
    }
    function split(mesh, selector) {
      const { position, index } = mesh.geometry;
      const keep = [], take = [];
      for (let i = 0, count = index ? index.length : position.length / 3; i < count; i += 3) {
        const a = index ? index[i] : i, b = index ? index[i+1] : i+1, c = index ? index[i+2] : i+2;
        const p = point(mesh, a), q = point(mesh, b), r = point(mesh, c);
        const center = p.map((v, j) => (v + q[j] + r[j]) / 3);
        (selector(center, p, q, r) ? take : keep).push(a,b,c);
      }
      if (!take.length) return null;
      const part = subset(mesh, take);
      triangles(mesh, keep);
      if (!keep.length) mesh.hidden = true;
      return part;
    }
    function remove(mesh) {
      const i = meshes.indexOf(mesh);
      if (i < 0 || !mesh.ownedElement) return;
      meshes.splice(i, 1);
      gl.deleteVertexArray(mesh.vao);
      gl.deleteBuffer(mesh.ownedElement);
    }
    // All small rectangular fittings share the same normals and winding.
    let cube;
    function unitCube() {
      const position = [], normals = [], index = [], uv = [], buffers = new Map();
      for (let axis = 0; axis < 3; axis++) for (const sign of [-1,1]) {
        const i = position.length / 3;
        for (const [u,v] of [[0,0],[1,0],[1,1],[0,1]]) {
          const n = [0,0,0]; n[axis] = sign;
          const p = n.map(a => .5*a);
          p[(axis+1)%3] = (u-.5)*sign;
          p[(axis+2)%3] = v-.5;
          position.push(...p); normals.push(...n); uv.push(u,v);
        }
        index.push(i,i+1,i+2,i,i+2,i+3);
      }
      for (const [slot, data] of [position,normals,uv].entries()) {
        const buffer = gl.createBuffer(); buffers.set(slot,buffer);
        gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
        gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
      }
      return { geometry: { position: new Float32Array(position), buffers, sizes: [3,3,2] }, index };
    }
    function box(name, center, size, color, options = {}) {
      cube ||= unitCube();
      return subset({ name, material: finish(color,options), originalModel: nodeMatrix({translation:center,scale:size}), geometry:cube.geometry }, cube.index);
    }
    function finish(color,options) {
      return { base: [...color.slice(0,3), color[3] ?? 1], emissive: [0,0,0], cutoff: -1, maps: [], mapMask: 0,
        roughness: .54, metallic: 0, normalScale: 1, occlusionStrength: 1, unlit: false,
        blend: color[3] < 1, doubleSided: false, uvSets: new Int32Array(5),
        transforms: new Float32Array(Array(5).fill([1,0,0,0,1,0,0,0,1]).flat()), ...options };
    }
    function geometry(name, position, normal, index, color, options = {}) {
      const buffers = new Map();
      for (const [slot, data] of [position,normal].entries()) {
        const buffer = gl.createBuffer();
        buffers.set(slot,buffer);
        gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
        gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
      }
      return subset({ name, material:finish(color,options), originalModel:api.identity(),
        geometry: { position:new Float32Array(position), buffers, sizes:[3,3] } }, index);

    }
    Object.assign(api, { place, split, subset, remove, box, geometry });
    const parts = {};
    for (const [key, factory] of Object.entries({ atmosphere: window.RoomAtmosphere, furniture: window.RoomFurniture,
      bath: window.RoomBathMotion, inspection: window.RoomInspection })) {
      if (factory) parts[key] = factory(api);
    }
    for (const mesh of meshes) delete mesh.geometry;
    const controls = Object.values(parts);
    let geometryMoving = false;
    return { ...parts,
      step(dt,reduced) {
        let moving = false, displaced = false;
        for (const c of controls) {
          if (!c.step?.(dt,reduced)) continue;
          moving = true;
          if (c === parts.furniture || (c === parts.inspection && !c.state())) displaced = true;
        }
        this.refreshShadows = geometryMoving && !displaced;
        geometryMoving = displaced;
        return moving;
      },
      state: () => Object.fromEntries(Object.entries(parts).map(([name, c]) => [name, c.state?.()])),
      targets: () => controls.flatMap(c => c.targets?.() || [])
    };
  };
}());
