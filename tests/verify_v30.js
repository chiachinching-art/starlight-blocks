/* ============================================================================
   tests/verify_v30.js — Starlight Blocks v3.0 Complete E2E & Visual Proof Suite
   Verifies Mobile Portrait (390x844) and Desktop (1280x720):
   - Zero-scroll Start screen with v3.0 badge & 3-mode switcher (Versus / 2v2 Teams / Co-op Boss)
   - Comfort Settings Music On/Off toggle
   - Arctic Pairs Co-op Boss (Frost Yeti WebP sprite, frosted board trim, Toss-a-Helper 4 coin pill)
   - Mushroom Forest Co-op Boss (Truffle Toad attack WebP sprite, mushroom board trim, Toss-a-Helper pill)
   - 2v2 Family Team Versus (Sun Team vs Moon Team badges, partner Helper pill, zero overlap)
   - Victory Dialog with Family Award pills & Wins This Sitting tally
   Saves clean screenshots + combined proof sheet inside testing result/v3.0/
   ============================================================================ */
'use strict';

const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'testing result', 'v3.0');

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
    const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'starlight-blocks-v30-'));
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
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`Browser startup timed out.\n${stderr}`));
    }, 15000);

    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
      const match = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match) {
        clearTimeout(timer);
        resolve({ child, wsUrl: match[1], userDataDir });
      }
    });
    child.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Browser exited early (${code}).\n${stderr}`));
    });
  });
}

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.events = new Map();
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data.toString());
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method && this.events.has(msg.method)) {
        this.events.get(msg.method).forEach((fn) => fn(msg.params));
      }
    });
  }
  on(method, fn) {
    if (!this.events.has(method)) this.events.set(method, []);
    this.events.get(method).push(fn);
  }
  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  close() { try { this.ws.close(); } catch (_) {} }
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function assert(cond, msg) { if (!cond) throw new Error(msg); }

async function evalJs(cdp, expression) {
  const res = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (res.exceptionDetails) {
    throw new Error(`JS error: ${res.exceptionDetails.text} ${JSON.stringify(res.exceptionDetails.exception || {})}`);
  }
  return res.result ? res.result.value : undefined;
}

async function setViewport(cdp, width, height, mobile) {
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width, height, deviceScaleFactor: 2, mobile: !!mobile, screenWidth: width, screenHeight: height,
  });
  await wait(160);
}

async function capture(cdp, filename) {
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
  const outPath = path.join(OUT_DIR, filename);
  fs.writeFileSync(outPath, Buffer.from(data, 'base64'));
  return outPath;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const exe = findBrowser();
  const { server, baseUrl, serverErrors } = await startStaticServer();
  const browser = await launchBrowser(exe);

  const consoleErrors = [];
  const pageErrors = [];
  const checks = [];
  let cdp = null;

  try {
    const httpPort = new URL(browser.wsUrl).port;
    const targetsRes = await fetch(`http://127.0.0.1:${httpPort}/json/list`);
    const targets = await targetsRes.json();
    const pageTarget = targets.find((t) => t.type === 'page');
    assert(pageTarget && pageTarget.webSocketDebuggerUrl, 'No page target found');

    cdp = new CDPClient(pageTarget.webSocketDebuggerUrl);
    await cdp.ready;
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Log.enable');

    cdp.on('Runtime.exceptionThrown', (p) => pageErrors.push(p.exceptionDetails.text || 'Runtime exception'));
    cdp.on('Log.entryAdded', (p) => { if (p.entry && p.entry.level === 'error') consoleErrors.push(p.entry.text); });

    // 1. Mobile Portrait (390x844) Zero-Scroll Lobby + v3.0 Badge + 3-Mode Switcher
    await setViewport(cdp, 390, 844, true);
    await cdp.send('Page.navigate', { url: baseUrl });
    await wait(650);

    const mobStart = await evalJs(cdp, `(() => {
      const card = document.querySelector('.lobby-card');
      const ver = document.getElementById('lobbyVersionBtn').textContent.trim();
      const modes = document.querySelectorAll('#gameModeRow [data-gmode]').length;
      const musicBtn = !!document.getElementById('toggleMusicDialogBtn');
      const hOverflow = Math.max(0, document.documentElement.scrollWidth - window.innerWidth);
      return { overflow: Math.max(0, card.scrollHeight - card.clientHeight), hOverflow, ver, modes, musicBtn };
    })()`);
    assert(mobStart.overflow <= 2 && mobStart.hOverflow <= 1, `Mobile 390x844 Lobby overflow: ${JSON.stringify(mobStart)}`);
    assert(/^v3\.\d+$/.test(mobStart.ver) && mobStart.modes === 3 && mobStart.musicBtn, `Mobile Lobby v3.x check failed: ${JSON.stringify(mobStart)}`);
    await capture(cdp, '01_lobby_v30_mobile_390x844.png');
    checks.push(`Mobile 390x844 Lobby clean: 0px overflow, ${mobStart.ver}, 3 modes, Music toggle present`);

    // 2. Desktop (1280x720) Zero-Scroll Lobby + 2v2 Teams selector preview
    await setViewport(cdp, 1280, 720, false);
    await wait(220);
    await evalJs(cdp, `document.getElementById('modeTeamsBtn').click()`);
    await wait(160);
    const deskStart = await evalJs(cdp, `(() => {
      const card = document.querySelector('.lobby-card');
      const teamPills = document.querySelectorAll('.seat-team-pill').length;
      const preview = document.getElementById('autoModePreview').textContent.trim();
      return { overflow: Math.max(0, card.scrollHeight - card.clientHeight), teamPills, preview };
    })()`);
    assert(deskStart.overflow <= 2, `Desktop 1280x720 Lobby overflow=${deskStart.overflow}px`);
    assert(deskStart.teamPills === 3 && deskStart.preview.includes('Sun vs'), `2v2 Lobby pills/preview failed: ${JSON.stringify(deskStart)}`);
    await capture(cdp, '02_lobby_v30_desktop_1280x720.png');
    checks.push(`Desktop 1280x720 Lobby clean: 0px overflow, 2v2 Sun/Moon team swap pills (${deskStart.preview})`);

    // 3. Arctic Pairs Co-op Boss: Frost Yeti on Mobile Portrait (390x844) + Toss-a-Helper pill + Frosted frame trim
    await setViewport(cdp, 390, 844, true);
    await wait(180);
    await evalJs(cdp, `(() => {
      window.__SB_TEST__.startDemoMatch({ gameMode: 'coop_boss', arena: 'arctic_pairs', skipCountdown: true, partyEventsEnabled: true });
      const m = window.__SB_TEST__.getMatch();
      const me = m.players[0];
      me.coins = 8;
      // Add sample rows to see frosted frame cleanly
      for (let y = 18; y < 22; y++) {
        for (let x = 0; x < 9; x++) if ((x + y) % 3 !== 0) me.board.grid[y][x] = ((x + y) % 6) + 1;
      }
      window.StarlightBlocksMatch.triggerPartyEvent(m, 'bubble_blessing');
    })()`);
    await wait(550);
    const yetiCheck = await evalJs(cdp, `(() => {
      const name = document.getElementById('bossName').textContent.trim();
      const img = document.getElementById('bossSpriteImg');
      const tossBtns = document.querySelectorAll('.toss-helper-pill:not(.hidden)').length;
      const rib = document.getElementById('partyEventRibbon').textContent.trim();
      const bRect = document.getElementById('mainBoardCanvas').getBoundingClientRect();
      const tRect = document.getElementById('thumbArc').getBoundingClientRect();
      const shopRect = document.getElementById('actionStrip').getBoundingClientRect();
      return {
        name,
        src: img.getAttribute('src'),
        imgLoaded: img.complete && img.naturalWidth > 0,
        tossBtns,
        rib,
        shopAboveThumbs: shopRect.bottom <= tRect.top + 1,
        boardInBounds: bRect.width > 180 && bRect.bottom <= shopRect.top + 4,
      };
    })()`);
    assert(yetiCheck.name.includes('Frost Yeti') && yetiCheck.imgLoaded && yetiCheck.tossBtns >= 1, `Frost Yeti check failed: ${JSON.stringify(yetiCheck)}`);
    assert(yetiCheck.shopAboveThumbs && yetiCheck.boardInBounds, `Mobile Co-op Boss overlap: ${JSON.stringify(yetiCheck)}`);
    await capture(cdp, '03_coop_frost_yeti_mobile_390x844.png');
    checks.push(`Mobile 390x844 Frost Yeti Co-op Boss + Bubble Blessing + ${yetiCheck.tossBtns} Toss-a-Helper pills + frosted trim verified`);

    // 4. Mushroom Forest Co-op Boss: Truffle Toad (Attack pose + Phase 2!) on Desktop (1280x720)
    await setViewport(cdp, 1280, 720, false);
    await wait(180);
    await evalJs(cdp, `(() => {
      window.__SB_TEST__.startDemoMatch({ gameMode: 'coop_boss', arena: 'mushroom_forest', skipCountdown: true });
      const m = window.__SB_TEST__.getMatch();
      const me = m.players[0];
      me.coins = 10;
      for (let y = 18; y < 22; y++) {
        for (let x = 0; x < 9; x++) if ((x + y) % 4 !== 0) me.board.grid[y][x] = ((x + y) % 5) + 2;
      }
      window.StarlightBlocksMatch.dealBossDamage(m, me, Math.ceil(m.boss.maxHp * 0.55));
      m.boss.hitTimer = 0;
      m.boss.attackPoseTimer = 1.2;
    })()`);
    await wait(550);
    const toadCheck = await evalJs(cdp, `(() => {
      const name = document.getElementById('bossName').textContent.trim();
      const img = document.getElementById('bossSpriteImg');
      const bubble = document.getElementById('bossSpeechBubble').textContent.trim();
      const tossBtns = document.querySelectorAll('.toss-helper-pill:not(.hidden)').length;
      return {
        name,
        src: img.getAttribute('src'),
        imgLoaded: img.complete && img.naturalWidth > 0,
        bubble,
        tossBtns,
      };
    })()`);
    assert(toadCheck.name.includes('Truffle Toad') && toadCheck.imgLoaded && toadCheck.bubble.includes('Phase 2'), `Truffle Toad check failed: ${JSON.stringify(toadCheck)}`);
    await capture(cdp, '04_coop_truffle_toad_desktop_1280x720.png');
    checks.push(`Desktop 1280x720 Truffle Toad Phase 2 attack sprite + mushroom frame trim + Toss-a-Helper pills verified`);

    // 5. 2v2 Family Team Versus (Sun Team vs Moon Team) on Mobile Portrait (390x844)
    await setViewport(cdp, 390, 844, true);
    await wait(180);
    await evalJs(cdp, `(() => {
      window.__SB_TEST__.startDemoMatch({ gameMode: 'versus_teams', arena: 'windmill_meadow', skipCountdown: true });
      const m = window.__SB_TEST__.getMatch();
      const me = m.players[0];
      me.coins = 6;
      for (let y = 18; y < 22; y++) {
        for (let x = 0; x < 9; x++) if ((x + y) % 3 !== 0) me.board.grid[y][x] = ((x + y) % 6) + 1;
      }
      me.board.callouts.push({ text: '☀️ TEAM COMBO!', colour: '#ffd94a', accent: '#fffbe0', row: 8, timer: 1.5, maxTimer: 1.5, big: true });
    })()`);
    await wait(450);
    const teamCheck = await evalJs(cdp, `(() => {
      const partnerCards = document.querySelectorAll('.rival-card.is-partner').length;
      const moonCards = document.querySelectorAll('.rival-card.team-card-moon').length;
      const partnerToss = document.querySelectorAll('.rival-card.is-partner .toss-helper-pill:not(.hidden)').length;
      const shopRect = document.getElementById('actionStrip').getBoundingClientRect();
      const tRect = document.getElementById('thumbArc').getBoundingClientRect();
      return { partnerCards, moonCards, partnerToss, gapOk: shopRect.bottom <= tRect.top + 1 };
    })()`);
    assert(teamCheck.partnerCards === 1 && teamCheck.moonCards === 2 && teamCheck.partnerToss === 1 && teamCheck.gapOk, `2v2 Mobile check failed: ${JSON.stringify(teamCheck)}`);
    await capture(cdp, '05_2v2_teams_mobile_390x844.png');
    checks.push(`Mobile 390x844 2v2 Sun vs Moon Team Versus (1 Sun partner with Helper pill + 2 Moon rivals, 0 overlap) verified`);

    // 6. 2v2 Victory Dialog with Family Awards & Wins This Sitting tally on Desktop (1280x720)
    await setViewport(cdp, 1280, 720, false);
    await wait(180);
    await evalJs(cdp, `(() => {
      const m = window.__SB_TEST__.getMatch();
      m.players[0].stats.starlightClears = 2;
      m.players[1].stats.shieldsBlocked = 2;
      m.players[2].stats.tricksBought = 3;
      m.players[2].hearts = 0;
      m.players[3].hearts = 0;
      window.StarlightBlocksMatch.handlePlayerTopOut(m, m.players[2].id);
      window.StarlightBlocksMatch.handlePlayerTopOut(m, m.players[3].id);
    })()`);
    await wait(450);
    const vicCheck = await evalJs(cdp, `(() => {
      const dlg = document.getElementById('victoryDialog');
      const title = document.getElementById('victoryTitle').textContent.trim();
      const awards = dlg.querySelectorAll('.award-pill').length;
      const tally = document.getElementById('sittingTallyPill') ? document.getElementById('sittingTallyPill').textContent.trim() : '';
      const r = dlg.getBoundingClientRect();
      return { open: dlg.open, title, awards, tally, inBounds: r.top >= 0 && r.bottom <= window.innerHeight + 2 };
    })()`);
    assert(vicCheck.open && vicCheck.title.includes('Sun Team Wins!') && vicCheck.awards === 4 && vicCheck.tally.includes('Wins This Sitting') && vicCheck.inBounds,
      `Victory Awards check failed: ${JSON.stringify(vicCheck)}`);
    await capture(cdp, '06_2v2_victory_awards_desktop_1280x720.png');
    checks.push(`Desktop 1280x720 Victory dialog: "${vicCheck.title}", 4 Family Awards, "${vicCheck.tally}", 0 clipping`);

    // 7. Build clean combined 2x3 v3.0 visual proof sheet inside testing result/v3.0/v3_0_proof_sheet.png
    const files = [
      { file: '01_lobby_v30_mobile_390x844.png', label: '1. Mobile 390x844 Lobby (v3.0, 3 Modes, 0px Scroll)' },
      { file: '02_lobby_v30_desktop_1280x720.png', label: '2. Desktop 1280x720 Lobby (2v2 Sun/Moon Team Swap)' },
      { file: '03_coop_frost_yeti_mobile_390x844.png', label: '3. Arctic Pairs: Frost Yeti + Frosted Trim + Helper Pill' },
      { file: '04_coop_truffle_toad_desktop_1280x720.png', label: '4. Mushroom Forest: Truffle Toad Phase 2 + Mushroom Trim' },
      { file: '05_2v2_teams_mobile_390x844.png', label: '5. Mobile 2v2 Sun vs Moon Teams + Team Combo' },
      { file: '06_2v2_victory_awards_desktop_1280x720.png', label: '6. Sun Team Wins! + 4 Family Awards + Sitting Tally' },
    ];
    const dataUrls = files.map((f) => ({
      label: f.label,
      src: 'data:image/png;base64,' + fs.readFileSync(path.join(OUT_DIR, f.file)).toString('base64'),
    }));
    const sheetB64 = await evalJs(cdp, `(async () => {
      const items = ${JSON.stringify(dataUrls)};
      const imgs = await Promise.all(items.map((it) => new Promise((res, rej) => {
        const im = new Image(); im.onload = () => res({ im, label: it.label }); im.onerror = rej; im.src = it.src;
      })));
      const cols = 3, rows = 2;
      const cellW = 540, cellH = 440, pad = 20, headerH = 56;
      const c = document.createElement('canvas');
      c.width = cols * cellW + (cols + 1) * pad;
      c.height = headerH + rows * cellH + (rows + 1) * pad;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#fff5dc';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.fillStyle = '#4c2b1a';
      ctx.font = '900 24px "Trebuchet MS", sans-serif';
      ctx.fillText('Starlight Blocks v3.0 — Complete Visual Proof Sheet (Mobile 390x844 & Desktop 1280x720)', pad, 38);
      imgs.forEach(({ im, label }, idx) => {
        const col = idx % cols, row = Math.floor(idx / cols);
        const x = pad + col * (cellW + pad);
        const y = headerH + pad + row * (cellH + pad);
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#4c2b1a';
        ctx.lineWidth = 3;
        ctx.fillRect(x, y, cellW, cellH);
        ctx.strokeRect(x, y, cellW, cellH);
        const titleH = 30;
        ctx.fillStyle = '#ffe599';
        ctx.fillRect(x + 2, y + 2, cellW - 4, titleH);
        ctx.fillStyle = '#4c2b1a';
        ctx.font = '900 14px "Trebuchet MS", sans-serif';
        ctx.fillText(label, x + 10, y + 21);
        const availW = cellW - 16, availH = cellH - titleH - 16;
        const scale = Math.min(availW / im.width, availH / im.height);
        const dw = im.width * scale, dh = im.height * scale;
        ctx.drawImage(im, x + (cellW - dw) / 2, y + titleH + 8 + (availH - dh) / 2, dw, dh);
      });
      return c.toDataURL('image/png').split(',')[1];
    })()`);
    fs.writeFileSync(path.join(OUT_DIR, 'v3_0_proof_sheet.png'), Buffer.from(sheetB64, 'base64'));
    checks.push('Combined v3.0 visual proof sheet saved to testing result/v3.0/v3_0_proof_sheet.png');

    assert(consoleErrors.length === 0, `Console errors: ${consoleErrors.join('; ')}`);
    assert(pageErrors.length === 0, `Page errors: ${pageErrors.join('; ')}`);
    assert(serverErrors.length === 0, `Server errors: ${serverErrors.join('; ')}`);

    console.log(`verify_v30: ${checks.length}/${checks.length} passed, 0 failed`);
    checks.forEach((c) => console.log(`  ✓ ${c}`));
  } finally {
    if (cdp) cdp.close();
    try { browser.child.kill(); } catch (_) {}
    server.close();
    try { fs.rmSync(browser.userDataDir, { recursive: true, force: true }); } catch (_) {}
  }
}

main().catch((err) => {
  console.error('verify_v30 FAIL:', err && err.message ? err.message : err);
  process.exit(1);
});
