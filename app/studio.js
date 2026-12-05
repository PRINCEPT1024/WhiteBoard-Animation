// Whiteboard Studio: projects home + visual editor.
import { Whiteboard, paperGrain, STAGE_W, STAGE_H } from '../src/engine.js';
import { ICONS, CATEGORIES, iconSVG, suggestIcons, searchIcons } from '../src/icons.js';

// ------------------------------------------------------------------ helpers
const $ = (sel, root = document) => root.querySelector(sel);
const clone = (o) => JSON.parse(JSON.stringify(o));
const round = (v) => Math.round(v);
const fmtTime = (s) => { const r = Math.round(s || 0); return `${Math.floor(r / 60)}:${String(r % 60).padStart(2, '0')}`; };
const GRAIN = paperGrain();

function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c !== null && c !== undefined && c !== false) el.append(c.nodeType ? c : String(c));
  return el;
}

async function api(method, url, body, raw) {
  const res = await fetch(url, {
    method,
    headers: body && !raw ? { 'Content-Type': 'application/json' } : {},
    body: raw ? body : body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

let toastTimer;
function toast(msg, isError) {
  const t = $('#toast');
  t.textContent = msg;
  t.className = `toast${isError ? ' error' : ''}`;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), isError ? 6000 : 2600);
}

function ago(ms) {
  const s = (Date.now() - ms) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(ms).toLocaleDateString();
}

document.querySelectorAll('dialog [data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));

// ------------------------------------------------------------------ state
const S = {
  id: null,
  project: null,
  scene: 0,
  selected: null, // element index in current scene
  tab: 'element',
  undo: [],
  redo: [],
  coalesceKey: null,
  coalesceAt: 0,
  saveTimer: null,
  saving: false,
  dirty: false,
  wb: null,
};

const scene = () => S.project.scenes[S.scene];
const elements = () => (scene().elements ||= []);
const selectedEl = () => (S.selected === null ? null : elements()[S.selected] || null);
const baseUrl = () => new URL(`projects/${S.id}/`, location.href).href;
const theme = () => ({ ink: '#1d2433', accent: '#2563eb', accent2: '#f59e0b', paper: '#fdfdfb', good: '#22a06b', bad: '#e5484d', ...(S.project.theme || {}) });

// Apply a change to the project with undo support. `key` merges rapid edits
// to the same field (typing) into one undo step.
function change(mutate, { key = null, rerender = 'all' } = {}) {
  const now = Date.now();
  const merge = key && key === S.coalesceKey && now - S.coalesceAt < 1200;
  if (!merge) {
    S.undo.push(JSON.stringify({ p: S.project, scene: S.scene, sel: S.selected }));
    if (S.undo.length > 150) S.undo.shift();
    S.redo = [];
  }
  S.coalesceKey = key;
  S.coalesceAt = now;
  mutate();
  scheduleSave();
  if (rerender === 'all') renderEditor();
  else if (rerender === 'canvas') { renderCanvas(); renderLists(); }
  updateUndoButtons();
}

function restore(stack, other) {
  if (!stack.length) return;
  other.push(JSON.stringify({ p: S.project, scene: S.scene, sel: S.selected }));
  const st = JSON.parse(stack.pop());
  S.project = st.p;
  S.scene = Math.min(st.scene, S.project.scenes.length - 1);
  S.selected = st.sel;
  S.coalesceKey = null;
  scheduleSave();
  renderEditor();
  updateUndoButtons();
}
const undo = () => restore(S.undo, S.redo);
const redo = () => restore(S.redo, S.undo);
function updateUndoButtons() {
  $('#undo').disabled = !S.undo.length;
  $('#redo').disabled = !S.redo.length;
}

function setStatus(text, error) {
  const el = $('#save-status');
  el.textContent = text;
  el.classList.toggle('error', !!error);
}

function scheduleSave() {
  scheduleTimeline();
  S.dirty = true;
  setStatus('Unsaved changes…');
  clearTimeout(S.saveTimer);
  S.saveTimer = setTimeout(save, 700);
}

async function save() {
  if (!S.id || !S.dirty) return;
  clearTimeout(S.saveTimer);
  S.dirty = false;
  setStatus('Saving…');
  try {
    await api('PUT', `/api/projects/${S.id}`, S.project);
    setStatus('All changes saved');
  } catch (err) {
    S.dirty = true;
    setStatus('Save failed', true);
    toast(`Could not save: ${err.message}`, true);
  }
}
window.addEventListener('beforeunload', (e) => {
  if (S.dirty) { save(); e.preventDefault(); e.returnValue = ''; }
});

// ------------------------------------------------------------------ routing
async function route() {
  await save();
  const m = /^#\/p\/([a-z0-9-]+)/.exec(location.hash);
  if (m) await openProject(m[1]);
  else showHome();
}
window.addEventListener('hashchange', route);

// ------------------------------------------------------------------ home
async function showHome() {
  S.id = null;
  stopPlayback();
  $('#home').hidden = false;
  $('#editor').hidden = true;
  $('#project-bar').hidden = true;
  $('#editor-actions').hidden = true;
  document.title = 'Whiteboard Studio';
  const grid = $('#project-grid');
  grid.innerHTML = '';
  let list = [];
  try {
    list = await api('GET', '/api/projects');
  } catch (err) {
    grid.append(h('div', { class: 'empty-state' }, `Could not load projects: ${err.message}. Is the Studio server running (npm start)?`));
    return;
  }
  if (!list.length) {
    grid.append(h('div', { class: 'empty-state' }, 'No projects yet. Click “New project” to make your first whiteboard animation.'));
  }
  for (const p of list) {
    const thumb = h('div', { class: 'thumb', onclick: () => (location.hash = `#/p/${p.id}`) });
    const card = h('div', { class: 'card' },
      thumb,
      h('div', { class: 'info' },
        h('div', { class: 'name', onclick: () => (location.hash = `#/p/${p.id}`) }, p.title),
        h('div', { class: 'meta' }, `${p.scenes} scene${p.scenes === 1 ? '' : 's'} · edited ${ago(p.modified)} · projects/${p.id}`),
        h('div', { class: 'row' },
          h('button', { class: 'btn small', onclick: () => (location.hash = `#/p/${p.id}`) }, 'Open'),
          h('button', { class: 'btn small', onclick: () => newProjectDialog(p.id) }, 'Duplicate'),
          h('button', {
            class: 'btn small danger',
            onclick: async () => {
              if (!confirm(`Delete "${p.title}"?\n\nIt is moved to the .trash folder, so you can still recover it from there.`)) return;
              try { await api('DELETE', `/api/projects/${p.id}`); showHome(); } catch (err) { toast(err.message, true); }
            },
          }, 'Delete'),
        ),
      ),
    );
    grid.append(card);
    renderThumb(thumb, p.id);
  }
}

async function renderThumb(container, id) {
  try {
    const proj = await api('GET', `/api/projects/${id}`);
    if (!proj.scenes?.length) return;
    const stage = h('div');
    stage.style.setProperty('--wb-grain', GRAIN);
    container.append(stage);
    const script = { ...proj, captions: false, watermark: null, theme: { ...(proj.theme || {}), hand: 'none' }, scenes: [{ ...proj.scenes[0], transition: 'none', intro: 0, zoom: 1 }] };
    const wb = await new Whiteboard(stage, script, { baseUrl: new URL(`projects/${id}/`, location.href).href }).build();
    wb.seek(wb.duration);
  } catch {}
}

async function newProjectDialog(fromId) {
  const dlg = $('#new-dialog');
  const sel = $('#np-from');
  sel.innerHTML = '';
  sel.append(h('option', { value: '' }, 'Blank project'));
  try {
    for (const p of await api('GET', '/api/projects')) sel.append(h('option', { value: p.id }, `Copy of “${p.title}”`));
  } catch {}
  sel.value = fromId || '';
  $('#np-title').value = fromId ? '' : '';
  $('#np-title').placeholder = 'e.g. Acme product launch';
  dlg.showModal();
  $('#np-title').focus();
}
$('#new-project').onclick = () => newProjectDialog();
$('#np-create').onclick = async () => {
  const title = $('#np-title').value.trim() || 'Untitled animation';
  try {
    const { id } = await api('POST', '/api/projects', { title, from: $('#np-from').value || undefined });
    $('#new-dialog').close();
    location.hash = `#/p/${id}`;
  } catch (err) {
    toast(err.message, true);
  }
};
$('#np-title').addEventListener('keydown', (e) => e.key === 'Enter' && $('#np-create').click());

// ------------------------------------------------------------------ editor
async function openProject(id) {
  try {
    S.project = await api('GET', `/api/projects/${id}`);
  } catch (err) {
    toast(err.message, true);
    location.hash = '#/';
    return;
  }
  S.id = id;
  S.project.scenes ||= [];
  // older scripts may leave out "type"; make it explicit for the editor
  for (const sc of S.project.scenes) {
    for (const e of sc.elements || []) e.type ||= e.text !== undefined ? 'text' : e.icon ? 'icon' : 'path';
  }
  if (!S.project.scenes.length) S.project.scenes.push({ caption: '', elements: [] });
  S.scene = 0;
  S.selected = null;
  S.undo = [];
  S.redo = [];
  S.dirty = false;
  $('#home').hidden = true;
  $('#editor').hidden = false;
  $('#project-bar').hidden = false;
  $('#editor-actions').hidden = false;
  setStatus('All changes saved');
  updateUndoButtons();
  S.timeline = null;
  renderEditor();
  refreshAudioDuration();
}

function renderEditor() {
  scheduleTimeline();
  $('#project-title').value = S.project.title || '';
  document.title = `${S.project.title || 'Untitled'} – Whiteboard Studio`;
  renderLists();
  renderCanvas();
  renderInspector();
}

$('#project-title').addEventListener('input', (e) => change(() => (S.project.title = e.target.value), { key: 'title', rerender: 'none' }));

// ---------- lists
const TYPE_GLYPH = { text: 'T', icon: '✦', image: '🖼', arrow: '→', box: '▢', underline: '‿', circle: '◯', highlight: '▬', barchart: '▮', line: '〜', path: '✎' };

function elementLabel(e) {
  switch (e.type) {
    case 'text': return e.text?.split('\n')[0] || '(empty text)';
    case 'icon': return `${typeof e.icon === 'string' ? e.icon : 'custom'} symbol`;
    case 'image': return (e.src || '').split('/').pop() || 'image';
    case 'barchart': return `Bar chart (${(e.values || []).length} bars)`;
    default: return e.type[0].toUpperCase() + e.type.slice(1);
  }
}

function sceneLabel(sc, i) {
  const t = (sc.elements || []).find((e) => e.type === 'text');
  return t ? t.text.split('\n')[0] : `Scene ${i + 1}`;
}

function toolButtons(actions) {
  return h('span', { class: 'tools' },
    actions.map(([label, title, fn, disabled]) =>
      h('button', { title, disabled, onclick: (ev) => { ev.stopPropagation(); fn(); } }, label)));
}

function renderLists() {
  const sl = $('#scene-list');
  sl.innerHTML = '';
  S.project.scenes.forEach((sc, i) => {
    const n = S.project.scenes.length;
    sl.append(h('li', { class: i === S.scene ? 'active' : '', onclick: () => selectScene(i) },
      h('span', { class: 'num' }, i + 1),
      h('span', { class: 'label' }, sceneLabel(sc, i), h('span', { class: 'sub' }, [sceneTime(i), sc.caption || `${(sc.elements || []).length} elements`].filter(Boolean).join(' · '))),
      toolButtons([
        ['↑', 'Move up', () => moveScene(i, -1), i === 0],
        ['↓', 'Move down', () => moveScene(i, 1), i === n - 1],
        ['⧉', 'Duplicate', () => duplicateScene(i)],
        ['🗑', 'Delete', () => deleteScene(i), n === 1],
      ])));
  });

  const blank = S.timeline?.scenes.find((x) => x.auto);
  if (blank) {
    sl.append(h('li', { class: 'auto-scene', title: 'Added automatically so the video lasts as long as the audio. Change this in ♪ Audio.', onclick: openAudioDialog },
      h('span', { class: 'num' }, '♪'),
      h('span', { class: 'label' }, 'Blank scene', h('span', { class: 'sub' }, `${fmtTime(blank.start)}–${fmtTime(blank.end)} · rest of the audio`))));
  }

  const el = $('#element-list');
  el.innerHTML = '';
  const list = elements();
  if (!list.length) el.append(h('li', { class: 'empty' }, 'Nothing here yet. Items are drawn top to bottom.'));
  list.forEach((e, i) => {
    const glyph = e.type === 'icon' && ICONS[e.icon]
      ? h('span', { class: 'glyph', html: iconSVG(e.icon, theme()) })
      : h('span', { class: 'glyph' }, TYPE_GLYPH[e.type] || '•');
    el.append(h('li', { class: i === S.selected ? 'active' : '', onclick: () => select(i) },
      h('span', { class: 'num' }, i + 1),
      glyph,
      h('span', { class: 'label' }, elementLabel(e)),
      toolButtons([
        ['↑', 'Draw earlier', () => moveElement(i, -1), i === 0],
        ['↓', 'Draw later', () => moveElement(i, 1), i === list.length - 1],
        ['⧉', 'Duplicate', () => duplicateElement(i)],
        ['🗑', 'Delete', () => deleteElement(i)],
      ])));
  });
}

function selectScene(i) {
  if (i === S.scene) return;
  stopPlayback();
  S.scene = i;
  S.selected = null;
  renderEditor();
}

function select(i) {
  S.selected = i;
  if (i !== null) S.tab = 'element';
  renderLists();
  renderOverlay();
  renderInspector();
}

const moveInArray = (arr, i, d) => { const [x] = arr.splice(i, 1); arr.splice(i + d, 0, x); };

function moveScene(i, d) { change(() => { moveInArray(S.project.scenes, i, d); S.scene = i + d; }); }
function duplicateScene(i) {
  change(() => {
    const copy = clone(S.project.scenes[i]);
    if (i === 0 && !copy.transition) copy.transition = 'pan-right';
    S.project.scenes.splice(i + 1, 0, copy);
    S.scene = i + 1;
    S.selected = null;
  });
}
function deleteScene(i) {
  if (S.project.scenes.length === 1) return;
  if ((S.project.scenes[i].elements || []).length && !confirm(`Delete scene ${i + 1} and everything on it?`)) return;
  change(() => {
    S.project.scenes.splice(i, 1);
    S.scene = Math.min(S.scene, S.project.scenes.length - 1);
    S.selected = null;
  });
}
$('#add-scene').onclick = () => change(() => {
  S.project.scenes.splice(S.scene + 1, 0, { transition: 'pan-right', caption: '', elements: [] });
  S.scene += 1;
  S.selected = null;
  S.tab = 'scene';
});

function moveElement(i, d) { change(() => { moveInArray(elements(), i, d); S.selected = i + d; }); }
function duplicateElement(i) {
  change(() => {
    const copy = clone(elements()[i]);
    translateEl(copy, 40, 40);
    elements().splice(i + 1, 0, copy);
    S.selected = i + 1;
  });
}
function deleteElement(i) {
  change(() => {
    elements().splice(i, 1);
    S.selected = null;
  });
}

// ---------- geometry helpers for elements
function translateEl(e, dx, dy) {
  if (e.type === 'arrow') {
    e.from = [round(e.from[0] + dx), round(e.from[1] + dy)];
    e.to = [round(e.to[0] + dx), round(e.to[1] + dy)];
  } else if (e.type === 'line') {
    e.points = (e.points || []).map(([x, y]) => [round(x + dx), round(y + dy)]);
  } else if (e.type === 'path') {
    e.x = round((e.x || 0) + dx);
    e.y = round((e.y || 0) + dy);
  } else {
    e.x = round((e.x ?? STAGE_W / 2) + dx);
    e.y = round((e.y ?? STAGE_H / 2) + dy);
  }
}

function scaleEl(e, f) {
  f = Math.max(0.1, f);
  const r = (v, min = 10) => Math.max(min, round(v * f));
  switch (e.type) {
    case 'icon': e.size = r(e.size || 220, 30); break;
    case 'text': e.size = r(e.size || 72, 12); break;
    case 'image': case 'box': case 'barchart': case 'circle': case 'highlight':
      e.w = r(e.w || 400); e.h = r(e.h || 200); break;
    case 'underline': e.w = r(e.w || 300); break;
    case 'arrow': e.to = [round(e.from[0] + (e.to[0] - e.from[0]) * f), round(e.from[1] + (e.to[1] - e.from[1]) * f)]; break;
    case 'line': {
      const [x0, y0] = e.points[0];
      e.points = e.points.map(([x, y]) => [round(x0 + (x - x0) * f), round(y0 + (y - y0) * f)]);
      break;
    }
    case 'path': e.scale = +((e.scale || 1) * f).toFixed(3); break;
  }
}

// ---------- canvas
let buildToken = 0;
let canvasTimer;
function renderCanvas() {
  clearTimeout(canvasTimer);
  canvasTimer = setTimeout(buildCanvas, 30);
}

function sceneScript(withHand = false) {
  const p = S.project;
  return {
    ...p,
    captions: false,
    watermark: null,
    outro: 0,
    theme: { ...(p.theme || {}), hand: withHand ? p.theme?.hand || 'hand' : 'none' },
    audio: undefined, // the board shows one scene; audio is handled separately
    scenes: [{ ...scene(), transition: 'none', intro: withHand ? 0.3 : 0, zoom: 1, hold: withHand ? 1 : 0, duration: undefined }],
  };
}

async function buildCanvas() {
  if (playing) return; // the board is busy animating; it rebuilds when that ends
  const token = ++buildToken;
  const stage = $('#stage');
  stage.style.setProperty('--wb-grain', GRAIN);
  const wb = new Whiteboard(stage, sceneScript(false), { baseUrl: baseUrl() });
  try {
    await wb.build();
  } catch (err) {
    console.error(err);
    return;
  }
  if (token !== buildToken) return;
  S.wb = wb;
  wb.seek(wb.duration);
  $('#canvas-empty').hidden = elements().length > 0;
  renderOverlay();
}

function renderOverlay() {
  const ov = $('#overlay');
  ov.innerHTML = '';
  ov.append(h('div', { class: 'guide' }));
  const wb = S.wb;
  if (!wb) return;
  const boxes = [];
  for (const it of wb.items) {
    if (it.isMark || it.index === undefined) continue;
    let bb;
    try { bb = it.g.getBBox(); } catch { continue; }
    if (!bb.width && !bb.height) continue;
    const pad = 8;
    boxes.push({ index: it.index, x: bb.x - pad, y: bb.y - pad, w: bb.width + pad * 2, h: bb.height + pad * 2, item: it });
  }
  // big boxes first so small ones sit on top and stay clickable
  boxes.sort((a, b) => b.w * b.h - a.w * a.h);
  for (const b of boxes) {
    const e = elements()[b.index];
    if (!e) continue;
    const hit = h('div', {
      class: `hit${b.index === S.selected ? ' selected' : ''}`,
      style: `left:${(b.x / STAGE_W) * 100}%;top:${(b.y / STAGE_H) * 100}%;width:${(b.w / STAGE_W) * 100}%;height:${(b.h / STAGE_H) * 100}%`,
    },
    h('span', { class: 'tag' }, `${b.index + 1}. ${elementLabel(e)}`),
    h('div', { class: 'handle' }));
    hit.dataset.index = b.index;
    hit.addEventListener('pointerdown', (ev) => startDrag(ev, b, hit));
    ov.append(hit);
  }
}

$('#overlay').addEventListener('pointerdown', (ev) => {
  if (ev.target === ev.currentTarget || ev.target.classList.contains('guide')) select(null);
});

function startDrag(ev, box, hit) {
  ev.preventDefault();
  ev.stopPropagation();
  stopPlayback();
  const index = box.index;
  if (S.selected !== index) select(index);
  const isResize = ev.target.classList.contains('handle');
  const ov = $('#overlay');
  const rect = ov.getBoundingClientRect();
  const k = STAGE_W / rect.width;
  const sx = ev.clientX;
  const sy = ev.clientY;
  const el = elements()[index];
  const centered = (el.type === 'icon' || (el.type === 'text' && (el.align || 'center') === 'center'));
  const groups = S.wb.items.filter((it) => it.index === index || it.parentIndex === index).map((it) => it.g);
  const target = ov.querySelector(`.hit[data-index="${index}"]`) || hit;
  let dx = 0;
  let dy = 0;
  let f = 1;
  let moved = false;
  const guide = ov.querySelector('.guide');

  const onMove = (e) => {
    const mx = (e.clientX - sx) * k;
    const my = (e.clientY - sy) * k;
    if (!moved && Math.hypot(mx, my) < 3) return;
    moved = true;
    if (isResize) {
      f = Math.max(0.15, (box.w + mx) / box.w);
      target.style.width = `${((box.w * f) / STAGE_W) * 100}%`;
      target.style.height = `${((box.h * f) / STAGE_H) * 100}%`;
    } else {
      dx = mx;
      dy = my;
      // snap the centre of centred elements to the middle of the board
      let snap = false;
      if (centered && Math.abs((el.x ?? STAGE_W / 2) + dx - STAGE_W / 2) < 14) {
        dx = STAGE_W / 2 - (el.x ?? STAGE_W / 2);
        snap = true;
      }
      guide.classList.toggle('on', snap);
      for (const g of groups) g.setAttribute('transform', `translate(${dx},${dy})`);
      target.style.left = `${((box.x + dx) / STAGE_W) * 100}%`;
      target.style.top = `${((box.y + dy) / STAGE_H) * 100}%`;
    }
  };
  const onUp = () => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    guide.classList.remove('on');
    if (!moved) return;
    change(() => {
      if (isResize) scaleEl(elements()[index], f);
      else translateEl(elements()[index], dx, dy);
    });
  };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
}

// ---------- animate on the board (whole scene, or one new element)
let playing = false;
let playRaf = null;
let playId = 0;

async function playOnBoard(script, { label = '■ Stop', audioFrom = null } = {}) {
  stopPlayback(false);
  const id = ++playId;
  playing = true;
  $('#canvas').classList.add('playing');
  $('#play-scene').textContent = label;
  buildToken++;
  let wb;
  try {
    wb = await new Whiteboard($('#stage'), script, { baseUrl: baseUrl() }).build();
  } catch (err) {
    console.error(err);
    stopPlayback();
    return;
  }
  if (id !== playId) return; // stopped or replaced while loading
  $('#canvas-empty').hidden = true;
  if (audioFrom !== null) startBoardAudio(audioFrom);
  const t0 = performance.now();
  const tick = (now) => {
    if (id !== playId) return;
    const t = (now - t0) / 1000;
    wb.seek(t);
    if (t >= wb.duration) { stopPlayback(); return; }
    playRaf = requestAnimationFrame(tick);
  };
  playRaf = requestAnimationFrame(tick);
}

function stopPlayback(rebuild = true) {
  if (!playing) return;
  playId++;
  cancelAnimationFrame(playRaf);
  playRaf = null;
  playing = false;
  stopBoardAudio();
  $('#canvas').classList.remove('playing');
  $('#play-scene').textContent = '▶ Play scene';
  if (rebuild && S.id) renderCanvas();
}

async function playScene() {
  if (playing) { stopPlayback(); return; }
  // Hear the part of the audio that belongs to this scene. The board plays the
  // scene with a 0.3 s lead-in, so start the audio that much before its content.
  let audioFrom = null;
  if (S.project.audio) {
    const tl = await computeTimeline().catch(() => null);
    const sc = tl?.scenes[S.scene];
    if (sc) audioFrom = sc.contentStart - 0.3;
  }
  playOnBoard(sceneScript(true), { audioFrom });
}
$('#play-scene').onclick = playScene;

// Draw one element with the hand while everything else is already on the board.
const drawNewItems = () => localStorage.getItem('wb-draw-new') !== 'off';
function animateElement(index) {
  if (!drawNewItems() || !S.id) return;
  const base = sceneScript(true);
  const els = elements().map((e, i) => {
    if (i !== index) return { ...e, instant: true };
    const { at, after, delay, with: _w, ...rest } = e;
    return { ...rest, at: 0.6, hand: e.hand };
  });
  base.scenes = [{ ...base.scenes[0], intro: 0, hold: 0.5, elements: els }];
  playOnBoard(base, { label: '■ Skip' });
}
// Clicking the board while it animates skips to the editable view.
$('#canvas').addEventListener('pointerdown', () => playing && stopPlayback(), true);

const drawToggle = $('#draw-new');
drawToggle.checked = drawNewItems();
drawToggle.onchange = () => localStorage.setItem('wb-draw-new', drawToggle.checked ? 'on' : 'off');

// ------------------------------------------------------------------ adding
function addElement(e) {
  change(() => {
    const list = elements();
    const at = S.selected === null ? list.length : S.selected + 1;
    list.splice(at, 0, e);
    S.selected = at;
    S.tab = 'element';
  });
  animateElement(S.selected);
}

const ADDERS = {
  text: () => addElement({ type: 'text', text: 'Your text here', x: 960, y: 460, size: 90 }),
  symbol: () => openSymbolPicker((name) => addElement({ type: 'icon', icon: name, x: 960, y: 540, size: 240 })),
  image: () => pickImage(),
  arrow: () => addElement({ type: 'arrow', from: [760, 540], to: [1160, 540], bend: -0.15 }),
  box: () => addElement({ type: 'box', x: 660, y: 420, w: 600, h: 240, fill: 'accent', fillOpacity: 0.12 }),
  underline: () => addElement({ type: 'underline', x: 760, y: 640, w: 400 }),
  circle: () => addElement({ type: 'circle', x: 960, y: 540, w: 420, h: 180 }),
  highlight: () => addElement({ type: 'highlight', x: 760, y: 540, w: 400, h: 60 }),
  barchart: () => addElement({ type: 'barchart', x: 560, y: 300, w: 800, h: 480, values: [3, 5, 8], labels: ['2024', '2025', '2026'], trend: true, trendColor: 'accent2' }),
  line: () => addElement({ type: 'line', points: [[560, 700], [800, 560], [1040, 620], [1360, 380]], smooth: true }),
};
document.querySelectorAll('[data-add]').forEach((b) => (b.onclick = () => ADDERS[b.dataset.add]()));

// ---------- images
let fileCallback = null;
function pickFile(accept, cb) {
  const input = $('#file-input');
  input.accept = accept;
  input.value = '';
  fileCallback = cb;
  input.click();
}
$('#file-input').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (file && fileCallback) await fileCallback(file);
});

