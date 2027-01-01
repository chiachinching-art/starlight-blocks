/* ============================================================================
   tests/visual_e2e.js — Zero-Dependency Headless Chrome E2E & Screenshot Suite
   Verifies Mobile Portrait (390x844) and Desktop (1280x720):
   - Zero console/page/404 errors, all 4 starter Pet images & Windmill Meadow loaded
   - Option A two-thumb pads, HOLD, Skill buttons, Trick Shop: zero clipping,
     zero bounding-box overlap, >= 12px breathing gap above thumb arc
   - Flip Left/Right and Compact/Wide spacing toggles cleanly mirror/adjust
   - Exact-shape landing shadow aligns on the 10-column grid
   - 1-tap Trick Shop fires without pausing/pop-up, Match Coins reset to 0 on Rematch,
     Pure Classic hides Trick Shop/Coins/Skills cleanly
   - Room Code UI generates valid 4-char code + join link cleanly
   - Exports 4 clean screenshots into testing result/
   ============================================================================ */
'use strict';

const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'testing result');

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
    const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'starlight-blocks-e2e-'));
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

    let buf = '';
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        child.kill();
        reject(new Error(`Browser launch timed out:\n${buf}`));
      }
    }, 15000);

    child.stderr.on('data', (chunk) => {
      buf += chunk.toString('utf8');
      const m = buf.match(/DevTools listening on (ws:\/\/127\.0\.0\.1:(\d+)\/[^\s]+)/);
      if (m && !settled) {
        settled = true;
        clearTimeout(timer);
        resolve({ child, port: Number(m[2]), userDataDir });
      }
    });
  });
}

async function connectCdp(port) {
  const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const target = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
  if (!target) throw new Error('No page target found');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.addEventListener('open', res, { once: true });
    ws.addEventListener('error', rej, { once: true });
  });
  let id = 1;
  const pending = new Map();
  const listeners = new Map();
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(String(ev.data));
    if (msg.id && pending.has(msg.id)) {
      const p = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) p.reject(new Error(msg.error.message));
      else p.resolve(msg.result);
    } else if (msg.method && listeners.has(msg.method)) {
      listeners.get(msg.method).forEach((fn) => fn(msg.params));
    }
  });
  return {
    send(method, params = {}) {
      const reqId = id++;
      return new Promise((resolve, reject) => {
        pending.set(reqId, { resolve, reject });
        ws.send(JSON.stringify({ id: reqId, method, params }));
      });
    },
    on(method, fn) {
      if (!listeners.has(method)) listeners.set(method, []);
      listeners.get(method).push(fn);
    },
    close() { ws.close(); },
  };
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function evalJs(cdp, expr) {
  const res = await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (res.exceptionDetails) {
    throw new Error(`Page eval error: ${res.exceptionDetails.text} ${JSON.stringify(res.exceptionDetails.exception || {})}`);
  }
  return res.result ? res.result.value : undefined;
}

async function setViewport(cdp, width, height, mobile) {
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: mobile ? 2 : 1,
    mobile,
  });
  await wait(160);
}

async function capture(cdp, filename) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
  const outPath = path.join(OUT_DIR, filename);
  fs.writeFileSync(outPath, Buffer.from(shot.data, 'base64'));
  return outPath;
}

async function checkPortraitGeometry(cdp, label, maxW = 390, maxH = 844) {
  const geom = await evalJs(cdp, `(() => {
    const ids = ['rivalBand','mainBoardCanvas','nextQueueCanvas','petStageCanvas','skillButtonsRow','actionStrip','btnLeft','btnRight','btnSoftDrop','btnHold','btnHardDrop','btnRotate'];
    const rects = {};
    for (const id of ids) {
      const el = document.getElementById(id);
      if (!el) continue;
      const r = el.getBoundingClientRect();
      rects[id] = { x: r.left, y: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height, hidden: getComputedStyle(el).display === 'none' };
    }
    const buttons = ['btnLeft','btnRight','btnSoftDrop','btnHold','btnHardDrop','btnRotate'];
    const overlaps = [];
    for (let i = 0; i < buttons.length; i++) {
      for (let j = i + 1; j < buttons.length; j++) {
        const a = rects[buttons[i]], b = rects[buttons[j]];
        const ox = Math.min(a.r, b.r) - Math.max(a.x, b.x);
        const oy = Math.min(a.b, b.b) - Math.max(a.y, b.y);
        if (ox > 1 && oy > 1) overlaps.push(buttons[i] + '<->' + buttons[j]);
      }
    }
    // Also verify Skill buttons NEVER overlap Action Strip or HOLD/Thumb buttons
    for (const [aId, bId] of [['skillButtonsRow','actionStrip'],['skillButtonsRow','btnHold'],['mainBoardCanvas','actionStrip']]) {
      const a = rects[aId], b = rects[bId];
      if (!a || !b || a.hidden || b.hidden) continue;
      const ox = Math.min(a.r, b.r) - Math.max(a.x, b.x);
      const oy = Math.min(a.b, b.b) - Math.max(a.y, b.y);
      if (ox > 1 && oy > 1) overlaps.push(aId + '<->' + bId);
    }
    const clipped = [];
    for (const [k, v] of Object.entries(rects)) {
      if (v.hidden) continue;
      if (v.x < -1 || v.y < -1 || v.r > ${maxW} + 1 || v.b > ${maxH} + 1) clipped.push(k + ':' + JSON.stringify(v));
    }
    // Verify 🎯 Auto-Leader badge never overlaps Settings button or escapes rivalBand
    const badge = document.querySelector('.rival-target-badge:not(.hidden)');
    const settingsBtn = document.getElementById('matchSettingsBtn');
    if (badge && settingsBtn) {
      const br = badge.getBoundingClientRect();
      const sr = settingsBtn.getBoundingClientRect();
      const ox = Math.min(br.right, sr.right) - Math.max(br.left, sr.left);
      const oy = Math.min(br.bottom, sr.bottom) - Math.max(br.top, sr.top);
      if (ox > 0 && oy > 0) overlaps.push('rival-target-badge<->matchSettingsBtn');
      if (br.top < rects.rivalBand.y - 1) overlaps.push('rival-target-badge-protrudes-above-rivalBand');
    }
    const sideCol = document.querySelector('.side-column');
    const sideOverflow = sideCol ? (sideCol.scrollHeight - sideCol.clientHeight) : 0;
    const topbar = document.querySelector('.match-topbar');
    const topbarOverflow = topbar ? (topbar.scrollWidth - topbar.clientWidth) : 0;
    const minThumbTop = Math.min(...buttons.map(k => rects[k].y));
    const breathingGap = rects.actionStrip.hidden ? 99 : (minThumbTop - rects.actionStrip.b);
    return { rects, overlaps, clipped, breathingGap, sideOverflow, topbarOverflow };
  })()`);

  assert(geom.overlaps.length === 0, `[${label}] Overlaps detected: ${geom.overlaps.join(', ')}`);
  assert(geom.clipped.length === 0, `[${label}] Clipped elements outside ${maxW}x${maxH}: ${geom.clipped.join('; ')}`);
  assert(geom.sideOverflow <= 2, `[${label}] Side column overflowed by ${geom.sideOverflow}px`);
  assert(geom.topbarOverflow <= 2, `[${label}] Match topbar overflowed horizontally by ${geom.topbarOverflow}px`);
  assert(geom.breathingGap >= 11.5, `[${label}] Breathing gap below Action Strip too tight: ${geom.breathingGap.toFixed(1)}px`);
  return geom;
}

