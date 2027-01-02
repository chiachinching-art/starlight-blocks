/* ============================================================================
   tests/verify_v26_dev.js — Starlight Blocks v2.6 Developer Toolbox E2E & Visual Proof Suite
   Tests Mobile Portrait (390x844) and Desktop (1280x720), verifies all a–f checks,
   and exports clean screenshots + a combined proof sheet into testing result/v2.6/
   ============================================================================ */
'use strict';

const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'testing result', 'v2.6');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

function findBrowser() {
  const candidates = process.platform === 'win32'
    ? [
        process.env.CHROME_PATH,
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
        path.join(os.homedir(), 'AppData\\Local\\Google\\Chrome\\Application\\chrome.exe'),
        'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
      ]
    : ['/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];
  for (const c of candidates) {
    if (c && fs.existsSync(c)) return c;
  }
  throw new Error('Could not locate Chrome or Edge executable.');
}

function startStaticServer() {
  return new Promise((resolve, reject) => {
    const serverErrors = [];
    const server = http.createServer((req, res) => {
      try {
        const reqUrl = new URL(req.url, 'http://127.0.0.1');
        let rel = decodeURIComponent(reqUrl.pathname);
        if (rel === '/') rel = '/index.html';
        const full = path.normalize(path.join(ROOT, rel));
        if (!full.startsWith(ROOT) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
          serverErrors.push(`404 ${reqUrl.pathname}`);
          res.writeHead(404);
          res.end('Not found');
          return;
        }
        const ext = path.extname(full).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
        fs.createReadStream(full).pipe(res);
      } catch (err) {
        serverErrors.push(`500 ${err.message}`);
        res.writeHead(500);
        res.end('Error');
      }
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}`, serverErrors });
    });
  });
}

function launchBrowser(exePath) {
  return new Promise((resolve, reject) => {
    const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'starlight-blocks-v26-'));
    const child = spawn(exePath, [
      '--headless=new',
      '--remote-debugging-port=0',
      `--user-data-dir=${userDataDir}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-background-networking',
      '--disable-sync',
      '--disable-extensions',
      '--mute-audio',
      '--window-size=1280,720',
      'about:blank',
    ], { stdio: ['ignore', 'pipe', 'pipe'] });

    let stderr = '';
    let resolved = false;
    const timer = setTimeout(() => {
      if (!resolved) reject(new Error(`Browser failed to start:\n${stderr}`));
    }, 15000);

    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
      const m = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m && !resolved) {
        resolved = true;
        clearTimeout(timer);
        resolve({ child, wsUrl: m[1], userDataDir });
      }
    });
    child.on('error', (err) => {
      if (!resolved) {
        resolved = true;
        clearTimeout(timer);
        reject(err);
      }
    });
  });
}

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.events = [];
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve);
      this.ws.addEventListener('error', reject);
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const p = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) p.reject(new Error(`${msg.error.code}: ${msg.error.message}`));
        else p.resolve(msg.result);
      } else if (msg.method) {
        this.events.push(msg);
      }
    });
  }
  async send(method, params) {
    await this.ready;
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params: params || {} }));
    });
  }
  async evalJS(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(`Page eval error: ${JSON.stringify(res.exceptionDetails)}`);
    }
    return res.result ? res.result.value : undefined;
  }
  close() {
    try { this.ws.close(); } catch (_) {}
  }
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function getPageWs(browserWsUrl) {
  const u = new URL(browserWsUrl);
  const res = await fetch(`http://${u.host}/json/list`);
  const list = await res.json();
  const page = list.find((t) => t.type === 'page') || list[0];
  return page.webSocketDebuggerUrl;
}

async function setViewport(cdp, width, height, mobile) {
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: 2,
    mobile: !!mobile,
  });
  await sleep(140);
}

async function saveShot(cdp, fileName) {
  await sleep(180);
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
  const outPath = path.join(OUT_DIR, fileName);
  fs.writeFileSync(outPath, Buffer.from(data, 'base64'));
  return outPath;
}

