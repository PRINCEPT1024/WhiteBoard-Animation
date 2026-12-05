// Whiteboard animation engine.
//
// A script (JSON) describes scenes; each scene holds elements (text, icons,
// arrows, charts, images...). The engine lays everything out on one large
// SVG "board", then renders any moment in time with seek(t). Rendering is a
// pure function of t, so the same script always produces the same frames:
// the browser player and the MP4 exporter share this code.

import { ICONS } from './icons.js';
import { handMarkup } from './hand.js';

const NS = 'http://www.w3.org/2000/svg';
export const STAGE_W = 1920;
export const STAGE_H = 1080;

const DEFAULT_THEME = {
  ink: '#1d2433',
  accent: '#2563eb',
  accent2: '#f59e0b',
  paper: '#fdfdfb',
  good: '#22a06b',
  bad: '#e5484d',
  font: 'Kalam',
  hand: 'hand', // hand | marker | none
  strokeWidth: 5,
};

const FONT_STACK = {
  Kalam: "'Kalam', 'Comic Sans MS', cursive",
  Caveat: "'Caveat', 'Comic Sans MS', cursive",
  Inter: "'Inter', 'Helvetica Neue', Arial, sans-serif",
};

// Default durations (seconds) when an element doesn't give `dur`.
const AUTO_DUR = {
  icon: 1.6, path: 1.4, arrow: 0.7, circle: 0.9, underline: 0.5, box: 1.0,
  barchart: 2.6, line: 1.4, image: 1.4,
};

const TRANSITION = 1.3; // seconds the camera takes between scenes
const GAP = 0.3; // default pause between sequential elements
const HOLD = 2.0; // default pause at the end of a scene
const FILL_FADE = 0.5;

// Ids must be unique across every board on the page (thumbnails, editor, preview).
let INSTANCE = 0;

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, p) => a + (b - a) * p;
const easeInOut = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
const easeOut = (p) => 1 - Math.pow(1 - p, 3);

function el(tag, attrs = {}, parent) {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null) node.setAttribute(k, v);
  if (parent) parent.appendChild(node);
  return node;
}

export class Whiteboard {
  constructor(container, script, opts = {}) {
    this.container = container;
    this.script = script;
    this.opts = opts;
    this.theme = { ...DEFAULT_THEME, ...(script.theme || {}) };
    this.items = [];
    this.scenes = [];
    this.duration = 0;
    this._uid = 0;
    this._prefix = `wb${++INSTANCE}c`;
  }

  color(c, fallback) {
    if (!c) return fallback;
    return this.theme[c] || c;
  }

  async build() {
    await this._loadFonts();
    const c = this.container;
    c.innerHTML = '';
    c.classList.add('wb-stage');
    c.style.setProperty('--wb-paper', this.theme.paper);

    const svg = el('svg', {
      viewBox: `0 0 ${STAGE_W} ${STAGE_H}`,
      width: '100%', height: '100%',
      preserveAspectRatio: 'xMidYMid meet',
      class: 'wb-svg',
    }, c);
    this.svg = svg;
    const defs = el('defs', {}, svg);
    defs.innerHTML = `
      <filter id="${this._prefix}shadow" x="-50%" y="-50%" width="200%" height="200%">
        <feDropShadow dx="14" dy="18" stdDeviation="10" flood-color="#000" flood-opacity="0.22"/>
      </filter>`;
    this.defs = defs;

    this.camera = el('g', { class: 'wb-camera' }, svg);
    this.world = el('g', {}, this.camera);
    this.handLayer = el('g', { class: 'wb-hand' }, svg);
    this.handLayer.innerHTML = handMarkup(this.theme.hand, this.theme.accent, `${this._prefix}shadow`);

    this.overlay = document.createElement('div');
    this.overlay.className = 'wb-overlay';
    c.appendChild(this.overlay);
    this.captionEl = document.createElement('div');
    this.captionEl.className = 'wb-caption';
    this.overlay.appendChild(this.captionEl);
    if (this.script.watermark) {
      const wm = document.createElement('div');
      wm.className = 'wb-watermark';
      wm.textContent = this.script.watermark;
      this.overlay.appendChild(wm);
    }

    this._layout();
    this._buildHandPath();
    await Promise.all(this._imageLoads || []);
    this.seek(0);
    return this;
  }