async function uploadAsset(file) {
  toast(`Uploading ${file.name}…`);
  const res = await api('POST', `/api/projects/${S.id}/assets?name=${encodeURIComponent(file.name)}`, file, true);
  toast(`Imported ${res.name} into projects/${S.id}/assets/`);
  return res;
}

function imageSize(file) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => { resolve({ w: img.naturalWidth || 400, h: img.naturalHeight || 300 }); URL.revokeObjectURL(img.src); };
    img.onerror = () => resolve({ w: 400, h: 300 });
    img.src = URL.createObjectURL(file);
  });
}

function fitBox({ w, h }, maxW = 640, maxH = 420) {
  const f = Math.min(maxW / w, maxH / h, 1.5);
  return { w: round(w * f), h: round(h * f) };
}

function pickImage(replaceIndex = null) {
  pickFile('image/png,image/jpeg,image/webp,image/gif,image/svg+xml', async (file) => {
    try {
      const [res, size] = await Promise.all([uploadAsset(file), imageSize(file)]);
      const box = fitBox(size);
      if (replaceIndex !== null) {
        change(() => {
          const e = elements()[replaceIndex];
          const cx = e.x + (e.w || 0) / 2;
          const cy = e.y + (e.h || 0) / 2;
          Object.assign(e, { src: res.src, w: box.w, h: box.h, x: round(cx - box.w / 2), y: round(cy - box.h / 2) });
        });
      } else {
        addElement({ type: 'image', src: res.src, x: round(960 - box.w / 2), y: round(540 - box.h / 2), ...box });
      }
    } catch (err) {
      toast(err.message, true);
    }
  });
}

