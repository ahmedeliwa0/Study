// اختبار حقيقي لتطبيق مذاكرة في كروم: التسجيل → الرفع على درايف → قفل وفتح → تشغيل،
// وبعدها حالات الفشل (أوفلاين، صلاحية منتهية، فشل حفظ المرجع) والتأكد إن مفيش ملفات مكررة.
// بيشتغل على نسخة من index.html فيها Client ID تجريبي، وDrive متحاكى في الصفحة
// (scripts/test-drive-mock.js) — نفس مسار الكود الحقيقي بالظبط.
//
// التشغيل: node scripts/test-drive.mjs
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const TMP = '/tmp/study-drive-test';
const PORT = 8100 + Math.floor(Math.random() * 800);
const CDP_PORT = 9300 + Math.floor(Math.random() * 500);
const CHROME = '/opt/google/chrome/chrome';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

let pass = 0; const fails = [];
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else { fails.push(name + (detail ? ' — ' + JSON.stringify(detail) : '')); console.log('  ✗ ' + name, detail === undefined ? '' : JSON.stringify(detail)); }
}

/* ---------- نسخة الاختبار ---------- */
mkdirSync(TMP, { recursive: true });
const built = readFileSync(join(ROOT, 'index.html'), 'utf8');
const cidRe = /const DRIVE_CLIENT_ID = '[^']*';/;
if (!cidRe.test(built)) {
  console.error('index.html مش فيه سطر DRIVE_CLIENT_ID — الاختبار مش هيقدر يظبط عميل تجريبي');
  process.exit(1);
}
writeFileSync(join(TMP, 'index.html'), built.replace(cidRe, "const DRIVE_CLIENT_ID = 'test-client.apps.googleusercontent.com';"));
for (const f of ['sw.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png']) {
  if (existsSync(join(ROOT, f))) copyFileSync(join(ROOT, f), join(TMP, f));
}

/* ---------- سيرفر محلي ---------- */
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = createServer((req, res) => {
  const p = req.url.split('?')[0];
  const file = join(TMP, p === '/' ? 'index.html' : p.replace(/^\//, ''));
  try {
    const body = readFileSync(file);
    const ext = file.slice(file.lastIndexOf('.'));
    res.writeHead(200, { 'Content-Type': types[ext] || 'application/octet-stream' });
    res.end(body);
  } catch (e) { res.writeHead(404); res.end('nope'); }
});
await new Promise(r => server.listen(PORT, '127.0.0.1', r));

/* ---------- كروم ---------- */
const prof = '/tmp/prof-drive-' + Date.now();
execFileSync('rm', ['-rf', prof]);
const chrome = execFileSync('bash', ['-lc', `nohup ${CHROME} --headless=new --disable-gpu --no-sandbox --remote-debugging-port=${CDP_PORT} \
  --user-data-dir=${prof} --use-fake-ui-for-media-stream --use-fake-device-for-media-stream \
  --autoplay-policy=no-user-gesture-required --window-size=430,900 about:blank >/tmp/chrome-drive.log 2>&1 & echo $!`], { encoding: 'utf8' }).trim();
process.on('exit', () => { try { execFileSync('kill', ['-9', chrome]); } catch (e) {} });

let wsUrl = '';
for (let i = 0; i < 50 && !wsUrl; i++) {
  try {
    const list = await (await fetch('http://127.0.0.1:' + CDP_PORT + '/json/list')).json();
    const page = list.find(t => t.type === 'page');
    if (page) wsUrl = page.webSocketDebuggerUrl;
  } catch (e) {}
  if (!wsUrl) await sleep(300);
}
if (!wsUrl) { console.error('كروم مافتحش'); process.exit(1); }

const ws = new WebSocket(wsUrl);
let mid = 0; const waiting = new Map();
ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data);
  const p = waiting.get(msg.id); if (!p) return;
  waiting.delete(msg.id);
  msg.error ? p.reject(new Error(JSON.stringify(msg.error))) : p.resolve(msg.result);
});
await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++mid; waiting.set(id, { resolve, reject });
  ws.send(JSON.stringify({ id, method, params }));
});