  async _loadFonts() {
    const fonts = new Set([this.theme.font]);
    for (const s of this.script.scenes || [])
      for (const e of s.elements || []) if (e.font) fonts.add(e.font);
    const loads = [];
    for (const f of fonts) for (const w of [400, 700]) loads.push(document.fonts.load(`${w} 48px '${f}'`).catch(() => {}));
    await Promise.all(loads);
    await document.fonts.ready;
  }

  // ---------------------------------------------------------------- layout
  _layout() {
    const scenes = this.script.scenes || [];
    if (!scenes.length) throw new Error('Script has no scenes.');
    let t = 0;
    let ox = 0;
    let oy = 0;
    const gapX = STAGE_W * 0.18;
    const gapY = STAGE_H * 0.25;

    const layoutScene = (s, i) => {
      if (i > 0) {
        const dir = s.transition || 'pan-right';
        if (dir === 'pan-down') oy += STAGE_H + gapY;
        else if (dir === 'pan-up') oy -= STAGE_H + gapY;
        else if (dir === 'pan-left') ox -= STAGE_W + gapX;
        else ox += STAGE_W + gapX; // pan-right, zoom, cut
      }
      const trans = i === 0 ? (s.intro ?? 0.4) : s.transition === 'cut' ? 0 : TRANSITION;
      const scene = {
        index: i, src: s, ox, oy,
        start: t,
        contentStart: t + trans,
        zoom: s.zoom || 1,
        transition: i === 0 ? 'none' : s.transition || 'pan-right',
        transDur: trans,
        caption: s.caption || '',
      };
      scene.group = el('g', { transform: `translate(${ox},${oy})`, 'data-scene': i }, this.world);
      if (s.background) {
        el('rect', { x: 0, y: 0, width: STAGE_W, height: STAGE_H, fill: this.color(s.background) }, scene.group);
      }

      let cursor = scene.contentStart;
      let prev = null;
      let lastEnd = scene.contentStart;
      const place = (raw) => {
        const item = this._makeItem(raw, scene);
        if (!item) return null;
        if (raw.instant) {
          // Already on the board when the scene starts (used by the editor to
          // replay one element while the rest stay visible).
          item.start = item.end = scene.contentStart - 10;
          item.scene = scene;
          item.hand = false;
          this.items.push(item);
          return item;
        }
        const dur = raw.dur ?? item.autoDur ?? 1;
        let start;
        if (raw.at !== undefined) start = scene.contentStart + raw.at;
        else if (raw.with === 'prev' && prev) start = prev.start;
        else start = cursor + (prev ? GAP : 0) + (raw.after || 0) + (raw.delay || 0);
        item.start = start;
        item.end = start + dur;
        item.scene = scene;
        item.hand = raw.hand !== false && item.hand !== false && this.theme.hand !== 'none';
        cursor = Math.max(cursor, item.end);
        lastEnd = Math.max(lastEnd, item.end + (item.fills?.length ? FILL_FADE : 0));
        prev = item;
        this.items.push(item);
        return item;
      };
      (s.elements || []).forEach((raw, index) => {
        const item = place(raw);
        if (!item) return;
        item.index = index;
        if (item.wordBox) for (const extra of this._textMarks(raw, item)) {
          if (raw.instant) extra.instant = true;
          const mark = place(extra);
          if (mark) { mark.parentIndex = index; mark.isMark = true; }
        }
      });
      // A fixed duration is the whole scene, counted from the start of the camera
      // move into it, so 10 s + 10 s scenes run 0:00-0:10 and 0:10-0:20.
      const total = s.duration !== undefined && s.duration !== null && s.duration !== ''
        ? scene.start + Math.max(Number(s.duration) || 0, trans + 0.5)
        : lastEnd + (s.hold ?? HOLD);
      scene.end = Math.max(total, lastEnd);
      scene.auto = !!s.auto;
      t = scene.end;
      this.scenes.push(scene);
    };
    scenes.forEach(layoutScene);

    // Fit the video to the audio track. The audio always plays from 0:00, so
    // each scene hears the part of the audio that falls in its time range. If
    // the audio is longer than all the scenes, the rest of it gets a blank
    // scene ("blank", default), the last scene is held ("hold"), or the audio
    // is cut off when the scenes end ("cut").
    const audioDur = this.script.audio ? Number(this.opts.audioDuration ?? this.script.audioDuration) || 0 : 0;
    const fit = this.script.audioFit || 'blank';
    this.audioDuration = audioDur;
    this.scenesDuration = t;
    if (audioDur > t + 0.05 && fit !== 'cut') {
      const rest = audioDur - t;
      if (fit === 'blank' && rest >= TRANSITION + 0.5) {
        layoutScene({ transition: 'pan-right', elements: [], duration: rest, auto: true }, scenes.length);
      } else {
        this.scenes[this.scenes.length - 1].end = audioDur;
      }
      t = audioDur;
    }
    this.duration = t + (this.script.outro ?? 0.5);
  }