// Drag & drop images straight onto the canvas.
const wrap = $('#canvas-wrap');
wrap.addEventListener('dragover', (e) => { e.preventDefault(); });
wrap.addEventListener('drop', async (e) => {
  e.preventDefault();
  const file = [...(e.dataTransfer?.files || [])].find((f) => f.type.startsWith('image/'));
  if (!file || !S.id) return;
  try {
    const [res, size] = await Promise.all([uploadAsset(file), imageSize(file)]);
    const box = fitBox(size);
    const rect = $('#overlay').getBoundingClientRect();
    const k = STAGE_W / rect.width;
    const cx = (e.clientX - rect.left) * k;
    const cy = (e.clientY - rect.top) * k;
    addElement({ type: 'image', src: res.src, x: round(cx - box.w / 2), y: round(cy - box.h / 2), ...box });
  } catch (err) {
    toast(err.message, true);
  }
});

// ------------------------------------------------------------------ symbols
let symbolCallback = null;
function sceneText() {
  const sc = scene();
  return [sc.caption || '', ...(sc.elements || []).filter((e) => e.type === 'text').map((e) => e.text)].join(' ');
}

function symbolButton(name) {
  return h('button', { title: name, html: iconSVG(name, theme()) + `<span>${name}</span>`, onclick: () => { $('#symbol-dialog').close(); symbolCallback?.(name); } });
}

