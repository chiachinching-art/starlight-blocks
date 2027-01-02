/* ============================================================================
   tests/verify_v26_dev.js — Starlight Blocks v2.7 Developer Skill Lab E2E & Visual Proof Suite
   Tests Mobile Portrait (390x844) and Desktop (1280x720), verifies Skill Lab entry,
   always-open panel, real self-board effects, future-skill auto-population,
   mobile Effects/Play Board toggle, zero overlap/clipping, clean normal matches,
   and live Room Code lock-out, exporting proofs to testing result/v2.7/
   ============================================================================ */
'use strict';

const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'testing result', 'v2.7');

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
    const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'starlight-blocks-v27-'));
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
  await sleep(160);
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
  await setViewport(cdp, 1440, 1020, false);
  const html = `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><style>
    * { box-sizing: border-box; }
    body { margin: 0; padding: 18px; background: #f6e7c5; font-family: "Trebuchet MS", system-ui, sans-serif; color: #4c2b1a; }
    h1 { margin: 0 0 12px; font-size: 22px; text-align: center; }
    .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
    .tile { background: #fffdf4; border: 3px solid #4c2b1a; border-radius: 14px; padding: 8px; display: flex; flex-direction: column; gap: 6px; box-shadow: 0 4px 10px rgba(76,43,26,0.18); }
    .tile img { width: 100%; height: 400px; object-fit: contain; background: #1e2a38; border-radius: 8px; }
    .cap { font-size: 13px; font-weight: 900; text-align: center; }
  </style></head><body>
    <h1>Starlight Blocks v2.7 — Dedicated Developer Skill Lab Visual Proof</h1>
    <div class="grid">${dataUrls.map((d) => `<div class="tile"><img src="${d.src}"><div class="cap">${d.label}</div></div>`).join('')}</div>
  </body></html>`;
  await cdp.send('Page.setDocumentContent', {
    frameId: (await cdp.send('Page.getFrameTree')).frameTree.frame.id,
    html,
  });
  await sleep(300);
  await saveShot(cdp, 'v2_7_skill_lab_proof_sheet.png');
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

    // 1. Locked Lobby hides dev UI
    const lockedCheck = await cdp.evalJS(`(() => {
      const badgeLobby = document.getElementById('lobbyDevBadgeBtn');
      const labPanel = document.getElementById('skillLabPanel');
      const pinDlg = document.getElementById('devPinDialog');
      return {
        lobbyBadgeHidden: badgeLobby.classList.contains('hidden'),
        labPanelHidden: labPanel.classList.contains('hidden'),
        pinClosed: !pinDlg.open,
        unlocked: window.__SB_DEV__.isUnlocked(),
      };
    })()`);
    check('Mobile locked state shows zero dev UI',
      lockedCheck.lobbyBadgeHidden && lockedCheck.labPanelHidden && lockedCheck.pinClosed && !lockedCheck.unlocked);

    // 2. Wrong PIN shows error and stays locked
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
      wrongPinCheck.opened && wrongPinCheck.stillOpen && wrongPinCheck.errorText === 'Incorrect passcode' && !wrongPinCheck.unlocked);
    await saveShot(cdp, '01_pin_prompt_390x844.png');

    // 3. Correct PIN 1234 enters Skill Lab directly with 0 bots, 5 sample rows, always-open panel
    const enterLabCheck = await cdp.evalJS(`(() => {
      document.getElementById('devPinInput').value = '1234';
      document.getElementById('devPinSubmitBtn').click();
      const match = window.__SB_TEST__.getMatch();
      const p1 = match && match.players[0];
      const B = window.StarlightBlocksBoard;
      const panel = document.getElementById('skillLabPanel');
      const board = document.getElementById('mainBoardCanvas');
      const pr = panel.getBoundingClientRect();
      const br = board.getBoundingClientRect();
      const overlaps = !(pr.right <= br.left + 0.5 || pr.left >= br.right - 0.5 || pr.bottom <= br.top + 0.5 || pr.top >= br.bottom - 0.5);
      return {
        unlocked: window.__SB_DEV__.isUnlocked(),
        isSkillLab: !!(match && match.isSkillLab),
        playerCount: match ? match.players.length : 0,
        stackHeight: p1 ? B.getStackHeight(p1.board) : 0,
        autoFallPaused: p1 ? !!p1.board.devPauseFalling : false,
        panelVisible: !panel.classList.contains('hidden') && pr.height > 120,
        inBounds: pr.bottom <= 844.5 && pr.right <= 390.5 && br.top >= 0 && br.bottom <= 844.5,
        overlaps,
      };
    })()`);
    check('PIN 1234 launches Skill Lab directly on Mobile 390x844 with zero overlap',
      enterLabCheck.unlocked && enterLabCheck.isSkillLab && enterLabCheck.playerCount === 1 &&
      enterLabCheck.stackHeight >= 5 && enterLabCheck.autoFallPaused && enterLabCheck.panelVisible &&
      enterLabCheck.inBounds && !enterLabCheck.overlaps,
      JSON.stringify(enterLabCheck));
    await saveShot(cdp, '02_skill_lab_mobile_effects_390x844.png');

    // 4. Future-skill auto-population & panel stays open after triggering Dragon Blast on own board
    const triggerAndFuture = await cdp.evalJS(`(() => {
      const C = window.StarlightBlocksConstants;
      const beforeCount = document.querySelectorAll('#devSkillsGrid [data-dev-skill]').length;
      C.SKILLS.__future_comet = { id: '__future_comet', name: 'Comet Dash', icon: '☄️', category: 'defence', target: 'self', colour: '#ffd94a' };
      window.__SB_DEV__.refreshRosters();
      const hasFuture = !!document.querySelector('[data-dev-skill="__future_comet"]');
      delete C.SKILLS.__future_comet;
      window.__SB_DEV__.refreshRosters();

      // Trigger Dragon Blast and confirm panel stays open & stack height rises (real effect!)
      const B = window.StarlightBlocksBoard;
      const m = window.__SB_TEST__.getMatch();
      const hBefore = B.getStackHeight(m.players[0].board);
      document.querySelector('[data-dev-skill="dragon_blast"]').click();
      const hAfter = B.getStackHeight(m.players[0].board);
      const panelStillOpen = !document.getElementById('skillLabPanel').classList.contains('hidden');
      return { beforeCount, hasFuture, hBefore, hAfter, panelStillOpen };
    })()`);
    check('Future skill auto-appears and Dragon Blast fires real rows onto own board while keeping panel open',
      triggerAndFuture.beforeCount === 10 && triggerAndFuture.hasFuture &&
      triggerAndFuture.hAfter > triggerAndFuture.hBefore && triggerAndFuture.panelStillOpen,
      JSON.stringify(triggerAndFuture));
    await sleep(160);
    await saveShot(cdp, '03_skill_lab_dragon_blast_mobile_390x844.png');

    // 5. Mobile 1-tap switch to Play Board shows thumb controls cleanly with zero overlap
    const playSwitchCheck = await cdp.evalJS(`(() => {
      document.getElementById('labModePlayBtn').click();
      const thumbs = document.getElementById('thumbArc').getBoundingClientRect();
      const board = document.getElementById('mainBoardCanvas').getBoundingClientRect();
      const panel = document.getElementById('skillLabPanel').getBoundingClientRect();
      const overlaps = !(thumbs.right <= board.left + 0.5 || thumbs.left >= board.right - 0.5 || thumbs.bottom <= board.top + 0.5 || thumbs.top >= board.bottom - 0.5);
      return {
        thumbsVisible: thumbs.height > 80 && thumbs.bottom <= 844.5,
        panelHidden: panel.height === 0,
        overlaps,
      };
    })()`);
    check('Mobile 1-tap switch to Play Board shows thumb controls cleanly',
      playSwitchCheck.thumbsVisible && playSwitchCheck.panelHidden && !playSwitchCheck.overlaps,
      JSON.stringify(playSwitchCheck));
    await saveShot(cdp, '04_skill_lab_mobile_play_390x844.png');

    // Switch back to Effects mode before desktop test
    await cdp.evalJS(`document.getElementById('labModeEffectsBtn').click();`);

    // =========================================================================
    // DESKTOP (1280x720) CHECKS
    // =========================================================================
    console.log('\n--- Desktop (1280x720) ---');
    await setViewport(cdp, 1280, 720, false);
    await sleep(260);

    const desktopLayout = await cdp.evalJS(`(() => {
      document.getElementById('devFillRowsBtn').click();
      const board = document.getElementById('mainBoardCanvas').getBoundingClientRect();
      const panel = document.getElementById('skillLabPanel').getBoundingClientRect();
      const left = document.getElementById('desktopLeftPanel').getBoundingClientRect();
      const overlaps = !(panel.right <= board.left + 0.5 || panel.left >= board.right - 0.5 || panel.bottom <= board.top + 0.5 || panel.top >= board.bottom - 0.5);
      return {
        boardInBounds: board.left >= 0 && board.top >= 0 && board.right <= 1280.5 && board.bottom <= 720.5,
        panelInBounds: panel.left >= 0 && panel.top >= 0 && panel.right <= 1280.5 && panel.bottom <= 720.5 && panel.height > 400,
        leftInBounds: left.left >= 0 && left.bottom <= 720.5,
        overlaps,
        noHorizontalOverflow: document.documentElement.scrollWidth <= 1281,
      };
    })()`);
    check('Desktop 1280x720 Skill Lab side-by-side layout has zero overlap and zero overflow',
      desktopLayout.boardInBounds && desktopLayout.panelInBounds && desktopLayout.leftInBounds &&
      !desktopLayout.overlaps && desktopLayout.noHorizontalOverflow,
      JSON.stringify(desktopLayout));
    await saveShot(cdp, '05_skill_lab_desktop_1280x720.png');

    // 6. Test Bubble Shield + Test Hit & Magic Paintbrush + Clear Line in Skill Lab
    const realEffectsCheck = await cdp.evalJS(`(() => {
      const m = window.__SB_TEST__.getMatch();
      const p1 = m.players[0];
      // Bubble Shield + Test Hit
      document.getElementById('devFillRowsBtn').click();
      document.querySelector('[data-dev-skill="bubble_shield"]').click();
      const shieldOn = !!p1.board.bubbleShield;
      document.getElementById('devTestHitBtn').click();
      const shieldBlocked = !p1.board.bubbleShield;

      // Magic Paintbrush + Clear Line
      document.getElementById('devFillRowsBtn').click();
      document.querySelector('[data-dev-skill="magic_paintbrush"]').click();
      const linesBefore = p1.board.linesClearedTotal || 0;
      document.getElementById('devClearLineBtn').click();
      const linesAfter = p1.board.linesClearedTotal || 0;
      return { shieldOn, shieldBlocked, linesCleared: linesAfter - linesBefore };
    })()`);
    check('Bubble Shield + Test Hit and Magic Paintbrush + Clear Line execute real board effects',
      realEffectsCheck.shieldOn && realEffectsCheck.shieldBlocked && realEffectsCheck.linesCleared >= 1,
      JSON.stringify(realEffectsCheck));
    await sleep(140);
    await saveShot(cdp, '06_skill_lab_rainbow_pop_desktop_1280x720.png');

    // 7. Lock & Exit returns to Lobby, normal Versus match has zero DEV UI, and Live Room blocks Dev Mode
    const lockAndRoomCheck = await cdp.evalJS(`(() => {
      document.getElementById('devLockExitBtn').click();
      const lobbyVisible = !document.getElementById('lobbyView').classList.contains('hidden');
      const lockedAfter = !window.__SB_DEV__.isUnlocked();

      // Start normal Versus match: must have zero Skill Lab UI
      window.__SB_TEST__.startDemoMatch({ players: 4, populateBoard: true });
      const labHiddenInNormal = document.getElementById('skillLabPanel').classList.contains('hidden');
      window.__SB_TEST__.returnToLobby();

      // Live Room Code blocks Developer Mode
      window.__SB_TEST__.createMockRoom();
      const roomBlocked = document.getElementById('settingsDevRow').classList.contains('hidden') &&
        document.getElementById('lobbyVersionBtn').disabled;
      return { lobbyVisible, lockedAfter, labHiddenInNormal, roomBlocked };
    })()`);
    check('Lock & Exit returns to Lobby, normal matches stay clean, and Live Room blocks Dev Mode',
      lockAndRoomCheck.lobbyVisible && lockAndRoomCheck.lockedAfter &&
      lockAndRoomCheck.labHiddenInNormal && lockAndRoomCheck.roomBlocked,
      JSON.stringify(lockAndRoomCheck));

    check('Zero console errors, zero page exceptions, zero 404s',
      consoleErrors.length === 0 && pageErrors.length === 0 && serverErrors.length === 0,
      `console=${consoleErrors.length}, page=${pageErrors.length}, server=${serverErrors.length}` +
      (pageErrors.length ? ' | pageErr=' + pageErrors[0] : ''));

    await buildProofSheet(cdp, [
      { file: '01_pin_prompt_390x844.png', label: '1. Mobile PIN Prompt (390×844)' },
      { file: '02_skill_lab_mobile_effects_390x844.png', label: '2. Mobile Skill Lab — Effects (390×844)' },
      { file: '03_skill_lab_dragon_blast_mobile_390x844.png', label: '3. Mobile Dragon Blast Real Effect' },
      { file: '04_skill_lab_mobile_play_390x844.png', label: '4. Mobile 1-Tap Play Board Controls' },
      { file: '05_skill_lab_desktop_1280x720.png', label: '5. Desktop Skill Lab Side-by-Side (1280×720)' },
      { file: '06_skill_lab_rainbow_pop_desktop_1280x720.png', label: '6. Desktop Magic Paintbrush + Clear Line' },
    ]);
  } finally {
    if (cdp) cdp.close();
    try { child.kill(); } catch (_) {}
    server.close();
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch (_) {}
  }

  const passed = results.filter((r) => r.ok).length;
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\nverify_v26_dev (v2.7 Skill Lab): ${passed}/${results.length} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