  _makeItem(e, scene) {
    const g = el('g', {}, scene.group);
    let item;
    try {
      item = this._makeTyped(e, g);
    } catch (err) {
      console.warn('Could not draw element', e, err);
      g.remove();
      return null;
    }
    if (item) { item.g = g; item.raw = e; }
    return item;
  }

  _makeTyped(e, g) {
    const type = e.type || (e.text !== undefined ? 'text' : e.icon ? 'icon' : null);
    switch (type) {
      case 'text': return this._textItem(e, g);
      case 'icon': return this._iconItem(e, g);
      case 'path': return this._pathItem(e, g);
      case 'arrow': return this._arrowItem(e, g);
      case 'circle': return this._circleItem(e, g);
      case 'underline': return this._underlineItem(e, g);
      case 'highlight': return this._highlightItem(e, g);
      case 'box': return this._boxItem(e, g);
      case 'line': return this._lineItem(e, g);
      case 'barchart': return this._barchartItem(e, g);
      case 'image': return this._imageItem(e, g);
      default:
        console.warn('Unknown element type', e);
        g.remove();
        return null;
    }
  }

  // Generic "pen stroke" item: a list of paths drawn one after another,
  // plus optional fill shapes that fade in afterwards.
  _strokeItem(g, paths, fills, { tx = 0, ty = 0, s = 1, color, width, autoDur, ox, oy }) {
    const inner = el('g', { transform: `translate(${tx},${ty}) scale(${s})` }, g);
    const fillEls = [];
    for (const f of fills || []) {
      fillEls.push(el('path', {
        d: f.d,
        fill: this.color(f.color, this.theme.accent),
        'fill-opacity': f.opacity ?? 1,
        'fill-rule': f.rule || 'nonzero',
        stroke: 'none',
        opacity: 0,
      }, inner));
    }
    const strokeW = (width ?? this.theme.strokeWidth) / s;
    const strokes = [];
    let total = 0;
    for (const p of paths) {
      const d = typeof p === 'string' ? p : p.d;
      const node = el('path', {
        d,
        fill: 'none',
        stroke: this.color(p.color, this.color(color, this.theme.ink)),
        'stroke-width': p.width ? p.width / s : strokeW,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      }, inner);
      const len = Math.max(0.01, node.getTotalLength());
      node.style.strokeDasharray = `${len} ${len + 1}`;
      strokes.push({ node, len, offset: total });
      total += len;
    }
    const toWorld = (pt) => ({ x: ox + tx + pt.x * s, y: oy + ty + pt.y * s });
    return {
      autoDur,
      fills: fillEls,
      apply(p, t, item) {
        const drawn = p * total;
        for (const st of strokes) {
          const local = clamp(drawn - st.offset, 0, st.len);
          st.node.style.strokeDashoffset = st.len - local;
          st.node.style.visibility = local > 0.001 ? 'visible' : 'hidden';
        }
        const fp = clamp((t - item.end) / FILL_FADE);
        for (const f of fillEls) f.setAttribute('opacity', easeOut(fp));
      },
      tip(p) {
        const drawn = clamp(p, 0, 1) * total;
        let st = strokes[strokes.length - 1];
        for (const s2 of strokes) if (drawn <= s2.offset + s2.len) { st = s2; break; }
        return toWorld(st.node.getPointAtLength(clamp(drawn - st.offset, 0, st.len)));
      },
    };
  }

