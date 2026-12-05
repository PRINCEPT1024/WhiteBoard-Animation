#!/usr/bin/env node
// Whiteboard Studio server: serves the editor and a small JSON API that keeps
// each animation in its own folder under projects/<id>/:
//
//   projects/<id>/project.json   the animation (scenes, elements, theme)
//   projects/<id>/assets/        imported images (and audio)
//   projects/<id>/exports/       rendered MP4s
//
// Usage: node app/server.mjs [port]      (npm start)

import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { ROOT, PROJECTS, listProjects, staticHandler, startServer, probeDuration } from '../tools/serve.mjs';

const require = createRequire(import.meta.url);
const MAX_UPLOAD = 40 * 1024 * 1024;
const ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
const AUDIO_EXT = new Set(['.mp3', '.wav', '.m4a', '.aac', '.ogg']);
const ASSET_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', ...AUDIO_EXT]);

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const send = (res, status, data) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
};

function readBody(req, limit = MAX_UPLOAD) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new HttpError(413, `File is too large (max ${limit / 1024 / 1024} MB).`)); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
const readJson = async (req) => {
  try { return JSON.parse((await readBody(req, 5 * 1024 * 1024)).toString('utf8') || '{}'); }
  catch (e) { if (e instanceof HttpError) throw e; throw new HttpError(400, 'Invalid JSON.'); }
};

const slugify = (s) =>
  String(s || 'untitled').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'untitled';

function uniqueId(base) {
  let id = slugify(base);
  for (let n = 2; fs.existsSync(path.join(PROJECTS, id)); n++) id = `${slugify(base).slice(0, 44)}-${n}`;
  return id;
}

function projectDir(id) {
  if (!ID_RE.test(id || '')) throw new HttpError(400, 'Bad project id.');
  const dir = path.join(PROJECTS, id);
  if (!fs.existsSync(path.join(dir, 'project.json'))) throw new HttpError(404, `Project "${id}" not found.`);
  return dir;
}

function writeJsonAtomic(file, data) {
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n');
  fs.renameSync(tmp, file);
}

function blankProject(title) {
  return {
    title,
    fps: 30,
    captions: true,
    theme: { ink: '#1d2433', accent: '#2563eb', accent2: '#f59e0b', font: 'Kalam', hand: 'hand' },
    scenes: [
      {
        caption: '',
        elements: [
          { type: 'icon', icon: 'lightbulb', x: 960, y: 330, size: 280 },
          { type: 'text', text: title, x: 960, y: 540, size: 120, bold: true },
        ],
      },
    ],
  };
}

function listFiles(dir, exts) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => !f.startsWith('.') && (!exts || exts.has(path.extname(f).toLowerCase())))
    .map((f) => {
      const st = fs.statSync(path.join(dir, f));
      return { name: f, size: st.size, modified: st.mtimeMs };
    })
    .sort((a, b) => b.modified - a.modified);
}

function safeFileName(name) {
  const ext = path.extname(name || '').toLowerCase();
  if (!ASSET_EXT.has(ext)) throw new HttpError(400, `Unsupported file type "${ext}". Use PNG, JPG, WEBP, GIF or SVG images, or MP3, WAV, M4A, AAC or OGG audio.`);
  const base = slugify(path.basename(name, path.extname(name))) || 'file';
  return base + ext;
}

// ------------------------------------------------------------ export jobs
const jobs = new Map();
let jobSeq = 0;

function health() {
  let ffmpeg = false;
  try { ffmpeg = spawnSync('ffmpeg', ['-version']).status === 0; } catch {}
  let playwright = false;
  try { require.resolve('playwright'); playwright = true; } catch {}
  return { ffmpeg, playwright };
}

function startExport(id, { watermark = '', quality = '1080p' } = {}) {
  const dir = projectDir(id);
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
  const name = `${id}${watermark ? '-preview' : ''}${quality === '4K' ? '-4k' : ''}-${stamp}.mp4`;
  const out = path.join(dir, 'exports', name);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const args = [path.join(ROOT, 'tools/render.mjs'), path.join(dir, 'project.json'), '-o', out];
  if (watermark) args.push('--watermark', String(watermark).slice(0, 40));
  if (quality === '4K') args.push('--scale', '2');

  const job = { id: String(++jobSeq), project: id, status: 'starting', done: 0, total: 0, file: name, log: '' };
  jobs.set(job.id, job);
  const child = spawn(process.execPath, args, { cwd: ROOT });
  const onData = (d) => {
    const text = d.toString();
    job.log = (job.log + text).slice(-4000);
    const m = [...text.matchAll(/(\d+)\/(\d+) frames/g)].pop();
    if (m) { job.status = 'rendering'; job.done = +m[1]; job.total = +m[2]; }
    if (/Rendering /.test(text) && job.status === 'starting') job.status = 'rendering';
    if (/Encoding/.test(text)) job.status = 'encoding';
  };
  child.stdout.on('data', onData);
  child.stderr.on('data', onData);
  child.on('close', (code) => {
    job.status = code === 0 ? 'done' : 'error';
    if (code !== 0) job.error = job.log.trim().split('\n').slice(-6).join('\n');
  });
  return job;
}

