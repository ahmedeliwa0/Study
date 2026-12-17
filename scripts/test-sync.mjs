// اختبار حقيقي للهوية والمزامنة في كروم: جهازين بنفس حساب جوجل، أوفلاين، وترحيل.
// ----------------------------------------------------------------------------
// السحابة (identitytoolkit + securetoken + firestore + drive) متحاكاة في Node،
// والصفحة بتحوّل أي نداء ليها عن طريق /__cloud — يعني نفس مسار الكود الحقيقي
// بالظبط (fbAuth → fbReadIndex → fbPatch) من غير ما نلمس مشروع Firebase بتاعه.
//
// التشغيل: node scripts/test-sync.mjs
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const TMP = '/tmp/study-sync-test';
const PORT = 8100 + Math.floor(Math.random() * 800);
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

let pass = 0; const fails = [];
function check(name, ok, detail) {
  if (ok) { pass++; console.log('  ✓ ' + name); }
  else { fails.push(name + (detail ? ' — ' + JSON.stringify(detail) : '')); console.log('  ✗ ' + name, detail === undefined ? '' : JSON.stringify(detail)); }
}

/* ============================ السحابة المتحاكية ============================ */
const b64u = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function jwt(payload){ return b64u({ alg: 'none', typ: 'JWT' }) + '.' + b64u(payload) + '.sig'; }
function readJwt(t){ try { return JSON.parse(Buffer.from(String(t).split('.')[1], 'base64url').toString('utf8')); } catch (e) { return null; } }

const cloud = {
  users: {},        // uid → { docs: { 'meta/index': fields, 'lessons/L1': fields } }
  googleTokens: {}, // access_token → { sub, email }
  writes: 0,
  reads: 0,
  driveAuth: [],    // كل Authorization وصل لدرايف
  idpCalls: []
};
function userOf(uid){ if (!cloud.users[uid]) cloud.users[uid] = { docs: {} }; return cloud.users[uid]; }
function lessonIds(uid){
  const u = cloud.users[uid]; if (!u) return [];
  return Object.keys(u.docs).filter(k => k.indexOf('lessons/') === 0).map(k => k.slice(8));
}
function liveLessons(uid){
  const u = cloud.users[uid]; if (!u) return [];
  return lessonIds(uid).filter(id => !(u.docs['lessons/' + id].deleted && u.docs['lessons/' + id].deleted.booleanValue));
}
function idTokenFor(uid){
  return jwt({ user_id: uid, sub: uid, aud: 'study-1e789', iss: 'https://securetoken.google.com/study-1e789', exp: Math.floor(Date.now() / 1000) + 3600 });
}
function tokenUid(t){
  const p = readJwt(t);
  return p && p.user_id ? p.user_id : '';
}
function idpResponse(post){
  const params = new URLSearchParams(post || '');
  const idt = params.get('id_token');
  const at = params.get('access_token');
  let ident = null;
  if (idt){ const p = readJwt(idt); if (p && p.sub) ident = { sub: p.sub, email: p.email || '' }; }
  else if (at) ident = cloud.googleTokens[at] || null;
  if (!ident) return { status: 400, body: { error: { message: 'INVALID_IDP_RESPONSE : Unsuccessful check authorization response' } } };
  const uid = 'fb-' + ident.sub;
  const rt = 'rt-' + uid;
  return {
    status: 200,
    body: { idToken: idTokenFor(uid), refreshToken: rt, expiresIn: '3600', localId: uid, email: ident.email, displayName: 'أحمد', registered: true }
  };
}
function fsDoc(fields){
  const f = {};
  for (const k in fields){
    const v = fields[k];
    if (v && typeof v === 'object') f[k] = v;
    else f[k] = { stringValue: String(v) };
  }
  return f;
}

