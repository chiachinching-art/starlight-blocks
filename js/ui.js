/* js/ui.js — Lobby, Option A Portrait & Desktop HUD, Settings & Summary UI */
(function (root, factory) {
  const C = root.StarlightBlocksConstants;
  const B = root.StarlightBlocksBoard;
  const M = root.StarlightBlocksMatch;
  const R = root.StarlightBlocksRenderer;
  const api = factory(C, B, M, R);
  if (root) root.StarlightBlocksUI = api;
})(typeof window !== 'undefined' ? window : globalThis, function (C, B, M, R) {
  'use strict';

  const PREFS_KEY = 'starlight_blocks_prefs_v1';

  function loadPrefs() {
    const defaults = {
      name: 'Star Player',
      petId: 'sparky',
      difficulty: 'family',
      skills: C.DEFAULT_SKILLS.slice(),
      flipControls: false,
      thumbSpacing: 'compact',
      muted: false,
      botCount: 3,
      botConfigs: [
        { name: 'Pip', petId: 'bloop', difficulty: 'kid' },
        { name: 'Clover', petId: 'mocha', difficulty: 'family' },
        { name: 'Bramble', petId: 'rexy', difficulty: 'pro' },
      ],
      pureClassic: false,
      musicMuted: false,
      gameMode: 'versus',
      arena: 'windmill_meadow',
      partyEventsEnabled: false,
      skillCutIns: 'on',
      screenShake: true,
      qualityMode: 'auto', // 'auto' | 'high' | 'medium' | 'low'
    };
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw);
      return Object.assign({}, defaults, parsed, {
        skills: Array.isArray(parsed.skills) && parsed.skills.length === 2 ? parsed.skills : defaults.skills,
        botConfigs: Array.isArray(parsed.botConfigs) && parsed.botConfigs.length === 3 ? parsed.botConfigs : defaults.botConfigs,
      });
    } catch (_) {
      return defaults;
    }
  }

  function savePrefs(prefs) {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch (_) {}
  }

  function el(id) {
    return document.getElementById(id);
  }

  function formatClock(sec) {
    const s = Math.max(0, Math.ceil(sec || 0));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}:${rem < 10 ? '0' : ''}${rem}`;
  }

  function renderHearts(player, mode) {
    if (mode === 'knockout_bo3') {
      return `👑 ${player.crowns}/${C.KO_WINS_NEEDED}`;
    }
    if (player.ko) return '📣 Supporter';
    const full = '💛'.repeat(Math.max(0, player.hearts));
    const empty = '🤍'.repeat(Math.max(0, (player.heartsStart || 0) - player.hearts));
    return full + empty || '💛';
  }

  function createUI(handlers) {
    const rivalCanvases = new Map(); // playerId -> { card, canvas, heartsEl, pointsEl, targetBadge }
    let trickSlotEls = [];
    let lastTrickSeqs = [0, 0];
    let skillBtnEls = [];
    let activeToastTimers = [];
    let cachedAnchors = null;
    let cachedAnchorsLocalId = null;
    let lastHudCache = {};
    const sittingWins = new Map();
    let lastTalliedMatchKey = '';
    const reducedMotionQuery = typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;

    function invalidateLayout() {
      cachedAnchors = null;
      if (R && R.invalidateLayoutCache) R.invalidateLayoutCache();
    }

    function clearToasts() {
      while (activeToastTimers.length) {
        clearTimeout(activeToastTimers.pop());
      }
      const stack = el('toastStack');
      if (stack) stack.innerHTML = '';
    }

    function showToast(text) {
      const stack = el('toastStack');
      if (!stack) return;
      // Prevent duplicate stacked banners (e.g., Starlight Zone! Double Boss Damage!)
      const existing = Array.from(stack.children).find((node) => node.textContent === text);
      if (existing) {
        if (existing._dismissTimer) clearTimeout(existing._dismissTimer);
        existing._dismissTimer = setTimeout(() => {
          if (existing.parentNode) existing.parentNode.removeChild(existing);
        }, 2400);
        return;
      }
      const pill = document.createElement('div');
      pill.className = 'toast-pill';
      pill.textContent = text;
      stack.appendChild(pill);
      const t = setTimeout(() => {
        if (pill.parentNode) pill.parentNode.removeChild(pill);
      }, 2400);
      pill._dismissTimer = t;
      activeToastTimers.push(t);
      while (stack.children.length > 3) stack.removeChild(stack.firstChild);
    }

    function applyComfortClasses(prefs, activeArena) {
      const arc = el('thumbArc');
      if (arc) {
        arc.classList.toggle('controls-flipped', !!prefs.flipControls);
        arc.classList.toggle('spacing-wide', prefs.thumbSpacing === 'wide');
        arc.classList.toggle('spacing-compact', prefs.thumbSpacing !== 'wide');
      }
      const flipBtn = el('toggleFlipBtn');
      if (flipBtn) {
        flipBtn.textContent = prefs.flipControls ? 'On (Left-Handed)' : 'Off';
        flipBtn.classList.toggle('active', !!prefs.flipControls);
      }
      const spBtn = el('toggleSpacingBtn');
      if (spBtn) {
        spBtn.textContent = prefs.thumbSpacing === 'wide' ? 'Wide' : 'Compact';
        spBtn.classList.toggle('active', prefs.thumbSpacing === 'wide');
      }
      const cutBtn = el('toggleCutInBtn');
      if (cutBtn) {
        const isFast = prefs.skillCutIns === 'fast';
        cutBtn.textContent = isFast ? 'Fast' : 'On';
        cutBtn.classList.toggle('active', !isFast);
      }
      const shakeBtn = el('toggleShakeBtn');
      if (shakeBtn) {
        const isOn = prefs.screenShake !== false;
        shakeBtn.textContent = isOn ? 'On' : 'Off';
        shakeBtn.classList.toggle('active', isOn);
      }
      const qualBtn = el('toggleQualityBtn');
      if (qualBtn) {
        const qMode = prefs.qualityMode || 'auto';
        const eff = (R && R.getQuality) ? R.getQuality() : 'high';
        const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
        qualBtn.textContent = qMode === 'auto' ? `Auto (${cap(eff)})` : cap(qMode);
        qualBtn.classList.toggle('active', qMode === 'auto' || qMode === 'high');
      }
      invalidateLayout();
      const shell = el('appShell');
      if (shell) {
        const chosen = activeArena || prefs.arena;
        const arena = C.ARENAS && C.ARENAS[chosen] ? chosen : 'windmill_meadow';
        shell.classList.remove('arena-windmill_meadow', 'arena-arctic_pairs', 'arena-mushroom_forest');
        shell.classList.add(`arena-${arena}`);
      }
      const sIcon = prefs.muted ? '🔇' : '🔊';
      if (el('lobbySoundBtn')) el('lobbySoundBtn').textContent = sIcon;
      if (el('matchSoundBtn')) el('matchSoundBtn').textContent = sIcon;
      const dlgSound = el('toggleSoundDialogBtn');
      if (dlgSound) {
        dlgSound.textContent = prefs.muted ? 'Off' : 'On';
        dlgSound.classList.toggle('active', !prefs.muted);
      }
      const dlgMusic = el('toggleMusicDialogBtn');
      if (dlgMusic) {
        const musicOn = !prefs.musicMuted;
        dlgMusic.textContent = musicOn ? 'On' : 'Off';
        dlgMusic.classList.toggle('active', musicOn);
      }
    }

    function renderLobby(prefs, roomState, lobbyMode, replaceInfo) {
      if (el('playerNameInput') && document.activeElement !== el('playerNameInput')) {
        el('playerNameInput').value = prefs.name;
      }

      // 4 Starter Pets
      const petGrid = el('petGrid');
      petGrid.innerHTML = '';
      Object.values(C.PETS).forEach((pet) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `pet-choice${prefs.petId === pet.id ? ' selected' : ''}`;
        btn.setAttribute('aria-pressed', String(prefs.petId === pet.id));
        const img = document.createElement('img');
        img.src = pet.idleSrc;
        img.alt = pet.name;
        const span = document.createElement('span');
        span.className = 'pet-choice-name';
        span.textContent = pet.name;
        btn.appendChild(img);
        btn.appendChild(span);
        btn.addEventListener('click', () => handlers.onSelectPet(pet.id));
        petGrid.appendChild(btn);
      });

      // Difficulty pills
      const diffRow = el('difficultyRow');
      diffRow.innerHTML = '';
      Object.values(C.DIFFICULTIES).forEach((d) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `seg-btn${prefs.difficulty === d.id ? ' selected' : ''}`;
        btn.textContent = `${d.badge} ${d.label}`;
        btn.addEventListener('click', () => handlers.onSelectDifficulty(d.id));
        diffRow.appendChild(btn);
      });
      const activeDiff = C.DIFFICULTIES[prefs.difficulty] || C.DIFFICULTIES.family;
      el('difficultyHint').textContent = activeDiff.summary;

      // Compact 2-slot Equipped Skills Bar on the one-page Start screen
      const eqBar = el('equippedSkillsBar');
      if (eqBar) {
        eqBar.innerHTML = '';
        for (let sIdx = 0; sIdx < 2; sIdx++) {
          const skId = prefs.skills[sIdx];
          const sk = skId ? C.SKILLS[skId] : null;
          const slotBtn = document.createElement('button');
          slotBtn.type = 'button';
          slotBtn.id = `equippedSkillSlot${sIdx}`;
          slotBtn.className = `equipped-skill-chip${sk && sk.passive ? ' is-passive' : ''}${!sk ? ' is-empty' : ''}`;
          slotBtn.title = sk ? `${sk.name} (${sk.cooldownSec || 28}s): ${sk.desc}` : 'Tap to choose a Skill';
          if (sk) {
            const cdSec = C.getSkillCooldownSec ? C.getSkillCooldownSec(sk.id) : (sk.cooldownSec || 28);
            const iconEl = document.createElement('span');
            iconEl.className = 'equipped-skill-icon';
            iconEl.textContent = sk.icon;
            const nameEl = document.createElement('span');
            nameEl.className = 'equipped-skill-name';
            nameEl.textContent = sk.name;
            const cdEl = document.createElement('span');
            cdEl.className = `skill-cd-pill cd-${cdSec}`;
            cdEl.textContent = sk.passive ? `${cdSec}s · Auto` : `${cdSec}s`;
            slotBtn.appendChild(iconEl);
            slotBtn.appendChild(nameEl);
            slotBtn.appendChild(cdEl);
          } else {
            const emptyEl = document.createElement('span');
            emptyEl.className = 'equipped-skill-name';
            emptyEl.textContent = `+ Pick Skill ${sIdx + 1}`;
            slotBtn.appendChild(emptyEl);
          }
          slotBtn.addEventListener('click', () => {
            if (handlers.onOpenSkillPicker) handlers.onOpenSkillPicker();
            else openSkillPickerDialog();
          });
          eqBar.appendChild(slotBtn);
        }
      }

      // 10-Skill Pop-Out Picker Grid (Defence / Mischief / Passive tags + 20s/28s/35s badges + full descriptions)
      const skillGrid = el('skillPickerGrid');
      if (skillGrid) {
        skillGrid.innerHTML = '';
        Object.values(C.SKILLS).forEach((sk) => {
          const slotIdx = prefs.skills.indexOf(sk.id);
          const selected = slotIdx !== -1;
          const justReplaced = !!(replaceInfo && replaceInfo.newId === sk.id);
          const cdSec = C.getSkillCooldownSec ? C.getSkillCooldownSec(sk.id) : (sk.cooldownSec || 28);
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `skill-pick-btn${selected ? ' selected' : ''}${sk.passive ? ' is-passive' : ''}${justReplaced ? ' just-replaced' : ''}`;
          btn.dataset.skillId = sk.id;
          btn.title = selected ? `${sk.desc} (Tap to deselect)` : sk.desc;
          const head = document.createElement('div');
          head.className = 'skill-pick-head';
          const titleSpan = document.createElement('span');
          titleSpan.className = 'skill-pick-title';
          titleSpan.textContent = `${sk.icon} ${sk.name}`;
          const badgesWrap = document.createElement('span');
          badgesWrap.className = 'skill-pick-badges';
          const cdSpan = document.createElement('span');
          cdSpan.className = `skill-cd-pill cd-${cdSec}`;
          cdSpan.textContent = `${cdSec}s`;
          const tagSpan = document.createElement('span');
          const catLabel = sk.passive ? 'Passive' : (sk.category === 'defence' ? 'Defence' : 'Mischief');
          tagSpan.className = selected
            ? 'skill-pick-tag skill-slot-badge'
            : `skill-pick-tag${sk.passive ? ' skill-tag-passive' : (sk.category === 'mischief' ? ' skill-tag-mischief' : ' skill-tag-defence')}`;
          tagSpan.textContent = selected ? `Slot ${slotIdx + 1} · ${catLabel}` : catLabel;
          badgesWrap.appendChild(cdSpan);
          badgesWrap.appendChild(tagSpan);
          head.appendChild(titleSpan);
          head.appendChild(badgesWrap);
          const descSpan = document.createElement('span');
          descSpan.className = 'skill-pick-desc';
          descSpan.textContent = sk.desc;
          btn.appendChild(head);
          btn.appendChild(descSpan);
          btn.addEventListener('click', () => handlers.onToggleSkill(sk.id));
          skillGrid.appendChild(btn);
        });
      }
      const badgeEl = el('skillCountBadge');
      if (badgeEl) {
        if (replaceInfo) {
          badgeEl.textContent = `Replaced ${replaceInfo.oldName} → ${replaceInfo.newName}`;
        } else if (prefs.skills.length < 2) {
          badgeEl.textContent = `${prefs.skills.length} / 2 (pick ${2 - prefs.skills.length} more)`;
        } else {
          badgeEl.textContent = '2 / 2';
        }
      }
      const activeGameMode = (roomState ? roomState.gameMode : prefs.gameMode) || 'versus';
      const isCoop = activeGameMode === 'coop_boss';
      const isTeams = activeGameMode === 'versus_teams';
      el('skillPickerSection').classList.toggle('hidden', !!prefs.pureClassic && !isCoop);

      // Storybook Arena Selector
      const arenaRow = el('arenaRow');
      if (arenaRow && C.ARENAS) {
        arenaRow.innerHTML = '';
        const currentArena = (roomState && roomState.arena) || prefs.arena || 'windmill_meadow';
        Object.values(C.ARENAS).forEach((ar) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `seg-btn arena-btn${currentArena === ar.id ? ' selected' : ''}`;
          btn.textContent = `${ar.icon} ${ar.name}`;
          btn.addEventListener('click', () => {
            if (handlers.onSelectArena) handlers.onSelectArena(ar.id);
          });
          arenaRow.appendChild(btn);
        });
      }

      // Game Mode Switcher (Versus, 2v2 Teams, Co-op Boss)
      const vsBtn = el('modeVersusBtn');
      const tmBtn = el('modeTeamsBtn');
      const cpBtn = el('modeCoopBtn');
      if (vsBtn && cpBtn) {
        vsBtn.classList.toggle('selected', !isCoop && !isTeams);
        if (tmBtn) tmBtn.classList.toggle('selected', isTeams);
        cpBtn.classList.toggle('selected', isCoop);
      }

      // Tabs (always keep active highlight, aria-selected, visible panel, and Start button in sync)
      const isBots = lobbyMode === 'bots';
      el('tabBots').classList.toggle('active', isBots);
      el('tabRoom').classList.toggle('active', !isBots);
      el('tabBots').setAttribute('aria-selected', String(isBots));
      el('tabRoom').setAttribute('aria-selected', String(!isBots));
      el('botsPanel').classList.toggle('hidden', !isBots);
      el('roomPanel').classList.toggle('hidden', isBots);

      // Bot count & seat list
      const countBtns = el('botCountBtns').querySelectorAll('[data-count]');
      countBtns.forEach((b) => {
        b.classList.toggle('active', Number(b.dataset.count) === prefs.botCount);
      });

      const botList = el('botSeatList');
      botList.innerHTML = '';
      const displayBotCount = isTeams ? 3 : prefs.botCount;
      for (let i = 0; i < displayBotCount; i++) {
        const cfg = prefs.botConfigs[i];
        const pet = C.PETS[cfg.petId] || C.PETS.bloop;
        const row = document.createElement('div');
        row.className = 'seat-row';
        const lbl = document.createElement('span');
        lbl.className = 'seat-bot-label';
        lbl.textContent = `${pet.badge} ${cfg.name}`;
        row.appendChild(lbl);

        const controls = document.createElement('div');
        controls.className = 'seat-bot-controls';

        if (isTeams) {
          const teamId = cfg.teamId || (i === 0 ? 'sun' : 'moon');
          const tBtn = document.createElement('button');
          tBtn.type = 'button';
          tBtn.className = `mini-pill seat-team-pill team-${teamId}`;
          tBtn.textContent = teamId === 'sun' ? '☀️ Sun' : '🌙 Moon';
          tBtn.title = 'Tap to swap partner onto Sun Team';
          tBtn.addEventListener('click', () => {
            if (handlers.onToggleBotTeam) handlers.onToggleBotTeam(i);
          });
          controls.appendChild(tBtn);
        }

        // Per-Bot Pet Picker (Sparky, Bloop, Mocha, Rexy)
        const petSel = document.createElement('select');
        petSel.className = 'seat-pet-select';
        petSel.setAttribute('aria-label', `Bot ${i + 1} pet`);
        Object.values(C.PETS).forEach((pt) => {
          const opt = document.createElement('option');
          opt.value = pt.id;
          opt.textContent = `${pt.badge} ${pt.name}`;
          if (cfg.petId === pt.id) opt.selected = true;
          petSel.appendChild(opt);
        });
        petSel.addEventListener('change', () => {
          if (handlers.onBotPetChange) handlers.onBotPetChange(i, petSel.value);
        });
        controls.appendChild(petSel);

        const sel = document.createElement('select');
        sel.className = 'seat-diff-select';
        sel.setAttribute('aria-label', `Bot ${i + 1} difficulty`);
        ['kid', 'family', 'pro'].forEach((d) => {
          const opt = document.createElement('option');
          opt.value = d;
          opt.textContent = C.DIFFICULTIES[d].label;
          if (cfg.difficulty === d) opt.selected = true;
          sel.appendChild(opt);
        });
        sel.addEventListener('change', () => handlers.onBotDiffChange(i, sel.value));
        controls.appendChild(sel);

        row.appendChild(controls);
        botList.appendChild(row);
      }

      // Room Code Panel
      const inRoom = !!roomState;
      el('roomEntryBox').classList.toggle('hidden', inRoom);
      el('roomLobbyBox').classList.toggle('hidden', !inRoom);
      if (inRoom) {
        el('roomCodeDisplay').textContent = roomState.code;
        const rList = el('roomSeatList');
        rList.innerHTML = '';
        roomState.seats.forEach((seat) => {
          const pet = C.PETS[seat.petId] || C.PETS.sparky;
          const row = document.createElement('div');
          row.className = 'seat-row';
          const tag = seat.isHost ? 'Host' : (seat.isBot ? 'Bot' : 'Guest');
          const leftSpan = document.createElement('span');
          leftSpan.textContent = `${pet.badge} ${seat.name} (${tag})`;
          const rightSpan = document.createElement('span');
          rightSpan.textContent = `${C.DIFFICULTIES[seat.difficulty].badge} ${C.DIFFICULTIES[seat.difficulty].label}`;
          row.appendChild(leftSpan);
          row.appendChild(rightSpan);
          if (roomState.isLocalHost && seat.isBot) {
            const rm = document.createElement('button');
            rm.type = 'button';
            rm.className = 'mini-pill';
            rm.textContent = '✕';
            rm.addEventListener('click', () => handlers.onRoomRemoveBot(seat.id));
            row.appendChild(rm);
          }
          rList.appendChild(row);
        });
        el('hostBotControls').classList.toggle('hidden', !roomState.isLocalHost || roomState.seats.length >= 4);
      }

      // Pure Classic, Party Events & Auto Mode preview
      el('pureClassicToggle').checked = !!prefs.pureClassic;
      const partyToggle = el('partyEventsToggle');
      const partyLabel = el('partyEventsLabel');
      const versusRow = el('versusOptionsRow');
      if (partyToggle) {
        partyToggle.checked = !!prefs.partyEventsEnabled && !prefs.pureClassic;
        partyToggle.disabled = !!prefs.pureClassic;
      }
      if (partyLabel) {
        partyLabel.classList.toggle('hidden', !!prefs.pureClassic);
      }
      if (versusRow) {
        const pureLbl = el('pureClassicToggle').closest('.toggle-label');
        if (pureLbl) pureLbl.classList.toggle('hidden', isCoop);
      }
      const activeDiffs = inRoom
        ? roomState.seats.map((s) => s.difficulty)
        : [prefs.difficulty].concat(prefs.botConfigs.slice(0, prefs.botCount).map((b) => b.difficulty));
      const allPro = activeDiffs.length >= 2 && activeDiffs.every((d) => d === 'pro');
      const curArena = (roomState && roomState.arena) || prefs.arena || 'windmill_meadow';
      const arenaBoss = C.getBossForArena ? C.getBossForArena(curArena) : C.BOSS_CONFIG.slime_king;
      el('autoModePreview').textContent = isCoop
        ? `${arenaBoss.badge || '👑'} Co-op vs ${arenaBoss.name}`
        : (isTeams
          ? '☀️ Sun vs 🌙 Moon (2v2)'
          : (allPro ? '👑 Knockout (Bo3)' : '💛 Heart Rescue'));

      // Start button state
      const startBtn = el('startMatchBtn');
      if (lobbyMode === 'room') {
        if (!inRoom) {
          startBtn.disabled = true;
          startBtn.textContent = 'Create or Join a Room First';
        } else if (!roomState.isLocalHost) {
          startBtn.disabled = true;
          startBtn.textContent = 'Waiting for Host to Start…';
        } else if (roomState.seats.length < 2) {
          startBtn.disabled = true;
          startBtn.textContent = 'Add a Friend or Bot (2+ Needed)';
        } else {
          startBtn.disabled = false;
          startBtn.textContent = isCoop
            ? `👑 Start ${roomState.seats.length}P Boss Battle!`
            : `▶ Start ${roomState.seats.length}-Player Match!`;
        }
      } else {
        startBtn.disabled = false;
        startBtn.textContent = isCoop
          ? `👑 Start ${prefs.botCount + 1}P Boss Battle!`
          : `▶ Start ${prefs.botCount + 1}-Player Match!`;
      }

      applyComfortClasses(prefs);
    }

    function setupMatchDOM(match, localId, roomCode) {
      el('lobbyView').classList.add('hidden');
      el('matchView').classList.remove('hidden');

      const isCoop = match.mode === 'coop_boss';
      const isSkillLab = !!match.isSkillLab || match.mode === 'skill_lab';
      if (el('matchView')) el('matchView').classList.toggle('mode-skill-lab', isSkillLab);
      if (el('arenaLayout')) {
        el('arenaLayout').classList.toggle('mode-coop-boss', isCoop);
        el('arenaLayout').classList.toggle('mode-skill-lab', isSkillLab);
        if (isSkillLab && !el('arenaLayout').dataset.labMobile) {
          el('arenaLayout').dataset.labMobile = 'effects';
        }
      }
      if (el('skillLabPanel')) el('skillLabPanel').classList.toggle('hidden', !isSkillLab);
      if (el('labMobileSwitch')) el('labMobileSwitch').classList.toggle('hidden', !isSkillLab);
      if (el('labBackLobbyBtn')) el('labBackLobbyBtn').classList.toggle('hidden', !isSkillLab);
      if (el('devLockExitBtn')) el('devLockExitBtn').classList.toggle('hidden', !isSkillLab);
      const modeLabel = isSkillLab
        ? '🛠️ Skill Lab'
        : (isCoop
          ? '👑 Co-op Boss'
          : (match.pureClassic
            ? (match.mode === 'knockout_bo3' ? '👑 Pure Classic KO' : '💛 Pure Classic')
            : (match.mode === 'knockout_bo3' ? '👑 Knockout Bo3' : '💛 Heart Rescue')));
      el('matchModeBadge').textContent = modeLabel;
      const roomPill = el('matchRoomPill');
      if (roomCode) {
        roomPill.textContent = `🔗 ${roomCode}`;
        roomPill.classList.remove('hidden');
      } else {
        roomPill.classList.add('hidden');
      }

      // Show Solo Pause button in Solo mode only; show Strategy Pill in 3-4P Versus only
      if (el('matchPauseBtn')) el('matchPauseBtn').classList.toggle('hidden', !!roomCode || isSkillLab);
      if (el('targetStrategyBtn')) el('targetStrategyBtn').classList.toggle('hidden', isCoop || isSkillLab || match.players.length < 3);

      // Apply selected Arena backdrop class on appShell
      const shell = el('appShell');
      if (shell) {
        const arena = C.ARENAS && C.ARENAS[match.arena] ? match.arena : 'windmill_meadow';
        shell.classList.remove('arena-windmill_meadow', 'arena-arctic_pairs', 'arena-mushroom_forest', 'sunset-fever', 'starlight-zone');
        shell.classList.add(`arena-${arena}`);
      }
      if (el('sunsetRibbon')) el('sunsetRibbon').classList.add('hidden');
      if (el('partyEventRibbon')) el('partyEventRibbon').classList.add('hidden');
      if (el('rescueBanner')) el('rescueBanner').classList.add('hidden');
      if (el('petStickerPopover')) el('petStickerPopover').classList.add('hidden');
      clearToasts();

      // Pure Classic (and Skill Lab) hides Trick Shop, Coin Pouch, Skill buttons, and Desktop Controls power keys cleanly!
      el('actionStrip').classList.toggle('hidden', !!match.pureClassic || isSkillLab);
      el('skillButtonsRow').classList.toggle('hidden', !!match.pureClassic || isSkillLab);
      document.querySelectorAll('.powers-only-key').forEach((node) => {
        node.classList.toggle('hidden', !!match.pureClassic || isSkillLab);
      });

      // Build 4 Safe 1-Tap Pet Stickers inside popover
      const petPop = el('petStickerPopover');
      if (petPop) {
        petPop.innerHTML = '';
        (C.PET_STICKERS || []).forEach((st) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'pet-sticker-pill';
          b.textContent = `${st.icon} ${st.text}`;
          b.addEventListener('click', () => {
            petPop.classList.add('hidden');
            if (handlers.onSendPetSticker) handlers.onSendPetSticker(st.id);
          });
          petPop.appendChild(b);
        });
      }

      // Build Rival Band (Versus) OR Co-op Boss Banner + Compact Teammate Mini-Boards
      const rivalBand = el('rivalBand');
      const bossBanner = el('bossBanner');
      rivalBand.innerHTML = '';
      rivalCanvases.clear();
      const others = match.players.filter((p) => p.id !== localId);
      rivalBand.classList.toggle('hidden', isCoop || isSkillLab);
      if (bossBanner) bossBanner.classList.toggle('hidden', !isCoop);
      syncBossDockPosition(isCoop);

      ['portraitSosBtn', 'desktopSosBtn'].forEach((btnId) => {
        const sosBtn = el(btnId);
        if (sosBtn && !sosBtn.dataset.boundSos) {
          sosBtn.dataset.boundSos = '1';
          sosBtn.addEventListener('click', () => {
            if (handlers.onCallForHelp) handlers.onCallForHelp();
          });
        }
      });
      ['petUltBtn', 'petStageWrap'].forEach((ultId) => {
        const uEl = el(ultId);
        if (uEl && !uEl.dataset.boundUlt) {
          uEl.dataset.boundUlt = '1';
          uEl.addEventListener('click', (ev) => {
            ev.stopPropagation();
            if (handlers.onUsePetUltimate) handlers.onUsePetUltimate();
          });
        }
      });

      if (isCoop) {
        const strip = el('bossTeammateStrip');
        if (strip) {
          strip.innerHTML = '';
          others.forEach((tm) => {
            const pet = C.PETS[tm.petId] || C.PETS.bloop;
            const chip = document.createElement('div');
            chip.className = 'boss-teammate-chip';
            chip.dataset.playerId = tm.id;
            const cvs = document.createElement('canvas');
            cvs.className = 'boss-teammate-canvas';
            chip.appendChild(cvs);
            const lbl = document.createElement('div');
            lbl.className = 'boss-teammate-meta';
            const badgeSpan = document.createElement('span');
            badgeSpan.className = 'boss-tm-badge';
            badgeSpan.textContent = `${pet.badge} `;
            const nameLine = document.createElement('div');
            nameLine.className = 'boss-tm-name-line';
            nameLine.appendChild(badgeSpan);
            nameLine.appendChild(document.createTextNode(tm.name));
            lbl.appendChild(nameLine);
            const tossBtn = document.createElement('button');
            tossBtn.type = 'button';
            tossBtn.className = 'toss-helper-pill';
            tossBtn.textContent = '💖 Save';
            tossBtn.title = `Rescue ${tm.name} (clear messy top rows + Bubble Shield + Golden Helper)`;
            tossBtn.addEventListener('click', (ev) => {
              ev.stopPropagation();
              if (handlers.onRescueTeammate) handlers.onRescueTeammate(tm.id);
              else if (handlers.onTossHelper) handlers.onTossHelper(tm.id);
            });
            lbl.appendChild(tossBtn);
            chip.appendChild(lbl);
            chip.addEventListener('click', () => {
              if (handlers.onRescueTeammate) handlers.onRescueTeammate(tm.id);
              else if (handlers.onTossHelper) handlers.onTossHelper(tm.id);
            });
            strip.appendChild(chip);
            rivalCanvases.set(tm.id, { card: chip, canvas: cvs, isTeammate: true, tossBtn });
          });
        }
      } else {
        rivalBand.classList.toggle('mode-1v1', others.length === 1);
        const mePlayer = M.getPlayer(match, localId);
        others.forEach((rv) => {
          const pet = C.PETS[rv.petId] || C.PETS.bloop;
          const isPartner = !!(match.isTeams && mePlayer && mePlayer.teamId && rv.teamId === mePlayer.teamId);
          const card = document.createElement('div');
          card.className = `rival-card danger-green${isPartner ? ' is-partner' : ''}${rv.teamId ? ` team-card-${rv.teamId}` : ''}`;
          card.dataset.playerId = rv.id;

          const cvs = document.createElement('canvas');
          cvs.className = 'rival-canvas';
          card.appendChild(cvs);

          const meta = document.createElement('div');
          meta.className = 'rival-meta';

          const nameRow = document.createElement('div');
          nameRow.className = 'rival-name-row';
          const badgeEl = document.createElement('span');
          const teamPrefix = rv.teamId && C.TEAMS && C.TEAMS[rv.teamId] ? C.TEAMS[rv.teamId].badge : '';
          badgeEl.textContent = `${teamPrefix}${pet.badge}`;
          const nameEl = document.createElement('span');
          nameEl.className = 'rival-name';
          nameEl.textContent = rv.name;
          nameRow.appendChild(badgeEl);
          nameRow.appendChild(nameEl);
          meta.appendChild(nameRow);

          const diffTag = document.createElement('div');
          diffTag.className = 'rival-points';
          diffTag.textContent = isPartner ? 'Partner' : C.DIFFICULTIES[rv.difficulty].label;
          meta.appendChild(diffTag);

          const heartsEl = document.createElement('div');
          heartsEl.className = 'rival-hearts';
          meta.appendChild(heartsEl);

          const pointsEl = document.createElement('div');
          pointsEl.className = 'rival-points';
          meta.appendChild(pointsEl);

          let tossBtn = null;
          if (isPartner) {
            tossBtn = document.createElement('button');
            tossBtn.type = 'button';
            tossBtn.className = 'toss-helper-pill';
            tossBtn.textContent = '💖 Save';
            tossBtn.title = `Rescue partner ${rv.name} (clear messy top rows + Bubble Shield + Golden Helper)`;
            tossBtn.addEventListener('click', (ev) => {
              ev.stopPropagation();
              if (handlers.onRescueTeammate) handlers.onRescueTeammate(rv.id);
              else if (handlers.onTossHelper) handlers.onTossHelper(rv.id);
            });
            meta.appendChild(tossBtn);
          }

          const targetBadge = document.createElement('span');
          targetBadge.className = 'rival-target-badge hidden';
          targetBadge.textContent = '🎯';
          card.appendChild(targetBadge);

          const crownBadge = document.createElement('span');
          crownBadge.className = 'rival-crown-badge hidden';
          crownBadge.textContent = '👑';
          crownBadge.title = 'Star Crown Bounty (+1 attack row)';
          card.appendChild(crownBadge);

          if (isPartner) {
            card.classList.add('tappable-rival');
            card.title = `Tap to toss a Golden Helper to ${rv.name} (4 coins)`;
            card.addEventListener('click', () => {
              if (handlers.onTossHelper) handlers.onTossHelper(rv.id);
            });
          } else if (others.length >= 2) {
            card.classList.add('tappable-rival');
            card.title = `Tap to target ${rv.name}`;
            card.addEventListener('click', () => {
              if (handlers.onTapRival) handlers.onTapRival(rv.id);
            });
          }

          card.appendChild(meta);
          rivalBand.appendChild(card);
          rivalCanvases.set(rv.id, { card, canvas: cvs, heartsEl, pointsEl, targetBadge, crownBadge, tossBtn, isPartner });
        });
      }

      // Build 2-Slot Rotating Quick-Buy Trick Shop (with direct child refs for same-frame atomic updates)
      const shopRow = el('trickShopRow');
      shopRow.innerHTML = '';
      trickSlotEls = [];
      lastTrickSeqs = [0, 0];
      lastHudCache = {};
      invalidateLayout();
      const miniCoinSvg = '<svg class="trick-cost-coin" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="#ffd94a" stroke="#4c2b1a" stroke-width="2.8"/><circle cx="12" cy="12" r="5.5" fill="none" stroke="#c47a00" stroke-width="1.6"/></svg>';
      for (let i = 0; i < 2; i++) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'trick-btn';
        btn.dataset.slot = String(i);
        btn.innerHTML = `<span class="key-badge">${i + 1}</span><span class="trick-main"><span class="trick-icon"></span><span class="trick-name"></span></span><span class="trick-cost">${miniCoinSvg}<span class="trick-cost-num"></span></span><div class="trick-rotate-bar" style="width:100%"></div>`;
        btn._iconEl = btn.querySelector('.trick-icon');
        btn._nameEl = btn.querySelector('.trick-name');
        btn._costEl = btn.querySelector('.trick-cost-num');
        btn._barEl = btn.querySelector('.trick-rotate-bar');
        btn._lastSig = '';
        btn.addEventListener('pointerdown', (ev) => {
          ev.preventDefault();
          handlers.onBuyTrick(i);
        });
        shopRow.appendChild(btn);
        trickSlotEls.push(btn);
      }

      // Build 2 Big Instant-Cooldown Skill Buttons (Stacked cleanly below Pet)
      const skillRow = el('skillButtonsRow');
      skillRow.innerHTML = '';
      skillBtnEls = [];
      const me = M.getPlayer(match, localId);
      const keys = ['Q', 'E'];
      for (let i = 0; i < 2; i++) {
        const sk = C.SKILLS[me.skills[i]];
        const btn = document.createElement('button');
        btn.type = 'button';
        const cdSec = sk ? (C.getSkillCooldownSec ? C.getSkillCooldownSec(sk.id) : (sk.cooldownSec || C.SKILL_COOLDOWN_SEC)) : C.SKILL_COOLDOWN_SEC;
        btn.className = 'skill-btn ready';
        btn.title = sk ? `${sk.name}: ${sk.desc} (${cdSec}s cooldown)` : '';
        btn.innerHTML = `<div class="skill-sweep"></div><span class="key-badge">${keys[i]}</span><div class="skill-btn-content"><span class="skill-btn-left"><span class="skill-btn-icon">${sk ? sk.icon : '⭐'}</span><span class="skill-btn-label">${sk ? sk.shortName : ''}</span></span><span class="skill-cd-badge">READY</span></div>`;
        btn.addEventListener('pointerdown', (ev) => {
          ev.preventDefault();
          handlers.onUseSkill(i);
        });
        skillRow.appendChild(btn);
        skillBtnEls.push(btn);
      }

      // Build Side-line Supporter Cheer Stickers + 5-Tap Cheer Spark Meter
      const stRow = el('supporterStickerRow');
      stRow.innerHTML = '';
      C.SUPPORTER_STICKERS.forEach((st) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'sticker-btn';
        b.textContent = `${st.icon} ${st.text}`;
        b.addEventListener('click', () => handlers.onSendSticker(st.id));
        stRow.appendChild(b);
      });
      const supCard = el('supporterOverlay') ? el('supporterOverlay').querySelector('.supporter-card') : null;
      if (supCard) {
        let sparkBox = el('cheerSparkWrap');
        if (!sparkBox) {
          sparkBox = document.createElement('div');
          sparkBox.id = 'cheerSparkWrap';
          sparkBox.className = 'cheer-spark-wrap';
          const cycleBtn = document.createElement('button');
          cycleBtn.type = 'button';
          cycleBtn.id = 'cheerTargetBtn';
          cycleBtn.className = 'mini-pill cheer-target-btn';
          cycleBtn.textContent = '📣 Cheering: Team';
          cycleBtn.addEventListener('click', () => {
            if (handlers.onCycleCheerTarget) handlers.onCycleCheerTarget();
          });
          const tapBtn = document.createElement('button');
          tapBtn.type = 'button';
          tapBtn.id = 'cheerSparkBtn';
          tapBtn.className = 'glossy-btn btn-gold cheer-spark-btn';
          tapBtn.textContent = '⚡ Cheer Spark (0/5)';
          tapBtn.addEventListener('click', () => {
            if (handlers.onTapCheerSpark) handlers.onTapCheerSpark();
          });
          sparkBox.appendChild(cycleBtn);
          sparkBox.appendChild(tapBtn);
          supCard.appendChild(sparkBox);
        }
      }

      const myPet = C.PETS[me.petId] || C.PETS.sparky;
      el('petNameTag').textContent = myPet.name;
      el('desktopSelfName').textContent = `${myPet.badge} ${me.name}`;
      el('desktopSelfDiff').textContent = C.DIFFICULTIES[me.difficulty].label;
      el('supporterOverlay').classList.add('hidden');
      el('roundBanner').classList.add('hidden');
    }

    function syncBossDockPosition(isCoop) {
      const bossTop = el('bossTopMain');
      const mobileSlot = el('mobileBossSlot');
      const bossBanner = el('bossBanner');
      const skillRow = el('skillButtonsRow');
      const actionStrip = el('actionStrip');
      const sideCol = document.querySelector('.side-column');
      if (!bossTop || !mobileSlot || !bossBanner) return;
      const isPortraitCoop = !!isCoop && (typeof window !== 'undefined' ? window.innerWidth < 900 : false);
      if (isPortraitCoop) {
        if (bossTop.parentElement !== mobileSlot) {
          mobileSlot.appendChild(bossTop);
          cachedAnchors = null;
          if (R.invalidateLayoutCache) R.invalidateLayoutCache();
        }
        mobileSlot.classList.remove('hidden');
        // Option 2: Dock the 2 Skills into the slim bottom Action Strip beside Coins & Tricks!
        if (skillRow && actionStrip && skillRow.parentElement !== actionStrip) {
          actionStrip.appendChild(skillRow);
          cachedAnchors = null;
        }
      } else {
        if (bossTop.parentElement !== bossBanner) {
          bossBanner.insertBefore(bossTop, bossBanner.firstChild);
          cachedAnchors = null;
          if (R.invalidateLayoutCache) R.invalidateLayoutCache();
        }
        mobileSlot.classList.add('hidden');
        if (skillRow && sideCol && skillRow.parentElement !== sideCol) {
          sideCol.appendChild(skillRow);
          cachedAnchors = null;
        }
      }
    }

    function updateMatchHUD(match, localId, assets, timeSec) {
      const me = M.getPlayer(match, localId);
      if (!me) return;

      const isCoop = match.mode === 'coop_boss';
      syncBossDockPosition(isCoop);

      // Top clock / round badge / Boss HP summary
      if (isCoop && match.boss) {
        el('matchClockPill').textContent = `⏱ ${formatClock(match.elapsedSec)}`;
      } else if (match.mode === 'knockout_bo3') {
        el('matchClockPill').textContent = `Round ${match.roundNumber} · 👑 ${me.crowns}/${C.KO_WINS_NEEDED}`;
      } else {
        el('matchClockPill').textContent = `⏱ ${formatClock(match.timerRemaining)}`;
      }
      el('matchClockPill').classList.toggle('sunset-clock', !!match.sunsetFever);

      // Final 45-Second Sunset Fever sky & Starlight Zone glow
      if (el('appShell')) {
        el('appShell').classList.toggle('sunset-fever', !!match.sunsetFever);
        el('appShell').classList.toggle('starlight-zone', isCoop && (match.starlightZoneTimer || 0) > 0);
      }
      // Never allow Co-op Boss Starlight Zone toast to linger in Versus / Heart Rescue / Classic Knockout matches
      if (!isCoop) {
        const stack = el('toastStack');
        if (stack && stack.children.length) {
          Array.from(stack.children).forEach((node) => {
            if (/Starlight Zone|Boss/i.test(node.textContent || '')) {
              if (node._dismissTimer) clearTimeout(node._dismissTimer);
              node.remove();
            }
          });
        }
      }
      const ribbon = el('sunsetRibbon');
      if (ribbon) {
        const showRibbon = (match.sunsetBannerTimer || 0) > 0;
        ribbon.classList.toggle('hidden', !showRibbon);
        if (showRibbon) {
          ribbon.textContent = match.pureClassic ? '🌅 Sunset Fever!' : '🌅 Sunset Fever! Double Coins!';
        }
      }

      // Optional 30s Party Event Ribbon (non-blocking, cleanly below rival names)
      const partyRib = el('partyEventRibbon');
      if (partyRib) {
        const ev = match.activePartyEvent;
        partyRib.classList.toggle('hidden', !ev);
        if (ev) {
          partyRib.textContent = `${ev.icon} ${ev.title} ${ev.desc} (${Math.ceil(ev.timer)}s)`;
        }
      }

      // Non-blocking Heart Rescue / Team Rescue banner neatly pinned to top edge of board
      const rescueEl = el('rescueBanner');
      if (rescueEl) {
        const showRescue = (me.rescueFlashTimer || 0) > 0;
        rescueEl.classList.toggle('hidden', !showRescue);
        if (showRescue) {
          rescueEl.textContent = isCoop ? '💛 Team Rescue!' : '💛 Fresh start!';
        }
      }

      // Snappy "3 · 2 · 1 · GO!" Start Countdown
      const cdEl = el('countdownOverlay');
      const cdText = el('countdownText');
      if (cdEl && cdText) {
        const cd = match.countdownTimer || 0;
        if (cd > 0) {
          cdEl.classList.remove('hidden');
          if (cd > 1.75) cdText.textContent = '3';
          else if (cd > 1.1) cdText.textContent = '2';
          else if (cd > 0.4) cdText.textContent = '1';
          else cdText.textContent = 'GO!';
          cdText.classList.toggle('is-go', cd <= 0.4);
        } else {
          cdEl.classList.add('hidden');
        }
      }

      // Strategy Pill (3-4P)
      const stratBtn = el('targetStrategyBtn');
      if (stratBtn && match.players.length >= 3) {
        if (me.manualTargetId) {
          const mt = M.getPlayer(match, me.manualTargetId);
          stratBtn.textContent = mt && !mt.ko ? `🎯 ${mt.name}` : `🎯 ${(C.TARGET_MODE_LABELS && C.TARGET_MODE_LABELS[me.targetMode]) || 'Leader'}`;
        } else {
          stratBtn.textContent = `🎯 ${(C.TARGET_MODE_LABELS && C.TARGET_MODE_LABELS[me.targetMode]) || 'Leader'}`;
        }
      }

      // Self stats
      const myHearts = isCoop ? `💛×${match.teamHearts || 0}` : renderHearts(me, match.mode);
      el('portraitSelfHearts').textContent = myHearts;
      el('portraitSelfStars').textContent = isCoop
        ? `⚔️ ${me.bossDamage || 0}`
        : (match.mode === 'knockout_bo3' ? `📊 ${me.board.linesClearedTotal}L` : `⭐ ${me.starPoints}`);
      el('desktopSelfHearts').textContent = myHearts;
      el('desktopSelfStars').textContent = isCoop ? `⚔️ ${me.bossDamage || 0} dmg` : `⭐ ${me.starPoints}`;
      function formatLines(n) {
        const count = Math.max(0, Math.floor(n || 0));
        return count === 1 ? '1 line' : `${count} lines`;
      }

      const skillRows = me.board.skillLinesCleared || 0;
      const totalRows = me.board.linesClearedTotal || 0;
      const naturalRows = Math.max(0, totalRows - skillRows);
      el('desktopSelfLines').textContent = skillRows > 0
        ? `${formatLines(totalRows)} (${naturalRows} + ${skillRows}✨)`
        : formatLines(totalRows);

      // Supporter overlay + 5-Tap Cheer Spark HUD
      el('supporterOverlay').classList.toggle('hidden', !me.isSupporter);
      if (me.isSupporter) {
        let target = me.cheerTargetId ? M.getPlayer(match, me.cheerTargetId) : null;
        if (!target || target.ko) {
          target = M.getDefaultCheerTarget ? M.getDefaultCheerTarget(match, me) : M.getStandingPlayers(match)[0];
          if (target) me.cheerTargetId = target.id;
        }
        const ctBtn = el('cheerTargetBtn');
        if (ctBtn) {
          const isPartnerTarget = !!(target && match.isTeams && me.teamId && target.teamId === me.teamId);
          ctBtn.textContent = target
            ? `📣 Cheering: ${target.name}${isPartnerTarget ? ' (Partner)' : ''}`
            : '📣 Cheering: Family';
        }
        const spBtn = el('cheerSparkBtn');
        if (spBtn) {
          const cd = Math.ceil(me.supporterSparkCooldown || 0);
          const cnt = me.cheerSparkCount || 0;
          spBtn.disabled = cd > 0 || !target;
          spBtn.textContent = cd > 0 ? `✨ Sparking… (${cd}s)` : `⚡ Cheer Spark (${cnt}/5)`;
        }
      }

      // Round transition banner
      if (match.status === 'round_over') {
        const rw = M.getPlayer(match, match.lastRoundWinnerId);
        el('roundBannerText').textContent = `👑 ${rw ? rw.name : 'Winner'} wins Round ${match.roundNumber}!`;
        el('roundBanner').classList.remove('hidden');
      } else {
        el('roundBanner').classList.add('hidden');
      }

      // Action strip & Skill buttons updates
      if (!match.pureClassic) {
        el('coinCount').textContent = String(me.coins);
        const pouchEl = el('coinPouch');
        if (pouchEl) pouchEl.classList.toggle('coin-bounce', (me.coinBounceTimer || 0) > 0);

        for (let i = 0; i < 2; i++) {
          const slot = me.trickSlots[i];
          const btn = trickSlotEls[i];
          if (!slot || !btn) continue;
          const tr = C.TRICKS[slot.trickId];
          if (!tr) continue;
          const cost = M.getTrickCost(match, tr.id);
          const canBuy = slot.cooldown <= 0 && me.coins >= cost && !me.ko && match.status === 'playing';
          const activeBossName = (isCoop && match.boss && match.boss.name) ? match.boss.name : 'the Boss';
          const dispName = isCoop ? (tr.bossName || tr.name) : tr.name;
          const dispShort = isCoop ? (tr.bossShortName || tr.shortName) : tr.shortName;
          const rawDesc = isCoop ? (tr.bossDesc || tr.desc) : tr.desc;
          const dispDesc = isCoop ? rawDesc.replace(/\bthe Boss\b/g, activeBossName) : rawDesc;
          const sig = `${tr.id}|${cost}|${canBuy ? 1 : 0}|${slot.cooldown > 0 ? 1 : 0}|${cost < tr.cost ? 1 : 0}|${dispShort}`;
          if (btn._lastSig !== sig) {
            btn._lastSig = sig;
            btn.dataset.trickId = tr.id;
            btn.title = `${dispName} (${cost} coins): ${dispDesc}`;
            btn.classList.toggle('affordable', canBuy);
            btn.classList.toggle('cooling', slot.cooldown > 0);
            btn.classList.toggle('discounted', cost < tr.cost);
            if (btn._iconEl) btn._iconEl.textContent = tr.icon;
            if (btn._nameEl) btn._nameEl.textContent = dispShort;
            if (btn._costEl) btn._costEl.textContent = String(cost);
          }
          if (btn._barEl) {
            const pct = Math.max(0, Math.min(100, ((slot.rotateTimer != null ? slot.rotateTimer : C.TRICK_ROTATE_SEC) / C.TRICK_ROTATE_SEC) * 100));
            const pctStr = `${Math.round(pct)}%`;
            if (btn._lastPct !== pctStr) {
              btn._lastPct = pctStr;
              btn._barEl.style.width = pctStr;
            }
          }
          if ((slot.rotateSeq || 0) !== lastTrickSeqs[i]) {
            lastTrickSeqs[i] = slot.rotateSeq || 0;
            btn.classList.remove('trick-flip-pop');
            requestAnimationFrame(() => btn.classList.add('trick-flip-pop'));
          }
        }

        for (let i = 0; i < 2; i++) {
          const sk = C.SKILLS[me.skills[i]];
          const btn = skillBtnEls[i];
          if (!sk || !btn) continue;
          const cd = Math.max(0, me.skillCooldowns[i] || 0);
          const maxCd = C.getSkillCooldownSec ? C.getSkillCooldownSec(sk.id) : (sk.cooldownSec || C.SKILL_COOLDOWN_SEC);
          const isPassive = !!sk.passive;
          const isArmed = isPassive && !!me.board.bubbleShield && cd <= 0;
          const ready = cd <= 0 && !me.ko && match.status === 'playing';
          btn.classList.toggle('ready', ready);
          btn.classList.toggle('cooling', cd > 0);
          btn.classList.toggle('skill-passive', isPassive);
          btn.classList.toggle('shield-armed', isArmed);
          btn.classList.toggle('shield-pulse', isPassive && (me.board.bubblePulseTimer || 0) > 0);
          const sweep = btn.querySelector('.skill-sweep');
          if (sweep) {
            const deg = Math.round((cd / Math.max(1, maxCd)) * 360);
            sweep.style.setProperty('--sweep-deg', `${deg}deg`);
          }
          const badge = btn.querySelector('.skill-cd-badge');
          if (badge) {
            if (cd > 0) {
              badge.textContent = `${Math.ceil(cd)}s`;
            } else if (isPassive) {
              badge.textContent = (me.board.bubblePulseTimer || 0) > 0 ? 'AUTO!' : 'ARMED';
            } else {
              badge.textContent = 'READY';
            }
          }
        }
      }

      // Edge-warning flash on incoming attack
      const edgeEl = el('edgeWarningFlash');
      if (edgeEl) edgeEl.classList.toggle('active', (me.edgeFlashTimer || 0) > 0);

      // Render animated Storybook Arena backdrop, main board, NEXT, HOLD, Pet
      if (R.beginRenderFrame) R.beginRenderFrame();
      R.renderMeadowBackdrop(el('meadowBackdropCanvas'), timeSec, !!(reducedMotionQuery && reducedMotionQuery.matches), !!match.sunsetFever, match.arena);
      R.renderMainBoard(el('mainBoardCanvas'), me, assets, timeSec, { screenShake: match.screenShake !== false, arenaId: match.arena });
      R.renderNextQueue(el('nextQueueCanvas'), me, timeSec, assets);
      R.renderHoldPiece(el('portraitHoldCanvas'), me.board.holdType);
      R.renderHoldPiece(el('desktopHoldCanvas'), me.board.holdType);
      R.renderPetStage(el('petStageCanvas'), me, assets, timeSec);

      // Update Pet Ultimate Charge Bar
      const petDef = C.PETS[me.petId] || C.PETS.sparky;
      const ultDef = petDef.ultimate || { icon: '🔥', name: 'Ultimate', desc: '' };
      const ultBtn = el('petUltBtn');
      const ultFill = el('petUltFill');
      const ultText = el('petUltText');
      const petWrap = el('petStageWrap');
      const showUlt = !match.pureClassic && !me.ko;
      const ultMax = C.PET_ULT_MAX || 100;
      const ultPct = Math.max(0, Math.min(100, ((me.petUltMeter || 0) / ultMax) * 100));
      const ultReady = ultPct >= 100 || !!match.isSkillLab;
      if (ultBtn) {
        ultBtn.classList.toggle('hidden', !showUlt);
        ultBtn.classList.toggle('is-ready', showUlt && ultReady);
        ultBtn.title = `${ultDef.icon} ${ultDef.name} [R]: ${ultDef.desc || ''}`;
      }
      if (ultFill) ultFill.style.width = `${ultPct.toFixed(0)}%`;
      if (ultText) {
        ultText.textContent = ultReady ? `${ultDef.icon} TAP ULT!` : `${ultDef.icon} ${Math.floor(ultPct)}%`;
      }
      if (petWrap) petWrap.classList.toggle('ult-ready', showUlt && ultReady);

      // Update Call for Help (SOS) button in Co-op Boss & 2v2 Teams
      const showSos = (isCoop || !!match.isTeams) && !match.pureClassic && !match.isSkillLab && !me.ko;
      const sosActive = (me.sosTimer || 0) > 0;
      const sosCd = Math.ceil(me.sosCooldown || 0);
      ['portraitSosBtn', 'desktopSosBtn'].forEach((btnId) => {
        const btn = el(btnId);
        if (!btn) return;
        btn.classList.toggle('hidden', !showSos);
        if (!showSos) return;
        btn.classList.toggle('is-active', sosActive);
        btn.classList.toggle('cooling', !sosActive && sosCd > 0);
        if (sosActive) {
          btn.textContent = btnId === 'desktopSosBtn' ? `🆘 Calling! (${Math.ceil(me.sosTimer)}s)` : '🆘 Calling!';
        } else if (sosCd > 0) {
          btn.textContent = btnId === 'desktopSosBtn' ? `🆘 Help (${sosCd}s)` : `🆘 ${sosCd}s`;
        } else {
          btn.textContent = btnId === 'desktopSosBtn' ? '🆘 Call for Help [H]' : '🆘 Help!';
        }
      });

      // Update Co-op Boss Banner OR Versus Rivals
      if (isCoop && match.boss) {
        const boss = match.boss;
        const bCfg = C.BOSS_CONFIG[boss.bossId || 'slime_king'] || C.BOSS_CONFIG.slime_king;
        const bossNameEl = el('bossName') || (el('bossBanner') ? el('bossBanner').querySelector('.boss-name') : null);
        if (bossNameEl) {
          bossNameEl.textContent = `${bCfg.badge || '👑'} ${boss.name || bCfg.name}`;
        }
        const spriteImg = el('bossSpriteImg');
        const spriteWrap = el('bossSpriteWrap');
        const speechEl = el('bossSpeechBubble');
        const isHit = (boss.hitTimer || 0) > 0;
        const isAttacking = !isHit && (boss.attackPoseTimer || 0) > 0;
        const isTelegraphing = !isHit && !isAttacking && (boss.telegraphTimer || 0) > 0;
        if (spriteImg) {
          const wantSrc = isHit
            ? (bCfg.hitSrc || bCfg.idleSrc)
            : (isAttacking
              ? (bCfg.attackSrc || bCfg.idleSrc)
              : bCfg.idleSrc);
          if (spriteImg.dataset.bossWantSrc !== wantSrc) {
            spriteImg.dataset.bossWantSrc = wantSrc;
            spriteImg.alt = boss.name || bCfg.name;
            spriteImg.onerror = () => {
              if (spriteImg.dataset.fallbackApplied === wantSrc) return;
              spriteImg.dataset.fallbackApplied = wantSrc;
              spriteImg.src = buildFallbackBossDataUrl(boss.bossId || 'slime_king', isAttacking ? 'attack' : 'idle');
            };
            spriteImg.setAttribute('src', wantSrc);
          }
        }
        if (spriteWrap) {
          const hitParity = (boss.hitSeq || 0) % 2 === 0;
          spriteWrap.classList.toggle('boss-hit-wobble', isHit && hitParity);
          spriteWrap.classList.toggle('boss-hit-wobble-b', isHit && !hitParity);
          spriteWrap.classList.toggle('boss-attack-lunge', isAttacking);
          spriteWrap.classList.toggle('boss-telegraphing', isTelegraphing);
          spriteWrap.classList.toggle('boss-enraged', !!boss.enraged && !boss.defeated);
          spriteWrap.classList.toggle('boss-defeated', !!boss.defeated);
        }
        const hpTrack = el('bossHpFill') ? el('bossHpFill').parentElement : null;
        if (hpTrack) {
          hpTrack.classList.toggle('hp-hit-flash', (boss.impactFlashTimer || 0) > 0);
        }
        if (speechEl) {
          const showBubble = (boss.bubbleTimer || 0) > 0 && !!boss.bubbleText && !boss.defeated;
          speechEl.classList.toggle('hidden', !showBubble);
          if (showBubble) speechEl.textContent = boss.bubbleText;
        }
        const hpPct = Math.max(0, Math.min(100, (boss.hp / Math.max(1, boss.maxHp)) * 100));
        if (el('bossHpFill')) el('bossHpFill').style.width = `${hpPct.toFixed(1)}%`;
        if (el('bossHpText')) el('bossHpText').textContent = `HP ${boss.hp} / ${boss.maxHp}`;

        const atkPill = el('bossAttackPill');
        if (atkPill) {
          if (boss.telegraphTimer > 0) {
            const moveName = (boss.nextMove && boss.nextMove.name) || 'Boss Attack!';
            const need = Math.max(1, boss.attackCounterNeed - boss.attackCounterProgress);
            atkPill.textContent = `⚠️ ${moveName} · ${need}L!`;
            atkPill.title = `${moveName} Clear ${need} ${need === 1 ? 'line' : 'lines'} to counter!`;
            atkPill.classList.add('telegraphing');
          } else {
            atkPill.textContent = `⏳ ${Math.ceil(boss.attackTimer)}s`;
            atkPill.title = '';
            atkPill.classList.remove('telegraphing');
          }
        }

        const thEl = el('bossTeamHearts');
        if (thEl) {
          const full = '💛'.repeat(Math.max(0, match.teamHearts || 0));
          const empty = '🤍'.repeat(Math.max(0, (match.teamHeartsMax || 0) - (match.teamHearts || 0)));
          thEl.textContent = full + empty;
        }

        const slFill = el('starlightMeterFill');
        const slText = el('starlightMeterText');
        const inZone = (match.starlightZoneTimer || 0) > 0;
        const slPct = inZone
          ? Math.max(0, Math.min(100, (match.starlightZoneTimer / C.BOSS_CONFIG.slime_king.starlightBurstSec) * 100))
          : Math.max(0, Math.min(100, ((match.starlightMeter || 0) / C.BOSS_CONFIG.slime_king.starlightMax) * 100));
        if (slFill) {
          slFill.style.width = `${slPct.toFixed(1)}%`;
          slFill.classList.toggle('zone-active', inZone);
        }
        if (slText) {
          slText.textContent = inZone ? `🌟 x2 DMG (${Math.ceil(match.starlightZoneTimer)}s)` : `🌟 ${Math.round(slPct)}%`;
        }

        let tmIdx = 0;
        rivalCanvases.forEach((entry, pid) => {
          const tm = M.getPlayer(match, pid);
          if (!tm) return;
          entry.card.classList.toggle('is-ko', !!tm.ko);
          const tmSos = (tm.sosTimer || 0) > 0 && !tm.ko;
          entry.card.classList.toggle('is-sos', tmSos);
          if (entry.tossBtn) {
            const cd = Math.ceil(me.rescueSkillCooldown || 0);
            const hide = match.pureClassic || !!tm.ko || !!me.ko;
            entry.tossBtn.classList.toggle('hidden', hide);
            if (!hide) {
              const ready = cd <= 0;
              entry.tossBtn.classList.toggle('can-afford', ready);
              entry.tossBtn.classList.toggle('cooling', !ready);
              entry.tossBtn.classList.toggle('is-sos-urgent', ready && tmSos);
              entry.tossBtn.textContent = cd > 0 ? `💖${cd}s` : (tmSos ? '🆘SAVE' : '💖Save');
            }
          }
          R.renderRivalBoard(entry.canvas, tm, timeSec, tmIdx++);
        });
      } else {
        // Render rivals & target badge + Star Crown bounty + cheeky hit shake
        const targetId = M.resolveTargetId(match, localId);
        const showTargetBadge = match.players.length >= 3;
        let rvIdx = 0;
        rivalCanvases.forEach((entry, pid) => {
          const rv = M.getPlayer(match, pid);
          if (!rv) return;
          const danger = B.getDangerLevel(rv.board);
          const isTargeted = showTargetBadge && pid === targetId && !rv.ko;
          entry.card.classList.remove('danger-green', 'danger-amber', 'danger-red');
          entry.card.classList.add(`danger-${danger}`);
          entry.card.classList.toggle('is-ko', !!rv.ko);
          entry.card.classList.toggle('is-targeted', isTargeted);
          entry.card.classList.toggle('hit-shake', (rv.hitShakeTimer || 0) > 0);
          entry.heartsEl.textContent = renderHearts(rv, match.mode);
          entry.pointsEl.textContent = match.mode === 'knockout_bo3'
            ? (rv.board.linesClearedTotal === 1 ? '1 line' : `${rv.board.linesClearedTotal} lines`)
            : `⭐ ${rv.starPoints} · ${rv.board.linesClearedTotal}L`;
          entry.targetBadge.classList.toggle('hidden', !isTargeted);
          if (entry.crownBadge) {
            entry.crownBadge.classList.toggle('hidden', match.pureClassic || !rv.hasStarCrown || !!rv.ko);
          }
          const rvSos = (rv.sosTimer || 0) > 0 && !rv.ko;
          entry.card.classList.toggle('is-sos', rvSos);
          if (entry.tossBtn) {
            const cd = Math.ceil(me.rescueSkillCooldown || 0);
            const hide = match.pureClassic || !!rv.ko || !!me.ko;
            entry.tossBtn.classList.toggle('hidden', hide);
            if (!hide) {
              const ready = cd <= 0;
              entry.tossBtn.classList.toggle('can-afford', ready);
              entry.tossBtn.classList.toggle('cooling', !ready);
              entry.tossBtn.classList.toggle('is-sos-urgent', ready && rvSos);
              entry.tossBtn.textContent = cd > 0 ? `💖 ${cd}s` : (rvSos ? '🆘 SAVE!' : '💖 Save');
            }
          }
          R.renderRivalBoard(entry.canvas, rv, timeSec, rvIdx++);
        });
      }

      // Render curved flying spell arcs, impact bursts, flying gold coins & Boss FX across arena overlay
      const hasSpellFx = Boolean(
        (match.spellArcs && match.spellArcs.length) ||
        (match.impactBursts && match.impactBursts.length) ||
        (match.flyingCoins && match.flyingCoins.length) ||
        (match.bossDamagePopups && match.bossDamagePopups.length) ||
        (match.bossSplashParticles && match.bossSplashParticles.length) ||
        (match.boss && (match.boss.impactFlashTimer || 0) > 0) ||
        (match.victoryConfetti && match.victoryConfetti.length)
      );
      const anchors = hasSpellFx ? computeSpellAnchors(localId) : null;
      R.renderSpellArcs(el('spellOverlayCanvas'), match.spellArcs, match.impactBursts, match.flyingCoins, anchors, timeSec, {
        bossDamagePopups: match.bossDamagePopups,
        bossSplashParticles: match.bossSplashParticles,
        bossImpactFlash: match.boss ? (match.boss.impactFlashTimer || 0) : 0,
        victoryConfetti: match.victoryConfetti,
        assets,
      });
      R.renderSkillCutIn(el('cutInCanvas'), match, localId, assets, timeSec);
    }

    function computeSpellAnchors(localId) {
      if (cachedAnchors && cachedAnchorsLocalId === localId) return cachedAnchors;
      const overlay = el('spellOverlayCanvas');
      if (!overlay) return {};
      const base = overlay.getBoundingClientRect();
      if (base.width <= 1 || base.height <= 1) return {};
      const map = {};
      const petEl = el('petStageWrap');
      if (petEl) {
        const r = petEl.getBoundingClientRect();
        map[localId] = { x: r.left - base.left + r.width / 2, y: r.top - base.top + r.height * 0.45 };
      }
      const boardEl = el('mainBoardCanvas');
      if (boardEl) {
        const r = boardEl.getBoundingClientRect();
        map.boardRect = { x: r.left - base.left, y: r.top - base.top, w: r.width, h: r.height };
      }
      const pouchEl = el('coinPouch');
      if (pouchEl) {
        const r = pouchEl.getBoundingClientRect();
        map.coinPouch = { x: r.left - base.left + r.width / 2, y: r.top - base.top + r.height / 2 };
      }
      rivalCanvases.forEach((entry, pid) => {
        const r = entry.card.getBoundingClientRect();
        map[pid] = { x: r.left - base.left + r.width / 2, y: r.top - base.top + r.height / 2 };
      });
      const bossWrap = el('bossSpriteWrap');
      if (bossWrap && !el('bossBanner').classList.contains('hidden')) {
        const r = bossWrap.getBoundingClientRect();
        map.boss = { x: r.left - base.left + r.width / 2, y: r.top - base.top + r.height / 2 };
      }
      const bossHpEl = el('bossHpFill') && el('bossHpFill').parentElement;
      if (bossHpEl && !el('bossBanner').classList.contains('hidden')) {
        const r = bossHpEl.getBoundingClientRect();
        map.bossHp = { x: r.left - base.left + r.width / 2, y: r.top - base.top, right: r.right - base.left, w: r.width, h: r.height };
      }
      cachedAnchors = map;
      cachedAnchorsLocalId = localId;
      return map;
    }

    function wiggleTrickSlot(slotIdx) {
      const btn = trickSlotEls[slotIdx];
      if (!btn) return;
      btn.classList.remove('trick-wiggle');
      void btn.offsetWidth;
      btn.classList.add('trick-wiggle');
    }

    function togglePetStickerPopover(force) {
      const pop = el('petStickerPopover');
      if (!pop) return;
      if (typeof force === 'boolean') pop.classList.toggle('hidden', !force);
      else pop.classList.toggle('hidden');
    }

    function openHowToPlayDialog() {
      const dlg = el('howToPlayDialog');
      if (dlg && !dlg.open) dlg.showModal();
    }

    function closeHowToPlayDialog() {
      const dlg = el('howToPlayDialog');
      if (dlg && dlg.open) dlg.close();
    }

    function openSettingsDialog(inMatch, isLiveMultiplayer, matchMode, pureClassic, isTeams) {
      const dlg = el('settingsDialog');
      if (!dlg) return;
      el('settingsMatchActions').classList.toggle('hidden', !inMatch);
      if (el('restartMatchBtn')) {
        el('restartMatchBtn').classList.toggle('hidden', !inMatch || !!isLiveMultiplayer);
      }
      el('settingsDialogTitle').textContent = (inMatch && !isLiveMultiplayer) ? '⏸ Game Paused' : '⚙️ Comfort & Settings';
      let pauseNote = 'Your comfort controls are saved right on this device.';
      if (inMatch) {
        if (isLiveMultiplayer) {
          pauseNote = matchMode === 'coop_boss'
            ? 'Live Co-op Boss room continues smoothly while you adjust comfort toggles.'
            : (isTeams
              ? 'Live 2v2 Teams room continues smoothly while you adjust comfort toggles.'
              : 'Live Room Code match continues smoothly while you adjust comfort toggles.');
        } else if (matchMode === 'coop_boss') {
          pauseNote = 'Co-op Boss match paused — take your time!';
        } else if (isTeams) {
          pauseNote = '2v2 Teams match paused — take your time!';
        } else if (pureClassic) {
          pauseNote = 'Pure Classic match paused — take your time!';
        } else {
          pauseNote = 'Solo match paused — take your time!';
        }
      }
      el('settingsPauseNote').textContent = pauseNote;
      dlg.classList.toggle('floating-live', !!(inMatch && isLiveMultiplayer));
      if (dlg.open) dlg.close();
      if (inMatch && isLiveMultiplayer) {
        dlg.show();
      } else {
        dlg.showModal();
      }
    }

    function closeSettingsDialog() {
      const dlg = el('settingsDialog');
      if (dlg && dlg.open) dlg.close();
    }

    function clearSunsetTint(arenaId) {
      if (el('appShell')) el('appShell').classList.remove('sunset-fever', 'starlight-zone');
      if (el('sunsetRibbon')) el('sunsetRibbon').classList.add('hidden');
      clearToasts();
      if (el('matchClockPill')) el('matchClockPill').classList.remove('sunset-clock');
      const bg = el('meadowBackdropCanvas');
      if (bg && R && R.renderMeadowBackdrop) {
        R.renderMeadowBackdrop(bg, 0, !!(reducedMotionQuery && reducedMotionQuery.matches), false, arenaId || 'windmill_meadow', true);
      }
    }

    function showVictoryDialog(match, isRoomGuest) {
      const dlg = el('victoryDialog');
      if (!dlg) return;
      // Bug 5: Immediately clear Final 45s Sunset Fever tint when moving to results!
      if (match) match.sunsetFever = false;
      clearSunsetTint(match ? match.arena : 'windmill_meadow');
      const ranked = M.getStandings(match);
      const winner = ranked[0];
      const awards = M.computeMatchAwards ? M.computeMatchAwards(match) : {};
      const matchKey = `${match.seed}_${(match.elapsedSec || 0).toFixed(2)}_${match.finishReason || ''}`;
      if (matchKey !== lastTalliedMatchKey) {
        lastTalliedMatchKey = matchKey;
        if (match.mode === 'coop_boss') {
          if (match.bossVictory) {
            sittingWins.set('Team Boss Wins', (sittingWins.get('Team Boss Wins') || 0) + 1);
          }
        } else if (match.isTeams && match.winningTeamId) {
          const wt = (C.TEAMS && C.TEAMS[match.winningTeamId]) || { name: 'Sun Team' };
          sittingWins.set(wt.name, (sittingWins.get(wt.name) || 0) + 1);
        } else if (winner) {
          sittingWins.set(winner.name, (sittingWins.get(winner.name) || 0) + 1);
        }
      }
      if (match.mode === 'coop_boss') {
        const bossTitle = (match.boss && match.boss.name) || 'Slime King';
        el('victoryTitle').textContent = match.bossVictory ? `🎉 ${bossTitle} Defeated!` : '💛 Nice Try, Team!';
        el('victorySub').textContent = match.bossVictory
          ? `Brilliant teamwork! ${bossTitle} was defeated in ${formatClock(match.elapsedSec)}!`
          : `${bossTitle} wobbled away this time — ready for another go?`;
      } else if (match.isTeams && match.winningTeamId) {
        const wt = (C.TEAMS && C.TEAMS[match.winningTeamId]) || C.TEAMS.sun;
        el('victoryTitle').textContent = `${wt.badge} ${wt.name} Wins!`;
        el('victorySub').textContent = match.finishReason === 'timer'
          ? '2v2 Family Teams · Ranked by combined team Star Points → fewest Hearts lost → lines cleared.'
          : '2v2 Family Team Champions! Brilliant teamwork!';
      } else {
        el('victoryTitle').textContent = winner ? `${winner.name} Wins!` : 'Match Complete!';
        el('victorySub').textContent = match.mode === 'knockout_bo3'
          ? `Classic Knockout (Best of 3) · ${winner ? winner.crowns : 0} Crowns`
          : (match.finishReason === 'timer'
            ? 'Time’s up! Ranked by Star Points → fewest Hearts lost → lines cleared.'
            : 'Heart Rescue Champion! Last star standing!');
      }

      // Ephemeral in-session "Wins This Sitting" pill (purely celebratory, zero carryover!)
      const inner = dlg.querySelector('.victory-inner');
      let tallyEl = el('sittingTallyPill');
      if (!tallyEl && inner) {
        tallyEl = document.createElement('div');
        tallyEl.id = 'sittingTallyPill';
        tallyEl.className = 'sitting-tally-pill';
        const stList = el('victoryStandings');
        if (stList) inner.insertBefore(tallyEl, stList);
      }
      if (tallyEl) {
        if (sittingWins.size > 0) {
          const parts = [];
          sittingWins.forEach((cnt, nm) => parts.push(`${nm} ${cnt}`));
          tallyEl.textContent = `🏆 Wins This Sitting: ${parts.slice(0, 4).join(' · ')}`;
          tallyEl.classList.remove('hidden');
        } else {
          tallyEl.classList.add('hidden');
        }
      }

      const list = el('victoryStandings');
      list.innerHTML = '';
      ranked.forEach((p, idx) => {
        const pet = C.PETS[p.petId] || C.PETS.sparky;
        const aw = awards[p.id];
        const row = document.createElement('div');
        row.className = `standing-row${idx === 0 ? ' winner' : ''}`;
        const totL = p.board.linesClearedTotal || 0;
        const skL = p.board.skillLinesCleared || 0;
        const natL = Math.max(0, totL - skL);
        const lineStatCompact = skL > 0 ? `${totL}L (${natL}+${skL}✨)` : `${totL}L`;
        const lineStatWords = skL > 0
          ? `${totL === 1 ? '1 line' : `${totL} lines`} (${natL} + ${skL}✨)`
          : (totL === 1 ? '1 line' : `${totL} lines`);
        const stat = match.mode === 'coop_boss'
          ? `⚔️ ${p.bossDamage || 0} dmg · 💛 ${p.rescuesUsed || 0} · ${lineStatCompact}`
          : (match.mode === 'knockout_bo3'
            ? `👑 ${p.crowns} · ${lineStatWords}`
            : `⭐ ${p.starPoints} · ${p.hearts}💛 · ${lineStatCompact}`);
        const leftWrap = document.createElement('div');
        leftWrap.className = 'standing-left';
        const leftSpan = document.createElement('span');
        const tBadge = (match.isTeams && p.teamId && C.TEAMS && C.TEAMS[p.teamId]) ? `${C.TEAMS[p.teamId].badge} ` : '';
        leftSpan.textContent = `#${idx + 1} ${tBadge}${pet.badge} ${p.name}`;
        leftWrap.appendChild(leftSpan);
        if (aw) {
          const awPill = document.createElement('span');
          awPill.className = 'award-pill';
          awPill.textContent = `${aw.icon} ${aw.title}`;
          leftWrap.appendChild(awPill);
        }
        const rightSpan = document.createElement('span');
        rightSpan.className = 'standing-stat';
        rightSpan.textContent = stat;
        row.appendChild(leftWrap);
        row.appendChild(rightSpan);
        list.appendChild(row);
      });

      const rematchBtn = el('rematchBtn');
      rematchBtn.disabled = !!isRoomGuest;
      rematchBtn.textContent = isRoomGuest ? 'Waiting for Host Rematch…' : '✨ Play Again!';

      if (!dlg.open) dlg.showModal();
      // Never auto-focus "Play Again!" on Space so players never accidentally skip results!
      if (document.activeElement && typeof document.activeElement.blur === 'function') {
        document.activeElement.blur();
      }
      const titleEl = el('victoryTitle');
      if (titleEl && typeof titleEl.focus === 'function') titleEl.focus();
    }

    function closeVictoryDialog() {
      const dlg = el('victoryDialog');
      if (dlg && dlg.open) dlg.close();
    }

    function openSkillPickerDialog() {
      const dlg = el('skillPickerDialog');
      if (dlg && !dlg.open) dlg.showModal();
    }

    function closeSkillPickerDialog() {
      const dlg = el('skillPickerDialog');
      if (dlg && dlg.open) dlg.close();
    }

    const fallbackBossCache = new Map();
    function buildFallbackBossDataUrl(bossId, pose) {
      const k = `${bossId}_${pose}`;
      if (fallbackBossCache.has(k)) return fallbackBossCache.get(k);
      try {
        const c = document.createElement('canvas');
        c.width = 256;
        c.height = 256;
        const ctx = c.getContext('2d');
        const out = '#4c2b1a';
        ctx.lineWidth = 7;
        ctx.strokeStyle = out;
        ctx.lineJoin = 'round';
        if (bossId === 'frost_yeti') {
          ctx.fillStyle = '#e6f7ff';
          ctx.beginPath();
          ctx.arc(128, 138, 76, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#ff6b7a';
          ctx.fillRect(74, 152, 108, 20);
          ctx.strokeRect(74, 152, 108, 20);
          ctx.fillStyle = '#74d7ff';
          ctx.beginPath();
          ctx.moveTo(96, 66);
          ctx.lineTo(114, 34);
          ctx.lineTo(128, 56);
          ctx.lineTo(142, 34);
          ctx.lineTo(160, 66);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else if (bossId === 'truffle_toad') {
          ctx.fillStyle = '#7ed98b';
          ctx.beginPath();
          ctx.ellipse(128, 156, 72, 62, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#eb5a46';
          ctx.beginPath();
          ctx.ellipse(128, 92, 86, 48, 0, Math.PI, 0);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#fff5dc';
          ctx.beginPath();
          ctx.arc(96, 74, 12, 0, Math.PI * 2);
          ctx.arc(146, 68, 14, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = '#4de6c8';
          ctx.beginPath();
          ctx.arc(128, 144, 76, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.fillStyle = out;
        ctx.beginPath();
        ctx.arc(104, 128, 9, 0, Math.PI * 2);
        ctx.arc(152, 128, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(101, 125, 3, 0, Math.PI * 2);
        ctx.arc(149, 125, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(128, pose === 'attack' ? 148 : 142, 14, 0.1 * Math.PI, 0.9 * Math.PI);
        ctx.stroke();
        const url = c.toDataURL('image/png');
        fallbackBossCache.set(k, url);
        return url;
      } catch (_) {
        return '';
      }
    }

    function showLobbyView(arenaId) {
      closeSettingsDialog();
      closeVictoryDialog();
      closeHowToPlayDialog();
      closeSkillPickerDialog();
      // Bug 5: Clear Sunset Fever tints & backdrop canvas immediately when returning to lobby!
      clearSunsetTint(arenaId || 'windmill_meadow');
      el('matchView').classList.add('hidden');
      el('lobbyView').classList.remove('hidden');
      invalidateLayout();
    }

    return {
      loadPrefs,
      savePrefs,
      applyComfortClasses,
      invalidateLayout,
      clearSunsetTint,
      renderLobby,
      setupMatchDOM,
      updateMatchHUD,
      wiggleTrickSlot,
      togglePetStickerPopover,
      openHowToPlayDialog,
      closeHowToPlayDialog,
      openSkillPickerDialog,
      closeSkillPickerDialog,
      openSettingsDialog,
      closeSettingsDialog,
      showVictoryDialog,
      closeVictoryDialog,
      showLobbyView,
      showToast,
    };
  }

  return { createUI };
});