function renderSymbolBody() {
  const q = $('#symbol-search').value;
  const body = $('#symbol-body');
  body.innerHTML = '';
  if (q.trim()) {
    const found = searchIcons(q);
    body.append(h('h4', {}, found.length ? `Matching “${q}”` : `No symbols match “${q}”`));
    body.append(h('div', { class: 'symbol-grid' }, found.map(symbolButton)));
    return;
  }
  const suggested = suggestIcons(sceneText(), 8);
  body.append(h('h4', { class: 'suggested' }, suggested.length ? '✨ Suggested for this scene' : '✨ Suggestions appear here once the scene has some text'));
  if (suggested.length) body.append(h('div', { class: 'symbol-grid' }, suggested.map(symbolButton)));
  for (const [cat, names] of Object.entries(CATEGORIES)) {
    body.append(h('h4', {}, cat));
    body.append(h('div', { class: 'symbol-grid' }, names.filter((n) => ICONS[n]).map(symbolButton)));
  }
}

function openSymbolPicker(cb) {
  symbolCallback = cb;
  $('#symbol-search').value = '';
  renderSymbolBody();
  $('#symbol-dialog').showModal();
  $('#symbol-search').focus();
}
$('#symbol-search').addEventListener('input', renderSymbolBody);

// ------------------------------------------------------------------ inspector
document.querySelectorAll('.tabs [data-tab]').forEach((b) => (b.onclick = () => { S.tab = b.dataset.tab; renderInspector(); }));

