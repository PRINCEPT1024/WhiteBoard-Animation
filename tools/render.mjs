#!/usr/bin/env node
// Export a whiteboard script to MP4 (or to still images).
//
//   node tools/render.mjs projects/demo-sales-pitch
//   node tools/render.mjs projects/demo-sales-pitch -o out/pitch.mp4 --audio voice.mp3
//   node tools/render.mjs projects/demo-sales-pitch --stills 3,12.5,40   (PNG thumbnails)
//
// Options:
//   -o, --out <file>       output MP4 (default projects/<name>/exports/<name>.mp4)
//   --fps <n>              frames per second (default: script fps or 30)
//   --audio <file>         voiceover / music track to mux in (default: script "audio")
//   --workers <n>          parallel browser pages (default: CPU count, max 6)
//   --scale <n>            1 = 1920x1080 (default), 2 = 3840x2160 (4K)
//   --watermark <text>     stamp a watermark (e.g. "PREVIEW") on every frame
//   --stills <t1,t2,...>   write PNG stills at these times instead of a video
//   --crf <n>              x264 quality, lower = better (default 18)

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { startServer, probeDuration } from './serve.mjs';

const require = createRequire(import.meta.url);

function parseArgs(argv) {
  const a = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    if (k === '-o' || k === '--out') a.out = argv[++i];
    else if (k.startsWith('--')) a[k.slice(2)] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
    else a._.push(k);
  }
  return a;
}

function loadChromium() {
  let pw;
  try { pw = require('playwright'); } catch {
    console.error('Playwright is not installed. Run: npm install && npx playwright install chromium');
    process.exit(1);
  }
  const opts = { args: ['--disable-web-security', '--font-render-hinting=none'] };
  const local = process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium';
  if (process.env.CHROMIUM_PATH || fs.existsSync(local)) {
    try { if (fs.statSync(local).isFile()) opts.executablePath = local; } catch {}
  }
  return { chromium: pw.chromium, opts };
}

