// Render index.html frame by frame (deterministic seek(t)) and encode MP4 with ffmpeg.
// usage: node render.mjs [out.mp4] [--fps 30] [--from s --to s] [--still t:file.png ...]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'); // pre-installed, resolved via NODE_PATH
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const out = resolve(args.find(a => a.endsWith('.mp4')) || join(here, 'out', 'ai-frontier.mp4'));
const fps = +opt('--fps', 30);
const stills = args.filter((a, i) => args[i - 1] === '--still');

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
await page.goto(pathToFileURL(join(here, 'index.html')).href);
await page.evaluate(async () => { // hidden scenes do not request fonts, so load every face up front
  for (const f of ['400 40px Prompt','600 40px Prompt','700 40px Prompt','400 40px Sarabun','600 40px Sarabun']) { try { await document.fonts.load(f, 'กขAa1'); } catch (e) {} }
  await document.fonts.ready; });
const total = await page.evaluate(() => window.__total);

if (stills.length) {
  for (const s of stills) { const [t, f] = s.split(':'); await page.evaluate(x => seek(x), +t); await page.screenshot({ path: f }); console.log('still', t, f); }
  await browser.close(); process.exit(0);
}

const from = +opt('--from', 0), to = +opt('--to', total);
const audio = join(here, 'audio', 'narration.wav');
mkdirSync(dirname(out), { recursive: true });
const withAudio = existsSync(audio) && from === 0 && to >= total;
const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', 'pipe:0',
  ...(withAudio ? ['-i', audio, '-c:a', 'aac', '-b:a', '192k', '-shortest'] : []),
  '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
let ffExit = null;
ff.on('close', c => { ffExit = c; });
ff.stdin.on('error', () => {});

const n = Math.ceil((to - from) * fps);
for (let i = 0; i < n; i++) {
  await page.evaluate(x => seek(x), from + i / fps);
  const buf = await page.screenshot({ type: 'jpeg', quality: 92 });
  if (ffExit !== null) { await browser.close(); console.error(`\nffmpeg exited (${ffExit}) at frame ${i}`); process.exit(1); }
  if (!ff.stdin.write(buf)) await new Promise(r => { ff.stdin.once('drain', r); ff.once('close', r); });
  if (i % (fps * 10) === 0) process.stdout.write(`\r${(from + i / fps).toFixed(0)}s / ${to.toFixed(0)}s`);
}
ff.stdin.end();
if (ffExit === null) await new Promise(r => ff.on('close', r));
if (ffExit) { await browser.close(); console.error(`ffmpeg failed (${ffExit})`); process.exit(1); }
await browser.close();
console.log(`\n${withAudio ? 'with narration' : 'SILENT preview'} -> ${out}`);
