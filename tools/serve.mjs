// Static file server used by the exporter, and by the Studio app server for
// everything that isn't an API call.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PROJECTS = path.join(ROOT, 'projects');

export const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
  '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.ogg': 'audio/ogg', '.mp4': 'video/mp4',
};

// Length of an audio file in seconds, via ffprobe (0 if unknown).
export function probeDuration(file) {
  try {
    const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file], { encoding: 'utf8' });
    return Number.parseFloat(r.stdout) || 0;
  } catch {
    return 0;
  }
}

// List of projects, for the player's dropdown (GitHub Pages gets a static copy).
export function listProjects() {
  if (!fs.existsSync(PROJECTS)) return [];
  return fs
    .readdirSync(PROJECTS, { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(PROJECTS, d.name, 'project.json')))
    .map((d) => {
      const file = path.join(PROJECTS, d.name, 'project.json');
      let title = d.name;
      let scenes = 0;
      try {
        const p = JSON.parse(fs.readFileSync(file, 'utf8'));
        title = p.title || d.name;
        scenes = (p.scenes || []).length;
      } catch {}
      return { id: d.name, title, scenes, file: `projects/${d.name}/project.json`, modified: fs.statSync(file).mtimeMs };
    })
    .sort((a, b) => b.modified - a.modified);
}

export function staticHandler(req, res) {
  const urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (urlPath === '/projects/index.json') {
    res.writeHead(200, { 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(listProjects()));
    return;
  }
  // never serve hidden files or folders (.git, .trash, ...)
  if (urlPath.split('/').some((seg) => seg.startsWith('.'))) { res.writeHead(404).end('Not found'); return; }
  let file = path.normalize(path.join(ROOT, urlPath));
  if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  fs.stat(file, (err, st) => {
    if (err) { res.writeHead(404).end('Not found'); return; }
    const type = TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream';
    const headers = { 'Content-Type': type, 'Content-Length': st.size, 'Cache-Control': 'no-store' };
    if (type === 'video/mp4' && new URL(req.url, 'http://x').searchParams.has('download')) {
      headers['Content-Disposition'] = `attachment; filename="${path.basename(file)}"`;
    }
    res.writeHead(200, headers);
    fs.createReadStream(file).pipe(res);
  });
}

export function startServer(port = 0, handler = staticHandler, host = '127.0.0.1') {
  const server = http.createServer(handler);
  return new Promise((resolve) => server.listen(port, host, () => resolve(server)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.argv[2] || process.env.PORT || 8080);
  startServer(port).then(() => console.log(`Whiteboard player: http://localhost:${port}/player.html`));
}