  _iconItem(e, g) {
    const def = typeof e.icon === 'object' ? e.icon : ICONS[e.icon || e.name];
    if (!def) {
      console.warn(`Unknown icon "${e.icon}". Available: ${Object.keys(ICONS).join(', ')}`);
      g.remove();
      return null;
    }
    const size = e.size || 220;
    const s = size / 100;
    // x, y are the icon's center
    const tx = (e.x ?? STAGE_W / 2) - size / 2;
    const ty = (e.y ?? STAGE_H / 2) - size / 2;
    const fills = (def.fills || []).map((f) => ({
      ...f,
      color: e.colors?.[f.color] || (e.fill && f.color !== 'paper' ? e.fill : f.color),
    }));
    return this._strokeItem(g, def.strokes, e.noFill ? [] : fills, {
      tx, ty, s, color: e.color, width: e.strokeWidth, autoDur: AUTO_DUR.icon, ...this._sceneOrigin(g),
    });
  }

  _pathItem(e, g) {
    const s = e.scale || 1;
    const fills = e.fill ? [{ d: [].concat(e.d).join(' '), color: e.fill, opacity: e.fillOpacity }] : [];
    return this._strokeItem(g, [].concat(e.d), fills, {
      tx: e.x || 0, ty: e.y || 0, s, color: e.color, width: e.strokeWidth, autoDur: AUTO_DUR.path, ...this._sceneOrigin(g),
    });
  }

  _arrowItem(e, g) {
    const [x1, y1] = e.from;
    const [x2, y2] = e.to;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const bend = e.bend ?? 0.15;
    const cx = (x1 + x2) / 2 - (dy / len) * bend * len;
    const cy = (y1 + y2) / 2 + (dx / len) * bend * len;
    // tangent at the end of the quadratic curve
    const tx = x2 - cx;
    const ty = y2 - cy;
    const tl = Math.hypot(tx, ty) || 1;
    const ux = tx / tl;
    const uy = ty / tl;
    const h = e.head || 26;
    const a = Math.PI / 7;
    const rot = (ang) => [ux * Math.cos(ang) - uy * Math.sin(ang), ux * Math.sin(ang) + uy * Math.cos(ang)];
    const [l1x, l1y] = rot(a);
    const [l2x, l2y] = rot(-a);
    const shaft = `M${x1},${y1} Q${cx},${cy} ${x2},${y2}`;
    const head = `M${x2 - l1x * h},${y2 - l1y * h} L${x2},${y2} L${x2 - l2x * h},${y2 - l2y * h}`;
    return this._strokeItem(g, [shaft, head], [], {
      color: this.color(e.color, this.theme.ink), width: e.strokeWidth, autoDur: AUTO_DUR.arrow, ...this._sceneOrigin(g),
    });
  }

  _circleItem(e, g) {
    // A hand-drawn loop around a region: x, y center; w, h size.
    const cx = e.x;
    const cy = e.y;
    const rx = (e.w || 300) / 2;
    const ry = (e.h || 140) / 2;
    const pts = [];
    const turns = 1.12;
    const n = 64;
    for (let i = 0; i <= n; i++) {
      const p = i / n;
      const ang = -Math.PI * 0.75 + p * Math.PI * 2 * turns;
      const wob = 1 + 0.04 * Math.sin(p * 9) + 0.03 * p;
      pts.push([cx + Math.cos(ang) * rx * wob, cy + Math.sin(ang) * ry * wob]);
    }
    const d = 'M' + pts.map((pt) => pt.map((v) => v.toFixed(1)).join(',')).join(' L');
    return this._strokeItem(g, [d], [], {
      color: this.color(e.color, this.theme.bad), width: e.strokeWidth ?? 6, autoDur: AUTO_DUR.circle, ...this._sceneOrigin(g),
    });
  }