const THEME_KEYS = ['ink', 'accent', 'accent2', 'good', 'bad', 'paper'];
const colorOf = (v) => (v && theme()[v]) || (v && /^#[0-9a-f]{6}$/i.test(v) ? v : '#d1d5db');

function field(label, input, note) {
  const tag = input.matches?.('input, select, textarea') ? 'label' : 'div';
  return h(tag, { class: 'field' }, h('span', {}, label), input, note ? h('small', {}, note) : null);
}

// Field factories: each returns an element bound to obj[key].
function numInput(obj, key, { step = 1, placeholder = '', min, onDone } = {}) {
  return h('input', {
    type: 'number', step, min, placeholder, value: obj[key] ?? '',
    oninput: (e) => change(() => {
      if (e.target.value === '') delete obj[key];
      else obj[key] = Number(e.target.value);
    }, { key: `${key}`, rerender: 'canvas' }),
    onchange: onDone,
  });
}
function textInput(obj, key, { placeholder = '', area = false } = {}) {
  return h(area ? 'textarea' : 'input', {
    placeholder, value: obj[key] ?? '',
    oninput: (e) => change(() => {
      if (e.target.value === '') delete obj[key];
      else obj[key] = e.target.value;
    }, { key, rerender: 'canvas' }),
  });
}
function checkInput(obj, key, label, { invert = false } = {}) {
  const val = invert ? obj[key] === false : !!obj[key];
  return h('label', { class: 'field check' },
    h('input', {
      type: 'checkbox', checked: val,
      onchange: (e) => change(() => {
        if (invert) { if (e.target.checked) obj[key] = false; else delete obj[key]; }
        else if (e.target.checked) obj[key] = true;
        else delete obj[key];
      }),
    }),
    h('span', {}, label));
}
function selectInput(obj, key, options, { fallback, number = false } = {}) {
  return h('select', {
    onchange: (e) => change(() => {
      if (e.target.value === '') delete obj[key];
      else obj[key] = number ? Number(e.target.value) : e.target.value;
    }),
  }, options.map(([v, label]) => h('option', { value: v, selected: String(obj[key] ?? fallback ?? '') === v }, label)));
}
function colorInput(obj, key, { placeholder = 'default' } = {}) {
  const listId = 'theme-colors';
  if (!document.getElementById(listId)) document.body.append(h('datalist', { id: listId }, THEME_KEYS.map((k) => h('option', { value: k }))));
  const text = h('input', {
    list: listId, placeholder, value: obj[key] ?? '',
    oninput: (e) => change(() => {
      if (e.target.value === '') delete obj[key];
      else obj[key] = e.target.value;
      swatch.value = colorOf(obj[key]);
    }, { key, rerender: 'canvas' }),
  });
  const swatch = h('input', {
    type: 'color', value: colorOf(obj[key] || placeholder),
    oninput: (e) => change(() => { obj[key] = e.target.value; text.value = e.target.value; }, { key, rerender: 'canvas' }),
  });
  return h('div', { class: 'color-row' }, swatch, text);
}
function wordInput(obj, key) {
  const cur = obj[key] === true ? '*' : typeof obj[key] === 'object' ? obj[key].word === true ? '*' : obj[key].word : obj[key] ?? '';
  return h('input', {
    placeholder: 'a word from the text, or * for all', value: cur,
    oninput: (e) => change(() => {
      const v = e.target.value.trim();
      if (!v) delete obj[key];
      else obj[key] = v === '*' ? true : v;
    }, { key, rerender: 'canvas' }),
  });
}
function pointInput(obj, key) {
  const pt = obj[key] || [0, 0];
  const mk = (i) => h('input', {
    type: 'number', value: pt[i],
    oninput: (e) => change(() => { obj[key] = [...obj[key]]; obj[key][i] = Number(e.target.value); }, { key: key + i, rerender: 'canvas' }),
  });
  return h('div', { class: 'row2' }, mk(0), mk(1));
}
function listInput(obj, key, { numbers = false, placeholder = '' } = {}) {
  return h('input', {
    placeholder, value: (obj[key] || []).join(', '),
    oninput: (e) => change(() => {
      const parts = e.target.value.split(',').map((s) => s.trim()).filter(Boolean);
      const vals = numbers ? parts.map(Number).filter((n) => !Number.isNaN(n)) : parts;
      if (vals.length) obj[key] = vals; else delete obj[key];
    }, { key, rerender: 'canvas' }),
  });
}
function pointsInput(obj, key) {
  return h('textarea', {
    value: (obj[key] || []).map((p) => p.join(', ')).join('\n'),
    oninput: (e) => change(() => {
      const pts = e.target.value.split('\n').map((l) => l.split(',').map((s) => Number(s.trim()))).filter((p) => p.length === 2 && p.every((n) => !Number.isNaN(n)));
      if (pts.length >= 2) obj[key] = pts;
    }, { key, rerender: 'canvas' }),
  });
}
const xy = (e) => h('div', { class: 'row2' }, field('X', numInput(e, 'x')), field('Y', numInput(e, 'y')));
const wh = (e) => h('div', { class: 'row2' }, field('Width', numInput(e, 'w', { min: 1 })), field('Height', numInput(e, 'h', { min: 1 })));

function relatedSymbols(e) {
  // Symbols related to the chosen one and to the scene's words
  const own = e.icon && typeof e.icon === 'string' ? e.icon : '';
  const words = sceneText() + ' ' + own.replace('-', ' ');
  const names = suggestIcons(words, 10).filter((n) => n !== own);
  const cat = Object.values(CATEGORIES).find((list) => list.includes(own)) || [];
  for (const n of cat) if (n !== own && !names.includes(n) && names.length < 10) names.push(n);
  return names;
}

function elementInspector(e) {
  const out = [];
  switch (e.type) {
    case 'text':
      out.push(field('Text', textInput(e, 'text', { area: true }), 'Press Enter for a new line.'));
      out.push(h('div', { class: 'row2' }, field('Size', numInput(e, 'size', { placeholder: 72, min: 8 })), field('Align', selectInput(e, 'align', [['center', 'Centre'], ['left', 'Left'], ['right', 'Right']], { fallback: 'center' }))));
      out.push(field('Colour', colorInput(e, 'color', { placeholder: 'ink' })));
      out.push(h('div', { class: 'row2' }, checkInput(e, 'bold', 'Bold'), field('Font', selectInput(e, 'font', [['', 'Project font'], ['Kalam', 'Kalam'], ['Caveat', 'Caveat']]))));
      out.push(h('div', { class: 'section-title' }, 'Mark a word after writing'));
      out.push(field('Underline', wordInput(e, 'underline')));
      out.push(field('Circle', wordInput(e, 'circle')));
      out.push(field('Highlight', wordInput(e, 'highlight')));
      out.push(xy(e));
      break;
    case 'icon': {
      const name = typeof e.icon === 'string' ? e.icon : null;
      out.push(field('Symbol', h('div', { class: 'symbol-field' },
        h('div', { class: 'preview', html: iconSVG(e.icon, theme()) }),
        h('button', { class: 'btn small', onclick: () => openSymbolPicker((n) => { change(() => (e.icon = n)); animateElement(S.selected); }) }, name ? `${name} · Change…` : 'Change…'))));
      const rel = relatedSymbols(e);
      if (rel.length) {
        out.push(field('Related symbols', h('div', { class: 'related' }, rel.map((n) =>
          h('button', { title: `Add “${n}” next to this one`, html: iconSVG(n, theme()), onclick: () => addElement({ type: 'icon', icon: n, x: Math.min(1760, (e.x ?? 960) + (e.size || 220) + 60), y: e.y ?? 540, size: e.size || 220 }) }))),
        'Click one to add it beside this symbol.'));
      }
      out.push(h('div', { class: 'row2' }, field('Size', numInput(e, 'size', { placeholder: 220, min: 20 })), h('div')));
      out.push(field('Line colour', colorInput(e, 'color', { placeholder: 'ink' })));
      out.push(field('Fill colour', colorInput(e, 'fill', { placeholder: 'symbol colours' })));
      out.push(checkInput(e, 'noFill', 'Outline only (no colour fill)'));
      out.push(xy(e));
      break;
    }
    case 'image': {
      out.push(h('div', { class: 'field image-field' }, h('span', {}, 'Image'),
        h('img', { src: new URL(e.src || '', baseUrl()).href, alt: '' }),
        h('div', { class: 'row2' },
          h('button', { class: 'btn small', onclick: () => pickImage(S.selected) }, 'Replace…'),
          assetSelect(e))));
      out.push(wh(e));
      out.push(xy(e));
      break;
    }
    case 'arrow':
      out.push(field('From (x, y)', pointInput(e, 'from')));
      out.push(field('To (x, y)', pointInput(e, 'to')));
      out.push(h('div', { class: 'row2' }, field('Curve', numInput(e, 'bend', { step: 0.05, placeholder: 0.15 })), field('Line width', numInput(e, 'strokeWidth', { placeholder: 5 }))));
      out.push(field('Colour', colorInput(e, 'color', { placeholder: 'ink' })));
      break;
    case 'box':
      out.push(xy(e), wh(e));
      out.push(field('Line colour', colorInput(e, 'color', { placeholder: 'ink' })));
      out.push(field('Fill colour', colorInput(e, 'fill', { placeholder: 'none' })));
      out.push(h('div', { class: 'row2' }, field('Fill strength', numInput(e, 'fillOpacity', { step: 0.05, placeholder: 0.18 })), field('Corner radius', numInput(e, 'radius', { placeholder: 24 }))));
      break;
    case 'underline':
      out.push(xy(e), field('Width', numInput(e, 'w')), field('Colour', colorInput(e, 'color', { placeholder: 'accent' })), checkInput(e, 'double', 'Double line'));
      break;
    case 'circle':
      out.push(xy(e), wh(e), field('Colour', colorInput(e, 'color', { placeholder: 'bad' })));
      break;
    case 'highlight':
      out.push(xy(e), wh(e), field('Colour', colorInput(e, 'color', { placeholder: 'accent2' })));
      break;
    case 'barchart':
      out.push(field('Values', listInput(e, 'values', { numbers: true, placeholder: '3, 5, 8' }), 'Comma-separated numbers, one per bar.'));
      out.push(field('Labels', listInput(e, 'labels', { placeholder: 'Q1, Q2, Q3' })));
      out.push(field('Bar colours', listInput(e, 'colors', { placeholder: 'accent' }), 'Theme names or #hex, repeated across bars.'));
      out.push(checkInput(e, 'trend', 'Trend arrow over the bars'));
      out.push(field('Trend colour', colorInput(e, 'trendColor', { placeholder: 'bad' })));
      out.push(xy(e), wh(e));
      break;
    case 'line':
      out.push(field('Points', pointsInput(e, 'points'), 'One “x, y” per line.'));
      out.push(checkInput(e, 'smooth', 'Smooth curve'));
      out.push(field('Colour', colorInput(e, 'color', { placeholder: 'accent' })));
      break;
    default:
      out.push(h('p', { class: 'muted' }, 'This element can be edited in project.json.'));
  }

  out.push(h('div', { class: 'section-title' }, 'Timing'));
  out.push(h('div', { class: 'row2' },
    field('Draw time (s)', numInput(e, 'dur', { step: 0.1, placeholder: 'auto', min: 0 })),
    field('Pause before (s)', numInput(e, 'after', { step: 0.1, placeholder: '0', min: 0 }))));
  out.push(h('label', { class: 'field check' },
    h('input', { type: 'checkbox', checked: e.with === 'prev', onchange: (ev) => change(() => { if (ev.target.checked) e.with = 'prev'; else delete e.with; }) }),
    h('span', {}, 'Draw at the same time as the previous item')));
  out.push(checkInput(e, 'hand', 'Appear without the hand', { invert: true }));
  out.push(h('button', { class: 'btn danger delete', onclick: () => deleteElement(S.selected) }, 'Delete element'));
  return out;
}

function assetSelect(e) {
  const sel = h('select', {
    onchange: (ev) => ev.target.value && change(() => (e.src = ev.target.value)),
  }, h('option', { value: '' }, 'Use imported image…'));
  api('GET', `/api/projects/${S.id}/assets`).then((files) => {
    for (const f of files.filter((f) => /\.(png|jpe?g|webp|gif|svg)$/i.test(f.name))) {
      sel.append(h('option', { value: `assets/${f.name}`, selected: e.src === `assets/${f.name}` }, f.name));
    }
  }).catch(() => {});
  return sel;
}

function sceneInspector() {
  const sc = scene();
  const out = [h('div', { class: 'muted' }, `Scene ${S.scene + 1} of ${S.project.scenes.length}`)];
  out.push(field('Caption / voice-over line', textInput(sc, 'caption', { area: true, placeholder: 'Shown as a subtitle during this scene' })));
  if (S.scene > 0) {
    out.push(field('Camera arrives by', selectInput(sc, 'transition', [
      ['pan-right', 'Panning right'], ['pan-left', 'Panning left'], ['pan-down', 'Panning down'], ['pan-up', 'Panning up'], ['zoom', 'Zooming out and in'], ['cut', 'Cut (instant)'],
    ], { fallback: 'pan-right' })));
  }
  out.push(h('div', { class: 'row2' },
    field('Pause at end (s)', numInput(sc, 'hold', { step: 0.5, placeholder: 2, min: 0 })),
    field('Fixed length (s)', numInput(sc, 'duration', { step: 0.5, placeholder: 'auto', min: 0 }))));
  out.push(h('small', { class: 'muted' }, 'Fixed length is the whole scene, camera move included. Use it to line scenes up with a voice-over (see ♪ Audio).'));
  out.push(field('Camera zoom', numInput(sc, 'zoom', { step: 0.05, placeholder: 1, min: 0.3 })));
  out.push(field('Board colour', colorInput(sc, 'background', { placeholder: 'paper' })));
  const suggested = suggestIcons(sceneText(), 8);
  if (suggested.length) {
    out.push(field('Symbols that fit this scene', h('div', { class: 'related' }, suggested.map((n) =>
      h('button', { title: `Add “${n}”`, html: iconSVG(n, theme()), onclick: () => addElement({ type: 'icon', icon: n, x: 960, y: 540, size: 220 }) }))),
    'Based on the words in this scene. Click to add.'));
  }
  return out;
}

function projectInspector() {
  const p = S.project;
  p.theme ||= {};
  const t = p.theme;
  const out = [];
  out.push(field('Brand colours', h('div', { class: 'row2' },
    field('Main', colorInput(t, 'accent', { placeholder: '#2563eb' })),
    field('Second', colorInput(t, 'accent2', { placeholder: '#f59e0b' })))));
  out.push(h('div', { class: 'row2' },
    field('Ink (lines & text)', colorInput(t, 'ink', { placeholder: '#1d2433' })),
    field('Board', colorInput(t, 'paper', { placeholder: '#fdfdfb' }))));
  out.push(h('div', { class: 'row2' },
    field('Font', selectInput(t, 'font', [['Kalam', 'Kalam (marker)'], ['Caveat', 'Caveat (handwriting)']], { fallback: 'Kalam' })),
    field('Drawing with', selectInput(t, 'hand', [['hand', 'Hand + marker'], ['marker', 'Marker only'], ['none', 'Nothing']], { fallback: 'hand' }))));
  out.push(field('Line weight', numInput(t, 'strokeWidth', { step: 0.5, placeholder: 5, min: 1 })));
  out.push(h('div', { class: 'section-title' }, 'Video'));
  out.push(h('label', { class: 'field check' },
    h('input', { type: 'checkbox', checked: p.captions !== false, onchange: (e) => change(() => (p.captions = e.target.checked)) }),
    h('span', {}, 'Show captions as subtitles')));
  out.push(field('Watermark', textInput(p, 'watermark', { placeholder: 'none' }), 'Shown on every frame. Exports can also add one.'));
  out.push(field('Frames per second', selectInput(p, 'fps', [['24', '24'], ['30', '30'], ['60', '60']], { fallback: '30', number: true })));
  out.push(h('div', { class: 'section-title' }, 'Audio'));
  out.push(h('div', { class: 'audio-summary-box' },
    h('span', {}, p.audio
      ? `♪ ${p.audio.split('/').pop()}${p.audioDuration ? ` · ${fmtTime(p.audioDuration)}` : ''}`
      : 'No voice-over or music yet.'),
    h('button', { class: 'btn small', onclick: openAudioDialog }, p.audio ? 'Audio & timing…' : 'Import audio…')));
  out.push(h('small', { class: 'muted' }, `Saved in projects/${S.id}/`));
  return out;
}

function renderInspector() {
  document.querySelectorAll('.tabs [data-tab]').forEach((b) => b.classList.toggle('active', b.dataset.tab === S.tab));
  const ins = $('#inspector');
  ins.innerHTML = '';
  let content;
  if (S.tab === 'element') {
    const e = selectedEl();
    content = e ? elementInspector(e) : [h('div', { class: 'empty-note' }, 'Select something on the board to edit it, or add an element from the toolbar.')];
  } else if (S.tab === 'scene') content = sceneInspector();
  else content = projectInspector();
  ins.append(...content);
}

// ------------------------------------------------------------------ keyboard
document.addEventListener('keydown', (e) => {
  if (!S.id || $('#editor').hidden || document.querySelector('dialog[open]')) return;
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
  if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); save(); return; }
  if (typing) return;
  if (S.selected === null) return;
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteElement(S.selected); }
  else if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); duplicateElement(S.selected); }
  else if (e.key === 'Escape') select(null);
  else if (e.key.startsWith('Arrow')) {
    e.preventDefault();
    const step = e.shiftKey ? 50 : 10;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    change(() => translateEl(selectedEl(), ...d), { key: 'nudge', rerender: 'all' });
  }
});
$('#undo').onclick = undo;
$('#redo').onclick = redo;

