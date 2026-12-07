import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';

const URL = 'https://cdn.npmmirror.com/binaries/electron/33.2.1/electron-v33.2.1-win32-x64.zip';
const OUT_ZIP = 'D:\\tool\\Ai\\code\\electron-cache\\electron-v33.2.1-win32-x64.zip';
const CONCURRENCY = 16;
const CHUNK_SIZE = 2 * 1024 * 1024; // 2 MB chunks

fs.mkdirSync(path.dirname(OUT_ZIP), { recursive: true });

// Resolve final redirect URL + Content-Length via HEAD
const headRes = await fetch(URL, { method: 'HEAD', redirect: 'follow' });
if (!headRes.ok) {
  throw new Error(`HEAD failed: ${headRes.status}`);
}
const finalUrl = headRes.url;
const totalBytes = Number(headRes.headers.get('content-length'));
if (!totalBytes || Number.isNaN(totalBytes)) {
  throw new Error('Missing content-length');
}
console.log(`Downloading ${(totalBytes / 1048576).toFixed(1)} MB with ${CONCURRENCY} workers...`);

const chunks = [];
for (let start = 0; start < totalBytes; start += CHUNK_SIZE) {
  const end = Math.min(totalBytes - 1, start + CHUNK_SIZE - 1);
  chunks.push({ idx: chunks.length, start, end });
}

const fd = fs.openSync(OUT_ZIP, 'w');
fs.ftruncateSync(fd, totalBytes);

let nextIdx = 0;
let downloaded = 0;
let lastLog = Date.now();

async function downloadChunk(c) {
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      const res = await fetch(finalUrl, {
        headers: { Range: `bytes=${c.start}-${c.end}` },
      });
      if (res.status !== 206 && res.status !== 200) {
        throw new Error(`HTTP ${res.status}`);
      }
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length !== c.end - c.start + 1) {
        throw new Error(`Short chunk ${buf.length} != ${c.end - c.start + 1}`);
      }
      fs.writeSync(fd, buf, 0, buf.length, c.start);
      downloaded += buf.length;
      if (Date.now() - lastLog > 3000 || downloaded === totalBytes) {
        lastLog = Date.now();
        console.log(`Progress: ${((downloaded / totalBytes) * 100).toFixed(1)}% (${(downloaded / 1048576).toFixed(1)} MB)`);
      }
      return;
    } catch (err) {
      if (attempt === 5) throw err;
      await new Promise((r) => setTimeout(r, 500 * attempt));
    }
  }
}

async function worker() {
  while (nextIdx < chunks.length) {
    const c = chunks[nextIdx++];
    await downloadChunk(c);
  }
}

await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
fs.closeSync(fd);
console.log('Download complete:', OUT_ZIP);

// Extract into node_modules/electron/dist and write path.txt
const electronDist = path.resolve('node_modules', 'electron', 'dist');
if (fs.existsSync(electronDist)) {
  fs.rmSync(electronDist, { recursive: true, force: true });
}
fs.mkdirSync(electronDist, { recursive: true });
execFileSync('powershell.exe', [
  '-NoProfile',
  '-Command',
  `Expand-Archive -Path '${OUT_ZIP}' -DestinationPath '${electronDist}' -Force`,
], { stdio: 'inherit' });

fs.writeFileSync(path.resolve('node_modules', 'electron', 'path.txt'), 'electron.exe', 'utf-8');
console.log('Electron extracted to:', electronDist);
