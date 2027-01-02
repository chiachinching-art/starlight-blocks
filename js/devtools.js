/* js/devtools.js — Starlight Blocks v2.7 Future-Proof Developer Skill Lab (100% British English) */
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
      passive: !!sk.passive,
      cooldownSec: sk.cooldownSec || cfg.SKILL_COOLDOWN_SEC || 28,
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

    return {
      skills,
      tricks,
      arenas,
      pets,
      pieces,
      partyEvents,
      bossMoves,
    };
  }

  function createDevTools(hooks) {
    const h = hooks || {};
    const el = (id) => (typeof document !== 'undefined' ? document.getElementById(id) : null);

    const state = {
      unlocked: false,
      activeTab: 'skills',
      kidVariantPreview: false,
      autoFall: false,
      mobileMode: 'effects', // 'effects' | 'play'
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
      const valid = ['skills', 'tricks', 'board'];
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

    function setMobileMode(mode) {
      const next = mode === 'play' ? 'play' : 'effects';
      state.mobileMode = next;
      const arena = el('arenaLayout');
      if (arena) arena.dataset.labMobile = next;
      const fxBtn = el('labModeEffectsBtn');
      const playBtn = el('labModePlayBtn');
      if (fxBtn) {
        fxBtn.classList.toggle('active', next === 'effects');
        fxBtn.setAttribute('aria-pressed', next === 'effects' ? 'true' : 'false');
      }
      if (playBtn) {
        playBtn.classList.toggle('active', next === 'play');
        playBtn.setAttribute('aria-pressed', next === 'play' ? 'true' : 'false');
      }
      notifyChange();
    }

    function enterLab() {
      if (state.liveRoomBlocked || !state.unlocked) return false;
      state.autoFall = false;
      setMobileMode('effects');
      refreshRosters();
      if (typeof h.onEnterSkillLab === 'function') h.onEnterSkillLab();
      syncUI();
      notifyChange();
      return true;
    }

    function requestUnlockOrOpen() {
      if (state.liveRoomBlocked) return false;
      if (typeof h.closeSettings === 'function') h.closeSettings();
      if (state.unlocked) {
        return enterLab();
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
      enterLab();
      if (typeof h.onToast === 'function') h.onToast('🛠️ Welcome to Skill Lab!');
      return { ok: true };
    }

    function lockAndExit(silent) {
      const wasUnlocked = state.unlocked;
      state.unlocked = false;
      state.kidVariantPreview = false;
      state.autoFall = false;
      state.mobileMode = 'effects';
      closePinDialog();
      if (typeof h.onExitSkillLab === 'function') h.onExitSkillLab(true);
      syncUI();
      if (wasUnlocked && !silent && typeof h.onToast === 'function') {
        h.onToast('🔒 Developer Mode locked');
      }
      notifyChange();
    }

    function setLiveRoomBlocked(blocked) {
      const next = !!blocked;
      state.liveRoomBlocked = next;
      if (next && state.unlocked) {
        lockAndExit(true);
      } else {
        syncUI();
      }
    }

    function flashButton(btn) {
      if (!btn || !btn.classList) return;
      btn.classList.add('lab-just-fired');
      setTimeout(() => btn.classList.remove('lab-just-fired'), 260);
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
      btn.addEventListener('click', () => {
        flashButton(btn);
        onClick(btn);
      });
      return btn;
    }

    function refreshRosters() {
      if (typeof document === 'undefined') return;
      const rosters = getLiveRosters(C);
      const ctx = typeof h.getContext === 'function' ? h.getContext() : {};

      // Tab 1: Auto-populated Skills (every current & future Skill hits your own board!)
      const skillsGrid = el('devSkillsGrid');
      if (skillsGrid) {
        skillsGrid.innerHTML = '';
        rosters.skills.forEach((sk) => {
          const catClass = sk.passive
            ? 'dev-btn-passive'
            : (sk.category === 'mischief' ? 'dev-btn-mischief' : 'dev-btn-defence');
          const cdTag = sk.passive ? `${sk.cooldownSec}s Auto` : `${sk.cooldownSec}s`;
          const labName = sk.id === 'spark_bomb' ? 'Spark Bomb' : (sk.id === 'magic_paintbrush' ? 'Magic Brush' : sk.name);
          const btn = makeActionBtn(
            `${labName} (${cdTag})`,
            sk.icon,
            catClass,
            () => {
              if (typeof h.onTriggerSkill === 'function') h.onTriggerSkill(sk.id, 'self');
            },
            { 'data-dev-skill': sk.id }
          );
          skillsGrid.appendChild(btn);
        });
      }

      // Tab 2: Auto-populated Tricks (every current & future Trick hits your own board!)
      const tricksGrid = el('devTricksGrid');
      if (tricksGrid) {
        tricksGrid.innerHTML = '';
        rosters.tricks.forEach((tr) => {
          const btn = makeActionBtn(
            tr.name,
            tr.icon,
            'dev-btn-trick',
            () => {
              if (typeof h.onTriggerTrick === 'function') {
                h.onTriggerTrick(tr.id, 'self', state.kidVariantPreview);
              }
            },
            { 'data-dev-trick': tr.id }
          );
          tricksGrid.appendChild(btn);
        });
      }

      // Tab 3: Auto-populated Pets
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

      // Tab 3: Auto-populated Arenas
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
      const showLobbyPill = state.unlocked && !state.liveRoomBlocked;

      const lobbyBadge = el('lobbyDevBadgeBtn');
      if (lobbyBadge) lobbyBadge.classList.toggle('hidden', !showLobbyPill);

      const settingsDevRow = el('settingsDevRow');
      if (settingsDevRow) settingsDevRow.classList.toggle('hidden', state.liveRoomBlocked);

      const settingsDevBtn = el('openDevModeBtn');
      if (settingsDevBtn) {
        settingsDevBtn.textContent = state.unlocked ? 'Open Lab' : 'Unlock';
        settingsDevBtn.classList.toggle('active', state.unlocked);
      }

      const lobbyVersionBtn = el('lobbyVersionBtn');
      if (lobbyVersionBtn) {
        lobbyVersionBtn.disabled = state.liveRoomBlocked;
        lobbyVersionBtn.classList.toggle('dev-disabled', state.liveRoomBlocked);
      }

      const kidVarBtn = el('devKidVariantBtn');
      if (kidVarBtn) {
        kidVarBtn.textContent = state.kidVariantPreview ? 'Kid Variant: On' : 'Kid Variant: Off';
        kidVarBtn.classList.toggle('active', state.kidVariantPreview);
      }

      const autoFallBtn = el('devPauseFallingBtn');
      if (autoFallBtn) {
        autoFallBtn.textContent = state.autoFall ? 'Auto-Fall: On' : 'Auto-Fall: Off';
        autoFallBtn.classList.toggle('active', state.autoFall);
      }

      const fpsBtn = el('devPerfOverlayBtn');
      if (fpsBtn) {
        const perfOn = !!ctx.perfVisible;
        fpsBtn.textContent = perfOn ? 'FPS Overlay: On' : 'FPS Overlay: Off';
        fpsBtn.classList.toggle('active', perfOn);
      }

      const arena = el('arenaLayout');
      if (arena && ctx.matchMode === 'skill_lab') {
        arena.dataset.labMobile = state.mobileMode;
      }
    }

    function bindEvents() {
      if (bound || typeof document === 'undefined') return;
      bound = true;

      const openDevBtn = el('openDevModeBtn');
      if (openDevBtn) openDevBtn.addEventListener('click', () => requestUnlockOrOpen());

      const lobbyVersionBtn = el('lobbyVersionBtn');
      if (lobbyVersionBtn) lobbyVersionBtn.addEventListener('click', () => requestUnlockOrOpen());

      const lobbyBadge = el('lobbyDevBadgeBtn');
      if (lobbyBadge) lobbyBadge.addEventListener('click', () => enterLab());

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

      const backLobbyBtn = el('labBackLobbyBtn');
      if (backLobbyBtn) {
        backLobbyBtn.addEventListener('click', () => {
          if (typeof h.onExitSkillLab === 'function') h.onExitSkillLab(false);
          syncUI();
        });
      }

      const lockBtn = el('devLockExitBtn');
      if (lockBtn) lockBtn.addEventListener('click', () => lockAndExit(false));

      const tabs = document.querySelectorAll('#devTabList [role="tab"]');
      tabs.forEach((btn) => {
        btn.addEventListener('click', () => {
          selectTab(btn.dataset.tab);
        });
      });

      const fxModeBtn = el('labModeEffectsBtn');
      const playModeBtn = el('labModePlayBtn');
      if (fxModeBtn) fxModeBtn.addEventListener('click', () => setMobileMode('effects'));
      if (playModeBtn) playModeBtn.addEventListener('click', () => setMobileMode('play'));

      const kidVarBtn = el('devKidVariantBtn');
      if (kidVarBtn) {
        kidVarBtn.addEventListener('click', () => {
          state.kidVariantPreview = !state.kidVariantPreview;
          syncUI();
          notifyChange();
        });
      }

      const autoFallBtn = el('devPauseFallingBtn');
      if (autoFallBtn) {
        autoFallBtn.addEventListener('click', () => {
          state.autoFall = !state.autoFall;
          if (typeof h.onSetAutoFall === 'function') h.onSetAutoFall(state.autoFall);
          syncUI();
          notifyChange();
        });
      }

      const fillRowsBtn = el('devFillRowsBtn');
      if (fillRowsBtn) {
        fillRowsBtn.addEventListener('click', () => {
          if (typeof h.onResetLabStack === 'function') h.onResetLabStack(5);
        });
      }

      const testHitBtn = el('devTestHitBtn');
      if (testHitBtn) {
        testHitBtn.addEventListener('click', () => {
          if (typeof h.onSendTestHit === 'function') h.onSendTestHit(2);
        });
      }

      const clearLineBtn = el('devClearLineBtn');
      if (clearLineBtn) {
        clearLineBtn.addEventListener('click', () => {
          if (typeof h.onClearBottomLine === 'function') h.onClearBottomLine();
        });
      }

      const clearBoardBtn = el('devClearBoardBtn');
      if (clearBoardBtn) {
        clearBoardBtn.addEventListener('click', () => {
          if (typeof h.onClearBoard === 'function') h.onClearBoard();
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
      enterLab,
      selectTab,
      setMobileMode,
      lockAndExit,
      setLiveRoomBlocked,
      refreshRosters,
      syncUI,
      getState,
      isUnlocked: () => state.unlocked && !state.liveRoomBlocked,
    };
  }

  return {
    checkPasscode,
    getLiveRosters,
    createDevTools,
  };
});