  _underlineItem(e, g) {
    const w = e.w || 300;
    const x = e.x;
    const y = e.y;
    const d = `M${x},${y} C${x + w * 0.3},${y - 8} ${x + w * 0.7},${y + 6} ${x + w},${y - 4}`;
    const paths = [d];
    if (e.double) paths.push(`M${x + w * 0.08},${y + 16} C${x + w * 0.4},${y + 10} ${x + w * 0.7},${y + 20} ${x + w * 0.95},${y + 12}`);
    return this._strokeItem(g, paths, [], {
      color: this.color(e.color, this.theme.accent), width: e.strokeWidth ?? 7, autoDur: AUTO_DUR.underline, ...this._sceneOrigin(g),
    });
  }

  _boxItem(e, g) {
    const { x, y } = e;
    const w = e.w || 400;
    const h = e.h || 200;
    const r = e.radius ?? 24;
    const d = `M${x + r},${y} L${x + w - r},${y} Q${x + w},${y} ${x + w},${y + r} L${x + w},${y + h - r} Q${x + w},${y + h} ${x + w - r},${y + h} L${x + r},${y + h} Q${x},${y + h} ${x},${y + h - r} L${x},${y + r} Q${x},${y} ${x + r},${y} Z`;
    const fills = e.fill ? [{ d, color: e.fill, opacity: e.fillOpacity ?? 0.18 }] : [];
    return this._strokeItem(g, [d], fills, {
      color: this.color(e.color, this.theme.ink), width: e.strokeWidth, autoDur: AUTO_DUR.box, ...this._sceneOrigin(g),
    });
  }

  _lineItem(e, g) {
    const pts = e.points || [];
    let d = `M${pts[0][0]},${pts[0][1]}`;
    if (e.smooth) {
      for (let i = 1; i < pts.length; i++) {
        const [x0, y0] = pts[i - 1];
        const [x1, y1] = pts[i];
        const mx = (x0 + x1) / 2;
        d += ` C${mx},${y0} ${mx},${y1} ${x1},${y1}`;
      }
    } else d += pts.slice(1).map(([x, y]) => ` L${x},${y}`).join('');
    return this._strokeItem(g, [d], [], {
      color: this.color(e.color, this.theme.accent), width: e.strokeWidth ?? 7, autoDur: AUTO_DUR.line, ...this._sceneOrigin(g),
    });
  }

  _barchartItem(e, g) {
    const { x, y } = e; // top-left of chart area
    const w = e.w || 700;
    const h = e.h || 420;
    const values = e.values || [3, 5, 8];
    const max = e.max || Math.max(...values);
    const n = values.length;
    const slot = w / n;
    const bw = slot * 0.58;
    const paths = [`M${x},${y} L${x},${y + h} L${x + w + 20},${y + h}`];
    const fills = [];
    const colors = e.colors || [e.color || 'accent'];
    values.forEach((v, i) => {
      const bh = (v / max) * (h - 20);
      const bx = x + slot * i + (slot - bw) / 2;
      const by = y + h - bh;
      const d = `M${bx},${y + h} L${bx},${by} L${bx + bw},${by} L${bx + bw},${y + h}`;
      paths.push(d);
      fills.push({ d: d + ' Z', color: colors[i % colors.length] });
    });
    if (e.trend) {
      const pts = values.map((v, i) => [x + slot * i + slot / 2, y + h - (v / max) * (h - 20) - 40]);
      const [lx, ly] = pts[pts.length - 1];
      const [px, py] = pts[pts.length - 2] || [x, y + h];
      const ang = Math.atan2(ly - py, lx - px);
      const hl = 30;
      paths.push({ d: 'M' + pts.map((p) => p.join(',')).join(' L'), color: this.color(e.trendColor, this.theme.bad), width: 7 });
      paths.push({
        d: `M${lx - hl * Math.cos(ang - 0.5)},${ly - hl * Math.sin(ang - 0.5)} L${lx},${ly} L${lx - hl * Math.cos(ang + 0.5)},${ly - hl * Math.sin(ang + 0.5)}`,
        color: this.color(e.trendColor, this.theme.bad), width: 7,
      });
    }
    const item = this._strokeItem(g, paths, fills, { width: e.strokeWidth, autoDur: AUTO_DUR.barchart, ...this._sceneOrigin(g) });
    if (e.labels) {
      const lg = el('g', { opacity: 0 }, g);
      e.labels.forEach((lab, i) => {
        const t = el('text', {
          x: x + slot * i + slot / 2, y: y + h + 52,
          'text-anchor': 'middle', 'font-size': e.labelSize || 38,
          'font-family': FONT_STACK[this.theme.font] || this.theme.font,
          fill: this.theme.ink,
        }, lg);
        t.textContent = lab;
      });
      item.fills.push(lg);
    }
    return item;
  }

