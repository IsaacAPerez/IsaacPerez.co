(function () {
  'use strict';
  var main = document.getElementById('experience');
  const byId = id => document.getElementById(id);
  var status = document.getElementById('loading-status');
  var inspect = document.getElementById('inspect-object');
  var dialog = document.getElementById('object-dialog');
  var ambience = document.getElementById('ambience');
  var ambienceToggle = document.getElementById('ambience-toggle');
  var actionsToggle = document.getElementById('actions-toggle');
  var actionList = document.getElementById('action-list');
  var canvas = document.getElementById('room-canvas');
  const places = byId('places');
  const placesToggle = byId('places-toggle');
  const deskToggle = byId('desk-toggle');
  const doorToggle = byId('door-toggle'), mirrorToggle = byId('mirror-toggle');
  doorToggle.addEventListener('click', () => window.RoomPreview.toggleDoor('door'));
  mirrorToggle.addEventListener('click', () => window.RoomPreview.toggleDoor('mirror'));
  window.addEventListener('room:doors', ({ detail: state }) => {
    doorToggle.hidden = !state.door;
    mirrorToggle.hidden = !state.mirror;
    doorToggle.textContent = state.blocked ? 'Step back' : state.open ? 'Close door' : 'Open door';
    mirrorToggle.setAttribute('aria-label', state.right ? 'Slide mirror left to reveal tech storage' : 'Slide mirror right to reveal clothes');
    mirrorToggle.querySelector('path').setAttribute('d', state.right ? 'M20 12H4m6-6-6 6 6 6' : 'M4 12h16m-6-6 6 6-6 6');
  });
  const hint = byId('gesture-hint');
  const help = byId('help');
  const welcome = byId('welcome');
  const progress = byId('loading-progress');
  const layer = byId('dismiss-layer');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const stops = Array.from(places.querySelectorAll('[data-destination]'));
  const label = byId('place-name');
  let current = 'entrance', travelling = null, index = 0;
  var musicPlay = document.getElementById('music-play');
  var musicStatus = document.getElementById('music-status');
  var lightingAvailable = true;
  var lightingStatus = document.createElement('p');
  lightingStatus.id = 'lighting-status';
  lightingStatus.className = 'control-note';
  lightingStatus.setAttribute('role', 'status');
  lightingStatus.hidden = true;
  document.getElementById('lights-title').parentElement.appendChild(lightingStatus);
  var roomAudio = window.createRoomAudio ? window.createRoomAudio({ onState: updateAudio }) : null;
  window.RoomAudio = roomAudio;
  // Both menus use the same dismissal and return-focus rules at every width.
  function focusLauncher() { actionsToggle.focus({ preventScroll: true }); }
  let hintTimer;
  function hideHint() { clearTimeout(hintTimer); hint.hidden = true; }
  function showHint(message) {
    hideHint();
    hint.textContent = message;
    hint.hidden = false;
    document.addEventListener('pointerdown', hideHint, { once:true });
    document.addEventListener('keydown', hideHint, { once:true });
    hintTimer = setTimeout(hideHint, 4400);
  }
  function setMenuOpen(open, restoreFocus) {
    main.classList.toggle('menu-open', open);
    actionList.hidden = !open;
    actionsToggle.setAttribute('aria-expanded', String(open));
    syncOverlays();
    if (open) actionList.querySelector('button:not([hidden]):not(:disabled)').focus({preventScroll:true});
    else if (restoreFocus) focusLauncher();
  }
  function setPlacesOpen(open, restoreFocus) {
    main.classList.toggle('places-open', open);
    places.hidden = !open;
    placesToggle.setAttribute('aria-expanded', String(open));
    syncOverlays();
    if (open || restoreFocus) (open ? stops[index] : placesToggle).focus({preventScroll:true});
  }
  function setDeskOpen(open) {
    main.classList.toggle('desk-open', open);
    syncOverlays();
    if (open) byId('desk-close').focus({preventScroll:true});
    else if (!deskToggle.hidden) deskToggle.focus({preventScroll:true});
  }
  function dismiss(restore) {
    if (!actionList.hidden) setMenuOpen(false, restore);
    if (!places.hidden) setPlacesOpen(false, restore);
    if (!ambience.hidden) toggleAmbience(false, restore);
    if (!byId('cat-play-panel').hidden) window.RoomCatPlayUI.close();
    if (!deskControls.hidden) setDeskOpen(false);
  }
  actionsToggle.addEventListener('click', () => {
    const open = actionList.hidden;
    dismiss(false);
    setMenuOpen(open, !open);
  });
  placesToggle.addEventListener('click', () => {
    const open = places.hidden;
    dismiss(false);
    setPlacesOpen(open, !open);
  });
  byId('stand-up').addEventListener('click', () => { window.RoomPreview.stand(); canvas.focus({preventScroll:true}); });
  deskToggle.addEventListener('click', () => setDeskOpen(true));
  byId('desk-close').addEventListener('click', () => setDeskOpen(false));
  actionList.addEventListener('click', event => {
    if (event.target.closest('button')) setMenuOpen(false, false);
  });
  layer.addEventListener('click', () => dismiss(true));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !document.querySelector('dialog[open]')) {
      if (main.classList.contains('clear-view')) clearView(false);
      if (!layer.hidden) { event.preventDefault(); dismiss(true); }
    }
    if (event.target.closest('.menu') && ['ArrowDown','ArrowUp'].includes(event.key)) {
      event.preventDefault();
      const rows = Array.from(event.target.closest('.menu').querySelectorAll('button:not(:disabled):not([hidden])'));
      rows[(rows.indexOf(event.target) + (event.key === 'ArrowUp' ? -1 : 1) + rows.length) % rows.length].focus();
    }
  });
  window.RoomOverlayUI = { focusLauncher, closeMenu: () => setMenuOpen(false, false), sync: syncOverlays };

  // Direct manipulation stays available with the controls hidden.
  function clearView(hide) {
    main.classList.toggle('clear-view', hide);
    byId('restore-controls').hidden = !hide;
    if (hide) canvas.focus({ preventScroll:true });
    else focusLauncher();
  }
  byId('hide-controls').addEventListener('click', () => { dismiss(false); clearView(true); });
  byId('restore-controls').addEventListener('click', () => clearView(false));
  window.addEventListener('room:tap', event => {
    if (!main.classList.contains('clear-view')) return;
    event.preventDefault(); event.stopImmediatePropagation(); clearView(false);
  }, true);
  byId('help-toggle').addEventListener('click', () => {
    dismiss(false);
    help.showModal();
  });
  byId('help-close').addEventListener('click', () => help.close());
  help.addEventListener('close', focusLauncher);
  // The shared voice client is unchanged on /about/. Use its existing launcher.
  document.addEventListener('DOMContentLoaded', () => {
    const voice = document.querySelector('.voice-launch');
    if (!voice) return;
    const guide = byId('guide-toggle');
    guide.hidden = false;
    guide.addEventListener('click', () => { dismiss(false); voice.click(); });
    document.querySelector('.voice-dialog').addEventListener('close', focusLauncher);
  });
  window.addEventListener('room:walk-target', event => {
    const marker = byId('walk-point');
    marker.style.left = event.detail.clientX + 'px';
    marker.style.top = event.detail.clientY + 'px';
    marker.animate([{ opacity:1, transform:'scale(1)' }, { opacity:0, transform:reduced.matches ? 'scale(1)' : 'scale(1.85)' }], 480);
  });
  function syncStop() {
    const id = travelling || current;
    const selected = stops.findIndex(stop => stop.dataset.destination === id);
    if (selected >= 0) index = selected;
    const title = selected < 0 ? 'Views' : stops[selected].querySelector('span').textContent;
    if (title !== label.textContent) {
      label.textContent = title;
      if (!reduced.matches) label.animate([{opacity:.35,transform:'translateY(4px)'},{opacity:1,transform:'none'}],200);
    }
    placesToggle.setAttribute('aria-label', 'Choose a view' + (id ? ', ' + title : ''));
    stops.forEach((stop, i) => stop.setAttribute('aria-current', String(i === selected)));
    main.classList.toggle('travelling', !!travelling);
  }
  window.addEventListener('room:travel', e => { travelling = e.detail.id; syncStop(); });
  const hints = new Map([['bathroom', 'Tap the faucet or cabinet'], ['bed', 'Tap the bed to sit']]);
  window.addEventListener('room:destination', e => {
    current = e.detail.id; syncStop();
    if (hints.has(current)) {
      showHint(hints.get(current));
      hints.delete(current);
    }
  });
  function visit(stop) {
    dismiss(false);
    canvas.focus({preventScroll:true});
    window.RoomPreview.goTo(stop.dataset.destination);
  }
  stops.forEach(stop => stop.addEventListener('click', () => visit(stop)));
  byId('next-place').addEventListener('click', () => visit(stops[(index + 1) % stops.length]));
  byId('previous-place').addEventListener('click', () => visit(stops[(index + stops.length - 1) % stops.length]));
  syncStop();

  function updateAudio(state) {
    musicPlay.textContent = state.playing ? 'Pause' : 'Play';
    musicPlay.setAttribute('aria-label', state.playing ? 'Pause music' : 'Play music');
    document.querySelectorAll('[data-music-style]').forEach(function (button) { button.setAttribute('aria-pressed', String(button.dataset.musicStyle === state.style)); });
    document.getElementById('music-volume').value = Math.round(state.volume * 100);
    document.getElementById('music-volume-value').textContent = Math.round(state.volume * 100) + '%';
    musicStatus.textContent = state.error ? 'Audio is unavailable. Press Play to try again.' : state.suspended ? 'Music rests while this tab is away.' : state.playing ? 'Original instrumental · ' + (state.style === 'house' ? 'House' : 'Lofi') : 'Music paused.';
  }
  function toggleAmbience(show, restoreFocus) {
    if (show) {
      setMenuOpen(false, false);
    }
    ambience.hidden = !show;
    main.classList.toggle('ambience-open', show);
    ambienceToggle.setAttribute('aria-expanded', String(show));
    syncOverlays();
    if (show) document.getElementById('ambience-close').focus();
    else if (restoreFocus) focusLauncher(ambienceToggle);
  }
  ambienceToggle.addEventListener('click', function () { toggleAmbience(ambience.hidden, true); });
  document.getElementById('ambience-close').addEventListener('click', function () { toggleAmbience(false, true); });
  musicPlay.addEventListener('click', function () { if (roomAudio) { if (roomAudio.state.playing) roomAudio.pause(); else roomAudio.play(); } });
  document.querySelectorAll('[data-music-style]').forEach(function (button) { button.addEventListener('click', function () { if (roomAudio) roomAudio.setStyle(button.dataset.musicStyle); }); });
  document.getElementById('music-volume').addEventListener('input', function (event) { if (roomAudio) roomAudio.setVolume(Number(event.target.value) / 100); });
  function updateLighting(state) {
    document.querySelectorAll('[data-light]').forEach(function (range) {
      var value = Math.round(state[range.dataset.light] * 100); range.value = value;
      document.getElementById(range.id + '-value').textContent = value + '%';
      range.setAttribute('aria-valuetext', value + ' percent');
    });
    document.querySelectorAll('[data-light-preset]').forEach(function (button) { button.setAttribute('aria-pressed', String(button.dataset.lightPreset === state.preset)); });
  }
  function setLightingAvailable(available) {
    lightingAvailable = available;
    document.querySelectorAll('[data-light], [data-light-preset]').forEach(function (control) { control.disabled = !available; });
    lightingStatus.textContent = available ? '' : 'Lighting is unavailable. Reload the page to continue.';
    lightingStatus.hidden = available;
  }
  window.addEventListener('lighting:state', function (event) { updateLighting(event.detail); });
  document.querySelectorAll('[data-light]').forEach(function (range) { range.addEventListener('input', function () {
    if (lightingAvailable && window.RoomPreview) window.RoomPreview.lighting.set({ [range.dataset.light]: Number(range.value) / 100 });
  }); });
  document.querySelectorAll('[data-light-preset]').forEach(function (button) { button.addEventListener('click', function () {
    if (lightingAvailable && window.RoomPreview) window.RoomPreview.lighting.preset(button.dataset.lightPreset);
  }); });
  var nearest = null;
  var deskNear = false;
  var deskState = null;
  var deskControls = document.getElementById('desk-controls');
  var deskRange = document.getElementById('desk-height');
  var deskValue = document.getElementById('desk-height-value');
  var deskStatus = document.getElementById('desk-status');
  var lastFocused = null;
  var storyVersion = 0;
  var portfolioSections = document.getElementById('portfolio-sections');
  var portfolioContact = document.getElementById('portfolio-contact');
  var stories = {
    mimi: { title: 'Meet Mimi.', label: 'Mimi · Resident explorer', body: '<p>Gray and peach markings, a white chest and paws, and a blue collar. Mimi wanders between the rug, bed, and climbing shelves.</p><p>Call her over, or let her settle in for a loaf.</p>' },
    charlie: { title: 'Meet Charlie.', label: 'Charlie · Resident explorer', body: '<p>White and tabby with green eyes and a pink collar. Charlie likes the corner box above the bed.</p><p>Call him over, or watch him explore the cat wall.</p>' },
    film: { title: 'Room film', label: 'Original room', body: '<video class="study-film" controls playsinline muted preload="metadata" poster="/room/media/room-share-v6.jpg" aria-label="Moving views of the room, shoe collection, cloth and bathroom"><source src="/room/media/room-share-v6.mp4" type="video/mp4"><a href="/room/media/room-share-v6.mp4">Open the film</a></video><p>A look back at the original workspace.</p>' },
    concept: { title: 'Room concept', label: 'Concept renders', body: '' },
    me: { title: 'Me.', label: 'About Isaac', body: '' },
    work: { title: 'Where I’ve been.', label: 'Desk · Experience', body: '' },
    shoes: { title: 'One box, one story.', label: 'Sneaker wall · Collection', body: '<p>Clear cases line the wall in a stepped display, with a color for every mood.</p><p>Wander along the wall to see the collection up close.</p>' },
    hobbies: { title: 'The things around me.', label: 'Window wall · Hobbies', body: '<p>Spider-Man collectibles, puzzles, character figures, and the cats\' climbing shelves.</p><p>Some of the room’s smallest things carry the most personality.</p>' },
    projects: { title: 'The company I founded.', label: 'Workspace · FIRSTUNIT', body: '' },
    bathroom: { title: 'All the way through.', label: 'Bathroom · Connected space', body: '<p>Tap the faucet, vanity lights, cabinet doors or shower curtain to try them.</p>' }
  };
  function syncOverlays() {
    const popover = [places, actionList, ambience, byId('cat-play-panel')].find(el => !el.hidden);
    const available = !!(deskNear && deskState && deskState.loaded && main.classList.contains('entered'));
    if (!available || popover || dialog.open || main.classList.contains('photo-open')) main.classList.remove('desk-open');
    deskControls.hidden = !main.classList.contains('desk-open');
    deskToggle.hidden = !available;
    deskToggle.setAttribute('aria-expanded', String(!deskControls.hidden));
    layer.hidden = !popover && deskControls.hidden;
    canvas.inert = !!popover || !deskControls.hidden;
    // Prevent tabbing into controls behind a sheet.
    byId('journey').inert = !!popover && popover !== places || !deskControls.hidden;
    document.querySelector('.topbar').inert = !!popover && popover !== actionList || !deskControls.hidden;
    if (popover || !deskControls.hidden) hideHint();
  }
  function updateDesk(state) {
    if (!state) return;
    deskState = state;
    deskRange.disabled = !state.loaded;
    if (Number.isFinite(state.min)) deskRange.min = state.min;
    if (Number.isFinite(state.max)) deskRange.max = state.max;
    if (Number.isFinite(state.target)) deskRange.value = state.target;
    var cm = Math.round(state.height * 100);
    deskValue.textContent = cm + ' cm';
    deskRange.setAttribute('aria-valuetext', Math.round(state.target * 100) + ' centimetres');
    deskControls.querySelectorAll('[data-desk-height]').forEach(function (button) {
      var value = button.dataset.deskHeight === 'sit' ? state.min : state.max;
      button.disabled = !state.loaded;
      button.setAttribute('aria-pressed', String(Math.abs(state.target - value) < .002));
    });
    var message = state.blocked ? 'Step out from under the desk to lower it.' : state.moving ? 'Adjusting…' : '';
    if (deskStatus.textContent !== message) deskStatus.textContent = message;
    syncOverlays();
  }
  function setDeskHeight(height) {
    if (!window.RoomPreview || !window.RoomPreview.desk || !Number.isFinite(height)) return;
    window.RoomPreview.desk.setHeight(height);
    updateDesk(window.RoomPreview.desk.state);
  }
  deskRange.addEventListener('input', function () { setDeskHeight(Number(deskRange.value)); });
  deskControls.querySelectorAll('[data-desk-height]').forEach(function (button) {
    button.addEventListener('click', function () { if (deskState) setDeskHeight(button.dataset.deskHeight === 'sit' ? deskState.min : deskState.max); });
  });
  window.addEventListener('desk:state', function (event) { updateDesk(event.detail); });
  window.addEventListener('desk:proximity', function (event) { deskNear = !!event.detail.near; syncOverlays(); });
  // Use the same modal, pause behavior and return focus as the room stories.
  var gallery = document.getElementById('concept-gallery');
  var renderImage = document.getElementById('concept-image');
  var renders = [
    ['doorway', 'From the doorway', 'A warm desk wall and a low green bed face the open floor.'],
    ['desk', 'The workbench', 'A lit display shelf above a black pegboard, wide screen and tools on the right.'],
    ['charging', 'A clear front edge', 'Two laptops and an iPad stand beside the charger and dock, leaving the cutting mat clear.'],
    ['kits', 'One tray per project', 'Two cloth bins and three shallow wood trays in the right side of the closet.'],
    ['bedside', 'The other side', 'The bed and reading light face rows of sneakers beside the window.']
  ];
  var renderIndex = 0;
  function showRender(index) {
    renderIndex = (index + renders.length) % renders.length;
    var render = renders[renderIndex];
    var url = '/room/media/concept/' + render[0] + '.webp';
    renderImage.alt = render[2];
    gallery.setAttribute('aria-busy', 'true');
    renderImage.onload = () => gallery.removeAttribute('aria-busy');
    renderImage.onerror = () => gallery.removeAttribute('aria-busy');
    renderImage.src = url;
    document.getElementById('concept-zoom').href = url;
    document.getElementById('concept-count').textContent = (renderIndex + 1) + ' of ' + renders.length;
    document.getElementById('concept-name').textContent = render[1];
  }
  document.getElementById('concept-prev').addEventListener('click', function () { showRender(renderIndex - 1); });
  document.getElementById('concept-next').addEventListener('click', function () { showRender(renderIndex + 1); });
  dialog.addEventListener('keydown', function (event) {
    if (gallery.hidden || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      showRender(renderIndex + (event.key === 'ArrowRight' ? 1 : -1));
    }
  });
  var swipeStart;
  renderImage.addEventListener('touchstart', function (event) {
    swipeStart = event.touches.length === 1 ? event.touches[0] : null;
  }, { passive: true });
  renderImage.addEventListener('touchend', function (event) {
    if (!swipeStart || event.touches.length) return;
    var dx = event.changedTouches[0].clientX - swipeStart.clientX;
    var dy = event.changedTouches[0].clientY - swipeStart.clientY;
    swipeStart = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > 1.5 * Math.abs(dy)) showRender(renderIndex + (dx < 0 ? 1 : -1));
  }, { passive: true });
  function showStory(id) {
    var contactRequested = id === 'contact';
    if (contactRequested) id = 'me';
    var story = stories[id];
    if (!story) return;
    var version = ++storyVersion;
    var portfolio = ['me', 'work', 'projects'].includes(id);
    dismiss(false);
    if (main.classList.contains('photo-open')) window.RoomPhotoSafari.close();
    if (!dialog.open) lastFocused = ['concept', 'film'].includes(id) ? actionsToggle : document.activeElement;
    setMenuOpen(false, false);
    dialog.classList.toggle('film-dialog', id === 'film');
    gallery.hidden = id !== 'concept';
    if (!gallery.hidden) showRender(0);
    document.getElementById('object-kicker').textContent = story.label;
    document.getElementById('object-title').textContent = story.title;
    document.getElementById('object-body').innerHTML = story.body;
    portfolioSections.hidden = !portfolio;
    portfolioContact.hidden = true;
    portfolioSections.querySelectorAll('button').forEach(function (button) {
      button.setAttribute('aria-pressed', String(button.dataset.story === id));
    });
    if (!dialog.open) dialog.showModal();
    syncOverlays();
    dialog.scrollTop = 0;
    if (portfolio) {
      var body = document.getElementById('object-body');
      body.textContent = 'Loading…'; body.setAttribute('aria-busy', 'true');
      window.loadRoomPortfolio().then(function (content) {
        if (version !== storyVersion || !dialog.open) return;
        document.getElementById('object-kicker').textContent = content[id].label;
        document.getElementById('object-title').textContent = content[id].title;
        body.replaceChildren(content[id].body.cloneNode(true));
        body.removeAttribute('aria-busy');
        portfolioContact.replaceChildren(content.contact.cloneNode(true));
        portfolioContact.hidden = false;
        if (contactRequested) {
          dialog.scrollTop = dialog.scrollHeight;
          var firstLink = portfolioContact.querySelector('a');
          if (firstLink) firstLink.focus({ preventScroll: true });
        }
      }).catch(function () {
        if (version !== storyVersion || !dialog.open) return;
        body.removeAttribute('aria-busy');
        body.innerHTML = '<p>The details could not load.</p><a href="/about/">Read about Isaac ↗</a>';
      });
    } else document.getElementById('object-body').removeAttribute('aria-busy');
  }
  window.addEventListener('room:progress', e => { progress.value = e.detail.value; });
  window.addEventListener('room:ready', function () {
    progress.value = 1;
    main.classList.add('entered');
    welcome.inert = true;
    if (welcome.contains(document.activeElement)) canvas.focus({preventScroll:true});
    if (!document.querySelector('dialog[open]') && actionList.hidden) {
      showHint(hint.textContent);
    }
    setLightingAvailable(true);
    updateLighting(window.RoomPreview.lighting.state);
    updateDesk(window.RoomPreview.desk.state);
  });
  byId('retry-room').addEventListener('click', () => location.reload());
  window.addEventListener('room:error', function (event) {
    dismiss(false);
    if (main.classList.contains('photo-open')) window.RoomPhotoSafari.close();
    main.classList.remove('entered','clear-view');
    byId('restore-controls').hidden = true;
    welcome.inert = false;
    welcome.classList.add('failed');
    status.textContent = event.detail.message;
    byId('retry-room').hidden = false;
    progress.hidden = true;
    setLightingAvailable(false);
    deskNear = false;
    if (deskState) updateDesk(Object.assign({}, deskState, { loaded: false, moving: false }));
    else syncOverlays();
  });
  [{ id: 'mimi', name: 'Mimi' }, { id: 'charlie', name: 'Charlie' }].forEach(function (cat) {
    var toggle = document.getElementById(cat.id + '-toggle');
    var notice = document.getElementById(cat.id + '-notice');
    function update(event) {
      var state = event.detail;
      if (!state || !state.loaded) return;
      toggle.hidden = false;
      toggle.textContent = state.paused ? 'Let ' + cat.name + ' roam' : 'Pause ' + cat.name;
      notice.hidden = true;
    }
    window.addEventListener(cat.id + ':ready', update);
    window.addEventListener(cat.id + ':state', update);
    window.addEventListener(cat.id + ':pending', function () { toggle.hidden = true; notice.hidden = true; });
    window.addEventListener(cat.id + ':error', function () {
      toggle.hidden = true; notice.textContent = cat.name + ' could not load. Reload to try again.'; notice.hidden = false;
    });
    toggle.addEventListener('click', function () {
      if (window.RoomPreview && window.RoomPreview[cat.id]) window.RoomPreview[cat.id].toggle();
    });
  });
  window.addEventListener('room:proximity', function (event) {
    nearest = event.detail.id;
    inspect.hidden = !nearest || nearest === 'bathroom' || !main.classList.contains('entered');
    if (nearest && stories[nearest]) inspect.querySelector('span').textContent = stories[nearest].label.split(' · ')[0];
  });
  window.addEventListener('room:interact', function (event) { if (main.classList.contains('entered') && !dialog.open) showStory(event.detail.id); });
  document.getElementById('about-isaac').addEventListener('click', function () { showStory('me'); });
  portfolioSections.querySelectorAll('button').forEach(function (button) {
    button.addEventListener('click', function () { showStory(button.dataset.story); });
  });
  inspect.addEventListener('click', function () { showStory(nearest); });
  document.getElementById('object-close').addEventListener('click', function () { dialog.close(); });
  dialog.addEventListener('close', function () {
    var video = dialog.querySelector('video');
    if (video) video.pause();
    syncOverlays();
    if (lastFocused && lastFocused.getClientRects().length) lastFocused.focus({preventScroll:true});
    else focusLauncher();
  });
  byId('concept-toggle').addEventListener('click', () => showStory('concept'));
  byId('film-toggle').addEventListener('click', () => showStory('film'));
  document.addEventListener('click', event => {
    if (!event.target.matches('#help, #object-dialog, #object-play-dialog')) return;
    const rect = event.target.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) event.target.close();
  });
  function openLinkedSection() {
    var section = {
      '#about': 'me',
      '#experience': 'work',
      '#work': 'work',
      '#firstunit': 'projects',
      '#contact': 'contact'
    }[location.hash.toLowerCase()];
    if (section) showStory(section);
  }
  window.addEventListener('hashchange', openLinkedSection);
  openLinkedSection();
}());