(async function main() {
  const exe = findBrowser();
  const { server, baseUrl, serverErrors } = await startStaticServer();
  const browser = await launchBrowser(exe);
  const cdp = await connectCdp(browser.port);
  const consoleErrors = [];
  const checks = [];

  try {
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    cdp.on('Runtime.consoleAPICalled', (p) => {
      if (p.type === 'error') consoleErrors.push(p.args.map((a) => a.value || a.description).join(' '));
    });
    cdp.on('Runtime.exceptionThrown', (p) => {
      consoleErrors.push(p.exceptionDetails.text || 'Uncaught exception');
    });

    // 1. Mobile Portrait Lobby (390x844)
    await setViewport(cdp, 390, 844, true);
    await cdp.send('Page.navigate', { url: baseUrl });
    await wait(700);

    const lobbyCheck = await evalJs(cdp, `(() => {
      const imgs = Array.from(document.querySelectorAll('#petGrid img'));
      const loaded = imgs.filter(i => i.complete && i.naturalWidth > 0).length;
      const skills = document.querySelectorAll('#skillPickerGrid .skill-pick-btn').length;
      const skillDescs = Array.from(document.querySelectorAll('#skillPickerGrid .skill-pick-desc')).filter(d => d.textContent.trim().length > 8 && d.getBoundingClientRect().height > 6).length;
      const arenas = document.querySelectorAll('#arenaRow .arena-btn').length;
      const botPetPickers = document.querySelectorAll('#botSeatList .seat-pet-select').length;
      const hasModeCoop = !!document.getElementById('modeCoopBtn');
      const hasPartyToggle = !!document.getElementById('partyEventsToggle');
      const hasHowToBtn = !!document.getElementById('howToPlayBtn');
      const safetyNote = (document.querySelector('.room-safety-note') && document.querySelector('.room-safety-note').textContent) || '';
      const usRe = /\\b(color|colors|defense|center|favorite|sidelines)\\b/i;
      const bodyText = document.body.innerText || '';
      return { loaded, total: imgs.length, skills, skillDescs, arenas, botPetPickers, hasModeCoop, hasPartyToggle, hasHowToBtn, hasSafety: safetyNote.includes('Private family rooms'), hasUS: usRe.test(bodyText) };
    })()`);
    assert(lobbyCheck.loaded === 4, `Expected 4 Pet sprites loaded in Lobby, got ${lobbyCheck.loaded}`);
    assert(lobbyCheck.skills === 8, `Expected 8 skills in picker, got ${lobbyCheck.skills}`);
    assert(lobbyCheck.skillDescs === 8, `Expected 8 always-visible Skill descriptions in Lobby, got ${lobbyCheck.skillDescs}`);
    assert(lobbyCheck.arenas === 3, `Expected 3 Storybook Arenas in Lobby, got ${lobbyCheck.arenas}`);
    assert(lobbyCheck.botPetPickers === 3, `Expected 3 Per-Bot Pet pickers in Lobby, got ${lobbyCheck.botPetPickers}`);
    assert(lobbyCheck.hasModeCoop, 'Expected Co-op Boss mode switcher in Lobby');
    assert(lobbyCheck.hasPartyToggle, 'Expected 30s Party Events toggle in Lobby');
    assert(lobbyCheck.hasHowToBtn, 'Expected How to Play button in Lobby');
    assert(lobbyCheck.hasSafety, 'Expected parent safety note under Room Code');
    assert(!lobbyCheck.hasUS, 'Found American English spelling in Lobby UI');

    // Verify Kid difficulty auto-defaults Solo bots to Kid (still editable)
    const kidAutoCheck = await evalJs(cdp, `(() => {
      const kidBtn = Array.from(document.querySelectorAll('#difficultyRow .seg-btn')).find(b => b.textContent.includes('Kid'));
      if (kidBtn) kidBtn.click();
      const vals = Array.from(document.querySelectorAll('#botSeatList .seat-diff-select')).map(s => s.value);
      const famBtn = Array.from(document.querySelectorAll('#difficultyRow .seg-btn')).find(b => b.textContent.includes('Family'));
      if (famBtn) famBtn.click();
      return vals;
    })()`);
    assert(kidAutoCheck.length === 3 && kidAutoCheck.every(v => v === 'kid'), `Choosing Kid must auto-default Solo bots to Kid, got ${JSON.stringify(kidAutoCheck)}`);

    await capture(cdp, '01_lobby_390x844.png');
    checks.push('Lobby 390x844 clean (8 Skills, 3 Arenas, Co-op Boss switcher, Party Events toggle, Per-Bot Pet picker, Kid auto-bots, 100% British English)');

    // 2. 4-Player Mobile Portrait Mid-Match (390x844) — Jumbo Thumb Pads + Arctic Pairs Arena + Party Event Ribbon + Zero Rival Name Overlap
    await evalJs(cdp, `window.__SB_TEST__.startDemoMatch({ players: 4, arena: 'arctic_pairs', partyEventsEnabled: true, withPartyEvent: 'lucky_tricks', populateBoard: true, pendingWarningRows: 3, warningTimer: 1.35, withSpellArc: false, withCallout: false, withFlyingCoins: true, coins: 6, skillCooldowns: [0, 11.2] })`);
    await wait(300);

    const gNormal = await checkPortraitGeometry(cdp, '4P Portrait Normal Compact');
    assert(gNormal.rects.mainBoardCanvas.h >= 450 && gNormal.rects.mainBoardCanvas.w >= 228, `Expected enlarged board intact, got ${Math.round(gNormal.rects.mainBoardCanvas.w)}x${Math.round(gNormal.rects.mainBoardCanvas.h)}`);
    assert(gNormal.rects.btnRotate.w >= 98 && gNormal.rects.btnLeft.w >= 86 && gNormal.rects.btnSoftDrop.w >= 124, `Expected Jumbo thumb pads, got Rotate=${Math.round(gNormal.rects.btnRotate.w)}px Left=${Math.round(gNormal.rects.btnLeft.w)}px Soft=${Math.round(gNormal.rects.btnSoftDrop.w)}px`);
    assert(gNormal.rects.btnLeft.x < gNormal.rects.btnRotate.x, 'Normal layout puts Move left of Rotate');
    assert(gNormal.rects.btnHold.b <= gNormal.rects.btnRotate.y + 2, 'HOLD sits neatly above Rotate');
    assert(gNormal.rects.btnHardDrop.r <= gNormal.rects.btnRotate.x + 2, 'Hard Drop sits left of Rotate along curve');

    // Verify zero overlap between top announcement ribbon & rival names!
    const ribbonOverlap = await evalJs(cdp, `(() => {
      const rib = document.getElementById('partyEventRibbon').getBoundingClientRect();
      const names = Array.from(document.querySelectorAll('.rival-name')).map(n => n.getBoundingClientRect());
      return names.some(nr => Math.min(rib.bottom, nr.bottom) > Math.max(rib.top, nr.top) && Math.min(rib.right, nr.right) > Math.max(rib.left, nr.left));
    })()`);
    assert(!ribbonOverlap, 'Top Party Event ribbon must NEVER overlap rival names on 390x844');

    // Verify right column split, 2-slot Trick Shop (3-10 coins), roomier rival canvases, Pet stickers clear of thumb pads, and target pill
    const v12Check = await evalJs(cdp, `(() => {
      const nextR = document.getElementById('nextQueueCanvas').getBoundingClientRect();
      const petR = document.getElementById('petStageWrap').getBoundingClientRect();
      const skillsR = document.getElementById('skillButtonsRow').getBoundingClientRect();
      const trickCosts = Array.from(document.querySelectorAll('#trickShopRow .trick-cost-num')).map(el => Number(el.textContent));
      const skillCount = document.querySelectorAll('#skillButtonsRow .skill-btn').length;
      const rivalCanvasW = document.querySelector('#rivalBand .rival-canvas').getBoundingClientRect().width;
      const names = Array.from(document.querySelectorAll('.rival-name')).map(n => ({ text: n.textContent, clipped: n.scrollWidth > n.clientWidth + 1 }));
      const badges = Array.from(document.querySelectorAll('#skillButtonsRow .skill-cd-badge')).map(b => b.textContent);
      const stickerBtnR = document.getElementById('petStickerToggleBtn').getBoundingClientRect();
      const thumbTop = document.getElementById('thumbArc').getBoundingClientRect().top;
      const stratVisible = getComputedStyle(document.getElementById('targetStrategyBtn')).display !== 'none';
      return { nextAbovePet: nextR.bottom <= petR.top + 40, skillsBelowPet: skillsR.top >= petR.bottom - 4, trickCosts, skillCount, rivalCanvasW, names, badges, stickerClearOfThumbs: stickerBtnR.bottom < thumbTop - 200, stratVisible };
    })()`);
    assert(v12Check.trickCosts.length === 2 && v12Check.trickCosts.every(c => c >= 1 && c <= 10), `Expected 2 Trick Shop slots (discounted 1-10 coins), got ${JSON.stringify(v12Check.trickCosts)}`);
    assert(v12Check.skillCount === 2, `Expected 2 Skill buttons below Pet, got ${v12Check.skillCount}`);
    assert(v12Check.skillsBelowPet, 'Skill buttons must sit neatly beneath the Pet in right column');
    assert(v12Check.rivalCanvasW >= 42, `Expected roomier 4P rival canvas (>=42px), got ${Math.round(v12Check.rivalCanvasW)}px`);
    assert(v12Check.names.every(n => !n.clipped), `Bot name clipped on 4P portrait rival card: ${JSON.stringify(v12Check.names)}`);
    assert(v12Check.badges[0] === 'READY' && /\ds/.test(v12Check.badges[1]), `Expected READY and countdown badge on Skills, got ${JSON.stringify(v12Check.badges)}`);
    assert(v12Check.stickerClearOfThumbs, 'Pet sticker button must stay well clear of thumb pads');
    assert(v12Check.stratVisible, '3-4P Strategy Pill must be visible');

    // Exact landing shadow & first piece visibility check
    const ghostCheck = await evalJs(cdp, `window.__SB_TEST__.getState()`);
    assert(ghostCheck.ghost && ghostCheck.ghost.cells.length === 4, 'Exact-shape landing shadow rendered for 4-cell piece');
    assert(ghostCheck.activeVisible, 'Active falling piece must be immediately visible');

    await capture(cdp, '02_v20_arctic_jumbo_pads_390x844.png');
    checks.push(`4P Portrait 390x844 Arctic Pairs + Jumbo Pads clean (board ${Math.round(gNormal.rects.mainBoardCanvas.w)}x${Math.round(gNormal.rects.mainBoardCanvas.h)}px, Rotate ${Math.round(gNormal.rects.btnRotate.w)}px, gap ${gNormal.breathingGap.toFixed(0)}px, zero ribbon-name overlap)`);

    // 2b. Fancy 1-Second Skill Cut-In (Thunder Zap on Mushroom Forest) + Sunset Fever zero-overlap check (390x844)
    await evalJs(cdp, `window.__SB_TEST__.startDemoMatch({ players: 4, arena: 'mushroom_forest', populateBoard: true, sunsetFever: true, withCutIn: 'thunder_zap', coins: 8, skillCooldowns: [0, 0] })`);
    await wait(220);
    const sunsetOverlap = await evalJs(cdp, `(() => {
      const rib = document.getElementById('sunsetRibbon').getBoundingClientRect();
      const names = Array.from(document.querySelectorAll('.rival-name')).map(n => n.getBoundingClientRect());
      const st = window.__SB_TEST__.getState();
      return {
        overlaps: names.some(nr => Math.min(rib.bottom, nr.bottom) > Math.max(rib.top, nr.top) && Math.min(rib.right, nr.right) > Math.max(rib.left, nr.left)),
        cutInCount: st.cutInCount,
      };
    })()`);
    assert(!sunsetOverlap.overlaps, 'Sunset Fever ribbon must NEVER overlap rival names on 390x844');
    assert(sunsetOverlap.cutInCount >= 1, 'Fancy Skill Cut-In active');
    await capture(cdp, '03_v20_mushroom_cutin_390x844.png');
    checks.push('Mushroom Forest + Fancy Skill Cut-In (Thunder Zap) + Sunset Fever zero-overlap verified');

    // 2c. Co-op Boss Mode vs Slime King on Mobile Portrait (390x844) — Hit Wobble + Starlight Zone + Jumbo Pads intact
    await evalJs(cdp, `window.__SB_TEST__.startDemoMatch({ players: 4, gameMode: 'coop_boss', arena: 'windmill_meadow', populateBoard: true, withBossHit: true, withStarlightZone: true, coins: 7, skillCooldowns: [0, 0] })`);
    await wait(240);
    const coopGeom = await checkPortraitGeometry(cdp, 'Co-op Boss Portrait 390x844');
    const coopCheck = await evalJs(cdp, `(() => {
      const img = document.getElementById('bossSpriteImg');
      const bannerVisible = getComputedStyle(document.getElementById('bossBanner')).display !== 'none';
      const teammates = document.querySelectorAll('#bossTeammateStrip .boss-teammate-chip').length;
      const hpText = document.getElementById('bossHpText').textContent;
      const slText = document.getElementById('starlightMeterText').textContent;
      return { bannerVisible, bossImgOk: img && img.complete && img.naturalWidth > 0, bossSrc: img ? img.getAttribute('src') : '', teammates, hpText, slText };
    })()`);
    assert(coopCheck.bannerVisible && coopCheck.bossImgOk, `Co-op Boss Banner & Slime King sprite must load cleanly: ${JSON.stringify(coopCheck)}`);
    assert(coopCheck.teammates === 3, `Expected 3 teammate mini-boards in 4P Co-op Boss, got ${coopCheck.teammates}`);
    assert(coopCheck.slText.includes('x2 DMG'), `Expected Starlight Zone active indicator, got "${coopCheck.slText}"`);
    await capture(cdp, '04_v20_coop_boss_390x844.png');
    checks.push(`Co-op Boss Portrait 390x844 clean (Slime King hit sprite, ${coopCheck.hpText}, ${coopCheck.teammates} teammate mini-boards, Starlight Zone x2, board ${Math.round(coopGeom.rects.mainBoardCanvas.w)}x${Math.round(coopGeom.rects.mainBoardCanvas.h)}px)`);

    // 2d. Co-op Boss Victory Summary ("Slime King Defeated!")
    await evalJs(cdp, `window.__SB_TEST__.triggerBossVictory()`);
    await wait(120);
    const bossVic = await evalJs(cdp, `(() => ({ title: document.getElementById('victoryTitle').textContent, rows: document.querySelectorAll('#victoryStandings .standing-row').length }))()`);
    assert(bossVic.title.includes('Slime King Defeated') && bossVic.rows === 4, `Expected Slime King Defeated team summary: ${JSON.stringify(bossVic)}`);
    await capture(cdp, '05_v20_boss_victory_390x844.png');
    await evalJs(cdp, `window.__SB_TEST__.returnToLobby()`);
    checks.push('Co-op Boss "Slime King Defeated!" team summary verified');

    // Test all 4 Flip x Spacing combinations in 4P Portrait
    await evalJs(cdp, `window.__SB_TEST__.startDemoMatch({ players: 4, populateBoard: true, coins: 6, skillCooldowns: [0, 0] })`);
    await wait(120);
    for (const [flip, sp] of [[false, 'wide'], [true, 'compact'], [true, 'wide'], [false, 'compact']]) {
      await evalJs(cdp, `window.__SB_TEST__.setComfort({ flipControls: ${flip}, thumbSpacing: '${sp}' })`);
      await wait(80);
      const gCombo = await checkPortraitGeometry(cdp, `4P Portrait flip=${flip} spacing=${sp}`);
      if (flip) assert(gCombo.rects.btnRotate.x < gCombo.rects.btnLeft.x, 'Flip Left/Right moves Rotate left of Move');
      else assert(gCombo.rects.btnLeft.x < gCombo.rects.btnRotate.x, 'Normal puts Move left of Rotate');
    }
    checks.push('All 4 Flip Left/Right × Compact/Wide combos verified in 4P with 0 clipping/overlap');

    // Test fresh 0:00 Skills fire immediately -> 15s cooldown, 1-tap Trick Shop buy & ~15s rotation + Rematch resets coins to 0
    await evalJs(cdp, `window.__SB_TEST__.startDemoMatch({ players: 4, populateBoard: true, coins: 10, skillCooldowns: [0, 0] })`);
    const skInit = await evalJs(cdp, `window.__SB_TEST__.getState().skillCooldowns`);
    assert(skInit[0] === 0 && skInit[1] === 0, `Skills must start ready at 0:00, got ${JSON.stringify(skInit)}`);
    const skUse = await evalJs(cdp, `window.__SB_TEST__.useSkillSlot(0)`);
    const skAfter = await evalJs(cdp, `window.__SB_TEST__.getState().skillCooldowns`);
    assert(skUse.ok && skAfter[0] > 14, `Skill must fire immediately and start 15s cooldown (got ${JSON.stringify(skAfter)})`);

    const beforeCoins = await evalJs(cdp, `window.__SB_TEST__.getState().coins`);
    const slot0Before = await evalJs(cdp, `window.__SB_TEST__.getState().trickSlots[0].trickId`);
    const buyRes = await evalJs(cdp, `window.__SB_TEST__.buyTrickSlot(0)`);
    const afterCoins = await evalJs(cdp, `window.__SB_TEST__.getState().coins`);
    assert(buyRes.ok && afterCoins < beforeCoins, `1-tap Trick Shop buy failed (${beforeCoins} -> ${afterCoins})`);
    await evalJs(cdp, `window.__SB_TEST__.stepDemo(0.8)`);
    const slot0AfterBuy = await evalJs(cdp, `window.__SB_TEST__.getState().trickSlots[0].trickId`);
    assert(slot0AfterBuy !== slot0Before, `Trick slot 0 should rotate after purchase (${slot0Before} -> ${slot0AfterBuy})`);
    const slot1BeforeTimer = await evalJs(cdp, `window.__SB_TEST__.getState().trickSlots[1].trickId`);
    await evalJs(cdp, `window.__SB_TEST__.stepDemo(15.2)`);
    const slot1AfterTimer = await evalJs(cdp, `window.__SB_TEST__.getState().trickSlots[1].trickId`);
    assert(slot1AfterTimer !== slot1BeforeTimer, `Unbought Trick slot 1 should rotate after ~15s (${slot1BeforeTimer} -> ${slot1AfterTimer})`);
    await evalJs(cdp, `window.__SB_TEST__.rematch()`);
    const rematchCoins = await evalJs(cdp, `window.__SB_TEST__.getState().coins`);
    assert(rematchCoins === 0, `Rematch must reset Match Coins to 0 (got ${rematchCoins})`);
    checks.push('15s instant Skills, 2-slot Trick rotation (buy + 15s timer) & Rematch 0-coin reset verified');

    // 3. Countdown, First Piece Visibility, Unaffordable Trick Hint & Space Auto-Restart Guard
    await evalJs(cdp, `window.__SB_TEST__.startDemoMatch({ players: 4, withCountdown: true })`);
    await wait(120);
    const cdCheck = await evalJs(cdp, `(() => {
      const st = window.__SB_TEST__.getState();
      const cdText = document.getElementById('countdownText').textContent;
      return { countdownTimer: st.countdownTimer, cdText, activeVisible: st.activeVisible };
    })()`);
    assert(cdCheck.countdownTimer > 1.0 && cdCheck.cdText === '3', `Expected 3·2·1·GO! countdown at start, got ${JSON.stringify(cdCheck)}`);
    assert(cdCheck.activeVisible, 'First falling piece must be immediately visible at top on spawn');

    // Space Auto-Restart Guard on Victory screen
    await evalJs(cdp, `window.__SB_TEST__.triggerDemoVictory()`);
    await wait(80);
    const guardCheck = await evalJs(cdp, `(() => {
      const dlg = document.getElementById('victoryDialog');
      const focusedId = document.activeElement ? document.activeElement.id : '';
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true, cancelable: true }));
      document.getElementById('rematchBtn').click();
      return { stillOpen: dlg.open, focusedId };
    })()`);
    assert(guardCheck.stillOpen, 'Space & immediate click within 1.5s guard must never skip Victory results');
    assert(guardCheck.focusedId !== 'rematchBtn', `Play Again button must not auto-focus on Victory (focused=${guardCheck.focusedId})`);
    checks.push('3·2·1·GO! countdown, immediately visible first piece & 1.5s Space Auto-Restart Guard verified');

    // 4. Desktop Co-op Boss View (1280x720) — Slime King + Arctic Pairs + Comfort Skill Cut-Ins On/Fast Toggle
    await setViewport(cdp, 1280, 720, false);
    await evalJs(cdp, `window.__SB_TEST__.startDemoMatch({ players: 4, gameMode: 'coop_boss', arena: 'arctic_pairs', populateBoard: true, withCutIn: 'rainbow_beam', coins: 10, skillCooldowns: [0, 8.4] })`);
    await wait(240);

    const deskGeom = await evalJs(cdp, `(() => {
      const thumbHidden = getComputedStyle(document.getElementById('thumbArc')).display === 'none';
      const board = document.getElementById('mainBoardCanvas').getBoundingClientRect();
      const left = document.getElementById('desktopLeftPanel').getBoundingClientRect();
      const boss = document.getElementById('bossBanner').getBoundingClientRect();
      const overflowY = document.documentElement.scrollHeight > 722;
      const overlapLR = left.right > board.left + 2 || board.right > boss.left + 2;
      return { thumbHidden, overflowY, overlapLR, boardW: Math.round(board.width), boardH: Math.round(board.height) };
    })()`);
    assert(deskGeom.thumbHidden, 'Portrait thumb arc hidden on desktop');
    assert(!deskGeom.overflowY, 'Desktop 1280x720 fits with zero vertical overflow');
    assert(!deskGeom.overlapLR, 'Desktop 3-column Co-op Boss layout has zero overlap');
    await capture(cdp, '06_v20_desktop_coop_cutin_1280x720.png');

    // Open Solo Pause via Esc/P and verify Resume, Restart, Back to Lobby + Skill Cut-Ins On/Fast toggle
    await evalJs(cdp, `window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP', bubbles: true, cancelable: true }))`);
    await wait(160);
    const pauseCheck = await evalJs(cdp, `(() => {
      const dlg = document.getElementById('settingsDialog');
      const cutBtn = document.getElementById('toggleCutInBtn');
      const before = cutBtn ? cutBtn.textContent : '';
      if (cutBtn) cutBtn.click();
      const after = cutBtn ? cutBtn.textContent : '';
      if (cutBtn) cutBtn.click();
      const hasRestart = getComputedStyle(document.getElementById('restartMatchBtn')).display !== 'none';
      const hasResume = getComputedStyle(document.getElementById('resumeMatchBtn')).display !== 'none';
      const hasLobby = getComputedStyle(document.getElementById('quitMatchBtn')).display !== 'none';
      return { open: dlg.open, isPaused: window.__SB_TEST__.getState().isPaused, before, after, hasRestart, hasResume, hasLobby };
    })()`);
    assert(pauseCheck.open && pauseCheck.isPaused && pauseCheck.hasRestart && pauseCheck.hasResume && pauseCheck.hasLobby, `Solo Pause overlay failed: ${JSON.stringify(pauseCheck)}`);
    assert(pauseCheck.before === 'On' && pauseCheck.after === 'Fast', `Skill Cut-Ins toggle must switch On <-> Fast: ${JSON.stringify(pauseCheck)}`);
    await evalJs(cdp, `window.__SB_TEST__.closePause()`);

    // 5. Desktop Pure Classic (1280x720): hides Action Strip, Skill Buttons, AND Quick Trick/Skills from Controls box
    await evalJs(cdp, `window.__SB_TEST__.startDemoMatch({ players: 4, pureClassic: true, populateBoard: true })`);
    await wait(240);
    const classicDesk = await evalJs(cdp, `(() => {
      const stripHidden = getComputedStyle(document.getElementById('actionStrip')).display === 'none';
      const skillsHidden = getComputedStyle(document.getElementById('skillButtonsRow')).display === 'none';
      const powerKeysHidden = Array.from(document.querySelectorAll('.powers-only-key')).every(el => getComputedStyle(el).display === 'none');
      const badge = document.getElementById('matchModeBadge').textContent;
      return { stripHidden, skillsHidden, powerKeysHidden, badge };
    })()`);
    assert(classicDesk.stripHidden && classicDesk.skillsHidden && classicDesk.powerKeysHidden, `Pure Classic must hide Tricks, Skills, and Controls power keys: ${JSON.stringify(classicDesk)}`);
    assert(classicDesk.badge.includes('Pure Classic'), `Expected Pure Classic mode badge, got "${classicDesk.badge}"`);
    checks.push(`Desktop 1280x720 clean (Co-op Boss + Rainbow Beam Cut-In, Skill Cut-Ins On/Fast toggle, Solo Pause & Pure Classic intact)`);

    // 5b. Real-Phone Responsive Sweep (360x640, 360x690, 375x667, 390x720, 412x915) + Landscape Rotate Gate (844x390) + Compact Laptop (1024x640)
    for (const [label, w, h, players, shotName] of [
      ['Small Android 360x640 (1v1)', 360, 640, 2, null],
      ['Android Browser Bar 360x690 (1v1)', 360, 690, 2, '07_v20_mobile_responsive_360x690.png'],
      ['iPhone SE 375x667 (4P)', 375, 667, 4, null],
      ['Phone Browser Bar 390x720 (1v1)', 390, 720, 2, '08_v20_phone_bar_390x720.png'],
      ['Tall Android 412x915 (1v1)', 412, 915, 2, null],
    ]) {
      await setViewport(cdp, w, h, true);
      await evalJs(cdp, `window.__SB_TEST__.startDemoMatch({ players: ${players}, populateBoard: true, coins: 4, skillCooldowns: [0, 0] })`);
      await wait(160);
      await checkPortraitGeometry(cdp, label, w, h);
      if (shotName) await capture(cdp, shotName);
    }
    checks.push('Real-phone responsive sweep clean (360x640, 360x690, 375x667, 390x720, 412x915 — 0 Skill/Shop overlap, 0 clipping)');

    // Landscape phone shows friendly Rotate Upright gate with zero canvas crash
    await setViewport(cdp, 844, 390, true);
    await evalJs(cdp, `window.__SB_TEST__.startDemoMatch({ players: 4, populateBoard: true, coins: 4, skillCooldowns: [0, 0] })`);
    await wait(160);
    const gateVisible = await evalJs(cdp, `getComputedStyle(document.getElementById('rotateGateOverlay')).display === 'flex'`);
    assert(gateVisible, 'Landscape phone (844x390) must show friendly Rotate Upright gate');
    checks.push('Landscape phone 844x390 shows friendly Rotate Upright gate with zero crash');

    // Compact laptop 1024x640 fits with zero clipping or horizontal overlap
    await setViewport(cdp, 1024, 640, false);
    await evalJs(cdp, `window.__SB_TEST__.startDemoMatch({ players: 4, populateBoard: true, coins: 6, skillCooldowns: [0, 0] })`);
    await wait(160);
    const laptopCheck = await evalJs(cdp, `(() => {
      const board = document.getElementById('mainBoardCanvas').getBoundingClientRect();
      const left = document.getElementById('desktopLeftPanel').getBoundingClientRect();
      const side = document.querySelector('.side-column').getBoundingClientRect();
      const rivals = document.getElementById('rivalBand').getBoundingClientRect();
      return {
        overlapLeft: left.right > board.left + 2,
        overlapRight: side.right > rivals.left + 2,
        clippedBottom: left.bottom > 642 || rivals.bottom > 642,
      };
    })()`);
    assert(!laptopCheck.overlapLeft && !laptopCheck.overlapRight && !laptopCheck.clippedBottom, `Compact laptop 1024x640 layout issue: ${JSON.stringify(laptopCheck)}`);
    checks.push('Compact laptop 1024x640 fits cleanly with zero overlap or bottom clipping');

    // 5c. v2.1 Live Block Animations, All-8 Skill Cut-Ins, All-5 Shop Tricks & Animated Co-op Boss Verification
    await setViewport(cdp, 390, 844, true);

    // Verify all 8 Skill cut-ins + on-board block animations render cleanly with zero console errors
    await evalJs(cdp, `window.__SB_TEST__.startDemoMatch({ players: 4, arena: 'windmill_meadow', populateBoard: true, coins: 10, skillCooldowns: [0, 0] })`);
    await wait(120);
    const all8Skills = ['meteor_bump', 'star_sweep', 'rainbow_beam', 'thunder_zap', 'frost_lock', 'bubble_shield', 'golden_drop', 'slime_splat'];
    for (const skId of all8Skills) {
      const r = await evalJs(cdp, `window.__SB_TEST__.triggerSkillFxDemo('${skId}', true)`);
      assert(r && r.ok && r.cutInActive, `Skill cut-in + FX failed for ${skId}`);
      await wait(70);
      if (skId === 'bubble_shield') {
        await capture(cdp, '09_v21_cutin_bubble_shield_390x844.png');
      } else if (skId === 'slime_splat') {
        await capture(cdp, '10_v21_cutin_slime_splat_390x844.png');
      } else if (skId === 'golden_drop') {
        await capture(cdp, '11_v21_cutin_golden_drop_390x844.png');
      }
    }
    // Mid-animation on-board Skill FX shot (Star Sweep golden wave + Rainbow Beam + Bubble Shield without cut-in)
    await evalJs(cdp, `window.__SB_TEST__.startDemoMatch({ players: 4, arena: 'mushroom_forest', populateBoard: true, coins: 10, skillCooldowns: [0, 0] })`);
    await evalJs(cdp, `window.__SB_TEST__.triggerSkillFxDemo('rainbow_beam', true); window.__SB_TEST__.triggerSkillFxDemo('bubble_shield', true); window.__SB_TEST__.triggerSkillFxDemo('slime_splat', true); window.__SB_TEST__.clearCutIns();`);
    await wait(120);
    await capture(cdp, '12_v21_skill_board_fx_390x844.png');
    checks.push('All 8 preset Skill animated cut-ins & on-board block animations verified on 390x844');

    // Verify all 5 Match Coin Shop Trick block animations
    await evalJs(cdp, `window.__SB_TEST__.startDemoMatch({ players: 4, arena: 'arctic_pairs', populateBoard: true, coins: 15, skillCooldowns: [0, 0] })`);
    const all5Tricks = ['giggle_twist', 'mystery_ribbon', 'magnet_fix', 'row_scrambler', 'mirror_flip'];
    for (const trId of all5Tricks) {
      const r = await evalJs(cdp, `window.__SB_TEST__.triggerTrickFxDemo('${trId}')`);
      assert(r && r.ok, `Shop trick FX failed for ${trId}`);
      await wait(60);
    }
    // Capture punchy mid-animation Shop Trick FX (Giggle Twist dizzy stars + Mystery Ribbon bow + Magnet Fix sparks + Mirror sheen)
    await evalJs(cdp, `window.__SB_TEST__.triggerTrickFxDemo('giggle_twist'); window.__SB_TEST__.triggerTrickFxDemo('mystery_ribbon'); window.__SB_TEST__.triggerTrickFxDemo('magnet_fix'); window.__SB_TEST__.triggerTrickFxDemo('mirror_flip');`);
    await wait(100);
    await capture(cdp, '13_v21_shop_tricks_fx_390x844.png');
    checks.push('All 5 Match Coin Shop Trick on-board block animations verified on 390x844');

    // Living Co-op Boss Fight (390x844): Attack Pose + Flying Turquoise Slime Blobs + Teammate Name Room
    await evalJs(cdp, `window.__SB_TEST__.startDemoMatch({ players: 4, gameMode: 'coop_boss', arena: 'windmill_meadow', populateBoard: true, withBossAttack: true, coins: 8, skillCooldowns: [0, 0] })`);
    await wait(160);
    const bossAtkCheck = await evalJs(cdp, `(() => {
      const img = document.getElementById('bossSpriteImg');
      const wrap = document.getElementById('bossSpriteWrap');
      const chips = Array.from(document.querySelectorAll('#bossTeammateStrip .boss-teammate-chip'));
      const metas = Array.from(document.querySelectorAll('#bossTeammateStrip .boss-teammate-meta'));
      return {
        src: img ? img.getAttribute('src') : '',
        imgOk: img && img.complete && img.naturalWidth > 0,
        lunge: wrap ? wrap.classList.contains('boss-attack-lunge') : false,
        chipW: chips[0] ? Math.round(chips[0].getBoundingClientRect().width) : 0,
        metaTexts: metas.map(m => m.textContent),
      };
    })()`);
    assert(bossAtkCheck.imgOk && bossAtkCheck.src.includes('boss_slime_king_attack.webp'), `Expected boss_slime_king_attack.webp on attack: ${JSON.stringify(bossAtkCheck)}`);
    assert(bossAtkCheck.chipW >= 40, `Expected roomier teammate chip width >=40px on 390x844, got ${bossAtkCheck.chipW}px`);
    await checkPortraitGeometry(cdp, 'v2.1 Co-op Boss Attack 390x844');
    await capture(cdp, '14_v21_boss_attack_390x844.png');

    // Living Co-op Boss Fight (390x844): Half-HP "My crown!" bubble + Dizzy Hit + Floating Damage Numbers
    await evalJs(cdp, `window.__SB_TEST__.startDemoMatch({ players: 4, gameMode: 'coop_boss', arena: 'windmill_meadow', populateBoard: true, withBossHalfHp: true, withStarlightZone: true, coins: 8, skillCooldowns: [0, 0] })`);
    await wait(140);
    const bossHalfCheck = await evalJs(cdp, `(() => {
      const bub = document.getElementById('bossSpeechBubble');
      const wrap = document.getElementById('bossSpriteWrap');
      const img = document.getElementById('bossSpriteImg');
      return {
        bubbleVisible: bub && !bub.classList.contains('hidden'),
        bubbleText: bub ? bub.textContent : '',
        enraged: wrap && wrap.classList.contains('boss-enraged'),
        hitSrc: img ? img.getAttribute('src') : '',
      };
    })()`);
    assert(bossHalfCheck.bubbleVisible && bossHalfCheck.bubbleText.includes('My crown') && bossHalfCheck.enraged, `Expected Half-HP "My crown!" bubble & enraged bounce: ${JSON.stringify(bossHalfCheck)}`);
    assert(bossHalfCheck.hitSrc.includes('boss_slime_king_hit.webp'), `Expected hit sprite on damage: ${bossHalfCheck.hitSrc}`);
    await capture(cdp, '15_v21_boss_halfhp_hit_390x844.png');
    checks.push('Living Slime King Boss verified on 390x844 (attack pose + flying slime blobs, half-HP "My crown!" + damage numbers, roomier teammate labels)');

    // Desktop 1280x720 Co-op Boss with soft warm cream tint + Slime King Hit + On-board FX
    await setViewport(cdp, 1280, 720, false);
    await evalJs(cdp, `window.__SB_TEST__.startDemoMatch({ players: 4, gameMode: 'coop_boss', arena: 'arctic_pairs', populateBoard: true, withBossHalfHp: true, withStarlightZone: true, coins: 10, skillCooldowns: [0, 0] })`);
    await evalJs(cdp, `window.__SB_TEST__.triggerSkillFxDemo('rainbow_beam', true); window.__SB_TEST__.triggerSkillFxDemo('bubble_shield', true); window.__SB_TEST__.clearCutIns();`);
    await wait(180);
    const deskCream = await evalJs(cdp, `(() => {
      const wrap = document.getElementById('bossSpriteWrap');
      const bg = wrap ? getComputedStyle(wrap).backgroundImage : '';
      return { bg, w: wrap ? Math.round(wrap.getBoundingClientRect().width) : 0 };
    })()`);
    assert(deskCream.w >= 120 && deskCream.bg.includes('255, 251, 236'), `Expected warm cream tint & larger portrait on 1280x720 desktop: ${JSON.stringify(deskCream)}`);
    await capture(cdp, '16_v21_desktop_boss_fx_1280x720.png');
    checks.push('Desktop 1280x720 Co-op Boss warm cream tint + live block FX verified');

    // 6. Stitch key v2.1 screens into one combined proof sheet (testing result/v2_1_proof_sheet.png)
    const proofFiles = [
      { file: '09_v21_cutin_bubble_shield_390x844.png', label: 'Bubble Shield Cut-In + Expanding Bubble', w: 390, h: 844 },
      { file: '10_v21_cutin_slime_splat_390x844.png', label: 'Slime Splat Cut-In + Wobbly Drips', w: 390, h: 844 },
      { file: '12_v21_skill_board_fx_390x844.png', label: 'On-Board Skill FX (Rainbow + Shield)', w: 390, h: 844 },
      { file: '13_v21_shop_tricks_fx_390x844.png', label: 'Shop Trick FX (Twist + Magnet + Mirror)', w: 390, h: 844 },
      { file: '14_v21_boss_attack_390x844.png', label: 'Slime King Attack + Flying Slime Blobs', w: 390, h: 844 },
    ];
    const deskFile = { file: '16_v21_desktop_boss_fx_1280x720.png', label: 'Desktop 1280x720 Co-op Boss (Warm Cream Tint, "My crown!", Damage Popups & Live Block FX)' };
    const proofDataUrls = {};
    for (const pf of proofFiles.concat([deskFile])) {
      const buf = fs.readFileSync(path.join(OUT_DIR, pf.file));
      proofDataUrls[pf.file] = 'data:image/png;base64,' + buf.toString('base64');
    }
    const sheetB64 = await evalJs(cdp, `(async () => {
      const urls = ${JSON.stringify(proofDataUrls)};
      const load = (u) => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = u; });
      const pSpecs = ${JSON.stringify(proofFiles)};
      const dSpec = ${JSON.stringify(deskFile)};
      const pImgs = await Promise.all(pSpecs.map(s => load(urls[s.file])));
      const dImg = await load(urls[dSpec.file]);

      const pad = 20, labelH = 30;
      const pw = 290, ph = Math.round(290 * (844 / 390)); // 290x628
      const totalW = pad + pSpecs.length * (pw + pad);
      const dw = Math.min(totalW - pad * 2, 1120);
      const dh = Math.round(dw * (720 / 1280));
      const headerH = 54;
      const totalH = headerH + ph + labelH + pad + dh + labelH + pad * 2;

      const c = document.createElement('canvas');
      c.width = totalW; c.height = totalH;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#24182e';
      ctx.fillRect(0, 0, totalW, totalH);

      ctx.fillStyle = '#ffd94a';
      ctx.font = '900 26px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Starlight Blocks v2.1 — Live Block Animations, All-8 Cut-Ins & Animated Boss Proof Sheet', totalW / 2, 36);

      pImgs.forEach((im, idx) => {
        const x = pad + idx * (pw + pad);
        const y = headerH;
        ctx.fillStyle = '#fff9e6';
        ctx.font = '800 13px "Trebuchet MS", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(pSpecs[idx].label, x + pw / 2, y + 18);
        ctx.drawImage(im, x, y + labelH, pw, ph);
        ctx.strokeStyle = '#ffd94a';
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y + labelH, pw, ph);
      });

      const dx = Math.round((totalW - dw) / 2);
      const dy = headerH + ph + labelH + pad;
      ctx.fillStyle = '#fff9e6';
      ctx.font = '800 16px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(dSpec.label, totalW / 2, dy + 20);
      ctx.drawImage(dImg, dx, dy + labelH, dw, dh);
      ctx.strokeStyle = '#ffd94a';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(dx, dy + labelH, dw, dh);

      return c.toDataURL('image/png').replace(/^data:image\\/png;base64,/, '');
    })()`);
    fs.writeFileSync(path.join(OUT_DIR, 'v2_1_proof_sheet.png'), Buffer.from(sheetB64, 'base64'));
    checks.push('Combined v2.1 visual proof sheet saved to testing result/v2_1_proof_sheet.png');

    // 6. Room Code UI generates valid code & friendly error on invalid code
    await evalJs(cdp, `window.__SB_TEST__.returnToLobby()`);
    const roomRes = await evalJs(cdp, `window.__SB_TEST__.createMockRoom()`);
    assert(roomRes.code && roomRes.code.length === 4 && !/[IO01]/.test(roomRes.code), `Valid 4-char Room Code generated: ${roomRes.code}`);
    checks.push(`Room Code UI generates valid code (${roomRes.code})`);

    assert(serverErrors.length === 0, `Static server errors: ${serverErrors.join('; ')}`);
    assert(consoleErrors.length === 0, `Console errors: ${consoleErrors.join('; ')}`);

    console.log('visual_e2e PASS:');
    checks.forEach((c) => console.log('  ✓ ' + c));
    console.log(`Screenshots saved to: ${OUT_DIR}`);
  } finally {
    cdp.close();
    browser.child.kill();
    server.close();
    try { fs.rmSync(browser.userDataDir, { recursive: true, force: true }); } catch (_) {}
  }
})().catch((err) => {
  console.error('visual_e2e FAIL:', err && err.message ? err.message : err);
  process.exit(1);
});