  _imageItem(e, g) {
    // Reveals an image (a client logo, a product screenshot...) with a wipe
    // while the pen sweeps across it.
    const { x, y } = e;
    const w = e.w || 400;
    const h = e.h || 300;
    const id = `${this._prefix}${this._uid++}`;
    const clip = el('clipPath', { id }, this.defs);
    const rect = el('rect', { x, y: y - 5, width: 0, height: h + 10 }, clip);
    const href = new URL(e.src || '', this.opts.baseUrl || document.baseURI).href;
    // preload so exported frames never catch a half-loaded image
    (this._imageLoads ||= []).push(new Promise((res) => {
      const im = new Image();
      im.onload = im.onerror = () => res();
      im.src = href;
    }));
    el('image', { href, x, y, width: w, height: h, 'clip-path': `url(#${id})`, preserveAspectRatio: 'xMidYMid meet' }, g);
    const { ox, oy } = this._sceneOrigin(g);
    const passes = Math.max(2, Math.round(h / 90));
    return {
      autoDur: AUTO_DUR.image,
      apply(p) { rect.setAttribute('width', w * p); },
      tip(p) {
        const row = Math.min(passes - 1, Math.floor(p * passes));
        const local = p * passes - row;
        return { x: ox + x + w * p, y: oy + y + h * ((row + (row % 2 ? 1 - local : local)) / passes) };
      },
    };
  }

  _textItem(e, g) {
    const size = e.size || 72;
    const font = e.font || this.theme.font;
    const lines = String(e.text).split('\n');
    const lh = size * (e.lineHeight || 1.25);
    const anchor = { left: 'start', center: 'middle', right: 'end' }[e.align || 'center'] || 'middle';
    const x = e.x ?? STAGE_W / 2;
    const y = e.y ?? STAGE_H / 2;
    const parts = [];
    let chars = 0;
    lines.forEach((line, i) => {
      const id = `${this._prefix}${this._uid++}`;
      const clip = el('clipPath', { id }, this.defs);
      const t = el('text', {
        x, y: y + size * 0.82 + i * lh,
        'text-anchor': anchor,
        'font-size': size,
        'font-family': FONT_STACK[font] || font,
        'font-weight': e.weight || (e.bold ? 700 : 400),
        fill: this.color(e.color, this.theme.ink),
        'clip-path': `url(#${id})`,
      }, g);
      t.textContent = line;
      const bb = t.getBBox();
      const rect = el('rect', { x: bb.x - 8, y: bb.y - 20, width: 0, height: bb.height + 40 }, clip);
      parts.push({ bb, rect, node: t, line, chars: Math.max(1, line.length), offset: chars });
      chars += Math.max(1, line.length);
    });
    const { ox, oy } = this._sceneOrigin(g);
    const locate = (p) => {
      const c = p * chars;
      let part = parts[parts.length - 1];
      for (const pt of parts) if (c <= pt.offset + pt.chars) { part = pt; break; }
      return { part, lp: clamp((c - part.offset) / part.chars) };
    };
    const wordBox = (word) => {
      for (const pt of parts) {
        if (!word) return pt.bb;
        const i = pt.line.indexOf(word);
        if (i < 0) continue;
        let x0 = Infinity, x1 = -Infinity;
        for (let k = i; k < i + word.length; k++) {
          const r = pt.node.getExtentOfChar(k);
          x0 = Math.min(x0, r.x);
          x1 = Math.max(x1, r.x + r.width);
        }
        return { x: x0, y: pt.bb.y, width: x1 - x0, height: pt.bb.height };
      }
      return null;
    };
    return {
      wordBox,
      autoDur: clamp(chars * 0.06, 0.6, 5),
      apply(p) {
        const c = p * chars;
        for (const pt of parts) {
          const lp = clamp((c - pt.offset) / pt.chars);
          pt.rect.setAttribute('width', lp >= 1 ? pt.bb.width + 30 : (pt.bb.width + 16) * lp);
        }
      },
      tip(p) {
        const { part, lp } = locate(p);
        const { bb } = part;
        const wiggle = Math.sin(lp * part.chars * Math.PI * 0.9) * size * 0.2;
        return { x: ox + bb.x + bb.width * lp, y: oy + bb.y + bb.height * 0.6 + wiggle };
      },
    };
  }

