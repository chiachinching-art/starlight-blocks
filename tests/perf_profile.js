/* ============================================================================
   tests/perf_profile.js — Real-Phone Portrait Performance Profiler (v2.4)
   Profiles 360x640, 390x844, 412x915 (DPR 2, 4x mobile CPU throttle) across:
   1. Normal play
   2. Line clears
   3. Skill cut-ins
   4. Party Events
   5. Co-op Boss attacks
   6. 4-player matches
   Usage: node tests/perf_profile.js --label baseline|postfix
   ============================================================================ */
'use strict';

const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const labelIdx = args.indexOf('--label');
const LABEL = (labelIdx !== -1 && args[labelIdx + 1]) ? args[labelIdx + 1] : 'baseline';
const OUT_DIR = path.join(ROOT, 'testing result', LABEL === 'v31' ? 'v3.1' : 'v2.4');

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
    const server = http.createServer((req, res) => {
      const reqUrl = new URL(req.url, 'http://127.0.0.1');
      let rel = decodeURIComponent(reqUrl.pathname);
      if (rel === '/') rel = '/index.html';
      const full = path.normalize(path.join(ROOT, rel));
      if (!full.startsWith(ROOT) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(full).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(full).pipe(res);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function launchBrowser(exePath) {
  return new Promise((resolve, reject) => {
    const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-perf-'));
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
      '--window-size=412,915',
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
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(String(ev.data));
    if (msg.id && pending.has(msg.id)) {
      const p = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) p.reject(new Error(msg.error.message));
      else p.resolve(msg.result);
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
    close() { ws.close(); },
  };
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function evalJs(cdp, expr) {
  const res = await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (res.exceptionDetails) {
    throw new Error(`Eval error: ${res.exceptionDetails.text}`);
  }
  return res.result ? res.result.value : undefined;
}

const VIEWPORTS = [
  { name: '360x640', width: 360, height: 640, dpr: 2 },
  { name: '390x844', width: 390, height: 844, dpr: 2 },
  { name: '412x915', width: 412, height: 915, dpr: 2 },
];

const SCENARIOS = [
  {
    id: 'normal_play',
    label: 'Normal Play (1v1)',
    setup: `window.__SB_TEST__.startDemoMatch({ players: 2, populateBoard: true, seed: 101 });`,
    pulse: null,
  },
  {
    id: 'line_clears',
    label: 'Line Clears + Coins',
    setup: `window.__SB_TEST__.startDemoMatch({ players: 2, populateBoard: true, withCallout: 'STARLIGHT!', withFlyingCoins: true, seed: 102 });`,
    pulse: `
      window.__SB_TEST__.startDemoMatch({ players: 2, populateBoard: true, withCallout: 'DOUBLE!', withFlyingCoins: true, seed: 102 });
      window.__SB_TEST__.triggerSkillFxDemo('star_sweep', true);
    `,
  },
  {
    id: 'skill_cutins',
    label: 'Skill Cut-Ins',
    setup: `window.__SB_TEST__.startDemoMatch({ players: 4, populateBoard: true, withCutIn: 'dragon_blast', seed: 103 }); window.__SB_TEST__.triggerSkillFxDemo('dragon_blast', true);`,
    pulse: `window.__SB_TEST__.triggerSkillFxDemo('rainbow_beam', true);`,
  },
  {
    id: 'party_events',
    label: 'Party Events',
    setup: `window.__SB_TEST__.startDemoMatch({ players: 4, populateBoard: true, partyEventsEnabled: true, withPartyEvent: 'coin_rain', withFlyingCoins: true, seed: 104 });`,
    pulse: null,
  },
  {
    id: 'coop_boss',
    label: 'Co-op Boss Attacks',
    setup: `window.__SB_TEST__.startDemoMatch({ players: 4, gameMode: 'coop_boss', populateBoard: true, withBossAttack: true, withBossHit: true, withStarlightZone: true, seed: 105 });`,
    pulse: `window.__SB_TEST__.startDemoMatch({ players: 4, gameMode: 'coop_boss', populateBoard: true, withBossAttack: true, withBossHit: true, seed: 105 });`,
  },
  {
    id: 'four_player',
    label: '4-Player Match',
    setup: `window.__SB_TEST__.startDemoMatch({ players: 4, populateBoard: true, withSpellArc: true, sunsetFever: true, withFlyingCoins: true, seed: 106 });`,
    pulse: null,
  },
  {
    id: 'teams_2v2',
    label: '2v2 Teams + Helpers',
    setup: `window.__SB_TEST__.startDemoMatch({ players: 4, gameMode: 'versus_teams', populateBoard: true, withSpellArc: true, withFlyingCoins: true, seed: 107 });`,
    pulse: null,
  },
];

async function run() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const { server, baseUrl } = await startStaticServer();
  const exePath = findBrowser();
  const browser = await launchBrowser(exePath);
  const cdp = await connectCdp(browser.port);

  try {
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    // 4x CPU throttle simulates real mid-range mobile phone main-thread budget
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

    const results = {
      label: LABEL,
      timestamp: new Date().toISOString(),
      cpuThrottleRate: 4,
      viewports: {},
    };

    for (const vp of VIEWPORTS) {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: vp.width,
        height: vp.height,
        deviceScaleFactor: vp.dpr,
        mobile: true,
      });
      await cdp.send('Page.navigate', { url: `${baseUrl}/index.html` });
      for (let tries = 0; tries < 40; tries++) {
        const ready = await evalJs(cdp, 'Boolean(window.__SB_TEST__ && window.__SB_PERF__)');
        if (ready) break;
        await wait(150);
      }

      results.viewports[vp.name] = {};
      for (const sc of SCENARIOS) {
        await evalJs(cdp, sc.setup);
        await wait(250);
        await evalJs(cdp, 'window.__SB_PERF__.startRecording();');
        await wait(700);
        if (sc.pulse) {
          await evalJs(cdp, sc.pulse);
        }
        await wait(700);
        const snap = await evalJs(cdp, 'window.__SB_PERF__.stopRecording();');
        results.viewports[vp.name][sc.id] = snap;
      }
      // Verify touch input buffering at phone size (pointerdown during hit-pause flushes cleanly)
      results.viewports[vp.name].touchInputBuffer = await evalJs(cdp, `(() => {
        window.__SB_TEST__.startDemoMatch({ players: 2, populateBoard: false, seed: 311 });
        const st0 = window.__SB_TEST__.getState();
        const btnRight = document.getElementById('btnRight');
        const btnRot = document.getElementById('btnRotate');
        const evOpts = { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'touch', isPrimary: true };
        if (btnRight) btnRight.dispatchEvent(new PointerEvent('pointerdown', evOpts));
        if (btnRot) btnRot.dispatchEvent(new PointerEvent('pointerdown', evOpts));
        const st1 = window.__SB_TEST__.getState();
        return {
          dpr: window.devicePixelRatio,
          quality: window.__SB_PERF__.getSnapshot().effectiveQuality,
          movedOrRotated: Boolean(st1 && st0 && (st1.activeX !== st0.activeX || st1.activeRot !== st0.activeRot)),
        };
      })()`);
    }

    const outPath = path.join(OUT_DIR, `perf_${LABEL}.json`);
    fs.writeFileSync(outPath, JSON.stringify(results, null, 2));

    console.log(`\n=== Starlight Blocks Phone Performance Report (${LABEL.toUpperCase()}, 4x Mobile CPU) ===`);
    for (const vp of VIEWPORTS) {
      console.log(`\n[${vp.name} @ DPR ${vp.dpr}]`);
      for (const sc of SCENARIOS) {
        const s = results.viewports[vp.name][sc.id];
        console.log(
          `  ${sc.label.padEnd(20)} | FPS: ${String(s.fps).padStart(5)} | avgFrame: ${String(s.avgFrameMs).padStart(6)}ms | worstFrame: ${String(s.worstFrameMs).padStart(6)}ms | avgWork: ${String(s.avgWorkMs).padStart(5)}ms | >50ms: ${String(s.longTasksOver50ms).padStart(2)} | peakPt: ${String(s.peakParticles).padStart(3)} | board: ${s.canvasSize}`
        );
      }
      const tb = results.viewports[vp.name].touchInputBuffer;
      if (tb) {
        console.log(`  Touch & Quality      | DPR: ${tb.dpr} | Effective Quality: ${tb.quality} | Instant Touch OK: ${tb.movedOrRotated}`);
      }
    }
    console.log(`\nSaved to: ${outPath}`);
  } finally {
    cdp.close();
    browser.child.kill();
    server.close();
    try { fs.rmSync(browser.userDataDir, { recursive: true, force: true }); } catch (_) {}
  }
}

run().catch((err) => {
  console.error('PERF PROFILE FAILED:', err);
  process.exit(1);
});
