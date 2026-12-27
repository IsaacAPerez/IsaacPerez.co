(function () {
  'use strict';

  // The mesh builder batches repeated props by material. These small interaction
  // volumes follow its authored coordinates; sceneObjects gates their existence.
  var REACH = 2.5, TAP_REACH = 5.5;
  // Bottom-up case colors from the authored scene palette. These describe the
  // rendered pairs, not authenticated product names or a physical inventory.
  var SHOE_COLORS = [
    ['Silver-grey', 'Orange', 'Ivory', 'Black', 'Blue', 'Ivory', 'Yellow', 'Ivory'],
    ['Ivory', 'Silver-grey', 'Navy', 'Ivory', 'Black', 'Silver-grey', 'Pink', 'Ivory'],
    ['Red', 'Black', 'Cream', 'Silver-grey', 'Red', 'Ivory', 'Silver-grey', 'Ivory'],
    ['Ivory', 'Pink', 'Turquoise', 'Black', 'Blue', 'Silver-grey', 'Cream', 'Ivory'],
    ['Turquoise', 'Ivory', 'Navy', 'Orange', 'Yellow', 'Black', 'Silver-grey', 'Red'],
    ['Orange', 'Purple', 'Navy', 'Silver-grey', 'Purple', 'Lime', 'Ivory', 'Turquoise'],
    ['Blue', 'Red', 'Navy', 'Pink', 'Orange'],
    ['Cream', 'Pink', 'Pink', 'Ivory', 'Black'],
    ['Ivory', 'Red', 'Cream', 'Black', 'Black']
  ];
  var SHOE_TITLES = {
    '6:8': 'Turquoise ribbed sneakers',
    '6:7': 'Cream sculpted sneakers',
    '6:6': 'Lime patterned sneakers',
    '6:5': 'Purple slotted sneakers',
    '6:4': 'Silver slotted sneakers',
    '7:5': 'Red-orange sculpted sneakers',
    '7:4': 'Pink sculpted sneakers',
    '7:3': 'Navy sculpted sneakers',
    '5:7': 'Silver-grey basketball sneakers',
    '5:6': 'Black basketball sneakers',
    '5:5': 'Yellow basketball sneakers',
    '4:5': 'Blue basketball sneakers'
  };
  function point(value) { return Array.isArray(value) ? value : [value.x, value.y, value.z]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function forward(state) {
    return [Math.sin(state.yaw) * Math.cos(state.pitch), Math.sin(state.pitch), -Math.cos(state.yaw) * Math.cos(state.pitch)];
  }
  function rayBox(origin, direction, bounds) {
    var near = -Infinity, far = Infinity;
    for (var axis = 0; axis < 3; axis++) {
      if (Math.abs(direction[axis]) < 1e-8) {
        if (origin[axis] < bounds.min[axis] || origin[axis] > bounds.max[axis]) return null;
      } else {
        var a = (bounds.min[axis] - origin[axis]) / direction[axis];
        var b = (bounds.max[axis] - origin[axis]) / direction[axis];
        near = Math.max(near, Math.min(a, b)); far = Math.min(far, Math.max(a, b));
        if (near > far) return null;
      }
    }
    if (far < 0 || !Number.isFinite(far)) return null;
    // A camera inside a prop cannot interact through its back face.
    return near >= 0 ? near : null;
  }
  function selectTarget(state, targets, visible) {
    if (!state || !state.loaded) return null;
    return intersect(point(state.position), forward(state), targets, visible, REACH);
  }
  function intersect(origin, direction, targets, visible, reach) {
    var best = null;
    targets.forEach(function (target) {
      if (target.normal && dot(direction, target.normal) >= -.04) return;
      var distance = rayBox(origin, direction, target.bounds);
      if (distance === null || distance > (target.reach || reach) || (best && distance >= best.distance)) return;
      var hit = origin.map(function (v, i) { return v + direction[i] * distance; });
      if (visible && !visible(hit, target)) return;
      best = Object.assign({}, target, { distance: distance, hitPoint: hit });
    });
    return best;
  }
  // A tap already identifies a screen point, so visible objects across the
  // room are accessible without bringing up a permanent proximity button.
  function tappedTarget(ray, targets, visible) {
    var origin = ray.origin, direction = ray.direction;
    var exact = intersect(origin, direction, targets, visible, TAP_REACH);
    if (exact && exact.distance > ray.maxDistance) return null;
    if (exact || !(ray.focalLength > 0)) return exact;

    // Help fingers pick tiny figures without growing boxes across adjacent
    // cases. A direct hit always wins. For a miss, compare angular separation
    // from each centre against the same small radius in CSS pixels.
    var nearest = null, radius = 18;
    targets.forEach(function (item) {
      if (item.kind !== 'collectible' && item.kind !== 'keychain' && item.kind !== 'tool') return;
      if (dot(direction, item.normal) >= -.04) return;
      var delta = item.point.map(function (v, i) { return v - origin[i]; });
      var depth = dot(delta, direction);
      if (depth <= 0 || depth > TAP_REACH || depth > ray.maxDistance) return;
      var offset = delta.map(function (v, i) { return v - direction[i] * depth; });
      var pixels = ray.focalLength * Math.hypot(...offset) / depth;
      if (pixels >= radius || (visible && !visible(item.point, item))) return;
      radius = pixels;
      nearest = Object.assign({}, item, { distance: Math.hypot(...delta), hitPoint: item.point });
    });
    return nearest;
  }
  function target(id, kind, title, min, max, normal, extra) {
    return Object.assign({ id: id, kind: kind, title: title, bounds: { min: min, max: max },
      point: min.map(function (v, i) { return (v + max[i]) / 2; }), normal: normal }, extra || {});
  }
  function buildTargets(objects) {
    var result = [], names = objects.map(function (o) { return o.name; }).join('\n');
    var detailIgnoreNames = objects.filter(function (o) { return /^Detail \| Material batch \|/.test(o.name); }).map(function (o) { return o.name; });
    if (/Sneaker clear doors/.test(names)) {
      var scale = window.ROOM_PLAN.shoeScale, front = -.365 - window.ROOM_PLAN.entrance.wall;
      for (var col = 0; col < SHOE_COLORS.length; col++) {
        for (var row = 0; row < SHOE_COLORS[col].length; row++) {
          var x = (.26 + col * .37) * scale, y = .075 + row * .248 + .12;
          var title = SHOE_TITLES[(col + 1) + ':' + (row + 1)] || SHOE_COLORS[col][row] + ' sneakers';
          result.push(target('shoe-' + (col + 1) + '-' + (row + 1), 'shoe', title,
            [x - .1745 * scale, y - .1145, front - .0015], [x + .1745 * scale, y + .1145, front + .0015], [0, 0, -1],
            { case: { column: col + 1, row: row + 1 },
              ignoreNames: ['Sneaker clear doors', 'Sneaker case frame'] }));
        }
      }
    }
    if (objects.some(function (o) { return o.name === 'Atelier | Gallery'; })) {
      // Bounds in metres follow the display bases in walnut_gallery.py. Each
      // shelf faces a different way. Aiming between figures leaves the cue off.
      function figure(id, title, min, max, normal, description) {
        result.push(target('shelf-' + id, 'collectible', title, min, max, normal, { description: description }));
      }
      var wall = [0, 0, -1], windowSide = [1, 0, 0];
      figure('goblin', 'Green Goblin', [.284, 2.184, -.8], [.55, 2.54, -.54], wall,
        'The swept-back helmet at the window end of the shelf. Look for the gold lenses under the ridges.');
      figure('armour', 'Iron Man bear', [.673, 2.214, -.703], [.835, 2.503, -.605], wall,
        'The gold faceplate and arc reactor pick up the light from the top of the case.');
      figure('venom', 'Venom bear', [.949, 2.214, -.729], [1.111, 2.503, -.605], wall,
        'The black bear in the middle has a white spider, pointed teeth and a curled red tongue.');
      figure('spider-bear', 'Spider-Man bear', [1.225, 2.214, -.710], [1.387, 2.503, -.605], wall,
        'The small red and blue bear wears the same web pattern as the larger figure by the poster.');
      figure('mask', 'Spider-Man mask', [1.519, 2.184, -.76], [1.721, 2.526, -.55], wall,
        'The raised web lines wrap around the mask and meet between the two lenses.');
      figure('doom', 'Doctor Doom', [1.845, 2.064, -.803], [2.093, 2.286, -.61], wall,
        'A dark green hood frames the metal mask. The crossed gauntlets sit just above the tall cases.');
      figure('plate', 'The plate holder', [2.183, 1.308, -.781], [2.467, 1.813, -.598], wall,
        'The large Spider-Man bear holds a custom FIRST plate in this version of the room.');
      figure('small-bust', 'Spider-Man bust', [2.682, 1.308, -.742], [2.824, 1.548, -.59], wall,
        'The small bust sits at the end of the low cases by the entrance.');
      figure('crouch', 'Spider-Man miniature', [2.55, 2.105, -4.054], [2.651, 2.204, -3.97], [0, 0, 1],
        'The crouching figure fits between the bust and Gengar on the workstation shelf.');
      figure('tumbler', 'Spider-Man tumbler', [.251, .748, -1.387], [.363, .981, -1.232], windowSide,
        'A tiny Spider-Man hangs from the bent straw above the city skyline.');
      figure('controller', 'Controller holder', [.269, .748, -1.597], [.41, .94, -1.44], windowSide,
        'The open hands on this figure support a controller beside the printer.');
    }
    if (/Desk collectible shelf/.test(names)) {
      result.push(target('shelf-spider-man', 'collectible', 'Spider-Man bust', [2.3765, 2.11, -4.086], [2.5235, 2.358, -3.96], [0, 0, 1],
        { description: 'The red and blue Spider-Man bust on the shelf above the workstation.' }));
      result.push(target('shelf-gengar', 'collectible', 'Gengar', [2.656, 2.109, -4.1], [2.904, 2.334, -3.964], [0, 0, 1],
        { description: 'The purple Gengar plush beside the lucky cat.' }));
      result.push(target('shelf-lucky-cat', 'collectible', 'Lucky cat', [2.923, 2.112, -4.077], [3.071, 2.344, -3.96], [0, 0, 1],
        { description: 'The waving lucky cat, next to the wooden hand and puzzle cubes.' }));
      result.push(target('shelf-puzzle-cubes', 'collectible', 'Puzzle cubes', [3.033, 2.11, -4.155], [3.216, 2.506, -3.94], [0, 0, 1],
        { description: 'The wooden hand holds a cube above a larger puzzle on the shelf.' }));
    }
    if (/Pegboard ruler/.test(names)) {
      result.push(target('ruler', 'tool', 'Steel ruler', [2.289,1.694,-4.149], [2.61,1.754,-4.11], [0,0,1]));
      result.push(target('driver', 'tool', 'Precision driver', [2.621,1.688,-4.149], [2.825,1.76,-4.11], [0,0,1]));
    }
    if (/Passage collector pegboard/.test(names)) {
      [[1.76, 9], [1.555, 7], [1.345, 7]].forEach(function (spec, row) {
        for (var i = 0; i < spec[1]; i++) {
          var spacing = .402 / (spec[1] - 1);
          var x = 4.057 + i * spacing, y = spec[0] - .09, halfWidth = Math.min(.0322, spacing * .48);
          result.push(target('keychain-' + (row + 1) + '-' + (i + 1), 'keychain', 'Keychain figure',
            [x - halfWidth, y, -4.145], [x + halfWidth, y + .0882, -4.104], [0, 0, 1],
            { row: row + 1, figure: i + 1,
              description: 'One of the hanging figures on the pegboard beside the bathroom.' }));
        }
      });
    }
    objects.filter(function (o) { return /Runtime \| Monitor screen/.test(o.name); }).forEach(function (o) {
      result.push(target('desk-monitor', 'monitor', 'Isaac’s workstation', point(o.min).slice(), point(o.max).slice(), [0, 0, 1],
        { ignoreNames: [o.name, 'Ultrawide monitor display'] }));
    });
    result.forEach(function (item) {
      if (item.kind === 'collectible' || item.kind === 'keychain') {
        item.ignoreNames = detailIgnoreNames;
      }
    });
    return result;
  }
  function node(tag, text, className) {
    var element = document.createElement(tag);
    if (text) element.textContent = text;
    if (className) element.className = className;
    return element;
  }
  function caseLocation(location) {
    // Facing the shoe wall, positive room X runs to the viewer's left.
    var locator = node('div', '', 'case-location');
    var wall = node('div', '', 'case-map');
    wall.setAttribute('aria-hidden', 'true');
    SHOE_COLORS.forEach(function (rows, x) {
      var column = node('div');
      rows.forEach(function (_, y) {
        var selected = location.column === x + 1 && location.row === y + 1;
        column.append(node('span', '', selected ? 'selected' : ''));
      });
      wall.append(column);
    });
    locator.append(wall, node('p', 'Column ' + location.column + ' · Row ' + location.row));
    return locator;
  }
  function init(options) {
    options = options || {};
    var room = options.room, host = options.host || document.getElementById('experience');
    if (!room || !host) return null;
    var disposed = false, aimed = null, opened = null, revision = 0, returnFocus = null;
    var targets = null, monitorTarget = null, monitorBaseY = null, deskOffset = 0, lastCameraKey = null;
    var cue = node('button', '', 'object-use glass'); cue.id = 'object-use'; cue.type = 'button'; cue.hidden = true;
    cue.setAttribute('aria-haspopup', 'dialog'); cue.setAttribute('aria-controls', 'object-play-dialog');
    var cueLabel = node('span'); cue.append(cueLabel);
    cue.setAttribute('aria-keyshortcuts', 'E');
    var dialog = node('dialog', '', 'object-play-dialog'); dialog.id = 'object-play-dialog'; dialog.setAttribute('aria-labelledby', 'object-play-title');
    var heading = node('div', '', 'panel-heading'), headingCopy = node('div'), eyebrow = node('p', '', 'eyebrow');
    var title = node('h2'); title.id = 'object-play-title';
    var close = node('button', '×'); close.type = 'button'; close.setAttribute('aria-label', 'Close object');
    headingCopy.append(eyebrow, title); heading.append(headingCopy, close);
    var body = node('div', '', 'object-play-body'); dialog.append(heading, body);
    (host.querySelector('#context-actions') || host).append(cue); host.append(dialog);

    function ensureTargets(state) {
      if (targets || !state || !state.loaded) return;
      var deskState = room.desk && room.desk.state;
      if (deskState && Number.isFinite(deskState.offset)) deskOffset = deskState.offset;
      targets = buildTargets(room.sceneObjects || []);
      monitorTarget = targets.find(function (item) { return item.kind === 'monitor'; }) || null;
      if (monitorTarget) monitorBaseY = {
        min: monitorTarget.bounds.min[1] - deskOffset,
        max: monitorTarget.bounds.max[1] - deskOffset,
        point: monitorTarget.point[1] - deskOffset
      };
    }

    function onDeskState(event) {
      var offset = event.detail && event.detail.offset;
      if (!Number.isFinite(offset) || offset === deskOffset) return;
      deskOffset = offset;
      if (monitorTarget) {
        monitorTarget.bounds.min[1] = monitorBaseY.min + offset;
        monitorTarget.bounds.max[1] = monitorBaseY.max + offset;
        monitorTarget.point[1] = monitorBaseY.point + offset;
      }
      update();
    }

    function blocked() {
      return document.hidden || !host.classList.contains('entered') || !!document.querySelector('dialog[open]') ||
        host.matches('.menu-open, .places-open, .desk-open, .clear-view') || ['references', 'ambience', 'cat-play-panel', 'photo-quest'].some(function (id) {
          var panel = document.getElementById(id); return panel && !panel.hidden;
        });
    }
    function visibility(hit, item) {
      if (typeof room.visibility !== 'function') return false;
      // The ray is already inside the viewport. Use visibility for occlusion
      // only, as its default centre angles exclude taps near wide-screen edges.
      var response = room.visibility(hit, { ignoreNames: item.ignoreNames || [],
        horizontalAngle: Math.PI, verticalAngle: Math.PI });
      return typeof response === 'boolean' ? response : !!(response && response.visible);
    }
    function update(force) {
      if (disposed) return null;
      var isBlocked = blocked();
      var state = isBlocked ? null : (room.cameraState || room.state);
      if (state) ensureTargets(state);
      var position = state && state.position;
      var cameraKey = isBlocked ? 'blocked' : [
        state && state.loaded,
        position && position.x, position && position.y, position && position.z,
        state && state.yaw, state && state.pitch, deskOffset
      ].join('|');
      if (!force && cameraKey === lastCameraKey) return aimed;
      lastCameraKey = cameraKey;
      var previousId = aimed && aimed.id;
      aimed = isBlocked ? null : selectTarget(state, targets || [], visibility);
      var hasAim = !!aimed;
      if (cue.hidden !== !hasAim) cue.hidden = !hasAim;
      if (host.classList.contains('object-aimed') !== hasAim) host.classList.toggle('object-aimed', hasAim);
      if (aimed && aimed.id !== previousId) {
        cueLabel.textContent = aimed.kind === 'monitor' ? 'Portfolio' : aimed.title;
        cue.setAttribute('aria-label', 'Inspect ' + aimed.title + (aimed.case ? ', column ' + aimed.case.column + ', row ' + aimed.case.row : ''));
      }
      return aimed;
    }
    function monitor(token) {
      var status = node('p', 'Loading…'); status.setAttribute('role', 'status'); body.append(status);
      var loader = options.loadPortfolio || window.loadRoomPortfolio;
      Promise.resolve().then(function () {
        if (typeof loader !== 'function') throw new Error('Portfolio loader unavailable');
        return loader();
      }).then(function (content) {
        if (disposed || revision !== token || !dialog.open) return;
        body.replaceChildren();
        var controls = node('div', '', 'portfolio-sections'); controls.setAttribute('role', 'group'); controls.setAttribute('aria-label', 'Isaac’s site sections');
        var section = node('section'); section.id = 'object-portfolio-section'; section.setAttribute('aria-live', 'polite');
        [['me', 'Me'], ['work', 'Experience'], ['projects', 'My company']].forEach(function (entry) {
          var button = node('button', entry[1]); button.type = 'button'; button.dataset.section = entry[0]; button.setAttribute('aria-controls', section.id);
          button.addEventListener('click', function () { show(entry[0]); }); controls.append(button);
        });
        function show(key) {
          var item = content[key]; section.replaceChildren(node('h3', item.title), item.body.cloneNode(true));
          controls.querySelectorAll('button').forEach(function (button) { button.setAttribute('aria-pressed', String(button.dataset.section === key)); });
        }
        body.append(controls, section, content.contact.cloneNode(true)); show('me');
      }).catch(function () {
        if (disposed || revision !== token || !dialog.open) return;
        status.textContent = 'The site content could not be loaded.';
        var link = node('a', 'Read about Isaac'); link.href = '/about/'; body.append(link);
      });
    }
    function onTap(event) {
      if (disposed || event.defaultPrevented || blocked()) return;
      var state = room.cameraState || room.state;
      if (!state || !state.loaded) return;
      ensureTargets(state);
      var item = tappedTarget(event.detail, targets, visibility);
      if (item && openItem(item, true)) event.preventDefault();
    }
    function use(e) { return openItem(update(true), !!(e && e.detail)); }
    var pickup = null, drag = null;
    function openItem(item, pointer) {
      if (!item) return false;
      var token = ++revision; opened = item; returnFocus = document.activeElement;
      try { if (options.onUse) options.onUse(item); } catch (_) { /* Inspection remains usable if a prop animation is unavailable. */ }
      var controls = window.RoomInspection && window.RoomInspection.controls;
      pickup = item.kind !== 'monitor' && controls && controls.pick(item) ? controls : null;
      dialog.classList.toggle('inspecting', !!pickup);
      dialog.classList.toggle('via-pointer', !!pointer);
      heading.classList.toggle('glass', !!pickup);
      title.textContent = item.title;
      eyebrow.textContent = item.kind === 'shoe' ? 'Sneaker wall' :
        item.kind === 'keychain' ? 'Row ' + item.row + ' · Figure ' + item.figure :
        item.kind === 'monitor' ? 'Portfolio' : 'Collectibles';
      body.replaceChildren();
      if (pickup) {
        eyebrow.textContent = 'Drag to rotate';
        var hint = node('span', 'Use arrow keys to rotate. Escape to put back. ' + (item.description || ''), 'visually-hidden');
        hint.id = 'object-play-instructions'; body.append(hint);
        dialog.setAttribute('aria-describedby', hint.id);
      } else dialog.removeAttribute('aria-describedby');
      dialog.showModal(); dialog.scrollTop = 0;
      if (item.kind === 'monitor') monitor(token);
      else if (pickup) { if (item.case) body.append(node('span', 'Column ' + item.case.column + ', row ' + item.case.row, 'visually-hidden')); }
      else if (item.case) body.append(caseLocation(item.case));
      else body.append(node('p', item.description));
      window.dispatchEvent(new CustomEvent('room:object-use', { detail: { type: item.kind, kind: item.kind, id: item.id, target: item } }));
      update(); close.focus({ preventScroll: true }); return true;
    }
    // The transparent modal owns every drag until the visitor puts the item
    // back. The room canvas keeps its own walk and look gestures unmodified.
    dialog.addEventListener('pointerdown', function (e) {
      if (!pickup || e.button !== 0 || !e.isPrimary || heading.contains(e.target)) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
      dialog.setPointerCapture(e.pointerId);
    });
    dialog.addEventListener('pointermove', function (e) {
      if (!pickup || !drag || drag.id !== e.pointerId) return;
      var scale = Math.PI / Math.max(120, Math.min(dialog.clientWidth, dialog.clientHeight) * .6);
      pickup.rotate((e.clientX - drag.x) * scale, (e.clientY - drag.y) * scale);
      drag.x = e.clientX; drag.y = e.clientY;
    });
    dialog.addEventListener('lostpointercapture', function () { drag = null; });
    dialog.addEventListener('keydown', function (e) {
      dialog.classList.remove('via-pointer');
      var direction = { ArrowLeft: [-1,0], ArrowRight: [1,0], ArrowUp: [0,-1], ArrowDown: [0,1] }[e.key];
      if (!pickup || !direction) return;
      e.preventDefault(); e.stopPropagation();
      pickup.rotate(direction[0] * .18, direction[1] * .18);
    });
    function putBack() {
      if (pickup) pickup.close();
      pickup = drag = null;
    }
    function onClose() {
      putBack();
      revision++; var previous = opened; opened = null;
      if (options.onClose && previous) options.onClose(previous);
      var canvas = document.getElementById('room-canvas');
      var focus = returnFocus && returnFocus.isConnected && returnFocus !== cue ? returnFocus : canvas;
      if (focus && focus.focus) focus.focus({ preventScroll: true }); update();
    }
    close.addEventListener('click', function () { dialog.close(); }); dialog.addEventListener('close', onClose);
    cue.addEventListener('click', use);
    function onVisibility() { update(); }
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('room:tap', onTap);
    window.addEventListener('room:error', onVisibility);
    window.addEventListener('desk:state', onDeskState);
    window.addEventListener('room:ready', update);
    var timer = setInterval(update, 100); update();
    return { update: update, use: use, get target() { return aimed; }, get state() { return { target: aimed && aimed.id, open: opened && opened.id }; },
      dispose: function () {
        if (disposed) return; disposed = true; clearInterval(timer); revision++;
        putBack(); if (dialog.open) dialog.close(); cue.remove(); dialog.remove(); host.classList.remove('object-aimed');
        window.removeEventListener('room:tap', onTap);
        document.removeEventListener('visibilitychange', onVisibility); window.removeEventListener('room:error', onVisibility);
        window.removeEventListener('desk:state', onDeskState); window.removeEventListener('room:ready', update);
      } };
  }
  var api = { init: init, selectTarget: selectTarget, tappedTarget: tappedTarget, rayBox: rayBox, buildTargets: buildTargets };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.RoomObjectPlay = api;
  if (typeof document !== 'undefined' && typeof window !== 'undefined') {
    function boot() {
      if (!window.roomObjectPlay && window.RoomPreview) window.roomObjectPlay = init({ room: window.RoomPreview,
        onUse: function (item) { return window.RoomPreview.useObject && window.RoomPreview.useObject(item); },
        onClose: function (item) { if (window.RoomPreview.closeObject) window.RoomPreview.closeObject(item); } });
    }
    boot(); window.addEventListener('room:ready', boot);
  }
}());