  // Underline / circle / highlight a word of a text element automatically:
  //   { "text": "Your customers are busy.", "underline": "busy" }
  _textMarks(raw, item) {
    const out = [];
    const marks = [
      ['highlight', raw.highlight],
      ['underline', raw.underline],
      ['circle', raw.circle],
    ];
    for (const [kind, spec] of marks) {
      if (!spec) continue;
      const opts = typeof spec === 'object' ? spec : { word: spec };
      const box = item.wordBox(opts.word === true ? null : opts.word);
      if (!box) { console.warn(`"${opts.word}" not found in text "${raw.text}"`); continue; }
      const base = { color: opts.color, dur: opts.dur, strokeWidth: opts.strokeWidth };
      if (kind === 'underline') out.push({ ...base, type: 'underline', x: box.x, y: box.y + box.height * 0.98, w: box.width, double: opts.double });
      if (kind === 'circle') out.push({ ...base, type: 'circle', x: box.x + box.width / 2, y: box.y + box.height / 2, w: box.width + 70, h: box.height + 40 });
      if (kind === 'highlight') out.push({ ...base, type: 'highlight', x: box.x - 10, y: box.y + box.height * 0.6, w: box.width + 20, h: box.height * 0.55 });
    }
    return out;
  }

  _highlightItem(e, g) {
    const d = `M${e.x},${e.y} L${e.x + e.w},${e.y - 3}`;
    g.style.mixBlendMode = 'multiply';
    const item = this._strokeItem(g, [{ d, width: e.h }], [], {
      color: this.color(e.color, this.theme.accent2), autoDur: 0.5, ...this._sceneOrigin(g),
    });
    g.querySelector('path').setAttribute('stroke-opacity', e.opacity ?? 0.45);
    g.querySelector('path').setAttribute('stroke-linecap', 'butt');
    // draw it underneath the text that precedes it
    g.parentNode.insertBefore(g, g.parentNode.lastElementChild?.previousElementSibling ?? null);
    return item;
  }

  _sceneOrigin(g) {
    // The scene group is g's parent; its translate gives the world offset.
    const sg = g.parentNode;
    const m = /translate\(([-\d.]+),([-\d.]+)\)/.exec(sg.getAttribute('transform') || '');
    return { ox: m ? +m[1] : 0, oy: m ? +m[2] : 0 };
  }

  // ---------------------------------------------------------------- hand
  _buildHandPath() {
    this.handSegs = this.items.filter((i) => i.hand).sort((a, b) => a.start - b.start);
  }