// ------------------------------------------------------------ API routes
async function api(req, res, parts) {
  const method = req.method;
  const [, resource, id, sub] = parts; // ['api', 'projects', id, sub]

  if (resource === 'health' && method === 'GET') return send(res, 200, health());

  if (resource === 'jobs' && method === 'GET') {
    const job = jobs.get(id);
    if (!job) throw new HttpError(404, 'No such export job.');
    return send(res, 200, job);
  }

  if (resource !== 'projects') throw new HttpError(404, 'Unknown API route.');

  if (!id) {
    if (method === 'GET') return send(res, 200, listProjects());
    if (method === 'POST') {
      const body = await readJson(req);
      const title = String(body.title || 'Untitled animation').slice(0, 80);
      const newId = uniqueId(title);
      const dir = path.join(PROJECTS, newId);
      if (body.from) {
        fs.cpSync(projectDir(body.from), dir, { recursive: true, filter: (src) => !src.includes(`${path.sep}exports`) });
        const p = JSON.parse(fs.readFileSync(path.join(dir, 'project.json'), 'utf8'));
        p.title = title;
        writeJsonAtomic(path.join(dir, 'project.json'), p);
      } else {
        fs.mkdirSync(path.join(dir, 'assets'), { recursive: true });
        writeJsonAtomic(path.join(dir, 'project.json'), blankProject(title));
      }
      fs.mkdirSync(path.join(dir, 'assets'), { recursive: true });
      return send(res, 201, { id: newId });
    }
  }

  const dir = projectDir(id);
  const file = path.join(dir, 'project.json');

  if (!sub) {
    if (method === 'GET') return send(res, 200, JSON.parse(fs.readFileSync(file, 'utf8')));
    if (method === 'PUT') {
      const body = await readJson(req);
      if (!body || !Array.isArray(body.scenes)) throw new HttpError(400, 'A project needs a "scenes" list.');
      writeJsonAtomic(file, body);
      return send(res, 200, { ok: true, saved: Date.now() });
    }
    if (method === 'DELETE') {
      // Soft delete: move to .trash/ so nothing is lost by accident.
      const trash = path.join(ROOT, '.trash');
      fs.mkdirSync(trash, { recursive: true });
      fs.renameSync(dir, path.join(trash, `${id}-${Date.now()}`));
      return send(res, 200, { ok: true });
    }
  }

  if (sub === 'assets') {
    const assets = path.join(dir, 'assets');
    if (method === 'GET') {
      // audio files also report their length, so the editor can fit scenes to them
      return send(res, 200, listFiles(assets, ASSET_EXT).map((f) =>
        AUDIO_EXT.has(path.extname(f.name).toLowerCase()) ? { ...f, duration: probeDuration(path.join(assets, f.name)) } : f));
    }
    if (method === 'POST') {
      const name = safeFileName(new URL(req.url, 'http://x').searchParams.get('name'));
      const data = await readBody(req);
      if (!data.length) throw new HttpError(400, 'Empty file.');
      fs.mkdirSync(assets, { recursive: true });
      let final = name;
      for (let n = 2; fs.existsSync(path.join(assets, final)); n++) {
        final = `${path.basename(name, path.extname(name))}-${n}${path.extname(name)}`;
      }
      fs.writeFileSync(path.join(assets, final), data);
      const out = { name: final, src: `assets/${final}` };
      if (AUDIO_EXT.has(path.extname(final).toLowerCase())) out.duration = probeDuration(path.join(assets, final));
      return send(res, 201, out);
    }
  }

  if (sub === 'exports' && method === 'GET') return send(res, 200, listFiles(path.join(dir, 'exports'), new Set(['.mp4'])));

  if (sub === 'export' && method === 'POST') {
    const h = health();
    if (!h.ffmpeg || !h.playwright) {
      throw new HttpError(
        500,
        `Video export needs ${[!h.ffmpeg && 'ffmpeg', !h.playwright && 'Playwright'].filter(Boolean).join(' and ')}. ` +
          'Run "npm install" and "npx playwright install chromium", and install ffmpeg (see README).',
      );
    }
    const body = await readJson(req);
    return send(res, 202, startExport(id, body));
  }

  throw new HttpError(404, 'Unknown API route.');
}

async function handler(req, res) {
  const url = new URL(req.url, 'http://x');
  const parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
  if (parts[0] === 'api') {
    try {
      await api(req, res, parts);
    } catch (err) {
      const status = err.status || 500;
      if (status === 500) console.error(err);
      send(res, status, { error: err.message || 'Server error' });
    }
    return;
  }
  staticHandler(req, res);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.argv[2] || process.env.PORT || 8080);
  const host = process.env.HOST || '127.0.0.1';
  fs.mkdirSync(PROJECTS, { recursive: true });
  startServer(port, handler, host).then(() => {
    console.log(`\n  Whiteboard Studio is running:  http://localhost:${port}/\n`);
    console.log(`  Projects folder: ${PROJECTS}`);
    console.log('  Press Ctrl+C to stop.\n');
  });
}

export { handler };
