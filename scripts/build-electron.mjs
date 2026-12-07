import esbuild from 'esbuild';
import fs from 'fs';
import path from 'path';

const outdir = path.resolve('dist-electron');
fs.mkdirSync(outdir, { recursive: true });

await esbuild.build({
  entryPoints: ['electron/main.ts', 'electron/preload.ts'],
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  outdir,
  external: ['electron'],
  sourcemap: true,
});

console.log('Built electron main & preload to dist-electron/');
