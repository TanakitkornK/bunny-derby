// app.js — Slim Left Active/Removed Panel + Manage Icon in Race Top Bar + Huge Track & Names

(function () {
  'use strict';

  const STORAGE_KEY = 'bunny_derby_state_v4';

  const PRESETS = {
    restaurants: ['Ramen', 'Pizza', 'Sushi', 'Tacos', 'Thai Curry', 'Burgers', 'Korean BBQ'],
    colors: ['Red', 'Ocean Blue', 'Gold', 'Emerald', 'Violet', 'Orange', 'Mint', 'Pink'],
    names: ['Alice', 'Ben', 'Chloe', 'David', 'Elena', 'Frank', 'Grace', 'Henry'],
    activities: ['Board Games', 'Movie Night', 'Bowling', 'Mini Golf', 'Picnic', 'Escape Room']
  };

  const {
    TRACK_THEMES,
    buildTrackGeometry,
    drawTrackBase,
    drawStartGate,
    drawFinishBanner,
    roundRectPath
  } = window.TrackModule;

  const {
    CANDIDATE_PALETTE,
    secureRandomInt,
    createRacePlan,
    createIdleRacers,
    sampleRacerAtTime,
    createParticleSystem,
    emitDust,
    emitFinishConfetti,
    updateParticles,
    drawDustParticles,
    drawConfettiParticles,
    drawRabbit,
    drawAllRabbitLabels,
    drawWinnerPortrait
  } = window.RaceEngine;

  const SoundFX = window.SoundFX;

  // ==================== DOM REFERENCES ====================

  const el = {
    // Slim Left Panel
    activeCount: document.getElementById('activeCount'),
    activeList: document.getElementById('activeList'),
    removedCount: document.getElementById('removedCount'),
    removedList: document.getElementById('removedList'),
    sidebarRestoreAllBtn: document.getElementById('sidebarRestoreAllBtn'),

    // Race HUD & Controls (Manage icon is right here in front of "X rabbits ready...")
    openManageBtn: document.getElementById('openManageBtn'),
    raceStatusBadge: document.getElementById('raceStatusBadge'),
    raceStatusText: document.getElementById('raceStatusText'),
    liveLeaderboard: document.getElementById('liveLeaderboard'),
    slowMoToggle: document.getElementById('slowMoToggle'),
    durationButtons: Array.from(document.querySelectorAll('.seg-btn[data-duration]')),
    soundToggleBtn: document.getElementById('soundToggleBtn'),

    // Stage & Overlays
    stageWrap: document.getElementById('stageWrap'),
    raceCanvas: document.getElementById('raceCanvas'),
    emptyTrackOverlay: document.getElementById('emptyTrackOverlay'),
    emptyTrackHint: document.getElementById('emptyTrackHint'),
    emptyRestoreBtn: document.getElementById('emptyRestoreBtn'),
    emptyManageBtn: document.getElementById('emptyManageBtn'),
    emptyLoadSampleBtn: document.getElementById('emptyLoadSampleBtn'),

    // Winner Decision Modal
    winnerModal: document.getElementById('winnerModal'),
    winnerArchetypeTag: document.getElementById('winnerArchetypeTag'),
    winnerPortraitCanvas: document.getElementById('winnerPortraitCanvas'),
    winnerColorSwatch: document.getElementById('winnerColorSwatch'),
    winnerName: document.getElementById('winnerName'),
    winnerTagline: document.getElementById('winnerTagline'),
    winnerRemoveBtn: document.getElementById('winnerRemoveBtn'),
    winnerKeepBtn: document.getElementById('winnerKeepBtn'),

    // Footer
    raceProgressFill: document.getElementById('raceProgressFill'),
    raceTimerText: document.getElementById('raceTimerText'),
    startRaceBtn: document.getElementById('startRaceBtn'),
    startRaceLabel: document.getElementById('startRaceLabel'),
    roundNumber: document.getElementById('roundNumber'),

    // Dedicated List Management Modal
    manageModal: document.getElementById('manageModal'),
    restoreOriginalBtn: document.getElementById('restoreOriginalBtn'),
    closeManageBtn: document.getElementById('closeManageBtn'),
    addForm: document.getElementById('addCandidateForm'),
    candidateInput: document.getElementById('candidateInput'),
    addCandidateBtn: document.getElementById('addCandidateBtn'),
    presetSelect: document.getElementById('presetSelect'),
    bulkToggleBtn: document.getElementById('bulkToggleBtn'),
    bulkDrawer: document.getElementById('bulkDrawer'),
    bulkTextarea: document.getElementById('bulkTextarea'),
    bulkAppendBtn: document.getElementById('bulkAppendBtn'),
    bulkReplaceBtn: document.getElementById('bulkReplaceBtn'),
    bulkCancelBtn: document.getElementById('bulkCancelBtn'),
    manageActiveCount: document.getElementById('manageActiveCount'),
    manageActiveList: document.getElementById('manageActiveList'),
    manageRemovedCount: document.getElementById('manageRemovedCount'),
    manageRemovedList: document.getElementById('manageRemovedList'),
    shuffleActiveBtn: document.getElementById('shuffleActiveBtn'),
    clearActiveBtn: document.getElementById('clearActiveBtn'),
    restoreAllBtn: document.getElementById('restoreAllBtn'),
    clearRemovedBtn: document.getElementById('clearRemovedBtn')
  };

  // ==================== APP STATE ====================

  const track = buildTrackGeometry();
  const particles = createParticleSystem();

  let state = loadState();
  let phase = 'idle'; // 'idle' | 'racing' | 'decision'
  let manageOpen = false;
  let idleRacers = [];
  let racePlan = null;
  let pendingWinner = null;
  let editingId = null;

  let trackCacheCanvas = document.createElement('canvas');
  let trackCacheTheme = null;
  let canvasCssW = track.width;
  let canvasCssH = track.height;
  let lastFrameMs = performance.now();
  let lastDt = 0.016;
  let clockSec = 0;
  let hopTickCooldown = 0;
  let leaderboardTickCooldown = 0;
  let currentLeaderId = null;

  // Photo-Finish Slow-Mo & Camera Flash state
  const SLOW_MO_SCALE = 0.4;
  let timeScale = 1.0;
  let slowMoActive = false;
  let slowMoBlend = 0;
  let cameraFlashAlpha = 0;

  // ==================== PERSISTENCE ====================

  function makeId() {
    return 'c_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function nextOrderNumber(allItems) {
    let maxOrd = -1;
    allItems.forEach((item, i) => {
      const ord = typeof item.order === 'number' ? item.order : i;
      if (ord > maxOrd) maxOrd = ord;
    });
    return maxOrd + 1;
  }

  function pickNextColor(existingItems) {
    const usedCounts = new Map();
    CANDIDATE_PALETTE.forEach((c) => usedCounts.set(c, 0));
    existingItems.forEach((item) => {
      if (usedCounts.has(item.color)) {
        usedCounts.set(item.color, usedCounts.get(item.color) + 1);
      }
    });
    let bestColor = CANDIDATE_PALETTE[0];
    let minUse = Infinity;
    for (const [color, count] of usedCounts.entries()) {
      if (count < minUse) {
        minUse = count;
        bestColor = color;
      }
    }
    return bestColor;
  }

  function buildCandidateList(names) {
    const items = [];
    names.forEach((raw, idx) => {
      const name = raw.trim();
      if (!name) return;
      items.push({
        id: makeId(),
        name: name.slice(0, 40),
        color: pickNextColor(items),
        order: idx
      });
    });
    return items;
  }

  function loadState() {
    try {
      const raw =
        localStorage.getItem(STORAGE_KEY) ||
        localStorage.getItem('bunny_derby_state_v3') ||
        localStorage.getItem('bunny_derby_state_v2') ||
        localStorage.getItem('bunny_derby_state_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.active) && Array.isArray(parsed.removed)) {
          let idxCounter = 0;
          const active = parsed.active.map((item) => ({
            ...item,
            order: typeof item.order === 'number' ? item.order : idxCounter++
          }));
          const removed = parsed.removed.map((item) => ({
            ...item,
            order: typeof item.order === 'number' ? item.order : idxCounter++
          }));
          return {
            active,
            removed,
            round: typeof parsed.round === 'number' && parsed.round >= 1 ? parsed.round : 1,
            theme: 'green',
            durationSec: parsed.durationSec === 5 ? 5 : 10,
            photoFinishSlowMo: parsed.photoFinishSlowMo !== false,
            soundEnabled: parsed.soundEnabled !== false
          };
        }
      }
    } catch (_) {
      // Ignore storage errors
    }

    return {
      active: buildCandidateList(PRESETS.restaurants),
      removed: [],
      round: 1,
      theme: 'green',
      durationSec: 10,
      photoFinishSlowMo: true,
      soundEnabled: true
    };
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {
      // Ignore storage errors
    }
  }

  // ==================== LIST MANAGEMENT MODAL ====================

  function openManageModal() {
    if (phase !== 'idle') return;
    manageOpen = true;
    el.manageModal.classList.remove('hidden');
    renderAllLists();
    updateControlStates();
    el.candidateInput.focus();
  }

  function closeManageModal() {
    manageOpen = false;
    editingId = null;
    closeBulkDrawer();
    el.manageModal.classList.add('hidden');
    renderAllLists();
    updateControlStates();
  }

  function openBulkDrawer() {
    el.bulkTextarea.value = state.active.map((c) => c.name).join('\n');
    el.bulkDrawer.classList.remove('hidden');
    el.bulkToggleBtn.classList.add('active');
    el.bulkTextarea.focus();
  }

  function closeBulkDrawer() {
    el.bulkDrawer.classList.add('hidden');
    el.bulkToggleBtn.classList.remove('active');
  }

  // ==================== CANDIDATE MUTATIONS ====================

  function addCandidate(rawName) {
    if (phase !== 'idle') return;
    const name = rawName.trim().slice(0, 40);
    if (!name) return;

    const allExisting = state.active.concat(state.removed);
    state.active.push({
      id: makeId(),
      name,
      color: pickNextColor(allExisting),
      order: nextOrderNumber(allExisting)
    });
    SoundFX.playPop(640);
    onCandidatesChanged();
  }

  function deleteActiveCandidate(id) {
    if (phase !== 'idle') return;
    state.active = state.active.filter((c) => c.id !== id);
    SoundFX.playPop(420);
    onCandidatesChanged();
  }

  function renameActiveCandidate(id, newName) {
    const clean = newName.trim().slice(0, 40);
    if (clean) {
      const item = state.active.find((c) => c.id === id);
      if (item) item.name = clean;
    }
    editingId = null;
    onCandidatesChanged();
  }

  function restoreRemovedCandidate(id) {
    if (phase !== 'idle') return;
    const idx = state.removed.findIndex((c) => c.id === id);
    if (idx === -1) return;
    const [item] = state.removed.splice(idx, 1);
    delete item.roundRemoved;
    state.active.push(item);
    SoundFX.playPop(720);
    onCandidatesChanged();
  }

  function deleteRemovedCandidate(id) {
    if (phase !== 'idle') return;
    state.removed = state.removed.filter((c) => c.id !== id);
    SoundFX.playPop(380);
    onCandidatesChanged();
  }

  function restoreAllRemoved() {
    if (phase !== 'idle' || state.removed.length === 0) return;
    const restored = state.removed.map((item) => ({
      id: item.id,
      name: item.name,
      color: item.color,
      order: typeof item.order === 'number' ? item.order : 9999
    }));
    state.active = state.active.concat(restored);
    state.active.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    state.removed = [];
    state.round = 1;
    SoundFX.playPop(780);
    onCandidatesChanged();
  }

  function clearActive() {
    if (phase !== 'idle' || state.active.length === 0) return;
    state.active = [];
    SoundFX.playPop(360);
    onCandidatesChanged();
  }

  function clearRemoved() {
    if (phase !== 'idle' || state.removed.length === 0) return;
    state.removed = [];
    SoundFX.playPop(360);
    onCandidatesChanged();
  }

  function shuffleActive() {
    if (phase !== 'idle' || state.active.length < 2) return;
    for (let i = state.active.length - 1; i > 0; i--) {
      const j = secureRandomInt(i + 1);
      const tmp = state.active[i];
      state.active[i] = state.active[j];
      state.active[j] = tmp;
    }
    SoundFX.playPop(680);
    onCandidatesChanged();
  }

  function applyBulkLines(replaceExisting) {
    if (phase !== 'idle') return;
    const lines = el.bulkTextarea.value
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);

    if (replaceExisting) {
      state.active = buildCandidateList(lines);
    } else {
      const all = state.active.concat(state.removed);
      let ord = nextOrderNumber(all);
      lines.forEach((line) => {
        const item = {
          id: makeId(),
          name: line.slice(0, 40),
          color: pickNextColor(all),
          order: ord++
        };
        state.active.push(item);
        all.push(item);
      });
    }

    closeBulkDrawer();
    SoundFX.playPop(700);
    onCandidatesChanged();
  }

  function loadPreset(presetKey) {
    if (phase !== 'idle' || !PRESETS[presetKey]) return;
    state.active = buildCandidateList(PRESETS[presetKey]);
    state.removed = [];
    state.round = 1;
    el.presetSelect.value = '';
    SoundFX.playPop(720);
    onCandidatesChanged();
  }

  function onCandidatesChanged() {
    saveState();
    idleRacers = createIdleRacers(state.active, track);
    renderAllLists();
    updateControlStates();
  }

  // ==================== RACE LIFECYCLE ====================

  function startRace() {
    if (phase !== 'idle' || manageOpen || state.active.length === 0) return;

    editingId = null;
    phase = 'racing';
    pendingWinner = null;
    currentLeaderId = null;
    timeScale = 1.0;
    slowMoActive = false;
    slowMoBlend = 0;
    cameraFlashAlpha = 0;
    particles.dust.length = 0;
    particles.confetti.length = 0;

    racePlan = createRacePlan(state.active, track, state.durationSec);
    racePlan.hadPhotoFinishSlowMo = false;
    racePlan.racers.forEach((r) => {
      const pos = track.getPosition(r.u, r.laneOffset);
      r.x = pos.x;
      r.y = pos.y;
      r.tx = pos.tx;
      r.ty = pos.ty;
    });

    SoundFX.playStartGate();
    renderAllLists();
    updateControlStates();
    el.liveLeaderboard.classList.remove('hidden');
    el.raceStatusBadge.classList.remove('slowmo');
    el.raceStatusBadge.classList.add('racing');
    el.raceProgressFill.classList.remove('slowmo-active');
    el.raceStatusText.textContent = 'Racing! 🐇💨';
  }

  function openWinnerModal() {
    if (!racePlan) return;
    phase = 'decision';
    pendingWinner = racePlan.winner;

    el.winnerArchetypeTag.textContent = `🏆 ${racePlan.archetype.label}`;
    el.winnerName.textContent = pendingWinner.name;
    el.winnerColorSwatch.style.background = pendingWinner.color;
    el.winnerTagline.textContent = racePlan.archetype.tagline;
    el.winnerModal.classList.remove('hidden');

    el.raceStatusBadge.classList.remove('racing', 'slowmo');
    el.raceProgressFill.classList.remove('slowmo-active');
    el.raceStatusText.textContent = `Winner: ${pendingWinner.name}!`;
    updateControlStates();
    el.winnerRemoveBtn.focus();
  }

  function resolveRound(removeWinner) {
    if (phase !== 'decision' || !pendingWinner) return;

    const winnerId = pendingWinner.id;
    if (removeWinner) {
      const idx = state.active.findIndex((c) => c.id === winnerId);
      if (idx !== -1) {
        const [removedItem] = state.active.splice(idx, 1);
        removedItem.roundRemoved = state.round;
        state.removed.unshift(removedItem);
      }
      SoundFX.playPop(520);
    } else {
      SoundFX.playPop(740);
    }

    state.round += 1;
    pendingWinner = null;
    racePlan = null;
    phase = 'idle';
    currentLeaderId = null;
    timeScale = 1.0;
    slowMoActive = false;
    slowMoBlend = 0;
    cameraFlashAlpha = 0;

    el.winnerModal.classList.add('hidden');
    el.liveLeaderboard.classList.add('hidden');
    el.liveLeaderboard.innerHTML = '';
    el.raceProgressFill.classList.remove('slowmo-active');
    el.raceProgressFill.style.width = '0%';
    el.raceTimerText.textContent = `0.0s / ${state.durationSec}s`;

    onCandidatesChanged();
  }

  // ==================== LIST RENDERING (MAIN SIDEBAR + MANAGEMENT MODAL) ====================

  function createActiveRow(cand, idx, locked, allowInlineEdit) {
    const row = document.createElement('div');
    row.className = 'candidate-item' + (currentLeaderId === cand.id ? ' is-leading' : '');
    row.dataset.id = cand.id;
    row.setAttribute('role', 'listitem');

    const swatch = document.createElement('div');
    swatch.className = 'rabbit-swatch';
    swatch.style.background = cand.color;
    swatch.textContent = String(idx + 1);
    row.appendChild(swatch);

    const nameWrap = document.createElement('div');
    nameWrap.className = 'candidate-name-wrap';

    if (allowInlineEdit && editingId === cand.id && !locked) {
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'candidate-edit-input';
      input.value = cand.name;
      input.maxLength = 40;
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          renameActiveCandidate(cand.id, input.value);
        } else if (e.key === 'Escape') {
          editingId = null;
          renderAllLists();
        }
      });
      input.addEventListener('blur', () => {
        if (editingId === cand.id) {
          renameActiveCandidate(cand.id, input.value);
        }
      });
      nameWrap.appendChild(input);
      setTimeout(() => {
        input.focus();
        input.select();
      }, 0);
    } else {
      const nameSpan = document.createElement('span');
      nameSpan.className = 'candidate-name';
      nameSpan.textContent = cand.name;
      nameSpan.title = allowInlineEdit && !locked ? `${cand.name} (double-click to rename)` : cand.name;
      if (allowInlineEdit && !locked) {
        nameSpan.addEventListener('dblclick', () => {
          editingId = cand.id;
          renderAllLists();
        });
      }
      nameWrap.appendChild(nameSpan);
    }
    row.appendChild(nameWrap);

    const actions = document.createElement('div');
    actions.className = 'item-actions';

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'item-btn btn-del';
    delBtn.textContent = '×';
    delBtn.title = `Delete ${cand.name}`;
    delBtn.setAttribute('aria-label', `Delete ${cand.name}`);
    delBtn.disabled = locked;
    delBtn.addEventListener('click', () => deleteActiveCandidate(cand.id));
    actions.appendChild(delBtn);

    row.appendChild(actions);
    return row;
  }

  function createRemovedRow(cand, locked, compactSidebarMode) {
    const row = document.createElement('div');
    row.className = 'candidate-item removed-item';
    row.setAttribute('role', 'listitem');

    const swatch = document.createElement('div');
    swatch.className = 'rabbit-swatch';
    swatch.style.background = cand.color;
    swatch.textContent = '✓';
    row.appendChild(swatch);

    const nameWrap = document.createElement('div');
    nameWrap.className = 'candidate-name-wrap';

    const nameSpan = document.createElement('span');
    nameSpan.className = 'candidate-name';
    nameSpan.textContent = cand.name;
    nameSpan.title = cand.name;
    nameWrap.appendChild(nameSpan);

    if (cand.roundRemoved) {
      const meta = document.createElement('span');
      meta.className = 'candidate-meta';
      meta.textContent = `Round ${cand.roundRemoved}`;
      nameWrap.appendChild(meta);
    }
    row.appendChild(nameWrap);

    const actions = document.createElement('div');
    actions.className = 'item-actions';

    // Restore option right on EVERY element in both the main window Removed zone & Manage modal!
    const restoreBtn = document.createElement('button');
    restoreBtn.type = 'button';
    restoreBtn.className = compactSidebarMode ? 'item-btn btn-restore-icon' : 'item-btn btn-restore';
    restoreBtn.textContent = compactSidebarMode ? '↩' : '↩ Restore';
    restoreBtn.title = `Restore ${cand.name} back to Active`;
    restoreBtn.setAttribute('aria-label', `Restore ${cand.name}`);
    restoreBtn.disabled = locked;
    restoreBtn.addEventListener('click', () => restoreRemovedCandidate(cand.id));
    actions.appendChild(restoreBtn);

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'item-btn btn-del';
    delBtn.textContent = '×';
    delBtn.title = `Delete ${cand.name}`;
    delBtn.setAttribute('aria-label', `Delete ${cand.name}`);
    delBtn.disabled = locked;
    delBtn.addEventListener('click', () => deleteRemovedCandidate(cand.id));
    actions.appendChild(delBtn);

    row.appendChild(actions);
    return row;
  }

  function renderAllLists() {
    const locked = phase !== 'idle';

    const actStr = String(state.active.length);
    const remStr = String(state.removed.length);
    el.activeCount.textContent = actStr;
    el.removedCount.textContent = remStr;
    el.manageActiveCount.textContent = actStr;
    el.manageRemovedCount.textContent = remStr;
    el.roundNumber.textContent = String(state.round);

    // 1. Main Window Left Panel — Active
    el.activeList.innerHTML = '';
    if (state.active.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'list-empty-hint';
      empty.textContent = state.removed.length > 0
        ? 'Click Restore All below or Manage to add items.'
        : 'Click Manage to add candidates.';
      el.activeList.appendChild(empty);
    } else {
      state.active.forEach((cand, idx) => {
        el.activeList.appendChild(createActiveRow(cand, idx, locked, false));
      });
    }

    // 2. Main Window Left Panel — Removed Zone (with per-item Restore + X!)
    el.removedList.innerHTML = '';
    if (state.removed.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'list-empty-hint';
      empty.textContent = 'Removed winners appear here.';
      el.removedList.appendChild(empty);
    } else {
      state.removed.forEach((cand) => {
        el.removedList.appendChild(createRemovedRow(cand, locked, true));
      });
    }

    // 3. Separate List Management Modal
    if (manageOpen) {
      el.manageActiveList.innerHTML = '';
      if (state.active.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'list-empty-hint';
        empty.textContent = 'No active candidates yet. Type above to add or load a preset.';
        el.manageActiveList.appendChild(empty);
      } else {
        state.active.forEach((cand, idx) => {
          el.manageActiveList.appendChild(createActiveRow(cand, idx, locked, true));
        });
      }

      el.manageRemovedList.innerHTML = '';
      if (state.removed.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'list-empty-hint';
        empty.textContent = 'No removed candidates yet. When you remove a race winner, you can restore them here.';
        el.manageRemovedList.appendChild(empty);
      } else {
        state.removed.forEach((cand) => {
          el.manageRemovedList.appendChild(createRemovedRow(cand, locked, false));
        });
      }
    }
  }

  function updateControlStates() {
    const locked = phase !== 'idle';
    const count = state.active.length;
    const remCount = state.removed.length;

    el.openManageBtn.disabled = locked;
    el.sidebarRestoreAllBtn.disabled = locked || remCount === 0;
    el.restoreOriginalBtn.disabled = locked || remCount === 0;
    el.shuffleActiveBtn.disabled = locked || count < 2;
    el.clearActiveBtn.disabled = locked || count === 0;
    el.restoreAllBtn.disabled = locked || remCount === 0;
    el.clearRemovedBtn.disabled = locked || remCount === 0;

    el.startRaceBtn.disabled = locked || count === 0;
    if (phase === 'racing') {
      el.startRaceLabel.textContent = 'Racing...';
    } else if (phase === 'decision') {
      el.startRaceLabel.textContent = 'Choose Action Above';
    } else if (count === 0) {
      el.startRaceLabel.textContent = 'Add Candidates to Race';
    } else {
      el.startRaceLabel.textContent = count === 1 ? 'Run Victory Lap!' : 'Start Rabbit Race!';
    }

    if (phase === 'idle') {
      el.raceTimerText.textContent = `0.0s / ${state.durationSec}s`;
    }

    // Empty track overlay
    if (phase === 'idle' && count === 0) {
      el.emptyTrackOverlay.classList.remove('hidden');
      if (remCount > 0) {
        el.emptyRestoreBtn.classList.remove('hidden');
        el.emptyTrackHint.textContent = `All ${remCount} sampled candidates are in Removed. Restore them back to Active for a fresh round!`;
      } else {
        el.emptyRestoreBtn.classList.add('hidden');
        el.emptyTrackHint.textContent = 'Click Manage to add candidates or load a sample list.';
      }
    } else {
      el.emptyTrackOverlay.classList.add('hidden');
    }

    if (phase === 'idle') {
      el.raceStatusBadge.classList.remove('racing');
      if (count === 0) {
        el.raceStatusText.textContent = 'Add candidates to line up rabbits';
      } else if (count === 1) {
        el.raceStatusText.textContent = '1 rabbit ready behind the start gate';
      } else {
        el.raceStatusText.textContent = `${count} rabbits ready behind the start gate`;
      }
    }

    // Photo-Finish Slow-Mo sliding switch
    el.slowMoToggle.checked = Boolean(state.photoFinishSlowMo);

    // Duration pills (5s / 10s)
    el.durationButtons.forEach((btn) => {
      const sec = Number(btn.dataset.duration);
      btn.classList.toggle('active', sec === state.durationSec);
      btn.disabled = locked;
    });

    // Sound toggle
    SoundFX.setEnabled(state.soundEnabled);
    el.soundToggleBtn.textContent = state.soundEnabled ? '🔊' : '🔇';
    el.soundToggleBtn.setAttribute('aria-pressed', String(state.soundEnabled));
  }

  function updateLiveLeaderboard(sortedRacers) {
    const top = sortedRacers.slice(0, 3);
    const medals = ['🥇', '🥈', '🥉'];
    el.liveLeaderboard.innerHTML = '';
    top.forEach((r, idx) => {
      const chip = document.createElement('div');
      chip.className = 'leader-chip' + (idx === 0 ? ' first' : '');
      const dot = document.createElement('span');
      dot.className = 'leader-dot';
      dot.style.background = r.candidate.color;
      chip.appendChild(dot);

      const label = document.createElement('span');
      const shortName = r.candidate.name.length > 13
        ? r.candidate.name.slice(0, 12) + '…'
        : r.candidate.name;
      label.textContent = `${medals[idx]} ${shortName}`;
      chip.appendChild(label);
      el.liveLeaderboard.appendChild(chip);
    });

    const newLeaderId = top[0] ? top[0].candidate.id : null;
    if (newLeaderId !== currentLeaderId) {
      const hadLeader = currentLeaderId !== null;
      currentLeaderId = newLeaderId;
      const items = el.activeList.querySelectorAll('.candidate-item');
      items.forEach((node) => {
        node.classList.toggle('is-leading', node.dataset.id === currentLeaderId);
      });
      if (hadLeader && racePlan && !racePlan.finished && racePlan.elapsed > 0.5) {
        SoundFX.playLeadChange();
      }
    }
  }

  // ==================== CANVAS SIZING & TRACK CACHE ====================

  function resizeCanvas() {
    const rect = el.stageWrap.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;

    const padX = 8;
    const padY = 6;
    const availW = Math.max(320, rect.width - padX);
    const availH = Math.max(220, rect.height - padY);

    const aspect = track.width / track.height;
    let targetW = availW;
    let targetH = targetW / aspect;
    if (targetH > availH) {
      targetH = availH;
      targetW = targetH * aspect;
    }

    canvasCssW = Math.floor(targetW);
    canvasCssH = Math.floor(targetH);

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    el.raceCanvas.style.width = `${canvasCssW}px`;
    el.raceCanvas.style.height = `${canvasCssH}px`;
    el.raceCanvas.width = Math.round(canvasCssW * dpr);
    el.raceCanvas.height = Math.round(canvasCssH * dpr);

    rebuildTrackCache(true);
  }

  function rebuildTrackCache(force = false) {
    if (!force && trackCacheTheme === state.theme) return;
    if (!canvasCssW || !canvasCssH) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const scaleX = (canvasCssW * dpr) / track.width;
    const scaleY = (canvasCssH * dpr) / track.height;

    trackCacheCanvas.width = Math.max(1, Math.round(canvasCssW * dpr));
    trackCacheCanvas.height = Math.max(1, Math.round(canvasCssH * dpr));

    const cctx = trackCacheCanvas.getContext('2d');
    cctx.save();
    cctx.scale(scaleX, scaleY);
    drawTrackBase(cctx, track, state.theme);
    cctx.restore();

    trackCacheTheme = state.theme;
  }

  // ==================== MAIN 60FPS ANIMATION LOOP ====================

  function tick(nowMs) {
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) / 1000));
    lastFrameMs = nowMs;
    lastDt = dt;
    clockSec += dt;

    updateSimulation(dt);
    renderFrame();

    if (phase === 'decision' && pendingWinner) {
      drawWinnerPortrait(el.winnerPortraitCanvas, pendingWinner, clockSec);
    }

    requestAnimationFrame(tick);
  }

  function updateSimulation(rawDt) {
    // Decay camera flash & visual slow-mo blend in real wall-clock time
    if (cameraFlashAlpha > 0) {
      cameraFlashAlpha = Math.max(0, cameraFlashAlpha - rawDt * 2.15);
    }

    if (phase === 'idle') {
      updateParticles(particles, rawDt);
      slowMoBlend = Math.max(0, slowMoBlend - rawDt * 4);
      for (let i = 0; i < idleRacers.length; i++) {
        const r = idleRacers[i];
        r.hopPhase += rawDt * 4.2;
        const pulse = Math.sin(r.hopPhase);
        r.hopHeight = pulse > 0.72 ? (pulse - 0.72) * 15 : 0;
        r.speed = 0;
        r.surging = false;
      }
      return;
    }

    if (!racePlan) {
      updateParticles(particles, rawDt);
      return;
    }

    if (phase === 'decision') {
      updateParticles(particles, rawDt);
      slowMoBlend = Math.max(0, slowMoBlend - rawDt * 3);
      return;
    }

    if (phase === 'racing') {
      const racers = racePlan.racers;

      // Check if top 2 rabbits reach the final straight neck-and-neck -> engage 0.4x Photo-Finish Slow-Mo!
      if (state.photoFinishSlowMo && !slowMoActive && !racePlan.finished && racers.length >= 2) {
        let leadU = -Infinity;
        let secondU = -Infinity;
        for (let i = 0; i < racers.length; i++) {
          const u = racers[i].u;
          if (u > leadU) {
            secondU = leadU;
            leadU = u;
          } else if (u > secondU) {
            secondU = u;
          }
        }
        if (leadU >= 0.980 && (leadU - secondU) <= 0.055) {
          slowMoActive = true;
          racePlan.hadPhotoFinishSlowMo = true;
          racePlan.coastDuration = 0.85;
          timeScale = SLOW_MO_SCALE; // Crisp instant snap into 0.4× over the short final stretch
          SoundFX.playSlowMoEngage();
          el.raceStatusBadge.classList.add('slowmo');
          el.raceStatusText.textContent = '📸 Photo Finish! 0.4×';
          el.raceProgressFill.classList.add('slowmo-active');
        }
      } else if (!state.photoFinishSlowMo && slowMoActive && !racePlan.finished) {
        // Respect disabling switch mid-race
        slowMoActive = false;
        racePlan.hadPhotoFinishSlowMo = false;
        el.raceStatusBadge.classList.remove('slowmo');
        el.raceProgressFill.classList.remove('slowmo-active');
        el.raceStatusText.textContent = 'Racing! 🐇💨';
      }

      // Smoothly ramp simulation timeScale (0.4x during dramatic photo finish, 1.0x otherwise)
      const inSlowMoWindow = slowMoActive && !racePlan.finished;
      const targetScale = inSlowMoWindow ? SLOW_MO_SCALE : 1.0;
      const scaleRate = inSlowMoWindow ? 28.0 : 4.2;
      timeScale += (targetScale - timeScale) * Math.min(1, rawDt * scaleRate);

      const targetBlend = inSlowMoWindow ? 1 : 0;
      const blendRate = inSlowMoWindow ? 18.0 : 2.8;
      slowMoBlend += (targetBlend - slowMoBlend) * Math.min(1, rawDt * blendRate);

      const simDt = rawDt * timeScale;
      // Keep dust synced with slow-mo while letting confetti burst briskly after the flash
      updateParticles(particles, racePlan.finished ? rawDt : simDt);

      racePlan.elapsed += simDt;
      const t = racePlan.elapsed;
      const dur = racePlan.duration;

      const clampedT = Math.min(t, dur);
      const pct = Math.min(100, (clampedT / dur) * 100);
      el.raceProgressFill.style.width = `${pct.toFixed(1)}%`;
      el.raceTimerText.textContent = `${clampedT.toFixed(1)}s / ${racePlan.targetDurationSec}s`;

      let maxSpeed = 0;
      const isLong = racePlan.targetDurationSec >= 8;

      for (let i = 0; i < racers.length; i++) {
        const r = racers[i];
        const sample = sampleRacerAtTime(r, t, dur);
        r.u = sample.u;
        r.speed = sample.v;
        if (r.speed > maxSpeed) maxSpeed = r.speed;

        const wiggleEnv = Math.sin(Math.max(0, Math.min(1, r.u)) * Math.PI);
        const wiggle = Math.sin(t * r.wiggleFreq + r.wigglePhase) * r.wiggleAmp * wiggleEnv;
        const maxSafe = track.innerUsableWidth * 0.44;
        r.laneOffset = Math.max(-maxSafe, Math.min(maxSafe, r.baseLaneOffset + wiggle));

        const pos = track.getPosition(r.u, r.laneOffset);
        r.x = pos.x;
        r.y = pos.y;
        r.tx = pos.tx;
        r.ty = pos.ty;

        if (r.tx < -0.22) r.facing = -1;
        else if (r.tx > 0.22) r.facing = 1;

        if (r.speed > 0.03) {
          const hopFreqBoost = isLong ? 5.6 : 8.2;
          r.hopPhase += simDt * ((isLong ? 5.8 : 7.2) + r.speed * hopFreqBoost);
          r.hopHeight = Math.abs(Math.sin(r.hopPhase)) * (7 + Math.min(10.5, r.speed * 5.6));
        } else {
          r.hopHeight *= 0.85;
        }

        r.surging = !racePlan.finished && r.speed > 1.24;

        r.dustCooldown -= simDt;
        if (r.speed > 0.35 && r.dustCooldown <= 0) {
          emitDust(particles, r.x, r.y, r.tx, r.ty, r.surging, r.candidate.color);
          r.dustCooldown = r.surging ? 0.07 : 0.16;
        }
      }

      if (!racePlan.finished) {
        hopTickCooldown -= simDt;
        if (hopTickCooldown <= 0) {
          SoundFX.playHopTick(Math.min(1, maxSpeed / 1.5) * (inSlowMoWindow ? 0.65 : 1));
          hopTickCooldown = isLong ? 0.22 : 0.17;
        }
      }

      leaderboardTickCooldown -= rawDt;
      if (leaderboardTickCooldown <= 0) {
        leaderboardTickCooldown = 0.1;
        const ranked = racers.slice().sort((a, b) => b.u - a.u);
        updateLiveLeaderboard(ranked);
      }

      if (!racePlan.finished && t >= dur) {
        racePlan.finished = true;
        racePlan.ribbonBroken = true;
        racePlan.ribbonBreakTime = t;

        const finishPt = track.finishLinePt;
        emitFinishConfetti(particles, finishPt.x, finishPt.y - 10, racePlan.winner.color);

        if (racePlan.hadPhotoFinishSlowMo) {
          // Dramatic camera flash + mechanical shutter right as the red ribbon snaps!
          cameraFlashAlpha = 0.92;
          SoundFX.playCameraShutter();
          setTimeout(() => SoundFX.playVictoryFanfare(), 130);
        } else {
          SoundFX.playVictoryFanfare();
        }

        const finalRanked = racers.slice().sort((a, b) => {
          if (a.isWinner) return -1;
          if (b.isWinner) return 1;
          return b.u - a.u;
        });
        updateLiveLeaderboard(finalRanked);
        el.raceStatusBadge.classList.remove('slowmo');
        el.raceStatusText.textContent = racePlan.hadPhotoFinishSlowMo
          ? `📸 ${racePlan.winner.name} wins the photo finish!`
          : `🏁 ${racePlan.winner.name} wins!`;
      }

      if (racePlan.finished && t >= dur + racePlan.coastDuration) {
        openWinnerModal();
      }
    }
  }

  function drawPhotoFinishEffects(ctx) {
    // 1. Subtle spotlight vignette & broadcast indicator during 0.4x slow motion
    if (slowMoBlend > 0.01) {
      const fx = track.finishLinePt.x;
      const fy = track.finishLinePt.y - 68;

      ctx.save();
      const spot = ctx.createRadialGradient(fx, fy, 170, fx, fy, 780);
      spot.addColorStop(0, 'rgba(18, 14, 24, 0)');
      spot.addColorStop(0.55, `rgba(18, 14, 24, ${(0.12 * slowMoBlend).toFixed(3)})`);
      spot.addColorStop(1, `rgba(18, 14, 24, ${(0.34 * slowMoBlend).toFixed(3)})`);
      ctx.fillStyle = spot;
      ctx.fillRect(0, 0, track.width, track.height);

      // Shimmering photo-finish laser line right across the checkered strip
      const halfW = track.trackWidth / 2 + 18;
      ctx.strokeStyle = `rgba(255, 236, 138, ${(0.82 * slowMoBlend).toFixed(3)})`;
      ctx.lineWidth = 3.5;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(track.finishLinePt.x - halfW, track.finishLinePt.y);
      ctx.lineTo(track.finishLinePt.x + halfW, track.finishLinePt.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Broadcast-style "PHOTO FINISH • 0.4×" pill at top center of the stage
      const badgeW = 290;
      const badgeH = 42;
      const bx = (track.width - badgeW) / 2;
      const by = 20 - (1 - slowMoBlend) * 18;
      ctx.globalAlpha = Math.min(1, slowMoBlend * 1.15);

      ctx.fillStyle = 'rgba(22, 18, 28, 0.88)';
      roundRectPath(ctx, bx, by, badgeW, badgeH, 21);
      ctx.fill();
      ctx.strokeStyle = '#ff6b35';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Pulsing REC camera dot
      const recPulse = 0.55 + 0.45 * Math.sin(clockSec * 12);
      ctx.fillStyle = `rgba(255, 59, 78, ${recPulse.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(bx + 24, by + badgeH / 2, 6.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.font = '800 18px "Fredoka", "Nunito", system-ui, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('PHOTO FINISH  •  0.4×', bx + 40, by + badgeH / 2 + 1);
      ctx.restore();
    }

    // 2. Crisp camera flash burst right as the red ribbon snaps!
    if (cameraFlashAlpha > 0.005) {
      ctx.save();
      ctx.fillStyle = `rgba(255, 255, 255, ${cameraFlashAlpha.toFixed(3)})`;
      ctx.fillRect(0, 0, track.width, track.height);

      // Extra bright radial flash starburst centered at the finish line
      const fx = track.finishLinePt.x;
      const fy = track.finishLinePt.y - 10;
      const burst = ctx.createRadialGradient(fx, fy, 10, fx, fy, 280);
      burst.addColorStop(0, `rgba(255, 252, 224, ${Math.min(1, cameraFlashAlpha * 1.2).toFixed(3)})`);
      burst.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = burst;
      ctx.fillRect(0, 0, track.width, track.height);
      ctx.restore();
    }
  }

  function renderFrame() {
    const ctx = el.raceCanvas.getContext('2d');
    const cw = el.raceCanvas.width;
    const ch = el.raceCanvas.height;
    if (!cw || !ch) return;

    ctx.save();
    ctx.drawImage(trackCacheCanvas, 0, 0, cw, ch);
    ctx.scale(cw / track.width, ch / track.height);

    drawDustParticles(ctx, particles);

    const activeRacers = phase === 'idle' ? idleRacers : (racePlan ? racePlan.racers : []);
    let gateOpenProgress = 0;
    let ribbonBreakProgress = 0;

    if (racePlan) {
      gateOpenProgress = Math.min(1, racePlan.elapsed / 0.28);
      if (racePlan.ribbonBroken) {
        ribbonBreakProgress = Math.min(1, (racePlan.elapsed - racePlan.ribbonBreakTime) / 0.5);
      }
    }

    const rabbitScale = activeRacers.length > 14 ? 1.15 : 1.45;
    const sortedByY = activeRacers.slice().sort((a, b) => a.y - b.y);

    if (gateOpenProgress < 0.22) {
      for (let i = 0; i < sortedByY.length; i++) {
        drawRabbit(ctx, sortedByY[i], rabbitScale, false);
      }
      drawStartGate(ctx, track, state.theme, gateOpenProgress);
    } else {
      drawStartGate(ctx, track, state.theme, gateOpenProgress);
      for (let i = 0; i < sortedByY.length; i++) {
        const r = sortedByY[i];
        const highlightWin = Boolean(racePlan && racePlan.finished && r.isWinner);
        drawRabbit(ctx, r, rabbitScale, highlightWin);
      }
    }

    drawFinishBanner(ctx, track, ribbonBreakProgress, clockSec);

    drawAllRabbitLabels(ctx, activeRacers, track, lastDt, {
      isIdle: phase === 'idle',
      isRacing: phase === 'racing',
      currentLeaderId,
      finishedWinnerId: racePlan && racePlan.finished ? racePlan.winner.id : null
    });

    drawConfettiParticles(ctx, particles);
    drawPhotoFinishEffects(ctx);
    ctx.restore();
  }

  // ==================== EVENT LISTENERS ====================

  function bindEvents() {
    el.openManageBtn.addEventListener('click', openManageModal);
    el.emptyManageBtn.addEventListener('click', openManageModal);
    el.closeManageBtn.addEventListener('click', closeManageModal);
    el.manageModal.addEventListener('click', (e) => {
      if (e.target === el.manageModal) closeManageModal();
    });

    // Restore All buttons (main window Removed header, Manage header, Manage Removed header, Empty screen)
    el.sidebarRestoreAllBtn.addEventListener('click', restoreAllRemoved);
    el.restoreOriginalBtn.addEventListener('click', restoreAllRemoved);
    el.restoreAllBtn.addEventListener('click', restoreAllRemoved);
    el.emptyRestoreBtn.addEventListener('click', restoreAllRemoved);

    el.addForm.addEventListener('submit', (e) => {
      e.preventDefault();
      addCandidate(el.candidateInput.value);
      el.candidateInput.value = '';
      el.candidateInput.focus();
    });

    el.presetSelect.addEventListener('change', (e) => {
      if (e.target.value) loadPreset(e.target.value);
    });

    el.bulkToggleBtn.addEventListener('click', () => {
      if (el.bulkDrawer.classList.contains('hidden')) openBulkDrawer();
      else closeBulkDrawer();
    });

    el.bulkAppendBtn.addEventListener('click', () => applyBulkLines(false));
    el.bulkReplaceBtn.addEventListener('click', () => applyBulkLines(true));
    el.bulkCancelBtn.addEventListener('click', closeBulkDrawer);

    el.shuffleActiveBtn.addEventListener('click', shuffleActive);
    el.clearActiveBtn.addEventListener('click', clearActive);
    el.clearRemovedBtn.addEventListener('click', clearRemoved);
    el.emptyLoadSampleBtn.addEventListener('click', () => loadPreset('restaurants'));

    // Photo-Finish Slow-Mo sliding toggle switch
    el.slowMoToggle.addEventListener('change', () => {
      state.photoFinishSlowMo = el.slowMoToggle.checked;
      saveState();
      updateControlStates();
      SoundFX.playPop(state.photoFinishSlowMo ? 740 : 480);
    });

    // Duration toggle (5s or 10s)
    el.durationButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        if (phase !== 'idle') return;
        const sec = Number(btn.dataset.duration);
        if (sec !== 5 && sec !== 10) return;
        state.durationSec = sec;
        saveState();
        updateControlStates();
        SoundFX.playPop(sec === 10 ? 580 : 740);
      });
    });

    // Sound toggle
    el.soundToggleBtn.addEventListener('click', () => {
      state.soundEnabled = !state.soundEnabled;
      saveState();
      updateControlStates();
      if (state.soundEnabled) SoundFX.playPop(740);
    });

    // Start race triggers
    el.startRaceBtn.addEventListener('click', startRace);
    el.raceCanvas.addEventListener('click', () => {
      if (phase === 'idle' && !manageOpen && state.active.length > 0) {
        startRace();
      }
    });

    // Winner modal decision buttons
    el.winnerRemoveBtn.addEventListener('click', () => resolveRound(true));
    el.winnerKeepBtn.addEventListener('click', () => resolveRound(false));

    // Keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && manageOpen) {
        closeManageModal();
        return;
      }
      if (e.code !== 'Space') return;
      const tag = document.activeElement && document.activeElement.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') {
        return;
      }
      if (phase === 'idle' && !manageOpen && state.active.length > 0) {
        e.preventDefault();
        startRace();
      }
    });

    if (window.ResizeObserver) {
      const ro = new ResizeObserver(() => resizeCanvas());
      ro.observe(el.stageWrap);
    } else {
      window.addEventListener('resize', resizeCanvas);
    }
  }

  // ==================== BOOTSTRAP ====================

  function init() {
    bindEvents();
    idleRacers = createIdleRacers(state.active, track);
    renderAllLists();
    updateControlStates();
    resizeCanvas();
    lastFrameMs = performance.now();
    requestAnimationFrame(tick);
  }

  init();
})();