function run(cmd, args, input) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: [input ? 'pipe' : 'ignore', 'ignore', 'pipe'] });
    let err = '';
    p.stderr.on('data', (d) => (err += d));
    p.on('error', reject);
    p.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} exited ${code}\n${err.slice(-2000)}`))));
  });
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  let scriptFile = args._[0];
  if (scriptFile && fs.existsSync(scriptFile) && fs.statSync(scriptFile).isDirectory()) {
    scriptFile = path.join(scriptFile, 'project.json');
  }
  if (!scriptFile) {
    console.error('Usage: node tools/render.mjs <project folder or project.json> [-o out.mp4] [--audio file] [--stills 1,2,3]');
    process.exit(1);
  }
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const absScript = path.resolve(scriptFile);
  const relScript = path.relative(root, absScript).split(path.sep).join('/');
  if (relScript.startsWith('..')) {
    console.error('The project must live inside this folder (e.g. projects/<name>/).');
    process.exit(1);
  }
  const script = JSON.parse(fs.readFileSync(absScript, 'utf8'));
  // --audio is relative to where you run the command; "audio" in a project
  // is relative to the project folder (e.g. "assets/voiceover.mp3").
  const audio = args.audio
    ? path.resolve(args.audio)
    : script.audio ? path.resolve(path.dirname(absScript), script.audio) : null;
  if (audio && !fs.existsSync(audio)) {
    console.error(`Audio file not found: ${audio}`);
    process.exit(1);
  }
  // The video is stretched to fit the audio, so the page needs its length.
  const audioDuration = audio ? probeDuration(audio) : 0;
  if (audio) console.log(`Audio: ${path.basename(audio)} (${audioDuration ? audioDuration.toFixed(1) + 's' : 'unknown length'})`);
  // projects/<id>/project.json -> name "<id>", output in projects/<id>/exports/
  const isProject = path.basename(absScript) === 'project.json';
  const name = isProject ? path.basename(path.dirname(absScript)) : path.basename(scriptFile, '.json');
  const defaultDir = isProject ? path.join(path.dirname(absScript), 'exports') : path.join(root, 'out');
  const scale = Number(args.scale || 1);
  const fps = Number(args.fps || script.fps || 30);

  const server = await startServer(0);
  const port = server.address().port;
  const { chromium, opts } = loadChromium();
  const browser = await chromium.launch(opts);

  const openPage = async () => {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: scale });
    page.on('pageerror', (e) => console.error('[page]', e.message));
    let url = `http://127.0.0.1:${port}/player.html?render=1&script=${encodeURIComponent(relScript)}`;
    if (audio) url += `&audio=1&audioDuration=${audioDuration}`;
    await page.goto(url);
    await page.waitForFunction(() => window.WB && (window.WB.ready || window.WB.error), null, { timeout: 30000 });
    const err = await page.evaluate(() => window.WB.error);
    if (err) throw new Error(err);
    if (args.watermark) {
      await page.evaluate((text) => {
        const wm = document.createElement('div');
        wm.className = 'wb-watermark';
        wm.textContent = text;
        document.querySelector('.wb-overlay').appendChild(wm);
      }, String(args.watermark));
    }
    return page;
  };

  const frameEl = async (page) => page.$('.frame');

  try {
    // ---- stills
    if (args.stills) {
      const page = await openPage();
      const dir = path.resolve(args.out || path.join(defaultDir, 'stills'));
      fs.mkdirSync(dir, { recursive: true });
      for (const t of String(args.stills).split(',').map(Number)) {
        await page.evaluate((tt) => window.WB.seek(tt), t);
        const file = path.join(dir, `${name}-${String(t).replace('.', '_')}s.png`);
        await (await frameEl(page)).screenshot({ path: file });
        console.log('wrote', path.relative(process.cwd(), file));
      }
      return;
    }

    // ---- video
    const probe = await openPage();
    const duration = await probe.evaluate(() => window.WB.duration);
    await probe.close();
    const total = Math.ceil(duration * fps);
    const workers = Math.max(1, Math.min(Number(args.workers || Math.min(os.cpus().length, 6)), total));
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-frames-'));
    console.log(`Rendering ${name}: ${duration.toFixed(1)}s, ${total} frames @ ${fps}fps, ${workers} workers, ${1920 * scale}x${1080 * scale}`);

    let done = 0;
    const started = Date.now();
    const chunk = Math.ceil(total / workers);
    await Promise.all(
      Array.from({ length: workers }, async (_, w) => {
        const page = await openPage();
        const el = await frameEl(page);
        for (let f = w * chunk; f < Math.min(total, (w + 1) * chunk); f++) {
          await page.evaluate((tt) => window.WB.seek(tt), f / fps);
          await el.screenshot({ path: path.join(tmp, `f${String(f).padStart(6, '0')}.jpg`), type: 'jpeg', quality: 95 });
          done++;
          if (done % 60 === 0 || done === total) {
            const rate = done / ((Date.now() - started) / 1000);
            process.stdout.write(`\r  ${done}/${total} frames  (${rate.toFixed(1)} fps, ~${Math.round((total - done) / rate)}s left)   `);
          }
        }
        await page.close();
      }),
    );
    process.stdout.write('\n');

    const out = path.resolve(args.out || path.join(defaultDir, `${name}.mp4`));
    fs.mkdirSync(path.dirname(out), { recursive: true });
    const ff = ['-y', '-framerate', String(fps), '-i', path.join(tmp, 'f%06d.jpg')];
    if (audio) ff.push('-i', audio);
    ff.push('-c:v', 'libx264', '-preset', 'medium', '-crf', String(args.crf || 18), '-pix_fmt', 'yuv420p', '-movflags', '+faststart');
    if (audio) ff.push('-af', 'apad', '-c:a', 'aac', '-b:a', '192k', '-shortest');
    ff.push(out);
    console.log('Encoding with ffmpeg...');
    await run('ffmpeg', ff);
    fs.rmSync(tmp, { recursive: true, force: true });
    console.log('wrote', path.relative(process.cwd(), out));
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
