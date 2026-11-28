// Build data.js (scenes + timeline) and, when narration exists, the mixed soundtrack.
// usage: node build.mjs            -> uses audio/<id>.wav durations, or estimates if missing
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const cfg = JSON.parse(readFileSync(join(here, 'scenes.json'), 'utf8'));
const LEAD = 0.6, TAIL = 0.9;          // silence before and after each scene's speech
const CPS = 14.5;                      // nominal Thai speaking rate used when authoring cue times

const dur = f => parseFloat(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString());
let start = 0, haveAll = true;
const timeline = cfg.scenes.map(s => {
  const wav = join(here, 'audio', `${s.id}.wav`);
  const nominal = s.narration.replace(/\s/g, '').length / CPS;
  let speech = nominal;
  if (existsSync(wav)) speech = dur(wav); else haveAll = false;
  const x = { id: s.id, start, speechStart: LEAD, speechDur: speech, dur: LEAD + speech + TAIL, k: speech / nominal };
  start += x.dur;
  return x;
});
writeFileSync(join(here, 'data.js'), `window.SCENES=${JSON.stringify(cfg.scenes)};\nwindow.TIMELINE=${JSON.stringify(timeline)};\n`);
console.log(`total ${start.toFixed(1)}s · ${haveAll ? 'real narration' : 'ESTIMATED timing (no narration yet)'}`);

if (haveAll) {
  // One soundtrack: each scene's speech placed at start+LEAD, padded to the scene length.
  const parts = [];
  for (const x of timeline) {
    parts.push('-i', join(here, 'audio', `${x.id}.wav`));
  }
  const filters = timeline.map((x, i) =>
    `[${i}:a]aresample=48000,adelay=${Math.round(LEAD * 1000)}|${Math.round(LEAD * 1000)},apad=whole_dur=${x.dur.toFixed(3)}[a${i}]`);
  const concat = timeline.map((_, i) => `[a${i}]`).join('') + `concat=n=${timeline.length}:v=0:a=1,loudnorm=I=-16:TP=-1.5[out]`;
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...parts, '-filter_complex', [...filters, concat].join(';'),
    '-map', '[out]', '-ac', '2', join(here, 'audio', 'narration.wav')]);
  console.log('soundtrack audio/narration.wav');
}