// ------------------------------------------------------------------ audio & timeline
const audioUrl = () => new URL(S.project.audio, baseUrl()).href;
let boardAudio = null;
function startBoardAudio(from) {
  stopBoardAudio();
  if (!S.project.audio) return;
  boardAudio = new Audio(audioUrl());
  boardAudio.currentTime = Math.max(0, from);
  boardAudio.play().catch(() => {});
}
function stopBoardAudio() {
  boardAudio?.pause();
  boardAudio = null;
}

// Scene times for the whole project, worked out by laying it out off-screen
// with the real engine (so they always match Preview and exported videos).
const probeBox = h('div', { style: 'position:fixed;left:-30000px;top:0;width:480px;height:270px;visibility:hidden;pointer-events:none' });
document.body.append(probeBox);
let timelineChain = Promise.resolve();
let timelineCache = { key: null, data: null };
function computeTimeline() {
  const project = clone(S.project);
  const key = JSON.stringify(project);
  const base = baseUrl();
  timelineChain = timelineChain.then(async () => {
    if (timelineCache.key === key) return timelineCache.data;
    const script = { ...project, captions: false, watermark: null, theme: { ...(project.theme || {}), hand: 'none' } };
    const wb = await new Whiteboard(probeBox, script, { baseUrl: base }).build();
    const data = {
      scenes: wb.scenes.map((x) => ({ start: x.start, contentStart: x.contentStart, end: x.end, auto: x.auto })),
      duration: wb.duration,
      scenesDuration: wb.scenesDuration,
      audioDuration: wb.audioDuration,
    };
    probeBox.innerHTML = '';
    timelineCache = { key, data };
    return data;
  }).catch((err) => { console.warn('timeline', err); return null; });
  return timelineChain;
}

