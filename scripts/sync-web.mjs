// The single-file build at the repo root is the app. The APK carries exactly that file:
// www/index.html is a copy of it, so what he installs is what the page serves.
import fs from 'node:fs';
import path from 'node:path';

const root = path.dirname(path.dirname(new URL(import.meta.url).pathname));
const src = path.join(root, 'index.html');
const outDir = path.join(root, 'www');
fs.mkdirSync(outDir, { recursive: true });
const html = fs.readFileSync(src, 'utf8');
if (html.indexOf('APP_VER') < 0) { console.error('index.html does not look like the built app'); process.exit(1); }
fs.writeFileSync(path.join(outDir, 'index.html'), html);
const ver = (html.match(/APP_VER\s*=\s*['"]([0-9][0-9.]*)['"]/) || [])[1] || '';
console.log('www/index.html written', (html.length / 1024).toFixed(1) + ' KB', 'version', ver);