async function ev(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true, userGesture: true });
  if (r.exceptionDetails) throw new Error('page error: ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text));
  return r.result && r.result.value;
}
async function poll(expr, ms = 15000, step = 200) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try { const v = await ev(expr); if (v) return v; } catch (e) {}
    await sleep(step);
  }
  return null;
}
async function shot(name) {
  try {
    await ev("(()=>{const a=document.querySelector('.audio'); if(a) a.scrollIntoView({block:'center'}); return 1;})()");
    await sleep(350);
  } catch (e) {}
  const r = await send('Page.captureScreenshot', { format: 'png' });
  const path = '/downloads/drive-' + name + '.png';
  writeFileSync(path, Buffer.from(r.data, 'base64'));
  console.log('  📸 ' + path);
  return path;
}

await send('Page.enable');
await send('Runtime.enable');
await send('Network.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 430, height: 900, deviceScaleFactor: 2, mobile: true });
const mock = readFileSync(join(ROOT, 'scripts/test-drive-mock.js'), 'utf8');
await send('Page.addScriptToEvaluateOnNewDocument', { source: mock });

const APP = `http://127.0.0.1:${PORT}/`;
await send('Page.navigate', { url: APP });
await poll("!!document.querySelector('#newLesson')", 15000);

const audioState = () => ev(`JSON.stringify((JSON.parse(localStorage.getItem('mzakra.v1')).lessons[0].audio||[]).map(a=>({id:a.id,key:a.key,data:!!a.data,drive:a.drive||null,up:a.up||null})))`).then(JSON.parse);

console.log('\n1) تسجيل صوتي على الجهاز');
await ev("document.querySelector('#newLesson').click()");
await poll("!!document.querySelector('#titleInput')");
await ev("(()=>{const t=document.querySelector('#titleInput'); t.value='درس تجريبي — قانون أوم'; t.dispatchEvent(new Event('input')); return t.value;})()");
await ev("document.querySelector('#recBtn').click()");
await sleep(2600);
await ev("document.querySelector('#recBtn').click()");
let a = await poll("(JSON.parse(localStorage.getItem('mzakra.v1')).lessons[0].audio||[]).length === 1 && 'x'", 15000);
let st = await audioState();
check('التسجيل اتحفظ محليًا', st.length === 1 && st[0].data === true, st);
check('لسه مفيش مرجع درايف', !st[0].drive, st[0]);
check('مفيش ملف اترفع قبل الربط', await ev('window.__driveMock.files.length') === 0);
await shot('1-recorded-local');

console.log('\n2) ربط درايف (تنقّل كامل) → رفع + تأكيد + مسح المحلي');
await ev("driveGo = (u) => { window.__nav = u; };");
// درايف مكانه الإعدادات: القايمة → الإعدادات → جوجل درايف → اربط
await ev("(()=>{ if (window.__sheetClose) window.__sheetClose(); go('list'); return 1; })()");
await poll("!!document.querySelector('#gearBtn')");
await ev("document.querySelector('#gearBtn').click()");
await poll("!!document.querySelector('#driveRow')");
await ev("document.querySelector('#driveRow').click()");
await poll("!!document.querySelector('.sheet .list-row')");
await ev("(()=>{const b=Array.from(document.querySelectorAll('.sheet .list-row')).find(x=>x.textContent.indexOf('اربط جوجل درايف')>=0); if(!b) throw new Error('no drive link row'); b.click(); return 1;})()");
const navUrl = String(await ev("window.__nav || ''"));
const navQ = await ev("(()=>{const u=new URL(window.__nav); const o={}; u.searchParams.forEach((v,k)=>o[k]=v); return JSON.stringify(o);})()").then(JSON.parse);
check('الربط بيفتح شاشة جوجل في نفس الصفحة (مش popup)', navUrl.indexOf('https://accounts.google.com/o/oauth2/v2/auth?') === 0, navUrl.slice(0, 60));
check('بيطلب drive.file مع بيانات الحساب (للهوية في Firebase)', navQ.scope === 'openid email profile https://www.googleapis.com/auth/drive.file', navQ.scope);
check('response_type=token id_token (توكن للدرايف وid_token للحساب)', navQ.response_type === 'token id_token', navQ.response_type);
check('redirect_uri = عنوان التطبيق نفسه', !!navQ.redirect_uri && navQ.redirect_uri.indexOf('http://127.0.0.1') === 0, navQ.redirect_uri);
check('فيه state عشوائي (حماية من الردود الغريبة)', !!navQ.state && navQ.state.length > 8, navQ.state);
const pendState = await ev("(JSON.parse(sessionStorage.getItem('mzakra.drive.state')||'{}').state)||''");
check('الـstate محفوظ للمقارنة عند الرجوع', pendState === navQ.state, pendState);
await ev("location.hash = '#access_token=fake-token&expires_in=3600&token_type=Bearer&state=" + pendState + "'; driveHandleReturn();");
check('التوكن اتقرا من الهاش', await ev("!!(driveTok && driveTok.token)") === true);
check('الهاش اتشال من العنوان', (await ev("location.hash")) === '');
check('الحساب بقى مربوط', await ev("driveWanted") === true);
await poll("((JSON.parse(localStorage.getItem('mzakra.v1')).lessons[0].audio[0]||{}).drive||{}).id || null", 25000);
st = await audioState();
const filesOnly = () => ev("window.__driveMock.files.filter(f=>f.mimeType!=='application/vnd.google-apps.folder').length");
const mock1 = await ev('JSON.stringify({files: window.__driveMock.files.filter(f=>f.mimeType!=="application/vnd.google-apps.folder").length, folders: window.__driveMock.folders.length, uploads: window.__driveMock.uploads, reads: window.__driveMock.reads, perms: window.__driveMock.permissionsCalls, tokenCalls: window.__driveMock.tokenCalls})').then(JSON.parse);
check('مرجع الملف اتكتب في الدرس', !!(st[0] && st[0].drive && st[0].drive.id), st[0]);
check('الصوت اتشال من الجهاز بعد التأكيد', st[0].data === false, st[0]);
check('فولدر «مذاكرة» اتعمل', mock1.folders === 1, mock1);
check('ملف واحد بس على درايف', mock1.files === 1, mock1);
check('الملف اتقرأ للتأكيد قبل المسح (قراءة واحدة على الأقل)', mock1.reads >= 1, mock1);
check('مفيش أي نداء مشاركة/صلاحيات', mock1.perms === 0, mock1);
const fileMeta = await ev("JSON.stringify((()=>{const f=window.__driveMock.files.filter(x=>x.mimeType!=='application/vnd.google-apps.folder')[0]; return {name:f.name, parents:f.parents, key:f.appProperties&&f.appProperties.mzkKey, mime:f.mimeType, size:f.bytes.length};})())").then(JSON.parse);
check('الملف جوه فولدر مذاكرة', Array.isArray(fileMeta.parents) && fileMeta.parents.length === 1, fileMeta);
check('اسم الملف فيه عنوان الدرس', String(fileMeta.name).indexOf('درس تجريبي') === 0, fileMeta);
check('مفتاح ثابت على الملف (لمنع التكرار)', !!fileMeta.key, fileMeta);
const stored = await ev("localStorage.getItem('mzakra.v1')");
check('مفيش data URL في التخزين', stored.indexOf('data:audio') < 0);
await shot('2-uploaded-drive');

console.log('\n3) اقفل وافتح التطبيق');
await send('Page.reload');
await poll("!!document.querySelector('#newLesson')", 15000);
st = await audioState();
check('المرجع عاش بعد إعادة التشغيل', !!(st[0] && st[0].drive && st[0].drive.id), st[0]);
check('مفيش صوت محلي بعد إعادة التشغيل', st[0].data === false, st[0]);
await ev("document.querySelector('#cards .card').click()");
await poll("!!document.querySelector('#recBtn')", 8000);
const hasPlay = await ev("!!document.querySelector('.rec-play')");
check('التسجيل بيتشغّل من درايف (زرار تشغيل)', hasPlay === true);
if (hasPlay) await ev("document.querySelector('.rec-play').click()");
const playing = await poll("(()=>{const au=document.querySelector('.rec audio'); return au && au.src.indexOf('blob:')===0 && au.currentTime>0 ? 1 : 0;})()", 20000);
check('الصوت اتجاب من درايف واشتغل', playing === 1);
await shot('3-playing-from-drive');

console.log('\n4) أوفلاين: التسجيل يفضل على الجهاز وميتكررش');
await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
await ev("window.__driveMock.mode='offline'");
await ev("document.querySelector('#recBtn').click()");
await sleep(2200);
await ev("document.querySelector('#recBtn').click()");
await poll("(JSON.parse(localStorage.getItem('mzakra.v1')).lessons[0].audio||[]).length === 2 && 'x'", 15000);
await sleep(2500);
st = await audioState();
check('التسجيل التاني فضل على الجهاز', st[1].data === true, st[1]);
check('مفيش ملف جديد اترفع وهو أوفلاين', await filesOnly() === 1, await filesOnly());
const badge = await ev("(document.querySelectorAll('.rec .rec-badge')[1]||{}).textContent || ''");
check('الشيب بيقول إنه هيترفع لما النت يرجع', String(badge).indexOf('النت') >= 0, badge);
await shot('4-offline-kept');

console.log('\n5) النت رجع: يرفع لوحده مرة واحدة');
await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
await ev("window.__driveMock.mode='ok'");
await ev("window.dispatchEvent(new Event('online'))");
await poll("(((JSON.parse(localStorage.getItem('mzakra.v1')).lessons[0].audio[1]||{}).drive||{}).id) || null", 30000);
st = await audioState();
check('التسجيل التاني اترفع بعد رجوع النت', !!(st[1].drive && st[1].drive.id), st[1]);
check('واتشال من الجهاز', st[1].data === false, st[1]);
check('ملفين بس على درايف (مفيش تكرار)', await filesOnly() === 2, await filesOnly());

console.log('\n6) صلاحية منتهية: يفضل محلي ويطلب دخول');
await ev("window.__driveMock.mode='authfail'; driveTok=null; driveGo = (u) => { window.__nav = u; }; window.__nav='';");
await ev("document.querySelector('#recBtn').click()");
await sleep(2000);
await ev("document.querySelector('#recBtn').click()");
await poll("(JSON.parse(localStorage.getItem('mzakra.v1')).lessons[0].audio||[]).length === 3 && 'x'", 15000);
await sleep(2500);
const renewNav = await ev("(()=>{const u=new URL(window.__nav||'about:blank'); const o={}; u.searchParams.forEach((v,k)=>o[k]=v); return JSON.stringify(o);})()").then(JSON.parse);
check('الصلاحية خلصت → جرّب تجديد صامت لوحده (prompt=none)', renewNav.prompt === 'none', renewNav.prompt);
st = await audioState();
check('التسجيل التالت فضل على الجهاز', st[2].data === true, st[2]);
await ev("window.__nav=''; location.hash='#error=interaction_required'; driveHandleReturn();");
await sleep(600);
const note3 = await ev("JSON.stringify(driveNote)").then(JSON.parse);
check('لما التجديد الصامت يفشل: الحالة «محتاج دخول جوجل»', note3.kind === 'auth', note3);
check('واتقفل التجديد التلقائي في الجلسة', await ev("driveAutoBlocked()") === true);
check('مبعتش المستخدم لجوجل تاني في نفس الجلسة', (await ev("window.__nav||''")) === '');
check('مفيش ملف اترفع بصلاحية منتهية', await filesOnly() === 2, await filesOnly());
await shot('5-needs-signin');

console.log('\n7) فشل حفظ المرجع: يرجع الصوت محلي ومايتعملش ملف تاني');
await ev("window.__driveMock.mode='ok'; driveTok={token:'fake-token', exp: Date.now()+3600000}; window.__driveMock.failPersist=1;");
console.log('  (تشخيص: ' + await ev("JSON.stringify({running: driveRunning, pending: drivePending().length, wanted: driveWanted, configured: driveConfigured(), online: navigator.onLine, tok: !!driveTok})") + ')');
await ev("driveRunQueue(true)");
await sleep(3000);
st = await audioState();
const filesAfterFail = await filesOnly();
check('الصوت رجع محلي لما الحفظ فشل', st[2].data === true, st[2]);
check('المرجع اتشال عشان مايتقالش إنه محفوظ', !st[2].drive, st[2]);
check('خطأ الحفظ متسجل', (st[2].up || {}).err === 'save', st[2].up);
console.log('  (بعد فشل الحفظ: ' + JSON.stringify(st[2]) + ')');
check('الملف اتعمل على درايف مرة واحدة', filesAfterFail === 3, filesAfterFail);

console.log('\n8) إعادة المحاولة بعد ما المساحة رجعت');
await ev("window.__driveMock.failPersist=0; driveRunQueue(true)");
await poll("(((JSON.parse(localStorage.getItem('mzakra.v1')).lessons[0].audio[2]||{}).drive||{}).id) || null", 30000);
console.log('  (تشخيص تاني: ' + await ev("JSON.stringify({running: driveRunning, pending: drivePending().length, wanted: driveWanted, tok: !!driveTok, note: driveNote})") + ')');
st = await audioState();
check('التسجيل التالت اترفع في المحاولة التانية', !!(st[2].drive && st[2].drive.id), st[2]);
check('مفيش ملف مكرر (نفس الملف اتعاد استخدامه)', await filesOnly() === 3, await filesOnly());
check('عدد الرفع الفعلي 3 بس', await ev('window.__driveMock.uploads') === 3, await ev('window.__driveMock.uploads'));
check('التلاتة على درايف ومفيش صوت على الجهاز', (await audioState()).every(x => x.drive && !x.data));
check('مفيش أي مشاركة في كل الحالات', await ev('window.__driveMock.permissionsCalls') === 0);
await ev("go('lesson', JSON.parse(localStorage.getItem('mzakra.v1')).lessons[0].id)");
await sleep(600);
await shot('6-all-on-drive');

console.log('\n9) تجديد صامت للصلاحية');
await ev("(()=>{const l=state.lessons[0]; l.audio.push({id:'tmp1', key:'tmpkey1', name:'تجربة تجديد', data:'data:audio/webm;base64,AAAAAAAA', dur:1, at:Date.now()}); persist(true); return 1;})()");
await ev("try{sessionStorage.removeItem('mzakra.drive.noauto');}catch(e){} driveGo = (u) => { window.__nav = u; }; window.__nav=''; driveTok=null;");
await ev("driveMaybeRenew()");
const renewQ = await ev("(()=>{const u=new URL(window.__nav||'about:blank'); const o={}; u.searchParams.forEach((v,k)=>o[k]=v); return JSON.stringify(o);})()").then(JSON.parse);
check('التجديد الصامت بيستخدم prompt=none', renewQ.prompt === 'none', renewQ.prompt);
check('التجديد بيرجع لنفس عنوان التطبيق', renewQ.redirect_uri === navQ.redirect_uri, renewQ.redirect_uri);
await ev("driveStateClear(); driveNoAuto(); window.__nav=''; driveMaybeRenew()");
check('بعد فشل التجديد مبيحاولش تاني في نفس الجلسة', (await ev("window.__nav || ''")) === '');
await ev("(()=>{const l=state.lessons[0]; l.audio = l.audio.filter(a=>a.id!=='tmp1'); persist(true); return 1;})()");
await ev("driveTok={token:'fake-token', exp: Date.now()+3600000};");

console.log('\n10) شاشة الإعدادات');
await ev("go('list')");
await sleep(400);
await ev("document.querySelector('#gearBtn').click()");
await sleep(500);
await shot('7-settings-drive-row');
await ev("document.querySelector('#driveRow').click()");
await sleep(500);
await shot('8-drive-sheet');

console.log('\n11) جسر الغلاف (Google Sign-In native)');
await ev("driveTok=null; driveTokSave(); window.__nav='';");
await ev("window.__driveNativeRequest = (mode, cb) => { window.__nativeMode = mode; setTimeout(()=>cb({access_token:'native-token', expires_in:3600}), 10); };");
const tokN = await ev("driveEnsureToken(false).then(t=>'OK:'+t).catch(e=>'ERR:'+(e&&e.code))");
check('التوكن جاي من الغلاف من غير أي تنقّل', tokN === 'OK:native-token', tokN);
check('الغلاف اتنادى بوضع صامت (none)', (await ev("window.__nativeMode")) === 'none', await ev("window.__nativeMode"));
check('مفيش تنقّل للويب لما الغلاف متاح', (await ev("window.__nav||''")) === '');
check('التوكن اتخزن بنفس طريقة مسار الويب', (await ev("JSON.parse(localStorage.getItem('mzakra.drive.tok')||'{}').token")) === 'native-token');
await ev("driveTok=null; window.dispatchEvent(new CustomEvent('mzakra:drive-token', {detail:{access_token:'native-2', expires_in:3600}}));");
check('حدث mzakra:drive-token بياخد التوكن', (await ev("driveTok && driveTok.token")) === 'native-2');
await ev("driveTok=null; driveTokSave();");
await ev("driveConnect()");
await sleep(400);
check('زرار الربط بينادي الغلاف بوضع consent', (await ev("window.__nativeMode")) === 'consent', await ev("window.__nativeMode"));
check('الغلاف اتربط من غير تنقّل', (await ev("window.__nav||''")) === '');
await ev("driveTok={token:'fake-token', exp: Date.now()+3600000}; driveTokSave();");

console.log('\n==== النتيجة: ' + pass + ' ناجح، ' + fails.length + ' فاشل ====');
if (fails.length) { fails.forEach(f => console.log('  - ' + f)); }
try { await send('Browser.close'); } catch (e) {}
try { execFileSync('kill', [chrome]); } catch (e) {}
server.close();
process.exit(fails.length ? 1 : 0);