let timelineTimer;
function scheduleTimeline() {
  clearTimeout(timelineTimer);
  timelineTimer = setTimeout(async () => {
    if (!S.id) return;
    const id = S.id;
    const tl = await computeTimeline();
    if (!tl || id !== S.id) return;
    const before = JSON.stringify(S.timeline);
    S.timeline = tl;
    if (before !== JSON.stringify(tl)) renderLists();
    if ($('#audio-dialog').open) renderAudioView();
  }, 350);
}

function sceneTime(i) {
  const x = S.timeline?.scenes[i];
  return x ? `${fmtTime(x.start)}–${fmtTime(x.end)}` : '';
}

// Length of an audio file: from the server (ffprobe), or the browser as a fallback.
async function audioLength(src, files) {
  const f = (files || []).find((x) => `assets/${x.name}` === src);
  if (f?.duration) return f.duration;
  return new Promise((resolve) => {
    const a = new Audio(new URL(src, baseUrl()).href);
    a.preload = 'metadata';
    a.onloadedmetadata = () => resolve(Number.isFinite(a.duration) ? a.duration : 0);
    a.onerror = () => resolve(0);
    setTimeout(() => resolve(0), 8000);
  });
}

async function refreshAudioDuration(files) {
  const p = S.project;
  if (!p?.audio) return;
  if (!files) files = await api('GET', `/api/projects/${S.id}/assets`).catch(() => []);
  const d = +(await audioLength(p.audio, files)).toFixed(2);
  if (d && Math.abs((p.audioDuration || 0) - d) > 0.05) {
    p.audioDuration = d; // a measured fact, not an edit: no undo step
    scheduleSave();
    if (S.tab === 'project') renderInspector();
  }
}

let audioFiles = [];
async function openAudioDialog() {
  const dlg = $('#audio-dialog');
  if (!dlg.open) dlg.showModal();
  audioFiles = (await api('GET', `/api/projects/${S.id}/assets`).catch(() => [])).filter((f) => /\.(mp3|wav|m4a|aac|ogg)$/i.test(f.name));
  await refreshAudioDuration(audioFiles);
  renderAudioView(true);
}

function setAudio(src) {
  change(() => {
    if (src) {
      S.project.audio = src;
      const f = audioFiles.find((x) => `assets/${x.name}` === src);
      if (f?.duration) S.project.audioDuration = +f.duration.toFixed(2);
      else delete S.project.audioDuration;
    } else {
      delete S.project.audio;
      delete S.project.audioDuration;
    }
  }, { rerender: 'none' });
  if (S.tab === 'project') renderInspector();
  refreshAudioDuration(audioFiles).then(() => renderAudioView(true));
  renderAudioView(true);
}

$('#au-select').onchange = (e) => setAudio(e.target.value);
$('#au-remove').onclick = () => setAudio(null);
$('#au-import').onclick = () => pickFile('audio/*,.mp3,.wav,.m4a,.aac,.ogg', async (file) => {
  try {
    const r = await uploadAsset(file);
    audioFiles = (await api('GET', `/api/projects/${S.id}/assets`).catch(() => [])).filter((f) => /\.(mp3|wav|m4a|aac|ogg)$/i.test(f.name));
    setAudio(r.src);
  } catch (err) { toast(err.message, true); }
});
document.querySelectorAll('input[name="au-fit"]').forEach((r) => (r.onchange = () => change(() => {
  if (r.value === 'blank') delete S.project.audioFit; else S.project.audioFit = r.value;
}, { rerender: 'none' })));
$('#audio-dialog').addEventListener('close', () => $('#au-player').pause());
$('#audio-btn').onclick = openAudioDialog;

