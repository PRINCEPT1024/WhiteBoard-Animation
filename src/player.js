// Browser player: loads a script, plays/scrubs it, and exposes window.WB
// for the MP4 exporter (tools/render.mjs).
import { Whiteboard } from './engine.js';

const params = new URLSearchParams(location.search);
const scriptPath = params.get('script') || 'scripts/demo-sales-pitch.json';
const renderMode = params.has('render');
if (renderMode) document.body.classList.add('render');

const $ = (id) => document.getElementById(id);
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// Subtle paper grain, generated once.
function paperGrain() {
  const c = document.createElement('canvas');
  c.width = c.height = 160;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(160, 160);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 120 + rnd() * 135;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 10;
  }
  ctx.putImageData(img, 0, 0);
  return `url(${c.toDataURL()})`;
}

async function main() {
  const stage = $('stage');
  stage.style.setProperty('--wb-grain', paperGrain());

  let script;
  try {
    const res = await fetch(scriptPath, { cache: 'no-store' });
    if (!res.ok) throw new Error(`Could not load ${scriptPath} (HTTP ${res.status})`);
    script = await res.json();
  } catch (err) {
    stage.innerHTML = `<div class="error">${err.message}</div>`;
    window.WB = { error: err.message };
    throw err;
  }

  const wb = await new Whiteboard(stage, script).build();
  window.WB = {
    ready: true,
    duration: wb.duration,
    fps: script.fps || 30,
    audio: script.audio || null,
    seek: (t) => wb.seek(t),
  };
  if (renderMode) return;

  // ---- interactive controls
  const playBtn = $('play');
  const scrub = $('scrub');
  const time = $('time');
  let playing = false;
  let t0 = 0;
  let base = 0;

  const update = (t) => {
    wb.seek(t);
    scrub.value = Math.round((t / wb.duration) * 1000);
    time.textContent = `${fmt(t)} / ${fmt(wb.duration)}`;
  };
  const tick = (now) => {
    if (!playing) return;
    const t = base + (now - t0) / 1000;
    if (t >= wb.duration) { update(wb.duration); setPlaying(false); return; }
    update(t);
    requestAnimationFrame(tick);
  };
  const setPlaying = (on) => {
    playing = on;
    playBtn.textContent = on ? 'Pause' : 'Play';
    if (on) {
      base = wb.time >= wb.duration ? 0 : wb.time;
      t0 = performance.now();
      requestAnimationFrame(tick);
    }
  };
  playBtn.onclick = () => setPlaying(!playing);
  $('restart').onclick = () => { update(0); setPlaying(true); };
  scrub.oninput = () => { setPlaying(false); update((scrub.value / 1000) * wb.duration); };
  $('fullscreen').onclick = () => stage.parentElement.requestFullscreen?.();
  document.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); setPlaying(!playing); }
    if (e.code === 'ArrowRight') update(Math.min(wb.duration, wb.time + 2));
    if (e.code === 'ArrowLeft') update(Math.max(0, wb.time - 2));
  });

  // script picker
  const sel = $('script-select');
  try {
    const list = await (await fetch('scripts/index.json', { cache: 'no-store' })).json();
    for (const s of list) {
      const o = document.createElement('option');
      o.value = s.file;
      o.textContent = s.title;
      o.selected = s.file === scriptPath;
      sel.appendChild(o);
    }
    sel.onchange = () => { location.search = `?script=${encodeURIComponent(sel.value)}`; };
  } catch { sel.remove(); }

  update(0);
}

main();