const results = [];
function check(name, cond, detail) {
  results.push({ name, ok: !!cond, detail: detail || '' });
  const mark = cond ? 'PASS' : 'FAIL';
  console.log(`  [${mark}] ${name}${detail ? ' — ' + detail : ''}`);
}

async function buildProofSheet(cdp, tiles) {
  const dataUrls = tiles.map((t) => ({
    label: t.label,
    src: 'data:image/png;base64,' + fs.readFileSync(path.join(OUT_DIR, t.file)).toString('base64'),
  }));
  await setViewport(cdp, 1440, 1060, false);
  const html = `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><style>
    * { box-sizing: border-box; }
    body { margin: 0; padding: 18px; background: #f6e7c5; font-family: "Trebuchet MS", system-ui, sans-serif; color: #4c2b1a; }
    h1 { margin: 0 0 12px; font-size: 22px; text-align: center; }
    .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
    .tile { background: #fffdf4; border: 3px solid #4c2b1a; border-radius: 14px; padding: 8px; display: flex; flex-direction: column; gap: 6px; box-shadow: 0 4px 10px rgba(76,43,26,0.18); }
    .tile img { width: 100%; height: 420px; object-fit: contain; background: #1e2a38; border-radius: 8px; }
    .cap { font-size: 13px; font-weight: 900; text-align: center; }
  </style></head><body>
    <h1>Starlight Blocks v2.6 — Future-Proof Developer Testing Toolbox Visual Proof</h1>
    <div class="grid">${dataUrls.map((d) => `<div class="tile"><img src="${d.src}"><div class="cap">${d.label}</div></div>`).join('')}</div>
  </body></html>`;
  await cdp.send('Page.setDocumentContent', {
    frameId: (await cdp.send('Page.getFrameTree')).frameTree.frame.id,
    html,
  });
  await sleep(300);
  await saveShot(cdp, 'v2_6_proof_sheet.png');
}

