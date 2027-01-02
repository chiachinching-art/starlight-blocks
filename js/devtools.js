/* js/devtools.js — Starlight Blocks v2.6 Future-Proof Developer Testing Toolbox (100% British English) */
(function (root, factory) {
  const C = (typeof module === 'object' && module.exports)
    ? require('./constants.js')
    : root.StarlightBlocksConstants;
  const api = factory(C);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.StarlightBlocksDevTools = api;
})(typeof window !== 'undefined' ? window : globalThis, function (C) {
  'use strict';

  function checkPasscode(input, constantsObj) {
    const cfg = constantsObj || C;
    const expected = String((cfg && cfg.DEV_PASSCODE) || '1234');
    return String(input == null ? '' : input).trim() === expected;
  }

  function getPieceLabel(piece) {
    if (!piece) return '?';
    if (piece.isHelper || piece.id === 'H1') return '1×1 Helper';
    if (piece.isBomb || piece.id === 'BOMB') return 'Spark Bomb';
    return `${piece.id} Piece`;
  }

  function getLiveRosters(constantsObj) {
    const cfg = constantsObj || C || {};
    const skills = Object.values(cfg.SKILLS || {}).map((sk) => ({
      id: sk.id,
      name: sk.name || sk.id,
      shortName: sk.shortName || sk.name || sk.id,
      icon: sk.icon || '✨',
      category: sk.category || 'defence',
      target: sk.target || 'self',
      colour: sk.colour || '#ffd94a',
    }));

    const tricks = Object.values(cfg.TRICKS || {}).map((tr) => ({
      id: tr.id,
      name: tr.name || tr.id,
      shortName: tr.shortName || tr.name || tr.id,
      icon: tr.icon || '🎁',
      cost: tr.cost != null ? tr.cost : 0,
      target: tr.target || 'rival',
      colour: tr.colour || '#ff8ad4',
    }));

    const arenas = Object.values(cfg.ARENAS || {}).map((ar) => ({
      id: ar.id,
      name: ar.name || ar.id,
      icon: ar.icon || '🌻',
    }));

    const pets = Object.values(cfg.PETS || {}).map((pet) => ({
      id: pet.id,
      name: pet.name || pet.id,
      icon: pet.badge || '⭐',
      accent: pet.accent || '#ff9642',
    }));

    const pieces = Object.values(cfg.PIECES || {}).map((pc) => ({
      id: pc.id,
      name: getPieceLabel(pc),
      fill: pc.fill || '#ffd94a',
      isHelper: !!pc.isHelper,
      isBomb: !!pc.isBomb,
    }));

    const partyEvents = Object.values(cfg.PARTY_EVENTS || {}).map((ev) => ({
      id: ev.id,
      name: ev.title || ev.id,
      icon: ev.icon || '🎉',
      desc: ev.desc || '',
    }));

    const bossMoves = [];
    const bossConfigs = cfg.BOSS_CONFIG || {};
    Object.keys(bossConfigs).forEach((bossId) => {
      const b = bossConfigs[bossId];
      if (!b || !Array.isArray(b.moves)) return;
      b.moves.forEach((mv) => {
        bossMoves.push({
          bossId,
          bossName: b.name || bossId,
          id: mv.id,
          name: mv.name || mv.id,
          icon: mv.icon || '👑',
        });
      });
    });

    const bossCoreActions = [
      { id: 'hit_25', name: 'Hit Boss -25% HP', icon: '⚔️' },
      { id: 'boss_attack', name: 'Boss Attack', icon: '💥' },
      { id: 'starlight_zone', name: 'Starlight Zone x2 DMG', icon: '🌟' },
      { id: 'instant_win', name: 'Instant Boss Win', icon: '👑' },
    ];

    return {
      skills,
      tricks,
      arenas,
      pets,
      pieces,
      partyEvents,
      bossMoves,
      bossCoreActions,
    };
  }

  function createDevTools(hooks) {
    const h = hooks || {};
    const el = (id) => (typeof document !== 'undefined' ? document.getElementById(id) : null);

    const state = {
      unlocked: false,
      drawerOpen: false,
      activeTab: 'skills',
      zeroCooldown: false,
      skillTarget: 'rival',
      trickTarget: 'rival',
      kidVariantPreview: false,
      pauseFalling: false,
      liveRoomBlocked: false,
    };

    let bound = false;

    function notifyChange() {
      if (typeof h.onStateChange === 'function') h.onStateChange(getState());
    }

    function getState() {
      return Object.assign({}, state);
    }

    function showPinError(msg) {
      const errEl = el('devPinError');
      const dlg = el('devPinDialog');
      if (errEl) {
        errEl.textContent = msg;
        errEl.classList.remove('hidden');
      }
      if (dlg) {
        dlg.classList.remove('dev-pin-shake');
        void dlg.offsetWidth;
        dlg.classList.add('dev-pin-shake');
      }
    }

    function clearPinError() {
      const errEl = el('devPinError');
      if (errEl) {
        errEl.textContent = '';
        errEl.classList.add('hidden');
      }
    }

    function openPinDialog() {
      if (state.liveRoomBlocked) return false;
      const dlg = el('devPinDialog');
      const input = el('devPinInput');
      if (!dlg) return false;
      clearPinError();
      if (input) input.value = '';
      if (!dlg.open) dlg.showModal();
      if (input && typeof input.focus === 'function') input.focus();
      return true;
    }

    function closePinDialog() {
      const dlg = el('devPinDialog');
      if (dlg && dlg.open) dlg.close();
      clearPinError();
    }

    function selectTab(tabId) {
      const valid = ['skills', 'tricks', 'board', 'events'];
      if (!valid.includes(tabId)) return;
      state.activeTab = tabId;
      const tabs = document.querySelectorAll('#devTabList [role="tab"]');
      tabs.forEach((btn) => {
        const isSel = btn.dataset.tab === tabId;
        btn.setAttribute('aria-selected', isSel ? 'true' : 'false');
        btn.tabIndex = isSel ? 0 : -1;
      });
      valid.forEach((id) => {
        const panel = el(`devPanel_${id}`);
        if (panel) panel.hidden = (id !== tabId);
      });
    }

    function closeDrawer() {
      state.drawerOpen = false;
      const drawer = el('devDrawer');
      if (drawer) drawer.classList.add('hidden');
      syncUI();
      notifyChange();
    }

    function openDrawer(tabId) {
      if (state.liveRoomBlocked || !state.unlocked) return false;
      if (tabId) selectTab(tabId);
      refreshRosters();
      state.drawerOpen = true;
      const drawer = el('devDrawer');
      if (drawer) drawer.classList.remove('hidden');
      syncUI();
      notifyChange();
      return true;
    }

    function toggleDrawer() {
      if (state.drawerOpen) closeDrawer();
      else openDrawer();
    }

    function requestUnlockOrOpen() {
      if (state.liveRoomBlocked) return false;
      if (typeof h.closeSettings === 'function') h.closeSettings();
      if (state.unlocked) {
        return openDrawer();
      }
      return openPinDialog();
    }

    function submitPasscode(pinValue) {
      if (state.liveRoomBlocked) {
        closePinDialog();
        return { ok: false, reason: 'live_room_blocked' };
      }
      if (!checkPasscode(pinValue, C)) {
        showPinError('Incorrect passcode');
        const input = el('devPinInput');
        if (input) {
          input.value = '';
          input.focus();
        }
        return { ok: false, reason: 'wrong_passcode' };
      }
      state.unlocked = true;
      closePinDialog();
      refreshRosters();
      syncUI();
      openDrawer();
      if (typeof h.onToast === 'function') h.onToast('🛠️ Developer Mode unlocked');
      notifyChange();
      return { ok: true };
    }

    function lockAndExit(silent) {
      const wasUnlocked = state.unlocked;
      state.unlocked = false;
      state.drawerOpen = false;
      state.zeroCooldown = false;
      state.skillTarget = 'rival';
      state.trickTarget = 'rival';
      state.kidVariantPreview = false;
      state.pauseFalling = false;
      closePinDialog();
      const drawer = el('devDrawer');
      if (drawer) drawer.classList.add('hidden');
      if (typeof h.onResetDevOverrides === 'function') h.onResetDevOverrides();
      syncUI();
      if (wasUnlocked && !silent && typeof h.onToast === 'function') {
        h.onToast('🔒 Developer Mode locked');
      }
      notifyChange();
    }

    function setLiveRoomBlocked(blocked) {
      const next = !!blocked;
      state.liveRoomBlocked = next;
      if (next && (state.unlocked || state.drawerOpen)) {
        lockAndExit(true);
      } else {
        syncUI();
      }
    }

    function makeActionBtn(label, icon, extraClass, onClick, attrs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `dev-action-btn${extraClass ? ' ' + extraClass : ''}`;
      if (attrs) {
        Object.keys(attrs).forEach((k) => btn.setAttribute(k, attrs[k]));
      }
      const iconSpan = document.createElement('span');
      iconSpan.className = 'dev-btn-icon';
      iconSpan.setAttribute('aria-hidden', 'true');
      iconSpan.textContent = icon;
      const textSpan = document.createElement('span');
      textSpan.className = 'dev-btn-label';
      textSpan.textContent = label;
      btn.appendChild(iconSpan);
      btn.appendChild(textSpan);
      btn.addEventListener('click', onClick);
      return btn;
    }

    function refreshRosters() {
      if (typeof document === 'undefined') return;
      const rosters = getLiveRosters(C);
      const ctx = typeof h.getContext === 'function' ? h.getContext() : {};

      // Tab 1: Auto-populated Skills
      const skillsGrid = el('devSkillsGrid');
      if (skillsGrid) {
        skillsGrid.innerHTML = '';
        rosters.skills.forEach((sk) => {
          const btn = makeActionBtn(
            sk.name,
            sk.icon,
            sk.category === 'mischief' ? 'dev-btn-mischief' : 'dev-btn-defence',
            () => {
              const target = sk.category === 'mischief' ? state.skillTarget : 'self';
              const res = typeof h.onTriggerSkill === 'function' ? h.onTriggerSkill(sk.id, target) : null;
              if (res && res.ok) closeDrawer();
            },
            { 'data-dev-skill': sk.id }
          );
          skillsGrid.appendChild(btn);
        });
      }

      // Tab 2: Auto-populated Tricks
      const tricksGrid = el('devTricksGrid');
      if (tricksGrid) {
        tricksGrid.innerHTML = '';
        rosters.tricks.forEach((tr) => {
          const btn = makeActionBtn(
            tr.name,
            tr.icon,
            'dev-btn-trick',
            () => {
              const target = tr.id === 'magnet_fix' ? 'self' : state.trickTarget;
              const res = typeof h.onTriggerTrick === 'function'
                ? h.onTriggerTrick(tr.id, target, state.kidVariantPreview)
                : null;
              if (res && res.ok) closeDrawer();
            },
            { 'data-dev-trick': tr.id }
          );
          tricksGrid.appendChild(btn);
        });
      }

      // Tab 3: Auto-populated Spawn Next Piece buttons
      const piecesGrid = el('devPiecesGrid');
      if (piecesGrid) {
        piecesGrid.innerHTML = '';
        rosters.pieces.forEach((pc) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'dev-piece-btn';
          btn.setAttribute('data-dev-piece', pc.id);
          const swatch = document.createElement('span');
          swatch.className = 'dev-piece-swatch';
          swatch.style.background = pc.fill;
          const lbl = document.createElement('span');
          lbl.textContent = pc.name;
          btn.appendChild(swatch);
          btn.appendChild(lbl);
          btn.addEventListener('click', () => {
            if (typeof h.onSpawnPiece === 'function') h.onSpawnPiece(pc.id);
          });
          piecesGrid.appendChild(btn);
        });
      }

      // Tab 4: Auto-populated Party Events
      const eventsGrid = el('devPartyEventsGrid');
      if (eventsGrid) {
        eventsGrid.innerHTML = '';
        rosters.partyEvents.forEach((ev) => {
          const btn = makeActionBtn(
            ev.name,
            ev.icon,
            'dev-btn-event',
            () => {
              const res = typeof h.onTriggerPartyEvent === 'function' ? h.onTriggerPartyEvent(ev.id) : null;
              if (res && res.ok) closeDrawer();
            },
            { 'data-dev-event': ev.id }
          );
          eventsGrid.appendChild(btn);
        });
      }

      // Tab 4: Auto-populated Boss Core Actions + Live Boss Moves
      const bossGrid = el('devBossActionsGrid');
      if (bossGrid) {
        bossGrid.innerHTML = '';
        rosters.bossCoreActions.forEach((act) => {
          const btn = makeActionBtn(
            act.name,
            act.icon,
            'dev-btn-boss',
            () => {
              const res = typeof h.onTriggerBossAction === 'function' ? h.onTriggerBossAction(act.id) : null;
              if (res && res.ok) closeDrawer();
            },
            { 'data-dev-boss-action': act.id }
          );
          bossGrid.appendChild(btn);
        });
        rosters.bossMoves.forEach((mv) => {
          const btn = makeActionBtn(
            mv.name,
            mv.icon,
            'dev-btn-boss-move',
            () => {
              const res = typeof h.onTriggerBossMove === 'function' ? h.onTriggerBossMove(mv.id) : null;
              if (res && res.ok) closeDrawer();
            },
            { 'data-dev-boss-move': mv.id }
          );
          bossGrid.appendChild(btn);
        });
      }

      // Tab 4: Auto-populated Pets
      const petsGrid = el('devPetsGrid');
      if (petsGrid) {
        petsGrid.innerHTML = '';
        rosters.pets.forEach((pet) => {
          const isCurrent = ctx.petId === pet.id;
          const btn = makeActionBtn(
            pet.name,
            pet.icon,
            isCurrent ? 'dev-btn-active' : '',
            () => {
              if (typeof h.onSwitchPet === 'function') h.onSwitchPet(pet.id);
              refreshRosters();
            },
            { 'data-dev-pet': pet.id }
          );
          petsGrid.appendChild(btn);
        });
      }

      // Tab 4: Auto-populated Arenas
      const arenasGrid = el('devArenasGrid');
      if (arenasGrid) {
        arenasGrid.innerHTML = '';
        rosters.arenas.forEach((ar) => {
          const isCurrent = ctx.arenaId === ar.id;
          const btn = makeActionBtn(
            ar.name,
            ar.icon,
            isCurrent ? 'dev-btn-active' : '',
            () => {
              if (typeof h.onSwitchArena === 'function') h.onSwitchArena(ar.id);
              refreshRosters();
            },
            { 'data-dev-arena': ar.id }
          );
          arenasGrid.appendChild(btn);
        });
      }
    }

    function syncUI() {
      if (typeof document === 'undefined') return;
      const ctx = typeof h.getContext === 'function' ? h.getContext() : {};
      const showBadge = state.unlocked && !state.liveRoomBlocked;

      const matchBadge = el('matchDevBadgeBtn');
      if (matchBadge) matchBadge.classList.toggle('hidden', !showBadge);

      const lobbyBadge = el('lobbyDevBadgeBtn');
      if (lobbyBadge) lobbyBadge.classList.toggle('hidden', !showBadge);

      const settingsDevRow = el('settingsDevRow');
      if (settingsDevRow) settingsDevRow.classList.toggle('hidden', state.liveRoomBlocked);

      const settingsDevBtn = el('openDevModeBtn');
      if (settingsDevBtn) {
        settingsDevBtn.textContent = state.unlocked ? 'Open' : 'Unlock';
        settingsDevBtn.classList.toggle('active', state.unlocked);
      }

      const lobbyVersionBtn = el('lobbyVersionBtn');
      if (lobbyVersionBtn) {
        lobbyVersionBtn.disabled = state.liveRoomBlocked;
        lobbyVersionBtn.classList.toggle('dev-disabled', state.liveRoomBlocked);
      }

      const zeroCdBtn = el('devZeroCdBtn');
      if (zeroCdBtn) {
        zeroCdBtn.textContent = state.zeroCooldown ? 'Zero Cooldown: On' : 'Zero Cooldown: Off';
        zeroCdBtn.classList.toggle('active', state.zeroCooldown);
      }

      const skillTargetRival = el('devSkillTargetRival');
      const skillTargetSelf = el('devSkillTargetSelf');
      if (skillTargetRival) skillTargetRival.classList.toggle('active', state.skillTarget === 'rival');
      if (skillTargetSelf) skillTargetSelf.classList.toggle('active', state.skillTarget === 'self');

      const trickTargetRival = el('devTrickTargetRival');
      const trickTargetSelf = el('devTrickTargetSelf');
      if (trickTargetRival) trickTargetRival.classList.toggle('active', state.trickTarget === 'rival');
      if (trickTargetSelf) trickTargetSelf.classList.toggle('active', state.trickTarget === 'self');

      const kidVarBtn = el('devKidVariantBtn');
      if (kidVarBtn) {
        kidVarBtn.textContent = state.kidVariantPreview ? 'Kid Variant Preview: On' : 'Kid Variant Preview: Off';
        kidVarBtn.classList.toggle('active', state.kidVariantPreview);
      }

      const pauseFallBtn = el('devPauseFallingBtn');
      if (pauseFallBtn) {
        pauseFallBtn.textContent = state.pauseFalling ? 'Pause Falling Piece: On' : 'Pause Falling Piece: Off';
        pauseFallBtn.classList.toggle('active', state.pauseFalling);
      }

      const fpsBtn = el('devPerfOverlayBtn');
      if (fpsBtn) {
        const perfOn = !!ctx.perfVisible;
        fpsBtn.textContent = perfOn ? 'FPS / Quality Overlay: On' : 'FPS / Quality Overlay: Off';
        fpsBtn.classList.toggle('active', perfOn);
      }

      const lobbyNotice = el('devLobbyHint');
      if (lobbyNotice) {
        lobbyNotice.classList.toggle('hidden', !!ctx.inMatch);
      }

      const eventsHint = el('devPartyEventsHint');
      if (eventsHint) {
        eventsHint.classList.toggle('hidden', !ctx.inMatch || ctx.matchMode !== 'coop_boss');
      }

      const bossHint = el('devBossModeHint');
      if (bossHint) {
        bossHint.classList.toggle('hidden', !ctx.inMatch || ctx.matchMode === 'coop_boss');
      }
    }

    function bindEvents() {
      if (bound || typeof document === 'undefined') return;
      bound = true;

      const openDevBtn = el('openDevModeBtn');
      if (openDevBtn) openDevBtn.addEventListener('click', () => requestUnlockOrOpen());

      const lobbyVersionBtn = el('lobbyVersionBtn');
      if (lobbyVersionBtn) lobbyVersionBtn.addEventListener('click', () => requestUnlockOrOpen());

      const matchBadge = el('matchDevBadgeBtn');
      if (matchBadge) matchBadge.addEventListener('click', () => toggleDrawer());

      const lobbyBadge = el('lobbyDevBadgeBtn');
      if (lobbyBadge) lobbyBadge.addEventListener('click', () => toggleDrawer());

      const pinForm = el('devPinForm');
      if (pinForm) {
        pinForm.addEventListener('submit', (e) => {
          e.preventDefault();
          const input = el('devPinInput');
          submitPasscode(input ? input.value : '');
        });
      }

      const pinCancel = el('devPinCancelBtn');
      if (pinCancel) pinCancel.addEventListener('click', () => closePinDialog());

      const closeBtn = el('devDrawerCloseBtn');
      if (closeBtn) closeBtn.addEventListener('click', () => closeDrawer());

      const lockBtn = el('devLockExitBtn');
      if (lockBtn) lockBtn.addEventListener('click', () => lockAndExit(false));

      const tabs = document.querySelectorAll('#devTabList [role="tab"]');
      tabs.forEach((btn) => {
        btn.addEventListener('click', () => {
          selectTab(btn.dataset.tab);
          if (typeof btn.scrollIntoView === 'function') {
            btn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
          }
        });
      });

      // Tab 1 controls
      const zeroCdBtn = el('devZeroCdBtn');
      if (zeroCdBtn) {
        zeroCdBtn.addEventListener('click', () => {
          state.zeroCooldown = !state.zeroCooldown;
          if (typeof h.onSetZeroCooldown === 'function') h.onSetZeroCooldown(state.zeroCooldown);
          syncUI();
          notifyChange();
        });
      }
      const skillTargetRival = el('devSkillTargetRival');
      const skillTargetSelf = el('devSkillTargetSelf');
      if (skillTargetRival) skillTargetRival.addEventListener('click', () => { state.skillTarget = 'rival'; syncUI(); });
      if (skillTargetSelf) skillTargetSelf.addEventListener('click', () => { state.skillTarget = 'self'; syncUI(); });

      // Tab 2 controls
      const addCoinsBtn = el('devAddCoinsBtn');
      if (addCoinsBtn) addCoinsBtn.addEventListener('click', () => { if (typeof h.onAddCoins === 'function') h.onAddCoins(50); });

      const rotateShopBtn = el('devRotateShopBtn');
      if (rotateShopBtn) rotateShopBtn.addEventListener('click', () => { if (typeof h.onRotateShop === 'function') h.onRotateShop(); });

      const trickTargetRival = el('devTrickTargetRival');
      const trickTargetSelf = el('devTrickTargetSelf');
      if (trickTargetRival) trickTargetRival.addEventListener('click', () => { state.trickTarget = 'rival'; syncUI(); });
      if (trickTargetSelf) trickTargetSelf.addEventListener('click', () => { state.trickTarget = 'self'; syncUI(); });

      const kidVarBtn = el('devKidVariantBtn');
      if (kidVarBtn) {
        kidVarBtn.addEventListener('click', () => {
          state.kidVariantPreview = !state.kidVariantPreview;
          syncUI();
          notifyChange();
        });
      }

      // Tab 3 controls
      const fillRowsBtn = el('devFillRowsBtn');
      if (fillRowsBtn) fillRowsBtn.addEventListener('click', () => { if (typeof h.onFillTestRows === 'function') h.onFillTestRows(5); });

      const clearBoardBtn = el('devClearBoardBtn');
      if (clearBoardBtn) clearBoardBtn.addEventListener('click', () => { if (typeof h.onClearBoard === 'function') h.onClearBoard(); });

      const warn2Btn = el('devWarn2Btn');
      if (warn2Btn) warn2Btn.addEventListener('click', () => { if (typeof h.onAddWarningRows === 'function') h.onAddWarningRows(2); });

      const warn4Btn = el('devWarn4Btn');
      if (warn4Btn) warn4Btn.addEventListener('click', () => { if (typeof h.onAddWarningRows === 'function') h.onAddWarningRows(4); });

      const pauseFallBtn = el('devPauseFallingBtn');
      if (pauseFallBtn) {
        pauseFallBtn.addEventListener('click', () => {
          state.pauseFalling = !state.pauseFalling;
          if (typeof h.onSetPauseFalling === 'function') h.onSetPauseFalling(state.pauseFalling);
          syncUI();
          notifyChange();
        });
      }

      const rescueBtn = el('devHeartRescueBtn');
      if (rescueBtn) {
        rescueBtn.addEventListener('click', () => {
          const res = typeof h.onTriggerHeartRescue === 'function' ? h.onTriggerHeartRescue() : null;
          if (res && res.ok) closeDrawer();
        });
      }

      const sunsetBtn = el('devSunsetFeverBtn');
      if (sunsetBtn) {
        sunsetBtn.addEventListener('click', () => {
          const res = typeof h.onTriggerSunsetFever === 'function' ? h.onTriggerSunsetFever() : null;
          if (res && res.ok) closeDrawer();
        });
      }

      const winBtn = el('devMatchWinBtn');
      if (winBtn) {
        winBtn.addEventListener('click', () => {
          const res = typeof h.onTriggerMatchWin === 'function' ? h.onTriggerMatchWin() : null;
          if (res && res.ok) closeDrawer();
        });
      }

      const koBtn = el('devMatchKoBtn');
      if (koBtn) {
        koBtn.addEventListener('click', () => {
          const res = typeof h.onTriggerMatchKo === 'function' ? h.onTriggerMatchKo() : null;
          if (res && res.ok) closeDrawer();
        });
      }

      // Tab 4 controls
      const petCheerBtn = el('devPetCheerBtn');
      if (petCheerBtn) {
        petCheerBtn.addEventListener('click', () => {
          const res = typeof h.onTriggerPetCheer === 'function' ? h.onTriggerPetCheer() : null;
          if (res && res.ok) closeDrawer();
        });
      }

      const perfBtn = el('devPerfOverlayBtn');
      if (perfBtn) {
        perfBtn.addEventListener('click', () => {
          if (typeof h.onTogglePerfOverlay === 'function') h.onTogglePerfOverlay();
          syncUI();
        });
      }

      selectTab('skills');
      refreshRosters();
      syncUI();
    }

    return {
      bindEvents,
      requestUnlockOrOpen,
      openPinDialog,
      closePinDialog,
      submitPasscode,
      openDrawer,
      closeDrawer,
      toggleDrawer,
      selectTab,
      lockAndExit,
      setLiveRoomBlocked,
      refreshRosters,
      syncUI,
      getState,
      isUnlocked: () => state.unlocked && !state.liveRoomBlocked,
      isDrawerOpen: () => state.drawerOpen && state.unlocked && !state.liveRoomBlocked,
    };
  }

  return {
    checkPasscode,
    getLiveRosters,
    createDevTools,
  };
});
