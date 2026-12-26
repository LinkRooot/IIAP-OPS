import { build } from 'esbuild';
import fs from 'fs';
import path from 'path';

const outDir = path.resolve('dist-server');
fs.mkdirSync(outDir, { recursive: true });

await build({
  entryPoints: [path.resolve('server.ts')],
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  packages: 'external',
  outfile: path.join(outDir, 'index.cjs'),
  define: {
    'process.env.NODE_ENV': '"production"',
  },
  sourcemap: false,
  logLevel: 'info',
});

console.log('Server bundle written to dist-server/index.cjs');