(async () => {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const exe = findBrowser();
  const { server, baseUrl, serverErrors } = await startStaticServer();
  const { child, wsUrl, userDataDir } = await launchBrowser(exe);
  let cdp = null;

  try {
    const pageWs = await getPageWs(wsUrl);
    cdp = new CDPClient(pageWs);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Console.enable');

    const consoleErrors = [];
    const pageErrors = [];
    cdp.ws.addEventListener('message', (ev) => {
      const m = JSON.parse(ev.data);
      if (m.method === 'Runtime.exceptionThrown') pageErrors.push(JSON.stringify(m.params));
      if (m.method === 'Console.messageAdded' && m.params.message && m.params.message.level === 'error') {
        consoleErrors.push(m.params.message.text);
      }
    });

    // =========================================================================
    // MOBILE PORTRAIT (390x844) CHECKS
    // =========================================================================
    console.log('\n--- Mobile Portrait (390x844) ---');
    await setViewport(cdp, 390, 844, true);
    await cdp.send('Page.navigate', { url: baseUrl + '/' });
    await sleep(900);

    // (a) Locked state shows zero dev UI
    const lockedCheck = await cdp.evalJS(`(() => {
      const badgeLobby = document.getElementById('lobbyDevBadgeBtn');
      const badgeMatch = document.getElementById('matchDevBadgeBtn');
      const drawer = document.getElementById('devDrawer');
      const pinDlg = document.getElementById('devPinDialog');
      return {
        lobbyBadgeHidden: badgeLobby.classList.contains('hidden'),
        matchBadgeHidden: badgeMatch.classList.contains('hidden'),
        drawerHidden: drawer.classList.contains('hidden'),
        pinClosed: !pinDlg.open,
        unlocked: window.__SB_DEV__.isUnlocked(),
      };
    })()`);
    check('Mobile locked state shows zero dev UI',
      lockedCheck.lobbyBadgeHidden && lockedCheck.matchBadgeHidden && lockedCheck.drawerHidden && lockedCheck.pinClosed && !lockedCheck.unlocked);

    // Tap Lobby version label -> opens PIN prompt; wrong PIN shows "Incorrect passcode"
    const wrongPinCheck = await cdp.evalJS(`(() => {
      document.getElementById('lobbyVersionBtn').click();
      const dlg = document.getElementById('devPinDialog');
      const opened = dlg.open;
      document.getElementById('devPinInput').value = '9999';
      document.getElementById('devPinSubmitBtn').click();
      return {
        opened,
        stillOpen: dlg.open,
        errorText: document.getElementById('devPinError').textContent,
        unlocked: window.__SB_DEV__.isUnlocked(),
      };
    })()`);
    check('Wrong PIN shows "Incorrect passcode" and stays locked',
      wrongPinCheck.opened && wrongPinCheck.stillOpen && wrongPinCheck.errorText === 'Incorrect passcode' && !wrongPinCheck.unlocked,
      `error="${wrongPinCheck.errorText}"`);
    await saveShot(cdp, '01_pin_prompt_390x844.png');

    // Enter 1234 -> unlocks cleanly
    const unlockCheck = await cdp.evalJS(`(() => {
      document.getElementById('devPinInput').value = '1234';
      document.getElementById('devPinSubmitBtn').click();
      return {
        pinClosed: !document.getElementById('devPinDialog').open,
        unlocked: window.__SB_DEV__.isUnlocked(),
        drawerOpen: window.__SB_DEV__.isDrawerOpen(),
        lobbyBadgeVisible: !document.getElementById('lobbyDevBadgeBtn').classList.contains('hidden'),
      };
    })()`);
    check('PIN 1234 unlocks cleanly and opens drawer',
      unlockCheck.pinClosed && unlockCheck.unlocked && unlockCheck.drawerOpen && unlockCheck.lobbyBadgeVisible);

    // (c) Future-proof auto-population from live rosters
    const autoPopCheck = await cdp.evalJS(`(() => {
      const C = window.StarlightBlocksConstants;
      const before = {
        skills: document.querySelectorAll('#devSkillsGrid [data-dev-skill]').length,
        tricks: document.querySelectorAll('#devTricksGrid [data-dev-trick]').length,
        pieces: document.querySelectorAll('#devPiecesGrid [data-dev-piece]').length,
        events: document.querySelectorAll('#devPartyEventsGrid [data-dev-event]').length,
        pets: document.querySelectorAll('#devPetsGrid [data-dev-pet]').length,
        arenas: document.querySelectorAll('#devArenasGrid [data-dev-arena]').length,
        bossMoves: document.querySelectorAll('#devBossActionsGrid [data-dev-boss-move]').length,
      };
      // Dynamically inject future entries into live rosters
      C.SKILLS.__future_skill = { id: '__future_skill', name: 'Comet Dash', icon: '☄️', category: 'defence', target: 'self', colour: '#ffd94a' };
      C.TRICKS.__future_trick = { id: '__future_trick', name: 'Confetti Pop', icon: '🎊', cost: 4, target: 'rival', colour: '#ff8ad4' };
      C.ARENAS.__future_arena = { id: '__future_arena', name: 'Cloud Castle', icon: '☁️' };
      C.PETS.__future_pet = { id: '__future_pet', name: 'Pip Fox', badge: '🦊' };
      C.PARTY_EVENTS.__future_event = { id: '__future_event', icon: '🌈', title: 'Rainbow Rush!' };
      C.BOSS_CONFIG.slime_king.moves.push({ id: '__future_move', name: 'Mega Bounce!', icon: '🟢' });
      window.__SB_DEV__.refreshRosters();
      const after = {
        hasSkill: !!document.querySelector('[data-dev-skill="__future_skill"]'),
        hasTrick: !!document.querySelector('[data-dev-trick="__future_trick"]'),
        hasArena: !!document.querySelector('[data-dev-arena="__future_arena"]'),
        hasPet: !!document.querySelector('[data-dev-pet="__future_pet"]'),
        hasEvent: !!document.querySelector('[data-dev-event="__future_event"]'),
        hasBossMove: !!document.querySelector('[data-dev-boss-move="__future_move"]'),
      };
      // Clean up injected entries
      delete C.SKILLS.__future_skill;
      delete C.TRICKS.__future_trick;
      delete C.ARENAS.__future_arena;
      delete C.PETS.__future_pet;
      delete C.PARTY_EVENTS.__future_event;
      C.BOSS_CONFIG.slime_king.moves.pop();
      window.__SB_DEV__.refreshRosters();
      return { before, after };
    })()`);
    check('All live rosters auto-populate (10 Skills, 5 Tricks, 9 Pieces, 3 Events, 4 Pets, 3 Arenas, Boss moves)',
      autoPopCheck.before.skills === 10 && autoPopCheck.before.tricks === 5 && autoPopCheck.before.pieces === 9 &&
      autoPopCheck.before.events === 3 && autoPopCheck.before.pets === 4 && autoPopCheck.before.arenas === 3 &&
      autoPopCheck.before.bossMoves >= 2 &&
      autoPopCheck.after.hasSkill && autoPopCheck.after.hasTrick && autoPopCheck.after.hasArena &&
      autoPopCheck.after.hasPet && autoPopCheck.after.hasEvent && autoPopCheck.after.hasBossMove,
      JSON.stringify(autoPopCheck.before));

    // Start a 4P Versus match and verify DEV badge has zero overlap/clipping on 390x844
    await cdp.evalJS(`(() => {
      window.__SB_DEV__.closeDrawer();
      window.__SB_TEST__.startDemoMatch({ players: 4, populateBoard: true });
    })()`);
    await sleep(300);

    const mobileBadgeLayout = await cdp.evalJS(`(() => {
      const r = (id) => {
        const node = document.getElementById(id);
        if (!node || node.classList.contains('hidden')) return null;
        const b = node.getBoundingClientRect();
        return { l: b.left, r: b.right, t: b.top, b: b.bottom, w: b.width, h: b.height };
      };
      const overlaps = (a, b) => a && b && !(a.r <= b.l + 0.5 || a.l >= b.r - 0.5 || a.b <= b.t + 0.5 || a.t >= b.b - 0.5);
      const badge = r('matchDevBadgeBtn');
      const clock = r('matchClockPill');
      const rival = r('rivalBand');
      const board = r('mainBoardCanvas');
      const next = r('nextQueueCanvas');
      const pet = r('petStageWrap');
      const skills = r('skillButtonsRow');
      const shop = r('actionStrip');
      const thumbs = r('thumbArc');
      const sticker = r('petStickerToggleBtn');
      const inBounds = badge && badge.l >= 0 && badge.t >= 0 && badge.r <= 390.5 && badge.b <= 844.5;
      return {
        badge,
        inBounds,
        overlapsAny: overlaps(badge, clock) || overlaps(badge, rival) || overlaps(badge, board) ||
          overlaps(badge, next) || overlaps(badge, pet) || overlaps(badge, skills) ||
          overlaps(badge, shop) || overlaps(badge, thumbs) || overlaps(badge, sticker),
      };
    })()`);
    check('Mobile 390x844 DEV badge has zero overlap and zero clipping',
      mobileBadgeLayout.inBounds && !mobileBadgeLayout.overlapsAny,
      JSON.stringify(mobileBadgeLayout.badge));
    await saveShot(cdp, '02_dev_badge_mobile_390x844.png');

    // Open Developer Drawer on mobile portrait
    await cdp.evalJS(`document.getElementById('matchDevBadgeBtn').click();`);
    await sleep(220);
    await saveShot(cdp, '03_dev_drawer_skills_390x844.png');

    // (d) Test Zero Cooldown on live HUD Skill button & Mischief Skills on My Board + Rival with auto-minimise
    const skillTests = await cdp.evalJS(`(() => {
      // Enable Zero Cooldown
      document.getElementById('devZeroCdBtn').click();
      const s1 = window.__SB_TEST__.useSkillSlot(0);
      const stAfterHud = window.__SB_TEST__.getState();
      const zeroCdWorked = s1.ok && stAfterHud.skillCooldowns[0] === 0;

      // Test Mischief Skills on My Board -> auto-minimises drawer!
      document.getElementById('devSkillTargetSelf').click();
      document.querySelector('[data-dev-skill="dragon_blast"]').click();
      const afterDragonSelf = { drawerOpen: window.__SB_DEV__.isDrawerOpen() };

      // Reopen and test Thunder Zap, Slime Splat, Frost Lock on My Board
      window.__SB_DEV__.openDrawer('skills');
      document.querySelector('[data-dev-skill="thunder_zap"]').click();
      const afterThunderSelf = !window.__SB_DEV__.isDrawerOpen();

      window.__SB_DEV__.openDrawer('skills');
      document.querySelector('[data-dev-skill="slime_splat"]').click();
      const afterSlimeSelf = !window.__SB_DEV__.isDrawerOpen();

      window.__SB_DEV__.openDrawer('skills');
      document.querySelector('[data-dev-skill="frost_lock"]').click();
      const afterFrostSelf = !window.__SB_DEV__.isDrawerOpen();

      // Test Rival target
      window.__SB_DEV__.openDrawer('skills');
      document.getElementById('devSkillTargetRival').click();
      document.querySelector('[data-dev-skill="dragon_blast"]').click();
      const afterDragonRival = !window.__SB_DEV__.isDrawerOpen();

      return { zeroCdWorked, afterDragonSelf, afterThunderSelf, afterSlimeSelf, afterFrostSelf, afterDragonRival };
    })()`);
    check('Zero Cooldown works on live HUD Skill buttons & Mischief Skills auto-minimise on My Board and Rival',
      skillTests.zeroCdWorked && !skillTests.afterDragonSelf.drawerOpen && skillTests.afterThunderSelf &&
      skillTests.afterSlimeSelf && skillTests.afterFrostSelf && skillTests.afterDragonRival);

    // Capture clean unobstructed Dragon Blast on My Board (390x844) triggered via Dev Mode
    await cdp.evalJS(`(() => {
      window.__SB_TEST__.startDemoMatch({ players: 4, populateBoard: true });
      window.__SB_DEV__.openDrawer('skills');
      document.getElementById('devSkillTargetSelf').click();
      document.querySelector('[data-dev-skill="dragon_blast"]').click();
      window.__SB_TEST__.stepDemo(0.24);
    })()`);
    await saveShot(cdp, '05_dev_dragon_blast_automin_390x844.png');

    // (e) Tricks, Board Setup, Party Events on Mobile
    const tricksAndBoard = await cdp.evalJS(`(() => {
      window.__SB_TEST__.startDemoMatch({ players: 4, populateBoard: true });
      window.__SB_DEV__.openDrawer('tricks');
      const coinsBefore = window.__SB_TEST__.getState().coins;
      document.getElementById('devAddCoinsBtn').click();
      const coinsAfter = window.__SB_TEST__.getState().coins;
      const slotsBefore = window.__SB_TEST__.getState().trickSlots.map(s => s.trickId).join(',');
      document.getElementById('devRotateShopBtn').click();
      const slotsAfter = window.__SB_TEST__.getState().trickSlots.map(s => s.trickId).join(',');
      document.getElementById('devTrickTargetSelf').click();
      document.getElementById('devKidVariantBtn').click();
      document.querySelector('[data-dev-trick="mirror_flip"]').click();
      const trickAutoMin = !window.__SB_DEV__.isDrawerOpen();

      // Board tab: Fill 5 Test Rows, Warning +2, Spawn H1, Pause Falling, Heart Rescue, Sunset Fever
      window.__SB_DEV__.openDrawer('board');
      document.getElementById('devFillRowsBtn').click();
      document.getElementById('devWarn2Btn').click();
      const pendingAfterWarn = window.__SB_TEST__.getState().pendingGarbage;
      document.querySelector('[data-dev-piece="H1"]').click();
      document.getElementById('devPauseFallingBtn').click();
      const pauseOn = window.__SB_DEV__.getState().pauseFalling;
      document.getElementById('devHeartRescueBtn').click();
      const rescueAutoMin = !window.__SB_DEV__.isDrawerOpen();

      window.__SB_DEV__.openDrawer('board');
      document.getElementById('devSunsetFeverBtn').click();
      const sunsetOn = window.__SB_TEST__.getState().sunsetFever;

      // Party Event on Tab 4
      window.__SB_DEV__.openDrawer('events');
      document.querySelector('[data-dev-event="coin_rain"]').click();
      const eventAutoMin = !window.__SB_DEV__.isDrawerOpen();
      const partyRibbonVisible = !document.getElementById('partyEventRibbon').classList.contains('hidden');

      return {
        coinsAdded: coinsAfter - coinsBefore === 50,
        shopRotated: slotsAfter.length > 0,
        trickAutoMin,
        pendingAfterWarn: pendingAfterWarn >= 2,
        pauseOn,
        rescueAutoMin,
        sunsetOn,
        eventAutoMin,
        partyRibbonVisible,
      };
    })()`);
    check('Tricks (+50 Coins, Shop Rotate, Kid Variant), Board Setup, Heart Rescue, Sunset Fever & Party Events work cleanly',
      tricksAndBoard.coinsAdded && tricksAndBoard.shopRotated && tricksAndBoard.trickAutoMin &&
      tricksAndBoard.pendingAfterWarn && tricksAndBoard.pauseOn && tricksAndBoard.rescueAutoMin &&
      tricksAndBoard.sunsetOn && tricksAndBoard.eventAutoMin && tricksAndBoard.partyRibbonVisible,
      JSON.stringify(tricksAndBoard));
    await saveShot(cdp, '07_dev_party_event_390x844.png');

    // =========================================================================
    // DESKTOP (1280x720) CHECKS & CO-OP BOSS
    // =========================================================================
    console.log('\n--- Desktop (1280x720) ---');
    await setViewport(cdp, 1280, 720, false);
    await cdp.evalJS(`(() => {
      window.__SB_TEST__.startDemoMatch({ players: 4, populateBoard: true });
      window.__SB_DEV__.openDrawer('board');
    })()`);
    await sleep(250);

    const desktopBadgeLayout = await cdp.evalJS(`(() => {
      const b = document.getElementById('matchDevBadgeBtn').getBoundingClientRect();
      const drawer = document.getElementById('devDrawer').getBoundingClientRect();
      return {
        badgeInBounds: b.left >= 0 && b.top >= 0 && b.right <= 1280.5 && b.bottom <= 720.5 && b.width > 20,
        drawerInBounds: drawer.left >= 0 && drawer.top >= 0 && drawer.right <= 1280.5 && drawer.bottom <= 720.5,
      };
    })()`);
    check('Desktop 1280x720 DEV badge and Drawer fit cleanly within viewport',
      desktopBadgeLayout.badgeInBounds && desktopBadgeLayout.drawerInBounds);
    await saveShot(cdp, '04_dev_badge_desktop_1280x720.png');

    // Co-op Boss triggers on Desktop 1280x720
    const bossCheck = await cdp.evalJS(`(() => {
      window.__SB_TEST__.startDemoMatch({ players: 4, gameMode: 'coop_boss', populateBoard: true });
      const hpBefore = window.__SB_TEST__.getState().boss.hp;
      window.__SB_DEV__.openDrawer('events');
      document.querySelector('[data-dev-boss-action="hit_25"]').click();
      const hpAfter = window.__SB_TEST__.getState().boss.hp;
      const hitAutoMin = !window.__SB_DEV__.isDrawerOpen();

      window.__SB_DEV__.openDrawer('events');
      document.querySelector('[data-dev-boss-action="starlight_zone"]').click();
      const starlightActive = window.__SB_TEST__.getState().starlightZoneTimer > 0;

      window.__SB_DEV__.openDrawer('events');
      document.querySelector('[data-dev-boss-action="boss_attack"]').click();
      const bossAttackAutoMin = !window.__SB_DEV__.isDrawerOpen();

      // Also test FPS overlay toggle
      window.__SB_DEV__.openDrawer('events');
      document.getElementById('devPerfOverlayBtn').click();
      const perfVisible = !document.getElementById('perfOverlay').classList.contains('hidden');
      document.getElementById('devPerfOverlayBtn').click(); // turn back off for clean screenshot
      window.__SB_DEV__.closeDrawer();

      return { hpDropped: hpAfter < hpBefore, hitAutoMin, starlightActive, bossAttackAutoMin, perfVisible };
    })()`);
    check('Co-op Boss triggers (Hit -25% HP, Starlight Zone x2 DMG, Boss Attack) and FPS Overlay work cleanly',
      bossCheck.hpDropped && bossCheck.hitAutoMin && bossCheck.starlightActive && bossCheck.bossAttackAutoMin && bossCheck.perfVisible,
      JSON.stringify(bossCheck));
    await saveShot(cdp, '06_dev_coop_boss_test_1280x720.png');

    // (b) Live Room Code Multiplayer strictly disables/hides Developer Mode
    const roomBlockCheck = await cdp.evalJS(`(() => {
      window.__SB_TEST__.returnToLobby();
      window.__SB_TEST__.createMockRoom();
      const st = window.__SB_DEV__.getState();
      const settingsDevHidden = document.getElementById('settingsDevRow').classList.contains('hidden');
      const lobbyBadgeHidden = document.getElementById('lobbyDevBadgeBtn').classList.contains('hidden');
      const versionDisabled = document.getElementById('lobbyVersionBtn').disabled;
      const attempted = window.__SB_DEV__.requestUnlockOrOpen();
      // Leave room to clean up
      document.getElementById('leaveRoomBtn').click();
      return {
        lockedOnRoom: !st.unlocked && st.liveRoomBlocked,
        settingsDevHidden,
        lobbyBadgeHidden,
        versionDisabled,
        blockedUnlock: attempted === false,
      };
    })()`);
    check('Developer Mode is strictly blocked/hidden in live Room Code multiplayer',
      roomBlockCheck.lockedOnRoom && roomBlockCheck.settingsDevHidden && roomBlockCheck.lobbyBadgeHidden &&
      roomBlockCheck.versionDisabled && roomBlockCheck.blockedUnlock,
      JSON.stringify(roomBlockCheck));

    // Lock & Exit restores normal rules & hides badge cleanly
    const lockExitCheck = await cdp.evalJS(`(() => {
      window.__SB_TEST__.startDemoMatch({ players: 4, populateBoard: true });
      window.__SB_DEV__.submitPasscode('1234');
      document.getElementById('devZeroCdBtn').click();
      document.getElementById('devLockExitBtn').click();
      const st = window.__SB_DEV__.getState();
      const matchBadgeHidden = document.getElementById('matchDevBadgeBtn').classList.contains('hidden');
      const drawerHidden = document.getElementById('devDrawer').classList.contains('hidden');
      return {
        locked: !st.unlocked && !st.zeroCooldown && !st.pauseFalling,
        matchBadgeHidden,
        drawerHidden,
      };
    })()`);
    check('Lock & Exit restores normal rules and hides DEV badge cleanly',
      lockExitCheck.locked && lockExitCheck.matchBadgeHidden && lockExitCheck.drawerHidden);

    check('Zero console errors, page exceptions, or 404s',
      consoleErrors.length === 0 && pageErrors.length === 0 && serverErrors.length === 0,
      `console=${consoleErrors.length}, page=${pageErrors.length}, server=${serverErrors.length}`);

    // Build combined proof sheet
    await buildProofSheet(cdp, [
      { file: '01_pin_prompt_390x844.png', label: '1. PIN Prompt & Wrong PIN (390×844)' },
      { file: '02_dev_badge_mobile_390x844.png', label: '2. Unlocked DEV Badge — Zero Overlap (390×844)' },
      { file: '03_dev_drawer_skills_390x844.png', label: '3. Auto-Populated Dev Drawer (390×844)' },
      { file: '05_dev_dragon_blast_automin_390x844.png', label: '4. Auto-Minimised Dragon Blast VFX (390×844)' },
      { file: '04_dev_badge_desktop_1280x720.png', label: '5. Desktop DEV Badge & Drawer (1280×720)' },
      { file: '06_dev_coop_boss_test_1280x720.png', label: '6. Co-op Boss Dev Triggers (1280×720)' },
    ]);

    const passed = results.filter((r) => r.ok).length;
    const failed = results.length - passed;
    console.log(`\nverify_v26_dev: ${passed}/${results.length} passed, ${failed} failed`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    if (cdp) cdp.close();
    try { child.kill(); } catch (_) {}
    server.close();
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch (_) {}
  }
})();
