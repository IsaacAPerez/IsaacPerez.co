(function () {
  'use strict';
  // Blender x/east, y/north, z/up becomes glTF x/east, y/up, z/south.
  // Photo-inferred enclosure approved by Isaac on 2026-09-21; desk/mattress are scale anchors.
  const entry = window.ROOM_PLAN.entrance;
  const swing = entry.angle * Math.PI / 180;
  window.ROOM_CONFIG = {
    // Curated Blender fidelity pass with persistent HDR diffuse lighting.
    modelUrl: '/room/room-fidelity-v6.glb',
    workbenchUrl: '/room/workbench.glb',
    bathUrl: '/room/bath.glb?v=14',
    textilesUrl: '/room/cloth.glb',
    lightingUrl: '/room/lighting/manifest-v9.json',
    entranceDoor: { ...entry, direction: [-Math.cos(swing), Math.sin(swing)] },
    // Modelled travel; preserves the approved 0.998 m startup position and
    // clearance between the monitor and the fixed pegboard.
    desk: { min: .748, max: .998 },
    // Just inside the open door. Leave clearance for the approach to the desk.
    spawn: { x: 3.324, z: -.904, yaw: -.483, portraitYaw: -.325, pitch: -.152 },
    // Feet stay on the floor. Frame the objects at their actual world heights.
    stops: {
      desk:     { x: 2.76, z: -2.12, aim: [3, 1.38, -3.95],
        portrait: { x:2.76, z:-2.05, aim:[2.91,1.38,-3.95] } },
      bed:      { x: 1.84, z: -1.21, aim: [.99, 1.07, -3.15] },
      sneakers: { x: 2.06, z: -2.82, aim: [1.43, 1.31, -.76] },
      bathroom: { x:5.44, z:-3.88, aim:[6.94,1.07,-3.90] },
      printer:  { x: 1.49, z: -1.64, aim: [.27, 1.11, -1.68] },
      closet:   { x: 1.95, z: -1.79, aim: [3.99, 1.24, -2.18],
        portrait: { x: 1.05, z: -1.82, aim: [3.99, 1.24, -1.85] } },
    },
    // Intermediate points for detours around the bed, chair and both doorways.
    aisles: [
      [.56, -1.08], [.56, -1.37], [.60, -1.56], [1.23, -1.64], [1.98, -1.78], [2.23, -2.36], [2.32, -3.18],
      [3.22, -1.53], [3.63, -1.63], [3.57, -2.47], [3.65, -3.33],
      [3.90, -3.34], [3.96, -3.349], [4.26, -3.81], [5.26, -3.92],
      [5.86, -3.92], [6.24, -3.92], [6.21, -4.40]
    ],
    // The open door now occupies the old east-side route point. Include clear
    // aisle positions so either cat can start while its peer is already roaming.
    catRoutes: {
      mimi: [[2.05, -1.55], [1.45, -1.40], [1.65, -1.34], [2.08, -1.59], [2.72, -1.95], [3.15, -1.78], [2.2, -2.48], [2.2, -2.25], [1.31, -1.55]],
      charlie: [[1.45, -1.40], [1.65, -1.34], [2.08, -1.59], [3.15, -1.78], [2.72, -1.95], [2.05, -1.55], [2.2, -2.48], [2.2, -2.25], [1.31, -1.55]]
    },
    bounds: [
      { minX: 0, maxX: 4, minZ: -4.2, maxZ: -entry.wall },
      { minX: 3.75, maxX: 4.95, minZ: -4.2, maxZ: -3.25 },
      { minX: 4.72, maxX: 5.1, minZ: -4.14, maxZ: -3.32 },
      { minX: 4.85, maxX: 7.05, minZ: -4.75, maxZ: -2.55 }
    ],
    obstacles: [
      { name: 'Bed', minX: .05, maxX: 1.74, minZ: -4.1, maxZ: -2.04, minY: 0, maxY: .84 },
      { name: 'Bedside cabinet', minX: 1.73, maxX: 2.14, minZ: -4.11, maxZ: -3.49, minY: 0, maxY: .82 },
      { name: 'Desk top', minX: 2.111, maxX: 3.889, minZ: -4.13, maxZ: -3.45, minY: .93, maxY: 1.05 },
      // Uprights only; the 6.5 cm T-feet are low enough to step over.
      { name: 'Desk left leg', minX: 2.18, maxX: 2.28, minZ: -3.84, maxZ: -3.74, minY: 0, maxY: 1 },
      { name: 'Desk right leg', minX: 3.72, maxX: 3.82, minZ: -3.84, maxZ: -3.74, minY: 0, maxY: 1 },
      { name: 'Chair', minX: 2.58, maxX: 3.35, minZ: -3.45, maxZ: -2.69, minY: 0, maxY: 1.21 },
      { name: 'Shoe collection', minX: .065, maxX: 2.93, minZ: -.86, maxZ: -.49, minY: 0, maxY: 2.1 },
      { name: 'Window cabinet', minX: .06, maxX: .44, minZ: -1.59, maxZ: -1.23, minY: 0, maxY: 1.41 },
      { name: 'Printer cabinet', minX: .06, maxX: .46, minZ: -2, maxZ: -1.59, minY: 0, maxY: 1.41 },
      { name: 'Fan', minX: .68, maxX: .95, minZ: -1.28, maxZ: -1.005, minY: 0, maxY: .93 },
      { name: 'PS5', minX: .116, maxX: .304, minZ: -1.164, maxZ: -.896, minY: 0, maxY: .4 },
      // Cats use a conservative AABB; the camera uses the oriented leaf above.
      { name: 'Open entrance door', minX: 3.55, maxX: 4, minZ: -1.42, maxZ: -.49, minY: 0, maxY: 2.13 },
      { name: 'Closet', minX: 3.96, maxX: 4.6, minZ: -3.22, maxZ: -.8, minY: 0, maxY: 2.25 },
      { name: 'Vanity', minX: 6.45, maxX: 7.04, minZ: -4.68, maxZ: -3.78, minY: 0, maxY: .89 },
      { name: 'Toilet', minX: 6.2, maxX: 7.04, minZ: -3.65, maxZ: -3.09, minY: 0, maxY: .9 },
      { name: 'Hamper', minX: 5.485, maxX: 6.075, minZ: -3.745, maxZ: -3.255, minY: 0, maxY: .885 },
      { name: 'Open bathroom door', minX: 4.795, maxX: 5.645, minZ: -4.154, maxZ: -4.106, minY: 0, maxY: 2.11 },
      { name: 'Shower', minX: 5.05, maxX: 7.04, minZ: -3.2, maxZ: -2.55, minY: 0, maxY: 2.2 },
      { name: 'Bathroom left wall north of door', minX: 4.81, maxX: 4.92, minZ: -4.75, maxZ: -4.14, minY: 0, maxY: 2.65 },
      { name: 'Bathroom left wall south of door', minX: 4.81, maxX: 4.92, minZ: -3.32, maxZ: -2.55, minY: 0, maxY: 2.65 }
    ],
    hotspots: [
      { id: 'work', x: 3.02, y: 1, z: -3.55, radius: 1.6 },
      { id: 'shoes', x: 1.5, y: 1, z: -.85, radius: 2.2 },
      { id: 'hobbies', x: .3, y: 1.3, z: -1.7, radius: 1.4 },
      { id: 'projects', x: 3.65, y: 1.2, z: -3.65, radius: 1.4 },
      { id: 'bathroom', x: 6.1, y: .6, z: -3.8, radius: 1.5 }
    ]
  };
}());