async function renderAudioView(reloadPlayer = false) {
  const p = S.project;
  const sel = $('#au-select');
  sel.innerHTML = '';
  sel.append(h('option', { value: '' }, audioFiles.length ? 'No audio' : 'No audio imported yet'));
  for (const f of audioFiles) {
    sel.append(h('option', { value: `assets/${f.name}`, selected: p.audio === `assets/${f.name}` },
      `${f.name}${f.duration ? ` (${fmtTime(f.duration)})` : ''}`));
  }
  $('#au-remove').disabled = !p.audio;
  const player = $('#au-player');
  if (reloadPlayer) {
    player.hidden = !p.audio;
    if (p.audio) { if (player.dataset.src !== p.audio) { player.src = audioUrl(); player.dataset.src = p.audio; } }
    else { player.removeAttribute('src'); player.dataset.src = ''; }
  }
  const fit = p.audioFit || 'blank';
  document.querySelectorAll('input[name="au-fit"]').forEach((r) => (r.checked = r.value === fit));

  const tl = await computeTimeline();
  if (!tl) return;
  S.timeline = tl;
  const ad = p.audio ? tl.audioDuration : 0;
  const sd = tl.scenesDuration;
  const total = Math.max(tl.duration, ad, 0.01);
  const diff = Math.abs(ad - sd);
  let msg;
  if (!p.audio) msg = 'No audio yet. Import an MP3, WAV or M4A voice-over or music track.';
  else if (!ad) msg = 'Could not read the length of this audio file. Exported videos will still include it.';
  else if (diff < 0.5) msg = `Audio <b>${fmtTime(ad)}</b> · scenes <b>${fmtTime(sd)}</b>: they match.`;
  else if (ad > sd) {
    msg = `Audio <b>${fmtTime(ad)}</b> is longer than your scenes (<b>${fmtTime(sd)}</b>). `
      + { blank: `A <b>blank scene</b> of ${fmtTime(ad - sd)} is added at the end.`,
          hold: `The last scene stays on screen for ${fmtTime(ad - sd)} more.`,
          cut: `The last ${fmtTime(ad - sd)} of the audio is cut off.` }[fit];
  } else msg = `Audio <b>${fmtTime(ad)}</b> is shorter than your scenes (<b>${fmtTime(sd)}</b>): the last ${fmtTime(sd - ad)} of the video is silent.`;
  $('#au-summary').innerHTML = msg;

  // bars: scenes on top, audio below
  const bars = $('#au-bars');
  bars.innerHTML = '';
  const colors = ['#2563eb', '#3b82f6', '#1d4ed8', '#60a5fa'];
  const sceneTrack = h('div', { class: 'au-track' });
  tl.scenes.forEach((x, i) => {
    const seg = h('div', {
      class: `seg${x.auto ? ' blank' : ''}`,
      style: `left:${(x.start / total) * 100}%;width:${((x.end - x.start) / total) * 100}%;${x.auto ? '' : `background:${colors[i % colors.length]}`}`,
      title: `${x.auto ? 'Blank scene' : `Scene ${i + 1}`}: ${fmtTime(x.start)}–${fmtTime(x.end)}`,
    }, x.auto ? 'blank' : String(i + 1));
    sceneTrack.append(seg);
  });
  bars.append(h('span', { class: 'au-track-label' }, 'Scenes'), sceneTrack);
  if (ad) {
    const heard = fit === 'cut' ? Math.min(ad, sd) : ad;
    bars.append(h('span', { class: 'au-track-label' }, 'Audio'),
      h('div', { class: 'au-track' }, h('div', { class: 'wave', style: `width:${(heard / total) * 100}%` }, `♪ ${fmtTime(heard)}`)));
  }

  const rows = $('#au-rows');
  rows.innerHTML = '';
  const heardEnd = fit === 'cut' ? Math.min(ad, sd) : ad;
  tl.scenes.forEach((x, i) => {
    let heard;
    if (!ad) heard = h('span', { class: 'silent' }, '—');
    else if (x.start >= heardEnd - 0.05) heard = h('span', { class: 'silent' }, 'silence');
    else heard = `${fmtTime(x.start)}–${fmtTime(Math.min(x.end, heardEnd))}${x.end > heardEnd + 0.05 ? ', then silence' : ''}`;
    rows.append(h('tr', { class: x.auto ? 'auto' : '' },
      h('td', {}, x.auto ? 'Blank scene (added for the audio)' : `Scene ${i + 1}: ${sceneLabel(S.project.scenes[i] || {}, i)}`),
      h('td', {}, `${fmtTime(x.start)}–${fmtTime(x.end)}`),
      h('td', {}, heard)));
  });
}

// ------------------------------------------------------------------ preview
let pv = { wb: null, raf: null, playing: false, base: 0, t0: 0, audio: null };
async function openPreview() {
  await save();
  const dlg = $('#preview-dialog');
  dlg.showModal();
  const stage = $('#preview-stage');
  stage.style.setProperty('--wb-grain', GRAIN);
  pv.wb = await new Whiteboard(stage, S.project, { baseUrl: baseUrl() }).build();
  pv.audio = S.project.audio ? new Audio(audioUrl()) : null;
  const start = pv.wb.scenes[S.scene]?.start || 0;
  pvSeek(start);
  pvPlay(true);
}
function pvSeek(t) {
  if (!pv.wb) return;
  pv.wb.seek(t);
  $('#pv-scrub').value = Math.round((t / pv.wb.duration) * 1000);
  $('#pv-time').textContent = `${fmtTime(t)} / ${fmtTime(pv.wb.duration)}`;
}
function pvPlay(on) {
  pv.playing = on;
  $('#pv-play').textContent = on ? 'Pause' : 'Play';
  cancelAnimationFrame(pv.raf);
  pv.audio?.pause();
  if (!on || !pv.wb) return;
  pv.base = pv.wb.time >= pv.wb.duration ? 0 : pv.wb.time;
  pv.t0 = performance.now();
  const audioEnd = S.project.audioFit === 'cut' ? pv.wb.scenesDuration : Infinity;
  if (pv.audio && pv.base < audioEnd) {
    pv.audio.currentTime = pv.base;
    pv.audio.play().catch(() => {});
  }
  const tick = (now) => {
    const t = pv.base + (now - pv.t0) / 1000;
    if (pv.audio && t >= audioEnd) pv.audio.pause();
    if (t >= pv.wb.duration) { pvSeek(pv.wb.duration); pvPlay(false); return; }
    pvSeek(t);
    pv.raf = requestAnimationFrame(tick);
  };
  pv.raf = requestAnimationFrame(tick);
}
$('#preview-btn').onclick = openPreview;
$('#pv-play').onclick = () => pvPlay(!pv.playing);
$('#pv-scrub').oninput = (e) => { pvPlay(false); pvSeek((e.target.value / 1000) * pv.wb.duration); };
$('#preview-dialog').addEventListener('close', () => { pvPlay(false); pv.audio = null; pv.wb = null; $('#preview-stage').innerHTML = ''; });
$('#preview-dialog').addEventListener('keydown', (e) => { if (e.code === 'Space') { e.preventDefault(); pvPlay(!pv.playing); } });

// ------------------------------------------------------------------ export
let pollTimer = null;
async function openExport() {
  await save();
  $('#ex-progress').hidden = true;
  $('#ex-start').disabled = false;
  $('#export-dialog').showModal();
  refreshExports();
  try {
    const hl = await api('GET', '/api/health');
    const missing = [!hl.ffmpeg && 'ffmpeg', !hl.playwright && 'Playwright'].filter(Boolean);
    $('#export-warning').hidden = !missing.length;
    $('#export-warning').textContent = missing.length
      ? `Video export needs ${missing.join(' and ')} on this computer. See “Quick start” in the README, or use the “Render videos” action on GitHub.`
      : '';
  } catch {}
}
async function refreshExports() {
  const ul = $('#ex-list');
  ul.innerHTML = '';
  let files = [];
  try { files = await api('GET', `/api/projects/${S.id}/exports`); } catch {}
  if (!files.length) ul.append(h('li', { class: 'muted' }, 'No exports yet.'));
  for (const f of files) {
    const url = `/projects/${S.id}/exports/${encodeURIComponent(f.name)}`;
    ul.append(h('li', {},
      h('span', { class: 'grow' }, f.name, h('small', { class: 'muted' }, ` · ${(f.size / 1048576).toFixed(1)} MB · ${ago(f.modified)}`)),
      h('a', { href: url, target: '_blank' }, 'Watch'),
      h('a', { href: `${url}?download` }, 'Download')));
  }
}
$('#export-btn').onclick = openExport;
$('#ex-start').onclick = async () => {
  $('#ex-start').disabled = true;
  $('#ex-progress').hidden = false;
  $('#ex-bar').style.width = '0%';
  $('#ex-status').textContent = 'Starting…';
  try {
    const job = await api('POST', `/api/projects/${S.id}/export`, { quality: $('#ex-quality').value, watermark: $('#ex-watermark').value.trim() });
    clearInterval(pollTimer);
    pollTimer = setInterval(async () => {
      let j;
      try { j = await api('GET', `/api/jobs/${job.id}`); } catch { return; }
      const pct = j.total ? Math.round((j.done / j.total) * 100) : 0;
      $('#ex-bar').style.width = `${j.status === 'encoding' || j.status === 'done' ? 100 : pct}%`;
      $('#ex-status').textContent = {
        starting: 'Starting the renderer…',
        rendering: `Drawing frames… ${j.done} / ${j.total} (${pct}%)`,
        encoding: 'Encoding the MP4…',
        done: `Done! Saved as projects/${S.id}/exports/${j.file}`,
        error: `Export failed:\n${j.error || ''}`,
      }[j.status];
      if (j.status === 'done' || j.status === 'error') {
        clearInterval(pollTimer);
        $('#ex-start').disabled = false;
        if (j.status === 'done') { toast('Video exported'); refreshExports(); }
      }
    }, 700);
  } catch (err) {
    $('#ex-status').textContent = err.message;
    $('#ex-start').disabled = false;
  }
};

// ------------------------------------------------------------------ start
route();