function handleCloud(req){
  const u = new URL(req.url, 'http://x');
  const h = req.headers || {};
  const auth = h.Authorization || h.authorization || '';
  const bearer = auth.replace(/^Bearer\s+/i, '');
  let body = req.body;
  if (typeof body === 'string'){ try { body = JSON.parse(body); } catch (e) { body = {}; } }

  if (u.host.indexOf('identitytoolkit') >= 0){
    if (u.pathname.indexOf('signInWithIdp') >= 0){
      cloud.idpCalls.push(body);
      return idpResponse(body && body.postBody);
    }
    return { status: 400, body: { error: { message: 'unhandled identitytoolkit ' + u.pathname } } };
  }
  if (u.host.indexOf('securetoken') >= 0){
    const form = new URLSearchParams(typeof req.body === 'string' ? req.body : '');
    const rt = form.get('refresh_token') || '';
    if (form.get('grant_type') !== 'refresh_token') return { status: 400, body: { error: 'grant_type' } };
    const uid = rt.replace(/^rt-/, '');
    if (!uid) return { status: 400, body: { error: 'INVALID_REFRESH_TOKEN' } };
    return { status: 200, body: { id_token: idTokenFor(uid), refresh_token: rt, expires_in: '3600', user_id: uid } };
  }
  if (u.host.indexOf('firestore') >= 0){
    const m = u.pathname.match(/\/documents\/(.+)$/);
    if (!m) return { status: 404, body: { error: { status: 'NOT_FOUND' } } };
    const parts = m[1].split('/');
    // users/{uid}/meta/index أو users/{uid}/lessons/{id}
    const uid = parts[1];
    const who = tokenUid(bearer);
    if (!who || who !== uid) return { status: 403, body: { error: { status: 'PERMISSION_DENIED', message: 'Missing or insufficient permissions.' } } };
    const key = parts.slice(2).join('/');
    const store = userOf(uid).docs;
    if (req.method === 'GET'){
      cloud.reads++;
      if (!store[key]) return { status: 404, body: { error: { status: 'NOT_FOUND' } } };
      return { status: 200, body: { name: 'projects/study-1e789/databases/(default)/documents/users/' + uid + '/' + key, fields: store[key] } };
    }
    if (req.method === 'PATCH'){
      cloud.writes++;
      store[key] = fsDoc((body && body.fields) || {});
      return { status: 200, body: { name: 'users/' + uid + '/' + key, fields: store[key] } };
    }
    return { status: 405, body: { error: 'method' } };
  }
  if (u.host.indexOf('googleapis') >= 0){
    cloud.driveAuth.push(bearer);
    if (!bearer) return { status: 401, body: { error: { message: 'Invalid Credentials' } } };
    if (u.pathname.indexOf('/upload/drive') >= 0) return { status: 500, body: { error: { message: 'upload not mocked here' } } };
    if (req.method === 'POST') return { status: 200, body: { id: 'folder-1', name: 'مذاكرة' } };
    return { status: 200, body: { files: [] } };
  }
  return { status: 404, body: { error: { message: 'unhandled ' + u.host + u.pathname } } };
}

/* ============================ نسخة الاختبار ============================ */
mkdirSync(TMP, { recursive: true });
const built = readFileSync(join(ROOT, 'index.html'), 'utf8');
writeFileSync(join(TMP, 'index.html'), built);
for (const f of ['sw.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png']) {
  if (existsSync(join(ROOT, f))) copyFileSync(join(ROOT, f), join(TMP, f));
}

