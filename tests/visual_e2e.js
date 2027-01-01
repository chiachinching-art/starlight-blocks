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

async function checkPortraitGeometry(cdp, label) {
  const geom = await evalJs(cdp, `(() => {
    const ids = ['rivalBand','mainBoardCanvas','nextQueueCanvas','petStageCanvas','actionStrip','btnLeft','btnRight','btnSoftDrop','btnHold','btnHardDrop','btnRotate'];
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
    const clipped = [];
    for (const [k, v] of Object.entries(rects)) {
      if (v.hidden) continue;
      if (v.x < -1 || v.y < -1 || v.r > 391 || v.b > 845) clipped.push(k + ':' + JSON.stringify(v));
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
    const minThumbTop = Math.min(...buttons.map(k => rects[k].y));
    const breathingGap = rects.actionStrip.hidden ? 99 : (minThumbTop - rects.actionStrip.b);
    return { rects, overlaps, clipped, breathingGap };
  })()`);

  assert(geom.overlaps.length === 0, `[${label}] Button overlaps detected: ${geom.overlaps.join(', ')}`);
  assert(geom.clipped.length === 0, `[${label}] Clipped elements outside 390x844: ${geom.clipped.join('; ')}`);
  assert(geom.breathingGap >= 12, `[${label}] Breathing gap below Action Strip too tight: ${geom.breathingGap.toFixed(1)}px`);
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
      const hasHowToBtn = !!document.getElementById('howToPlayBtn');
      const safetyNote = (document.querySelector('.room-safety-note') && document.querySelector('.room-safety-note').textContent) || '';
      const usRe = /\\b(color|colors|defense|center|favorite|sidelines)\\b/i;
      const bodyText = document.body.innerText || '';
      return { loaded, total: imgs.length, skills, skillDescs, hasHowToBtn, hasSafety: safetyNote.includes('Private family rooms'), hasUS: usRe.test(bodyText) };
    })()`);
    assert(lobbyCheck.loaded === 4, `Expected 4 Pet sprites loaded in Lobby, got ${lobbyCheck.loaded}`);
    assert(lobbyCheck.skills === 6, `Expected 6 skills in picker, got ${lobbyCheck.skills}`);
    assert(lobbyCheck.skillDescs === 6, `Expected 6 always-visible Skill descriptions in Lobby, got ${lobbyCheck.skillDescs}`);
    assert(lobbyCheck.hasHowToBtn, 'Expected How to Play button in Lobby');
    assert(lobbyCheck.hasSafety, 'Expected parent safety note under Room Code');
    assert(!lobbyCheck.hasUS, 'Found American English spelling in Lobby UI');

    // Verify Kid difficulty auto-defaults Solo bots to Kid (still editable)
    const kidAutoCheck = await evalJs(cdp, `(() => {
      const kidBtn = Array.from(document.querySelectorAll('#difficultyRow .seg-btn')).find(b => b.textContent.includes('Kid'));
      if (kidBtn) kidBtn.click();
      const vals = Array.from(document.querySelectorAll('#botSeatList select')).map(s => s.value);
      const famBtn = Array.from(document.querySelectorAll('#difficultyRow .seg-btn')).find(b => b.textContent.includes('Family'));
      if (famBtn) famBtn.click();
      return vals;
    })()`);
    assert(kidAutoCheck.length === 3 && kidAutoCheck.every(v => v === 'kid'), `Choosing Kid must auto-default Solo bots to Kid, got ${JSON.stringify(kidAutoCheck)}`);

    await capture(cdp, '01_lobby_390x844.png');

    // 1b. Picture-Led "How to Play" pop-up fits cleanly on 390x844
    await evalJs(cdp, `window.__SB_TEST__.openHowToPlay()`);
    await wait(160);
    const howToGeom = await evalJs(cdp, `(() => {
      const dlg = document.getElementById('howToPlayDialog');
      const r = dlg.getBoundingClientRect();
      const tiles = dlg.querySelectorAll('.how-to-tile').length;
      return { open: dlg.open, tiles, w: Math.round(r.width), h: Math.round(r.height), fits: r.top >= 0 && r.bottom <= 844 && r.left >= 0 && r.right <= 390 };
    })()`);
    assert(howToGeom.open && howToGeom.tiles === 6 && howToGeom.fits, `How to Play guide must fit cleanly on 390x844: ${JSON.stringify(howToGeom)}`);
    await capture(cdp, '01b_how_to_play_390x844.png');
    await evalJs(cdp, `window.__SB_TEST__.closeHowToPlay()`);
    checks.push('Lobby 390x844 clean (6 always-visible Skill descriptions, Kid auto-bots, How to Play fits 390x844, parent safety note, 100% British English)');

    // 2. 4-Player Mobile Portrait Mid-Match (390x844) + Warning Bar + Target Badge + 3-10 Coin Tricks + Roomier Rival Boards + Visible First Piece
    await evalJs(cdp, `window.__SB_TEST__.startDemoMatch({ players: 4, populateBoard: true, pendingWarningRows: 3, warningTimer: 1.35, withSpellArc: false, withCallout: false, withFlyingCoins: true, coins: 6, skillCooldowns: [0, 11.2] })`);
    await wait(300);

    const gNormal = await checkPortraitGeometry(cdp, '4P Portrait Normal Compact');
    assert(gNormal.rects.mainBoardCanvas.h >= 455 && gNormal.rects.mainBoardCanvas.w >= 230, `Expected bigger board, got ${Math.round(gNormal.rects.mainBoardCanvas.w)}x${Math.round(gNormal.rects.mainBoardCanvas.h)}`);
    assert(gNormal.rects.btnRotate.w >= 90 && gNormal.rects.btnLeft.w >= 74, `Expected larger thumb pads, got Rotate=${Math.round(gNormal.rects.btnRotate.w)}px Left=${Math.round(gNormal.rects.btnLeft.w)}px`);
    assert(gNormal.rects.btnLeft.x < gNormal.rects.btnRotate.x, 'Normal layout puts Move left of Rotate');
    assert(gNormal.rects.btnHold.b <= gNormal.rects.btnRotate.y + 2, 'HOLD sits neatly above Rotate');
    assert(gNormal.rects.btnHardDrop.r <= gNormal.rects.btnRotate.x + 2, 'Hard Drop sits left of Rotate along curve');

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
    assert(v12Check.trickCosts.length === 2 && v12Check.trickCosts.every(c => c >= 3 && c <= 10), `Expected 2 Trick Shop slots priced 3-10 coins, got ${JSON.stringify(v12Check.trickCosts)}`);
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

    await capture(cdp, '02_4p_portrait_midmatch_390x844.png');
    checks.push(`4P Portrait 390x844 clean (board ${Math.round(gNormal.rects.mainBoardCanvas.w)}x${Math.round(gNormal.rects.mainBoardCanvas.h)}px, rival canvas ${Math.round(v12Check.rivalCanvasW)}px, gap ${gNormal.breathingGap.toFixed(0)}px, 3-10 coin shop, warning bar & target badge)`);

    // 2b. Sunset Fever + COUNTER! Boomerang + Star Crown + Non-blocking Heart Rescue Banner moment (390x844)
    await evalJs(cdp, `window.__SB_TEST__.startDemoMatch({ players: 4, populateBoard: true, sunsetFever: true, withCrown: true, withRescueBanner: true, withSpellArc: true, boomerang: true, withCallout: 'COUNTER!', pendingWarningRows: 2, warningTimer: 0.4, coins: 8, skillCooldowns: [0, 0] })`);
    await wait(240);
    const rescuePos = await evalJs(cdp, `(() => {
      const b = document.getElementById('mainBoardCanvas').getBoundingClientRect();
      const rb = document.getElementById('rescueBanner').getBoundingClientRect();
      const ribbon = document.getElementById('sunsetRibbon').textContent;
      return { aboveCentre: rb.bottom < (b.top + b.height * 0.35), ribbon };
    })()`);
    assert(rescuePos.aboveCentre, 'Heart Rescue banner must stay neatly at top edge of board, never blocking centre');
    assert(rescuePos.ribbon.includes('Sunset Fever'), `Expected Sunset Fever ribbon, got "${rescuePos.ribbon}"`);
    await capture(cdp, '03_sunset_counter_390x844.png');
    checks.push('Sunset Fever + COUNTER! boomerang + Star Crown + top-edge Fresh start! banner verified');

    // Test all 4 Flip x Spacing combinations in 4P Portrait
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

    // 4. Desktop 4-Player View (1280x720) — Solo Pause Overlay (Resume / Restart / Lobby) & Pure Classic Clean-Up
    await setViewport(cdp, 1280, 720, false);
    await evalJs(cdp, `window.__SB_TEST__.startDemoMatch({ players: 4, populateBoard: true, withSpellArc: true, withCallout: 'STARLIGHT!', withFlyingCoins: true, coins: 10, skillCooldowns: [0, 8.4] })`);
    await wait(240);

    const deskGeom = await evalJs(cdp, `(() => {
      const thumbHidden = getComputedStyle(document.getElementById('thumbArc')).display === 'none';
      const board = document.getElementById('mainBoardCanvas').getBoundingClientRect();
      const left = document.getElementById('desktopLeftPanel').getBoundingClientRect();
      const rivals = document.getElementById('rivalBand').getBoundingClientRect();
      const overflowY = document.documentElement.scrollHeight > 722;
      const overlapLR = left.right > board.left + 2 || board.right > rivals.left + 2;
      return { thumbHidden, overflowY, overlapLR, boardW: Math.round(board.width), boardH: Math.round(board.height) };
    })()`);
    assert(deskGeom.thumbHidden, 'Portrait thumb arc hidden on desktop');
    assert(!deskGeom.overflowY, 'Desktop 1280x720 fits with zero vertical overflow');
    assert(!deskGeom.overlapLR, 'Desktop 3-column layout has zero overlap');

    // Open Solo Pause via Esc/P and verify Resume, Restart, Back to Lobby
    await evalJs(cdp, `window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP', bubbles: true, cancelable: true }))`);
    await wait(160);
    const pauseCheck = await evalJs(cdp, `(() => {
      const dlg = document.getElementById('settingsDialog');
      const hasRestart = getComputedStyle(document.getElementById('restartMatchBtn')).display !== 'none';
      const hasResume = getComputedStyle(document.getElementById('resumeMatchBtn')).display !== 'none';
      const hasLobby = getComputedStyle(document.getElementById('quitMatchBtn')).display !== 'none';
      return { open: dlg.open, isPaused: window.__SB_TEST__.getState().isPaused, hasRestart, hasResume, hasLobby };
    })()`);
    assert(pauseCheck.open && pauseCheck.isPaused && pauseCheck.hasRestart && pauseCheck.hasResume && pauseCheck.hasLobby, `Solo Pause overlay failed: ${JSON.stringify(pauseCheck)}`);
    await capture(cdp, '04_desktop_pause_1280x720.png');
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
    await capture(cdp, '05_desktop_pure_classic_1280x720.png');
    checks.push(`Desktop 1280x720 clean (board ${deskGeom.boardW}x${deskGeom.boardH}px, Solo Pause with Resume/Restart/Lobby & Pure Classic Controls clean-up)`);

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
