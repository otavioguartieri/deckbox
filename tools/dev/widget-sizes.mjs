// Shows one widget at thirteen sizes of the 12 x 6 grid (1x1 up to 6x2) in the real panel with the demo data, at two
// screen sizes and two text sizes, and reports for each box what spills out of it. Screenshots in .ui-site/shots.
//
//   node tools/dev/widget-sizes.mjs quotaring '{"provider":"claude","limit":"dual"}'
//   node tools/dev/widget-sizes.mjs spotify '{}' "document.querySelectorAll('.sp').forEach((e) => e.classList.add('ctl-on'))"
//     (a third argument runs in the page before the check: a state that needs a tap, say)
//
// Needs Python (tools/pages/build.py) and Edge or Chrome; Node 22+ for the built-in WebSocket.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';

const [type, optionsJson = '{}', before = ''] = process.argv.slice(2);
if (!type) { console.error('usage: node tools/dev/widget-sizes.mjs <type> [options json]'); process.exit(1); }
const root = resolve(import.meta.dirname, '..', '..');
const site = join(root, '.ui-site');
const shots = join(site, 'shots');
const port = 8791;
const python = process.platform === 'win32' ? 'python' : 'python3';
const browser = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium',
].find(existsSync);
if (!browser) { console.error('Edge or Chrome not found'); process.exit(1); }

if (spawnSync(python, [join(root, 'tools/pages/build.py'), site], { stdio: 'ignore' }).status) { console.error('demo build failed'); process.exit(1); }
mkdirSync(shots, { recursive: true });
const options = JSON.parse(optionsJson);
const places = [[0, 0, 4, 3], [4, 0, 1, 1], [5, 0, 2, 1], [4, 1, 1, 3], [5, 1, 2, 2], [7, 0, 5, 2], [7, 2, 3, 2], [10, 2, 2, 2],
  [0, 3, 4, 1], [0, 4, 6, 2], [6, 4, 6, 2], [5, 3, 1, 1], [6, 3, 1, 1]];
const widgets = places.map(([x, y, w, h], i) => ({ id: `s${i}`, type, x, y, w, h, options }));
const scales = [100, 140];
for (const scale of scales) {
  const config = { night: { enabled: false }, shortcuts: [], display: { idleReturnSec: 0, language: 'pt-BR', appearance: { fontScale: scale } },
    pages: [{ id: 'sizes', title: 'Sizes', widgets }] };
  writeFileSync(join(site, `sizes-${scale}.html`),
    `<script>localStorage.clear();localStorage.setItem('pb-demo-config',${JSON.stringify(JSON.stringify(config))});location.replace('/panel/')</script>`);
}

const server = spawn(python, [join(root, 'tools/ui-tests/serve.py'), site, String(port)], { stdio: 'ignore' });
const profile = join(tmpdir(), 'phonebox-widget-sizes-browser'); // outside .ui-site: the demo build empties that folder
const chrome = spawn(browser, ['--headless=new', '--disable-gpu', '--remote-debugging-port=9333', `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const done = (code) => { chrome.kill(); server.kill(); process.exit(code); };

let targets;
for (let i = 0; i < 60 && !targets; i++) { await wait(250); try { targets = await (await fetch('http://127.0.0.1:9333/json')).json(); } catch {} }
if (!targets) { console.error('browser did not start'); done(1); }
const socket = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
await new Promise((r) => socket.addEventListener('open', r));
let seq = 0;
const pending = new Map();
socket.addEventListener('message', (e) => { const m = JSON.parse(e.data); pending.get(m.id)?.(m.result); });
const send = (method, params = {}) => new Promise((r) => { const id = ++seq; pending.set(id, r); socket.send(JSON.stringify({ id, method, params })); });

const probe = (selector) => [...document.querySelectorAll(selector)].map((box) => {
  const b = box.getBoundingClientRect();
  const shown = (e) => e.getClientRects().length && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden';
  const leaves = [...box.querySelectorAll('*')].filter((e) => shown(e) && (e instanceof SVGSVGElement || [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())));
  const out = leaves.filter((e) => { const r = e.getBoundingClientRect(); return r.left < b.left - 1 || r.right > b.right + 1 || r.top < b.top - 1 || r.bottom > b.bottom + 1; });
  const cut = leaves.filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).textOverflow === 'ellipsis');
  return `${String(Math.round(b.width)).padStart(4)}x${String(Math.round(b.height)).padEnd(4)} ${out.length ? 'SPILL ' + out.map((e) => `${e.className?.baseVal ?? e.className}:"${e.textContent.trim().slice(0, 18)}"`).join(' ') : 'ok'}${cut.length ? ` (${cut.length} cut with …)` : ''}`;
});

let spills = 0;
await send('Page.enable');
for (const [width, height] of [[780, 360], [1560, 720]]) {
  for (const scale of scales) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: `http://127.0.0.1:${port}/sizes-${scale}.html` });
    await wait(4500);
    if (before) { await send('Runtime.evaluate', { expression: before }); await wait(400); }
    const lines = (await send('Runtime.evaluate', { expression: `(${probe})(${JSON.stringify('.w-' + type)})`, returnByValue: true })).result.value || [];
    spills += lines.filter((l) => l.includes('SPILL')).length;
    console.log(`== screen ${width}x${height}, text ${scale}%\n${lines.join('\n') || '(widget not rendered)'}`);
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(shots, `${type}-${width}-${scale}.png`), Buffer.from(shot.data, 'base64'));
  }
}
console.log(`\n${spills ? spills + ' boxes spill' : 'no box spills'}; screenshots in ${shots}`);
done(spills ? 2 : 0);
