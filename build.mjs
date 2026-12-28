import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(root, 'dist');
const publicDir = path.join(root, 'public');
const srcDir = path.join(root, 'src');

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(path.join(dist, 'assets'), { recursive: true });

await build({
  entryPoints: [path.join(srcDir, 'app.ts')],
  bundle: true,
  minify: true,
  format: 'esm',
  target: ['es2020', 'safari15'],
  outfile: path.join(dist, 'assets', 'app.js'),
  logLevel: 'info',
});

fs.copyFileSync(path.join(srcDir, 'styles.css'), path.join(dist, 'assets', 'styles.css'));
fs.copyFileSync(path.join(root, 'index.html'), path.join(dist, 'index.html'));

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const src = path.join(from, entry.name);
    const dest = path.join(to, entry.name);
    if (entry.isDirectory()) copyDir(src, dest);
    else fs.copyFileSync(src, dest);
  }
}
copyDir(publicDir, dist);
console.log('build complete:', fs.readdirSync(dist).join(', '));