  _camAt(t) {
    let idx = 0;
    for (let i = 0; i < this.scenes.length; i++) if (t >= this.scenes[i].start) idx = i;
    const sc = this.scenes[idx];
    const camOf = (s) => ({ x: s.ox + STAGE_W / 2, y: s.oy + STAGE_H / 2, z: s.zoom });
    const to = camOf(sc);
    if (idx === 0 || t >= sc.contentStart || sc.transDur === 0) return to;
    const from = camOf(this.scenes[idx - 1]);
    const p = easeInOut(clamp((t - sc.start) / sc.transDur));
    const dip = sc.transition === 'zoom' ? 0.45 : 0.12;
    const z = lerp(from.z, to.z, p) * (1 - dip * Math.sin(Math.PI * p));
    return { x: lerp(from.x, to.x, p), y: lerp(from.y, to.y, p), z };
  }

  _toScreen(pt, cam) {
    return { x: (pt.x - cam.x) * cam.z + STAGE_W / 2, y: (pt.y - cam.y) * cam.z + STAGE_H / 2 };
  }

  _handAt(t, cam) {
    const rest = { x: STAGE_W + 260, y: STAGE_H + 380 };
    const segs = this.handSegs;
    if (!segs.length) return rest;
    // Currently drawing? (latest-started active segment wins)
    let active = null;
    for (const s of segs) if (t >= s.start && t <= s.end) active = s;
    if (active) return this._toScreen(active.tip((t - active.start) / (active.end - active.start)), cam);

    let prev = null;
    let next = null;
    for (const s of segs) {
      if (s.end < t) prev = s;
      else if (s.start > t) { next = s; break; }
    }
    const MOVE = 0.55;
    const prevPt = prev && this._toScreen(prev.tip(1), cam);
    const nextPt = next && this._toScreen(next.tip(0), cam);
    const sameScene = prev && next && prev.scene === next.scene;
    if (sameScene && next.start - prev.end <= 1.6) {
      const p = easeInOut(clamp((t - prev.end) / (next.start - prev.end)));
      const lift = Math.sin(Math.PI * p) * 30;
      return { x: lerp(prevPt.x, nextPt.x, p), y: lerp(prevPt.y, nextPt.y, p) - lift };
    }
    if (prev && t - prev.end < MOVE && (!next || next.start - t > MOVE)) {
      const p = easeInOut((t - prev.end) / MOVE);
      return { x: lerp(prevPt.x, rest.x, p), y: lerp(prevPt.y, rest.y, p) };
    }
    if (next && next.start - t < MOVE) {
      const p = easeInOut(1 - (next.start - t) / MOVE);
      return { x: lerp(rest.x, nextPt.x, p), y: lerp(rest.y, nextPt.y, p) };
    }
    return rest;
  }

  // ---------------------------------------------------------------- render
  seek(t) {
    t = clamp(t, 0, this.duration);
    this.time = t;
    const cam = this._camAt(t);
    this.camera.setAttribute(
      'transform',
      `translate(${STAGE_W / 2},${STAGE_H / 2}) scale(${cam.z}) translate(${-cam.x},${-cam.y})`,
    );
    for (const it of this.items) {
      const p = it.end > it.start ? clamp((t - it.start) / (it.end - it.start)) : t >= it.start ? 1 : 0;
      it.apply(easeDraw(p), t, it);
    }
    const h = this._handAt(t, cam);
    this.handLayer.setAttribute('transform', `translate(${h.x.toFixed(2)},${h.y.toFixed(2)})`);

    // captions
    if (this.script.captions !== false) {
      const sc = [...this.scenes].reverse().find((s) => t >= s.start) || this.scenes[0];
      const fadeIn = clamp((t - sc.contentStart) / 0.4);
      const fadeOut = clamp((sc.end - t) / 0.4);
      this.captionEl.textContent = sc.caption;
      this.captionEl.style.opacity = sc.caption ? Math.min(fadeIn, fadeOut) : 0;
    }
  }
}

// Pens slow slightly at the start and the end of a stroke.
function easeDraw(p) {
  return p <= 0 ? 0 : p >= 1 ? 1 : 0.5 - 0.5 * Math.cos(Math.PI * p) * 0.35 + (p - 0.5) * 0.65;
}

export { ICONS };

// Subtle paper grain for the board background (CSS background-image value).
export function paperGrain() {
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
