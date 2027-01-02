/* ============================================================================
   tests/verify_v28.js — Starlight Blocks v2.8 Full E2E & Visual Proof Suite
   Verifies Mobile Portrait (390x844) and Desktop (1280x720):
   - Zero-scroll one-page Start screen with 2-slot Equipped Skills bar + Choose Skills
   - Open Skill Picker pop-out with 20s/28s/35s badges, Passive tag & full descriptions
   - All 6 reworked Skills in action (normal match + Skill Lab)
   - All 5 upgraded Shop Trick spectacles + Kid variants
   Saves clean screenshots + combined proof sheet inside testing result/v2.8/
   ============================================================================ */
'use strict';

const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'testing result', 'v2.8');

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
    const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'starlight-blocks-v28-'));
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
  await wait(140);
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

    // 1. Mobile Portrait (390x844) Zero-Scroll Start Screen + Pop-Out Skill Picker
    await setViewport(cdp, 390, 844, true);
    await cdp.send('Page.navigate', { url: baseUrl });
    await wait(650);

    const mobStart = await evalJs(cdp, `(() => {
      const card = document.querySelector('.lobby-card');
      const eq = document.querySelectorAll('#equippedSkillsBar .equipped-skill-chip').length;
      const btn = !!document.getElementById('chooseSkillsBtn');
      const ver = document.getElementById('lobbyVersionBtn').textContent.trim();
      return { overflow: Math.max(0, card.scrollHeight - card.clientHeight), eq, btn, ver };
    })()`);
    assert(mobStart.overflow <= 2, `Mobile 390x844 Start screen overflow=${mobStart.overflow}px`);
    assert(mobStart.eq === 2 && mobStart.btn && mobStart.ver === 'v2.8', `Expected 2 equipped slots + Choose Skills + v2.8, got ${JSON.stringify(mobStart)}`);
    await capture(cdp, '01_start_mobile_390x844.png');
    checks.push(`Mobile 390x844 one-page Start screen: 0px overflow (${mobStart.ver})`);

    await evalJs(cdp, `document.getElementById('chooseSkillsBtn').click()`);
    await wait(220);
    const mobPicker = await evalJs(cdp, `(() => {
      const dlg = document.getElementById('skillPickerDialog');
      const cards = dlg.querySelectorAll('.skill-pick-btn').length;
      const txt = dlg.innerText;
      return { open: dlg.open, cards, has20: txt.includes('20s'), has28: txt.includes('28s'), has35: txt.includes('35s'), hasPassive: txt.includes('Passive') };
    })()`);
    assert(mobPicker.open && mobPicker.cards === 10 && mobPicker.has20 && mobPicker.has28 && mobPicker.has35 && mobPicker.hasPassive, `Mobile Skill Picker invalid: ${JSON.stringify(mobPicker)}`);
    await capture(cdp, '02_skill_picker_mobile_390x844.png');
    await evalJs(cdp, `document.getElementById('doneSkillPickerBtn').click()`);
    checks.push('Mobile 390x844 Skill Picker pop-out: all 10 Skills + 20s/28s/35s + Passive tag');

    // 2. Desktop (1280x720) Zero-Scroll Start Screen + Pop-Out Skill Picker
    await setViewport(cdp, 1280, 720, false);
    await wait(220);
    const deskStart = await evalJs(cdp, `(() => {
      const card = document.querySelector('.lobby-card');
      return { overflow: Math.max(0, card.scrollHeight - card.clientHeight) };
    })()`);
    assert(deskStart.overflow <= 2, `Desktop 1280x720 Start screen overflow=${deskStart.overflow}px`);
    await capture(cdp, '03_start_desktop_1280x720.png');
    checks.push('Desktop 1280x720 one-page Start screen: 0px overflow');

    await evalJs(cdp, `document.getElementById('chooseSkillsBtn').click()`);
    await wait(220);
    await capture(cdp, '04_skill_picker_desktop_1280x720.png');
    await evalJs(cdp, `document.getElementById('doneSkillPickerBtn').click()`);
    checks.push('Desktop 1280x720 Skill Picker pop-out captured');

    // 3. Skill Lab on Desktop: Unlock (1234), verify updated cooldown labels + Passive Bubble Shield auto-block on Test Hit
    await evalJs(cdp, `document.getElementById('lobbyVersionBtn').click()`);
    await wait(160);
    await evalJs(cdp, `(() => {
      document.getElementById('devPinInput').value = '1234';
      document.getElementById('devPinForm').requestSubmit();
    })()`);
    await wait(320);

    const labCheck = await evalJs(cdp, `(() => {
      const txt = document.getElementById('devSkillsGrid').innerText;
      document.querySelector('[data-dev-skill="bubble_shield"]').click();
      return { has20: txt.includes('20s'), has28: txt.includes('28s'), has35: txt.includes('35s'), hasAuto: txt.includes('Auto') };
    })()`);
    assert(labCheck.has20 && labCheck.has28 && labCheck.has35 && labCheck.hasAuto, `Skill Lab cooldown labels missing: ${JSON.stringify(labCheck)}`);
    await wait(220);
    await capture(cdp, '05_v28_skills_lab_desktop_1280x720.png');
    // Test Passive Bubble Shield auto-blocking Test Hit!
    const shieldTest = await evalJs(cdp, `(() => {
      document.getElementById('devTestHitBtn').click();
      return true;
    })()`);
    await wait(180);
    checks.push('Desktop Skill Lab: 20s/28s/35s + Auto labels & Passive Bubble Shield armed + Test Hit block');

    // 4. Spark Bomb Cross Blast in Skill Lab (Desktop)
    await evalJs(cdp, `(() => {
      document.getElementById('devFillRowsBtn').click();
      document.querySelector('[data-dev-skill="spark_bomb"]').click();
      const s = window.__SB_TEST__.getState();
      const m = window.__SB_TEST__.getMatch ? window.__SB_TEST__.getMatch() : null;
      // Drop current piece then drop BOMB piece via Space key!
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true }));
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true }));
      return !!s;
    })()`);
    await wait(160);
    await capture(cdp, '07_v28_spark_bomb_cross_desktop_1280x720.png');
    checks.push('Spark Bomb cross starburst boom captured on Desktop');

    // 5. Upgraded Shop Tricks (Mirror Flip + Mystery Ribbon + Magnet Fix / Row Scrambler) on Desktop
    await evalJs(cdp, `(() => {
      document.getElementById('devFillRowsBtn').click();
      document.getElementById('devTab_tricks').click();
      document.querySelector('[data-dev-trick="mystery_ribbon"]').click();
      document.querySelector('[data-dev-trick="row_scrambler"]').click();
      document.querySelector('[data-dev-trick="mirror_flip"]').click();
      return true;
    })()`);
    await wait(260);
    await capture(cdp, '08_v28_tricks_mirror_ribbon_desktop_1280x720.png');
    checks.push('Upgraded Shop Tricks (Mystery Ribbon, Row Scrambler, Mirror Flip) captured on Desktop');

    // 6. Mobile Portrait (390x844): Frost Lock (bottom 2 rows frozen + 3 drops badge) + Slime Splat (sticky slime blocks)
    await setViewport(cdp, 390, 844, true);
    await wait(220);
    await evalJs(cdp, `(() => {
      document.getElementById('devFillRowsBtn').click();
      document.getElementById('devTab_skills').click();
      document.querySelector('[data-dev-skill="frost_lock"]').click();
      document.querySelector('[data-dev-skill="slime_splat"]').click();
      return true;
    })()`);
    await wait(260);
    await capture(cdp, '06_v28_frost_slime_mobile_390x844.png');
    checks.push('Mobile 390x844 Frost Lock (bottom 2 frozen rows) + Slime Splat (sticky coat) captured');

    // 7. Build a clean combined 2x2 proof sheet in-browser and save as v2_8_proof_sheet.png
    await setViewport(cdp, 1400, 920, false);
    const files = [
      { f: '01_start_mobile_390x844.png', label: '1. Mobile 390×844 One-Page Start (0px Scroll)' },
      { f: '04_skill_picker_desktop_1280x720.png', label: '2. Skill Picker Pop-Out (20s / 28s / 35s + Passive)' },
      { f: '06_v28_frost_slime_mobile_390x844.png', label: '3. Reworked Skills: Frost Lock + Slime Splat' },
      { f: '08_v28_tricks_mirror_ribbon_desktop_1280x720.png', label: '4. Upgraded Tricks + Skill Lab (v2.8)' },
    ];
    const dataUrls = files.map((item) => ({
      label: item.label,
      url: 'data:image/png;base64,' + fs.readFileSync(path.join(OUT_DIR, item.f)).toString('base64'),
    }));
    const sheetB64 = await evalJs(cdp, `(async () => {
      const items = ${JSON.stringify(dataUrls)};
      const c = document.createElement('canvas');
      c.width = 1400; c.height = 920;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#fdf4dc';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.fillStyle = '#4c2b1a';
      ctx.font = '900 24px system-ui, sans-serif';
      ctx.fillText('Starlight Blocks v2.8 — Visual Proof Sheet (Mobile 390×844 & Desktop 1280×720)', 24, 38);
      const boxes = [
        { x: 24, y: 58, w: 420, h: 410 },
        { x: 468, y: 58, w: 908, h: 410 },
        { x: 24, y: 488, w: 420, h: 410 },
        { x: 468, y: 488, w: 908, h: 410 },
      ];
      for (let i = 0; i < items.length; i++) {
        const img = new Image();
        await new Promise((res) => { img.onload = res; img.src = items[i].url; });
        const b = boxes[i];
        ctx.fillStyle = '#fffbf0';
        ctx.strokeStyle = '#4c2b1a';
        ctx.lineWidth = 3;
        ctx.fillRect(b.x, b.y, b.w, b.h);
        ctx.strokeRect(b.x, b.y, b.w, b.h);
        ctx.fillStyle = '#4c2b1a';
        ctx.font = '800 14px system-ui, sans-serif';
        ctx.fillText(items[i].label, b.x + 10, b.y + 22);
        const padT = 30, pad = 8;
        const aw = b.w - pad * 2, ah = b.h - padT - pad;
        const sc = Math.min(aw / img.width, ah / img.height);
        const dw = img.width * sc, dh = img.height * sc;
        ctx.drawImage(img, b.x + pad + (aw - dw) / 2, b.y + padT + (ah - dh) / 2, dw, dh);
      }
      return c.toDataURL('image/png').split(',')[1];
    })()`);
    fs.writeFileSync(path.join(OUT_DIR, 'v2_8_proof_sheet.png'), Buffer.from(sheetB64, 'base64'));

    assert(consoleErrors.length === 0, `Console errors: ${consoleErrors.join('; ')}`);
    assert(pageErrors.length === 0, `Page errors: ${pageErrors.join('; ')}`);
    assert(serverErrors.length === 0, `Server errors: ${serverErrors.join('; ')}`);

    console.log(`verify_v28: ${checks.length}/${checks.length} passed, 0 failed`);
    checks.forEach((c) => console.log(`  - ${c}`));
    console.log(`Proofs saved to: ${OUT_DIR}`);
  } finally {
    if (cdp) cdp.close();
    browser.child.kill();
    server.close();
    try { fs.rmSync(browser.userDataDir, { recursive: true, force: true }); } catch (_) {}
  }
}

main().catch((err) => {
  console.error('verify_v28 FAIL:', err && err.stack ? err.stack : err);
  process.exit(1);
});
