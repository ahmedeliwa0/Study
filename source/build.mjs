import fs from 'fs';
import path from 'path';

const dir = path.dirname(new URL(import.meta.url).pathname);
const read = f => fs.readFileSync(path.join(dir, f), 'utf8');

let html = read('index.html');
const css = read('app.css');
const js = read('app.js');

// الملف الواحد: مفيش أي حاجة من بره — لا خطوط ولا سكربتات ولا أيقونات خارجية
html = html.replace(/<link rel="manifest"[^>]*>\s*/g, '');
html = html.replace(/<link rel="apple-touch-icon"[^>]*>\s*/g, '');
html = html.replace(/<link rel="icon"[^>]*>\s*/g, '');
// ملاحظة: لازم دالة بدل نص، لأن $$ في JS بتتفسر كـ $ في نص الاستبدال
html = html.replace('<link rel="stylesheet" href="app.css">', () => '<style>\n' + css + '\n</style>');
html = html.replace('<script src="app.js"></script>', () => '<script>\n' + js + '\n</script>');

// نسخة احتياطية على نفس الجهاز
const stamp = new Date().toISOString().slice(0, 10);
const outDir = path.join(dir, 'dist');
fs.mkdirSync(outDir, { recursive: true });
const out = path.join(outDir, 'mzakra.html');
fs.writeFileSync(out, html);
console.log('wrote', out, (fs.statSync(out).size / 1024).toFixed(1) + ' KB', stamp);