const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = createServer((req, res) => {
  if (req.url.indexOf('/__cloud') === 0 && req.method === 'POST'){
    let raw = '';
    req.on('data', c => { raw += c; });
    req.on('end', () => {
      let payload = {};
      try { payload = JSON.parse(raw); } catch (e) {}
      const out = handleCloud({ url: payload.url, method: payload.method, headers: payload.headers || {}, body: payload.body });
      const body = typeof out.body === 'string' ? out.body : JSON.stringify(out.body);
      res.writeHead(out.status, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
      res.end(body);
    });
    return;
  }
  const p = String(req.url || '/').split('?')[0].split('#')[0];
  const file = join(TMP, p === '/' ? 'index.html' : p.replace(/^\//, ''));
  try {
    const body = readFileSync(file);
    const ext = file.slice(file.lastIndexOf('.'));
    res.writeHead(200, { 'Content-Type': types[ext] || 'application/octet-stream' });
    res.end(body);
  } catch (e) { res.writeHead(404); res.end('nope'); }
});
await new Promise(r => server.listen(PORT, '127.0.0.1', r));

/* ============================ متصفح (جهاز) ============================ */
const CHROME = '/opt/google/chrome/chrome';
const procs = [];
process.on('exit', () => { procs.forEach(p => { try { execFileSync('kill', ['-9', p]); } catch (e) {} }); });

const PROXY = `
(function(){
  var realFetch = window.fetch.bind(window);
  window.__mock = { offline: false, nativeCalls: 0, lastMode: '', seen: [] };
  window.__mockToken = null;
  function isCloud(u){
    return /identitytoolkit\\.googleapis\\.com|securetoken\\.googleapis\\.com|firestore\\.googleapis\\.com|www\\.googleapis\\.com/.test(u);
  }
  window.fetch = async function(url, opt){
    var u = String(url && url.url ? url.url : url);
    if (!isCloud(u)) return realFetch(url, opt);
    opt = opt || {};
    if (window.__mock.offline) throw new TypeError('Failed to fetch (offline mock)');
    var body = opt.body, b64 = '';
    if (body != null && typeof body !== 'string'){
      var buf = await new Response(body).arrayBuffer();
      var bytes = new Uint8Array(buf); var s = '';
      for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
      b64 = btoa(s); body = null;
    }
    var hdrs = opt.headers || {};
    window.__mock.seen.push({ url: u, method: opt.method || 'GET', auth: hdrs.Authorization || hdrs.authorization || '' });
    var r = await realFetch('/__cloud', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: u, method: opt.method || 'GET', headers: hdrs, body: body, bodyB64: b64 })
    });
    var txt = await r.text();
    return new Response(txt, { status: r.status, headers: { 'Content-Type': 'application/json' } });
  };
  // جسر الغلاف (Google Sign-In native) — بيتفعّل لما الصفحة تتفتح بـ?mock=native
  if (new URLSearchParams(location.search).get('mock') === 'native'){
    window.__driveNativeRequest = function(mode, cb){
      window.__mock.nativeCalls++;
      window.__mock.lastMode = mode;
      var t = window.__mockToken || { access_token: 'none', id_token: '', expires_in: 3600 };
      setTimeout(function(){ cb({ access_token: t.access, id_token: t.id, expires_in: 3600 }); }, 5);
    };
  }
})();
`;

async function launch(name, opts){
  const prof = '/tmp/prof-sync-' + name + '-' + Date.now();
  const cdp = 9300 + Math.floor(Math.random() * 500);
  execFileSync('rm', ['-rf', prof]);
  const pid = execFileSync('bash', ['-lc', `nohup ${CHROME} --headless=new --disable-gpu --no-sandbox --remote-debugging-port=${cdp} \
    --user-data-dir=${prof} --autoplay-policy=no-user-gesture-required --window-size=430,900 about:blank >/tmp/chrome-sync-${name}.log 2>&1 & echo $!`], { encoding: 'utf8' }).trim();
  procs.push(pid);
  let wsUrl = '';
  for (let i = 0; i < 60 && !wsUrl; i++){
    try {
      const list = await (await fetch('http://127.0.0.1:' + cdp + '/json/list')).json();
      const page = list.find(t => t.type === 'page');
      if (page) wsUrl = page.webSocketDebuggerUrl;
    } catch (e) {}
    if (!wsUrl) await sleep(300);
  }
  if (!wsUrl) throw new Error('كروم مافتحش (' + name + ')');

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
  const ev = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) throw new Error('page error: ' + ((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text));
    return r.result && r.result.value;
  };
  const poll = async (expr, ms = 20000, step = 200) => {
    const end = Date.now() + ms;
    while (Date.now() < end){
      try { const v = await ev(expr); if (v) return v; } catch (e) {}
      await sleep(step);
    }
    return null;
  };
  const shot = async (file) => {
    const r = await send('Page.captureScreenshot', { format: 'png' });
    const path = '/downloads/sync-' + file + '.png';
    writeFileSync(path, Buffer.from(r.data, 'base64'));
    console.log('  📸 ' + path);
    return path;
  };
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 430, height: 900, deviceScaleFactor: 2, mobile: true });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: PROXY });
  if (opts && opts.token){
    await send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__mockToken = ' + JSON.stringify(opts.token) + ';' });
  }
  if (opts && opts.seed){
    await send('Page.addScriptToEvaluateOnNewDocument', { source: opts.seed });
  }
  const nav = async (path) => { await send('Page.navigate', { url: 'http://127.0.0.1:' + PORT + '/' + (path || '') }); };
  const reload = async () => { await send('Page.reload', { ignoreCache: false }); };
  const online = async (on) => {
    await send('Network.emulateNetworkConditions', { offline: !on, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    await ev("window.__mock.offline = " + (on ? 'false' : 'true') + ";");
  };
  return { ev, poll, shot, nav, reload, online, send, pid };
}

/* ---------------------------- بيانات البداية ---------------------------- */
const jwtA = jwt({ sub: 'google-a', email: 'ahmedeliwa2007@gmail.com', aud: 'client-1', iss: 'https://accounts.google.com', exp: Math.floor(Date.now() / 1000) + 3600 });
const jwtZ = jwt({ sub: 'google-z', email: 'other@example.com', aud: 'client-1', iss: 'https://accounts.google.com', exp: Math.floor(Date.now() / 1000) + 3600 });
cloud.googleTokens['g-token-A'] = { sub: 'google-a', email: 'ahmedeliwa2007@gmail.com' };
cloud.googleTokens['g-token-B'] = { sub: 'google-a', email: 'ahmedeliwa2007@gmail.com' };
cloud.googleTokens['g-token-C'] = { sub: 'google-a', email: 'ahmedeliwa2007@gmail.com' };
cloud.googleTokens['g-token-Z'] = { sub: 'google-z', email: 'other@example.com' };

// حساب الجهاز القديم (المجهول) كان متزامن قبل التحديث وفيه درسين (L3, L4)
userOf('anon-1').docs['lessons/L3'] = { payload: { stringValue: JSON.stringify({ id: 'L3', title: 'درس من الحساب القديم ١', date: '2026-12-10', created: 1000, updated: 1000 }) }, updatedAt: { integerValue: '1000' }, deleted: { booleanValue: false } };
userOf('anon-1').docs['lessons/L4'] = { payload: { stringValue: JSON.stringify({ id: 'L4', title: 'درس من الحساب القديم ٢', date: '2026-12-11', created: 2000, updated: 2000 }) }, updatedAt: { integerValue: '2000' }, deleted: { booleanValue: false } };
userOf('anon-1').docs['meta/index'] = { ids: { stringValue: JSON.stringify([{ id: 'L3', ts: 1000, del: false }, { id: 'L4', ts: 2000, del: false }]) }, updatedAt: { integerValue: '2000' } };

const seedA = `
(function(){
  if (localStorage.getItem('__seeded')) return;
  localStorage.setItem('__seeded', '1');
  var now = Date.now();
  localStorage.setItem('mzakra.v1', JSON.stringify({
    v: 4, prefs: { bg: 'lines', fs: 1 },
    lessons: [
      { id: 'L1', title: 'درس الفيزياء', date: '2026-12-12', created: now - 9000, updated: now - 9000, sources: [], parts: [], headings: [], steps: [], summary: 'ملخص', audio: [], strokes: [] },
      { id: 'L2', title: 'درس الرياضة', date: '2026-12-13', created: now - 8000, updated: now - 8000, sources: [], parts: [], headings: [], steps: [], summary: '', audio: [], strokes: [] }
    ],
    tombs: {}, big: {}, sync: { on: true, last: 0 }
  }));
  localStorage.setItem('mzakra.sync.v1', JSON.stringify({ idToken: '', refreshToken: 'rt-anon-1', uid: 'anon-1', exp: 0 }));
})();
`;

const APP = '?mock=native';

/* ================================ ١) الجهاز أ ================================ */
console.log('\n1) الجهاز أ: تحديث من نسخة 1.5 (حساب مجهول) لحساب جوجل');
const A = await launch('a', { token: { access: 'g-token-A', id: jwtA }, seed: seedA });
await A.nav(APP);
await A.poll("!!document.querySelector('#newLesson')", 20000);
await A.poll("syncState.kind !== 'busy'", 20000);
check('المزامنة القديمة (المجهول) اشتغلت زي الأول', lessonIds('anon-1').length >= 2, lessonIds('anon-1'));
check('مفيش حساب جوجل لسه (بس حساب الجهاز القديم موجود)', (await A.ev("syncGoogle() ? 'google' : 'old'")) === 'old', await A.ev("syncCreds().uid"));

// الدخول من نفس الشاشة اللي المستخدم بيشوفها
await A.ev("document.getElementById('syncChip').click()");
await A.poll("!!document.getElementById('googleSignIn')", 8000);
await A.shot('1-sync-sheet-signed-out');
await A.ev("document.getElementById('googleSignIn').click()");
const signedA = await A.poll("syncGoogle() ? syncGoogle().uid : ''", 25000);
check('الدخول بحساب جوجل نجح (uid من Firebase)', signedA === 'fb-google-a', signedA);
check('الإيميل رجع مع الحساب', (await A.ev("syncCreds().email || ''")) === 'ahmedeliwa2007@gmail.com', await A.ev("syncCreds().email"));
await A.poll("syncState.kind === 'ok'", 25000);
check('الحساب الجديد فيه ٤ دروس (٢ من الجهاز + ٢ من الحساب القديم)', liveLessons('fb-google-a').sort().join(',') === 'L1,L2,L3,L4', liveLessons('fb-google-a'));
check('مفيش نسخ مكررة على السحابة', lessonIds('fb-google-a').length === 4, lessonIds('fb-google-a'));
check('الدروس ظاهرة على الشاشة', (await A.ev("state.lessons.length")) === 4, await A.ev("state.lessons.length"));
check('علامة الترحيل اتسجلت للحساب', !!(await A.ev("JSON.parse(localStorage.getItem('mzakra.sync.migrated.v1')||'{}')['fb-google-a']")), null);
check('الترحيل سجّل عدد دروس الجهاز', (await A.ev("(JSON.parse(localStorage.getItem('mzakra.sync.migrated.v1')||'{}')['fb-google-a']||{}).lessons")) === 4, await A.ev("localStorage.getItem('mzakra.sync.migrated.v1')"));
check('الحساب القديم ما اتمسحش', lessonIds('anon-1').length === 4, lessonIds('anon-1'));
// درس مش موجود على الجهاز لازم يترجع من الحساب القديم (من غير نسخة تانية)
await A.ev("(function(){var l=state.lessons.find(x=>x.id==='L4');state.lessons.splice(state.lessons.indexOf(l),1);delete state.sync.idx['L4'];return state.lessons.length;})()");
const mergedN = await A.ev("fbMergeOld(syncCreds()).then(n=>n).catch(e=>'ERR:'+(e&&e.code))");
check('لمّ الحساب القديم بيرجّع الدرس الضايع', mergedN === 1, mergedN);
check('ورجع بنفس عنوانه', (await A.ev("(state.lessons.find(x=>x.id==='L4')||{}).title")) === 'درس من الحساب القديم ٢', await A.ev("(state.lessons.find(x=>x.id==='L4')||{}).title"));
check('ومافيش نسخة مكررة منه', (await A.ev("state.lessons.filter(x=>x.id==='L4').length")) === 1, null);
check('التوكن واحد للاتنين: درايف بيستخدم توكن نفس الدخول', (await A.ev("driveTok && driveTok.token")) === 'g-token-A', await A.ev("driveTok && driveTok.token"));
const nativeBefore = await A.ev("window.__mock.nativeCalls");
await A.ev("driveEnsureToken(false).then(t=>t).catch(e=>'ERR:'+e.code)");
check('درايف مش بيطلب توكن جديد بعد الدخول', (await A.ev("window.__mock.nativeCalls")) === nativeBefore, [nativeBefore, await A.ev("window.__mock.nativeCalls")]);
await A.ev("driveFolderId().catch(()=>null)");
check('نداء درايف طالع بتوكن الحساب', cloud.driveAuth.indexOf('g-token-A') >= 0, cloud.driveAuth.slice(-3));

// مفيش تكرار لما المزامنة تشتغل تاني
const writesBefore = cloud.writes;
await A.ev("syncRun()");
await sleep(600);
check('إعادة المزامنة ما بتكتبش حاجة جديدة', cloud.writes === writesBefore, [writesBefore, cloud.writes]);
check('مفيش حاجة مستنية الرفع', (await A.ev("syncPendingCount()")) === 0, await A.ev("syncPendingCount()"));

await A.ev("document.getElementById('syncChip').click()");
await sleep(500);
await A.shot('2-sync-sheet-signed-in');
await A.ev("(window.__sheetClose||function(){})()");

// إعادة تحميل: الدروس بتتقرا من السحابة مش بتترفع تاني
const writes2 = cloud.writes;
await A.reload();
await A.poll("!!document.querySelector('#newLesson')", 20000);
await A.poll("syncState.kind === 'ok'", 25000);
check('بعد إعادة التحميل: ٤ دروس برضه', (await A.ev("state.lessons.length")) === 4, await A.ev("state.lessons.length"));
check('بعد إعادة التحميل: مفيش رفع تاني', cloud.writes === writes2, [writes2, cloud.writes]);

/* ================================ ٢) الجهاز ب ================================ */
console.log('\n2) الجهاز ب: نفس حساب جوجل، جهاز فاضي');
const B = await launch('b', { token: { access: 'g-token-B', id: jwtA } });
await B.nav(APP);
await B.poll("!!document.querySelector('#newLesson')", 20000);
check('جهاز جديد بيبدأ من غير دروس', (await B.ev("state.lessons.length")) === 0, await B.ev("state.lessons.length"));
check('وبيقول إنه محتاج دخول', (await B.ev("syncLabel()")) === 'سجّل دخول بحساب جوجل', await B.ev("syncLabel()"));
await B.ev("fbSignInGoogle(true)");
await B.poll("syncState.kind === 'ok'", 25000);
check('الجهاز التاني جاب نفس الـ٤ دروس من السحابة', (await B.ev("state.lessons.length")) === 4, await B.ev("state.lessons.length"));
check('بنفس المعرّفات', (await B.ev("state.lessons.map(l=>l.id).sort().join(',')")) === 'L1,L2,L3,L4', await B.ev("state.lessons.map(l=>l.id).sort().join(',')"));
check('التوكن بتاع الجهاز التاني مختلف بس نفس الحساب', (await B.ev("driveTok && driveTok.token")) === 'g-token-B', await B.ev("driveTok && driveTok.token"));

// درس جديد على ب
await B.ev("(function(){var l=normalizeLesson({id:'L5',title:'درس من التليفون',date:todayISO()});state.lessons.unshift(l);persist(true);return 1;})()");
await B.ev("syncRun()");
await B.poll("syncState.kind === 'ok'", 20000);
check('الدرس الجديد اترفع للسحابة', liveLessons('fb-google-a').sort().join(',') === 'L1,L2,L3,L4,L5', liveLessons('fb-google-a'));

// أ يشوفه
await A.ev("syncRun()");
await A.poll("state.lessons.length === 5", 20000);
check('الجهاز الأول شاف درس الجهاز التاني', (await A.ev("state.lessons.length")) === 5, await A.ev("state.lessons.length"));

// تعديل على ب → أ
await B.ev("(function(){var l=state.lessons.find(x=>x.id==='L2');l.title='درس الرياضة (متعدل)';touch(l);persist(true);return l.title;})()");
await B.ev("syncRun()");
await A.ev("syncRun()");
await A.poll("(state.lessons.find(x=>x.id==='L2')||{}).title === 'درس الرياضة (متعدل)'", 20000);
check('التعديل وصل للجهاز الأول', (await A.ev("(state.lessons.find(x=>x.id==='L2')||{}).title")) === 'درس الرياضة (متعدل)', await A.ev("(state.lessons.find(x=>x.id==='L2')||{}).title"));

// تسجيل مرفوع على درايف: مرجعه لازم يوصل للجهاز التاني
await A.ev("(function(){var l=state.lessons.find(x=>x.id==='L2');l.audio=[{id:'a1',name:'تسجيل الدرس',dur:12,at:1,key:'a1',drive:{id:'drv-1',name:'x.webm',size:10,mime:'audio/webm',at:1}}];touch(l);persist(true);return 1;})()");
await A.ev("syncRun()");
await A.ev("syncRun()");
await B.ev("syncRun()");
await B.poll("(((state.lessons.find(x=>x.id==='L2')||{}).audio)||[]).length === 1", 20000);
check('مرجع تسجيل درايف وصل للجهاز التاني', (await B.ev("((state.lessons.find(x=>x.id==='L2')||{}).audio||[]).map(a=>a.drive&&a.drive.id).join(',')")) === 'drv-1', await B.ev("JSON.stringify(((state.lessons.find(x=>x.id==='L2')||{}).audio)||[])"));

// تسجيل لسه على الجهاز (مش مرفوع) مبيتمسحش لما درس أحدث ينزل من السحابة
await B.ev("(function(){var l=state.lessons.find(x=>x.id==='L2');l.audio=(l.audio||[]).concat([{id:'local1',name:'لسه على الجهاز',dur:5,at:2,data:'data:audio/webm;base64,AAAA'}]);touch(l);persist(true);return l.audio.length;})()");
await A.ev("(function(){var l=state.lessons.find(x=>x.id==='L2');l.summary='ملخص جديد من الجهاز الأول';touch(l);persist(true);return 1;})()");
await A.ev("syncRun()");
await B.ev("syncRun()");
check('التسجيل اللي لسه على الجهاز ما اتمسحش بالسحب', (await B.ev("((state.lessons.find(x=>x.id==='L2')||{}).audio||[]).some(a=>a.id==='local1'&&a.data)")) === true, await B.ev("JSON.stringify(((state.lessons.find(x=>x.id==='L2')||{}).audio)||[])"));
check('والتعديل الجديد وصل', (await B.ev("(state.lessons.find(x=>x.id==='L2')||{}).summary")) === 'ملخص جديد من الجهاز الأول', await B.ev("JSON.stringify({b:(state.lessons.find(x=>x.id==='L2')||{}).updated,bsum:(state.lessons.find(x=>x.id==='L2')||{}).summary,idx:(state.sync.idx||{}).L2})"));

// مسح على أ → ب
await A.ev("(function(){var l=state.lessons.find(x=>x.id==='L1');state.lessons.splice(state.lessons.indexOf(l),1);markDeleted('L1');persist(true);return 1;})()");
await A.ev("syncRun()");
await A.poll("syncState.kind === 'ok'", 20000);
check('المسح اتعلم على السحابة (tombstone)', liveLessons('fb-google-a').indexOf('L1') < 0, liveLessons('fb-google-a'));
await B.ev("syncRun()");
await B.poll("state.lessons.length === 4", 20000);
check('الجهاز التاني مسح الدرس كمان', (await B.ev("state.lessons.length")) === 4 && (await B.ev("state.lessons.map(l=>l.id).indexOf('L1')")) < 0, await B.ev("state.lessons.map(l=>l.id).join(',')"));

/* ================================ ٣) أوفلاين ================================ */
console.log('\n3) أوفلاين على الجهاز ب');
const cloudBefore = liveLessons('fb-google-a').length;
await B.online(false);
await B.ev("(function(){var l=normalizeLesson({id:'L6',title:'درس وانا من غير نت',date:todayISO()});state.lessons.unshift(l);persist(true);return 1;})()");
await B.ev("syncRun()");
await sleep(400);
check('من غير نت: المزامنة بتقول الحقيقة', (await B.ev("syncLabel()")) === 'من غير نت', await B.ev("syncLabel()"));
check('الدرس اتحفظ على الجهاز', (await B.ev("state.lessons.length")) === 5, await B.ev("state.lessons.length"));
check('وفيه تغيير مستني الرفع', (await B.ev("syncPendingCount()")) === 1, await B.ev("syncPendingCount()"));
check('السحابة ما اتغيرتش', liveLessons('fb-google-a').length === cloudBefore, liveLessons('fb-google-a'));

// إعادة تحميل وهو أوفلاين: الدروس بتفضل (كاش)
await B.reload();
await B.poll("!!document.querySelector('#newLesson')", 20000);
await sleep(800);
check('أوفلاين بعد إعادة التحميل: الدروس زي ما هي', (await B.ev("state.lessons.length")) === 5, await B.ev("state.lessons.length"));
await B.shot('3-offline-list');

await B.online(true);
await B.ev("window.dispatchEvent(new Event('online'))");
await B.poll("syncState.kind === 'ok' && syncPendingCount() === 0", 25000);
check('أول ما النت رجع: اللي مستني اترفع لوحده', liveLessons('fb-google-a').sort().join(',') === 'L2,L3,L4,L5,L6', liveLessons('fb-google-a'));
check('ومفيش حاجة مستنية', (await B.ev("syncState.kind === 'ok' && syncPendingCount() === 0")) === true, await B.ev("JSON.stringify({idx:state.sync.idx, lessons:state.lessons.map(l=>[l.id,l.updated]), tombs:state.tombs, state:syncState.kind})"));

/* ================================ ٤) الخروج والحساب التاني ================================ */
console.log('\n4) الخروج من الحساب والدخول بحساب تاني');
await B.ev("fbSignOut()");
await sleep(300);
check('الخروج مشي الحساب', (await B.ev("syncCreds().uid || ''")) === '', await B.ev("syncCreds().uid"));
check('الخروج ساب الدروس على الجهاز', (await B.ev("state.lessons.length")) === 5, await B.ev("state.lessons.length"));
check('والحالة بقت «سجّل دخول»', (await B.ev("syncLabel()")) === 'سجّل دخول بحساب جوجل', await B.ev("syncLabel()"));

// نفس الحساب تاني: مفيش سؤال تبديل
await B.ev("fbSignInGoogle(true)");
await B.poll("syncState.kind === 'ok'", 25000);
check('الدخول تاني بنفس الحساب مبيعملش سؤال تبديل', (await B.ev("syncState.kind")) === 'ok', await B.ev("syncState.kind"));
check('ومافيش دروس مكررة بعد الدخول التاني', liveLessons('fb-google-a').length === 5, liveLessons('fb-google-a'));

// حساب مختلف على نفس الجهاز: لازم يسأل قبل ما يرفع دروس حد لحساب حد
await B.ev("fbSignOut()");
await sleep(200);
await B.ev("window.__mockToken = { access: 'g-token-Z', id: " + JSON.stringify(jwtZ) + " }; 1");
await B.ev("fbSignInGoogle(true).catch(()=>null)");
await B.poll("syncState.kind === 'switch'", 20000);
check('حساب تاني على جهاز فيه كاش: بيسأل الأول', (await B.ev("syncState.kind")) === 'switch', await B.ev("syncState.kind"));
check('ومرفعش حاجة للحساب الجديد لوحده', liveLessons('fb-google-z').length === 0, liveLessons('fb-google-z'));
check('شاشة الاختيار ظاهرة', !!(await B.poll("!!document.getElementById('switchUpload')", 5000)), null);
await B.shot('4-switch-sheet');
await B.ev("document.getElementById('switchUpload').click()");
await B.poll("syncState.kind === 'ok'", 25000);
check('بعد ما اختار الرفع: الحساب الجديد بقى فيه الدروس', liveLessons('fb-google-z').length === 5, liveLessons('fb-google-z'));

/* ================================ ٥) مسار الويب ================================ */
console.log('\n5) مسار الويب: رجوع من جوجل بالتوكن في العنوان (من غير غلاف)');
const C = await launch('c', {});
const state1 = 'state-abc';
await C.nav(APP + '#access_token=g-token-C&id_token=' + encodeURIComponent(jwtA) + '&expires_in=3600&state=' + state1 + '&token_type=Bearer');
await C.poll("!!document.querySelector('#newLesson')", 20000);
await C.poll("syncState.kind === 'ok'", 25000);
check('الويب دخل الحساب من التوكن اللي رجع من جوجل', (await C.ev("syncCreds().uid || ''")) === 'fb-google-a', await C.ev("syncCreds().uid || ''"));
check('الويب جاب دروس الحساب', (await C.ev("state.lessons.length")) === 5, await C.ev("state.lessons.length"));
check('الويب ما استخدمش أي جسر غلاف', (await C.ev("window.__mock.nativeCalls")) === 0, await C.ev("window.__mock.nativeCalls"));
check('التوكن اتشال من العنوان', (await C.ev("location.hash")) === '', await C.ev("location.hash"));
check('نفس التوكن بيروح لدرايف', (await C.ev("driveTok && driveTok.token")) === 'g-token-C', await C.ev("driveTok && driveTok.token"));

/* ================================ النتيجة ================================ */
console.log('\n==== النتيجة: ' + pass + ' ناجح، ' + fails.length + ' فاشل ====');
if (fails.length) fails.forEach(f => console.log('  - ' + f));
server.close();
process.exit(fails.length ? 1 : 0);
