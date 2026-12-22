/* ============================================================
   رفع التسجيلات الصوتية على Google Drive
   ------------------------------------------------------------
   • الملفات private: بنعملها بإذن drive.file (التطبيق بيشوف بس الملفات
     اللي هو عملها)، ومفيش أي مشاركة ولا anyone-with-link.
   • التسجيل مبيتشالش من الجهاز غير لما:
       (١) الملف يتقرأ فعلاً من حساب درايف (بننزّله ونتأكد إنه نفسه)،
       (٢) مرجع الملف يتكتب في الدرس ويرجع مقروء من التخزين.
   • أوفلاين / صلاحية منتهية / فشل رفع / فشل حفظ → يفضل محلي ويتعاد بعدين.
     كل تسجيل ليه مفتاح ثابت (a.key) فمفيش ملفات مكررة لو الرفع اتعاد.
   ============================================================ */

const DRIVE_CLIENT_ID = '23416364572-ttgep4qcaepsael88lgtqm7l5b9kltpc.apps.googleusercontent.com'; // ← Client ID (Web application) من Google Cloud — مشروع study-1e789
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
// نفس التوكن بقى هو هوية الحساب كمان (Firebase): openid/email/profile هي اللي
// بتخلّي جوجل ترجّع id_token، والـid_token هو اللي Firebase بيبني عليه الحساب،
// فمهما اتغير الجهاز نفس حساب جوجل = نفس الدروس.
const DRIVE_SCOPES = 'openid email profile ' + DRIVE_SCOPE;
const DRIVE_FOLDER_NAME = 'مذاكرة';
const DRIVE_API = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UP = 'https://www.googleapis.com/upload/drive/v3/files';
const DRIVE_STORE = 'mzakra.drive.v1';
const DRIVE_STATE = 'mzakra.drive.state';
const DRIVE_NOAUTO = 'mzakra.drive.noauto';
const DRIVE_TOK = 'mzakra.drive.tok';
const DRIVE_INTENT = 'mzakra.drive.intent';
// العنوان الرسمي للمعاينة — هو اللي لازم يكون متسجل كـAuthorized redirect URI
const DRIVE_CANONICAL = 'https://mzakra.local/';   // جوه التطبيق المسار الأصلي (الجسر) هو اللي بيشتغل، والثابت ده للنسخة اللي بتتفتح في متصفح

let driveTok = null;          // { token, exp }
let driveWanted = false;      // المستخدم ربط درايف قبل كده
let driveFolder = '';         // id فولدر «مذاكرة»
let driveRunning = false;
let driveTimer = null;
let driveNote = { kind: 'off', text: '' };
const driveBlobs = {};        // fileId → objectURL
const driveBlobOrder = [];

/* ---------- الحالة المحفوظة (مفيش توكن على القرص) ---------- */
function driveStoreRead(){
  try { return JSON.parse(localStorage.getItem(DRIVE_STORE)) || {}; } catch (e) { return {}; }
}
function driveStoreWrite(o){ try { localStorage.setItem(DRIVE_STORE, JSON.stringify(o)); } catch (e) {} }
function driveConfigured(){ return !!DRIVE_CLIENT_ID; }
function driveLinked(){ return driveWanted; }
function driveReady(){ return !!(driveTok && driveTok.token && driveTok.exp - 30000 > Date.now()); }
function driveNoteSet(kind, text){
  driveNote = { kind: kind, text: text || '' };
  if (typeof window.__audioRepaint === 'function') window.__audioRepaint();
}

/* ---------- الحصول على الصلاحية: تنقّل كامل للصفحة (مش popup) ----------
   ليه؟ لأن GIS popup بيعتمد على نافذة منبثقة + رجوع بالـpostMessage من
   `window.opener`، وده اللي بيقع في WebView ومتصفحات الموبايل (بيفضل صفحة بيضا
   على accounts.google.com). التنقّل الكامل بيرجّع التوكن في هاش العنوان بتاعنا
   نفسه، فمفيش نوافذ ولا opener ولا أي حاجة ممكن تتقطع.
   ملاحظة إعداد: العنوان اللي بنرجع عليه لازم يكون متسجل في
   Authorized redirect URIs في نفس الـOAuth client. */

function driveRedirectUri(){
  try {
    const canon = new URL(DRIVE_CANONICAL);
    if (location.origin === canon.origin) return DRIVE_CANONICAL;
  } catch (e) {}
  return location.origin + location.pathname;
}

function driveAuthUrl(prompt){
  const st = uid() + uid();
  const nonce = uid() + uid() + uid();
  const q = [
    ['client_id', DRIVE_CLIENT_ID],
    ['redirect_uri', driveRedirectUri()],
    // token + id_token مع بعض: التوكن لدرايف، والـid_token لهوية الحساب في Firebase
    ['response_type', 'token id_token'],
    ['scope', DRIVE_SCOPES],
    ['include_granted_scopes', 'true'],
    ['nonce', nonce],
    ['state', st]
  ];
  if (prompt) q.push(['prompt', prompt]);
  const qs = q.map(kv => encodeURIComponent(kv[0]) + '=' + encodeURIComponent(kv[1])).join('&');
  return { url: 'https://accounts.google.com/o/oauth2/v2/auth?' + qs, state: st, nonce: nonce };
}

function driveGo(url){ location.assign(url); }   // seam للاختبار

function driveStateRead(){ try { return JSON.parse(sessionStorage.getItem(DRIVE_STATE) || 'null'); } catch (e) { return null; } }
function driveStateWrite(o){ try { sessionStorage.setItem(DRIVE_STATE, JSON.stringify(o)); } catch (e) {} }
function driveStateClear(){ try { sessionStorage.removeItem(DRIVE_STATE); } catch (e) {} }
function driveTokSave(){
  try {
    if (driveTok && driveTok.token) localStorage.setItem(DRIVE_TOK, JSON.stringify(driveTok));
    else localStorage.removeItem(DRIVE_TOK);
  } catch (e) {}
}
function driveTokLoad(){
  try {
    const t = JSON.parse(localStorage.getItem(DRIVE_TOK) || 'null');
    if (t && t.token && t.exp - 30000 > Date.now()){ driveTok = t; return true; }
  } catch (e) {}
  return false;
}
/* هل نقدر نعمل تنقّل لجوجل ونرجع لنفس الصفحة؟
   لازم الصفحة تكون على العنوان المسجل في Google (أو localhost للتطوير).
   في الغلاف المثبّت الصفحة على https://localhost ومفيش redirect بيرجع لها،
   فبنقول للمستخدم بصراحة بدل ما نطلّعه على كروم ويرجع من غير حاجة. */
function driveCanRedirect(){
  try {
    const canon = new URL(DRIVE_CANONICAL);
    if (location.origin === canon.origin) return true;
    const h = location.hostname;
    return h === '127.0.0.1' || h === 'localhost' && location.protocol === 'http:';
  } catch (e) { return false; }
}
function driveIntentSet(){
  try { sessionStorage.setItem(DRIVE_INTENT, JSON.stringify({ at: Date.now() })); } catch (e) {}
}
function driveIntentClear(){ try { sessionStorage.removeItem(DRIVE_INTENT); } catch (e) {} }
function driveIntentFresh(){
  try {
    const it = JSON.parse(sessionStorage.getItem(DRIVE_INTENT) || 'null');
    return !!(it && Date.now() - (it.at || 0) < 180000);
  } catch (e) { return false; }
}

function driveNoAuto(){ try { sessionStorage.setItem(DRIVE_NOAUTO, '1'); } catch (e) {} }
function driveAutoBlocked(){ try { return sessionStorage.getItem(DRIVE_NOAUTO) === '1'; } catch (e) { return false; } }

function driveStartRedirect(prompt){
  if (!driveCanRedirect()){
    // بنكتب أصل الصفحة في الرسالة نفسها: ده بيقول على طول إذا كان الغلاف شايل نسخة محلية
    // (https://localhost) ولا الصفحة مفتوحة من مكان تاني.
    driveNoteSet('warn', 'الربط محتاج تحديث الغلاف · أصل الصفحة: ' + location.origin);
    toast('الربط بجوجل بيشتغل من نسخة الويب (' + location.origin + ')');
    return;
  }
  const a = driveAuthUrl(prompt);
  driveStateWrite({ state: a.state, nonce: a.nonce, at: Date.now(), prompt: prompt || '' });
  driveNoteSet('busy', 'بيفتح جوجل…');
  driveGo(a.url);
}

/* بيرجع من جوجل: التوكن في الهاش. بيرجّع true لو لقى حاجة يتعامل معاها. */
function driveHandleReturn(){
  const raw = (location.hash && location.hash.length > 1) ? location.hash.slice(1) : '';
  if (!raw) return false;
  const q = {};
  raw.split('&').forEach(kv => {
    const i = kv.indexOf('=');
    if (i > 0) { try { q[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1).replace(/\+/g, ' ')); } catch (e) {} }
  });
  if (!q.access_token && !q.error) return false;

  // نشيل الهاش من العنوان فورًا: التوكن ميفضلش في تاريخ المتصفح
  try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}

  const pend = driveStateRead();
  if (q.state && pend && pend.state && q.state !== pend.state){
    driveNoteSet('warn', 'رد جوجل مش متطابق — جرّب تاني');
    return true;
  }
  if (q.id_token && pend && pend.nonce && q.nonce && q.nonce !== pend.nonce){
    driveNoteSet('warn', 'رد جوجل مش متطابق — جرّب تاني');
    return true;
  }
  driveStateClear();

  if (q.error){
    if (q.error === 'interaction_required'){ driveNoAuto(); driveNoteSet('auth', 'محتاج تسجيل دخول جوجل'); }
    else if (q.error === 'access_denied'){ driveWanted = false; driveStoreWrite({ wanted: false }); driveNoteSet('off', 'اتلغت الموافقة'); }
    else { driveNoteSet('warn', 'جوجل رجّع خطأ: ' + q.error); }
    if (typeof window.__audioRepaint === 'function') window.__audioRepaint();
    return true;
  }

  driveTok = { token: q.access_token, exp: Date.now() + (+q.expires_in || 3600) * 1000, idToken: q.id_token || '', idExp: q.id_token ? Date.now() + (+q.expires_in || 3600) * 1000 : 0 };
  driveTokSave();
  driveWanted = true;
  driveStoreWrite({ wanted: true, at: Date.now() });
  driveNoteSet('ok', '');
  toast('اتربط بجوجل درايف');
  driveRunQueue(true);
  driveAfterToken();          // نفس التوكن بيدخل بيه على Firebase كمان
  return true;
}

async function driveEnsureToken(interactive){
  if (driveReady()) return driveTok.token;
  if (!driveConfigured()) throw { code: 'noconf' };
  if (navigator.onLine === false) throw { code: 'offline' };
  // جوه الغلاف: جوجل native (جوجل بترفض OAuth جوه WebView)
  if (driveNativeAvailable()) return await driveNativeRequest(interactive ? 'consent' : 'none');
  if (interactive && driveCanRedirect()){
    // تنقّل كامل — الصفحة هتخرج وترجع بالتوكن
    driveStartRedirect('consent');
    throw { code: 'redirect' };
  }
  throw { code: 'auth' };
}

/* تجديد صامت: مرة واحدة في الجلسة، وبس لو فيه تسجيلات مستنية الرفع.
   prompt=none معناها جوجل ترجّع توكن على طول لو الموافقة لسه موجودة،
   أو ترجّع interaction_required من غير أي شاشة. */
function driveSilentRedirect(){
  const a = driveAuthUrl('none');
  driveStateWrite({ state: a.state, nonce: a.nonce, at: Date.now(), prompt: 'none', auto: Date.now() });
  driveGo(a.url);
}

function driveMaybeRenew(){
  if (!driveConfigured() || !driveWanted || driveReady()) return;
  if (navigator.onLine === false) return;
  if (!drivePending().length) return;
  if (driveAutoBlocked()) return;
  if (driveNativeAvailable()){
    driveNativeRequest('none').then(() => driveRunQueue(false)).catch(() => driveNoAuto());
    return;
  }
  if (!driveCanRedirect()) return;
  if (navigator.onLine === false) return;
  if (!drivePending().length) return;
  if (driveAutoBlocked()) return;
  const pend = driveStateRead();
  if (pend && pend.auto && Date.now() - pend.auto < 60000) return;
  driveSilentRedirect();
}

/* ---------- جسر الغلاف (Google Sign-In native) ----------
   العقد مع الغلاف (Capacitor/Android):
   • الصفحة بتنادي: window.__driveNativeRequest(mode, cb)
       mode: 'consent' (المستخدم دوس) أو 'none' (تجديد صامت من غير واجهة)
       والغلاف يرجّع { access_token, expires_in } — يا إما بـPromise، يا إما بـcb(result)
       (أي شكل تاني، أو null، معناه فشل).
   • الغلاف يقدر كمان يمرّر توكن جاهز:
       window.__driveNativeToken = { access_token, expires_in }
       أو ينادي: window.dispatchEvent(new CustomEvent('mzakra:drive-token',
                                                   { detail: { access_token, expires_in } }))
   • لو مفيش أي حاجة من دي، الصفحة بتمشي على مسار الويب العادي (تنقّل لجوجل ورجوع بالهاش). */

function driveNativeAvailable(){
  try {
    if (typeof window.__driveNativeRequest === 'function') return true;
    const t = window.__driveNativeToken;
    if (typeof t === 'function') return true;
    if (t && (t.access_token || t.accessToken)) return true;
  } catch (e) {}
  return false;
}

function driveNativeAdopt(t){
  if (!t) return false;
  const tok = (typeof t === 'string') ? { access_token: t } : t;
  const at = tok.access_token || tok.accessToken || '';
  if (!at) return false;
  const exp = +(tok.expires_in || tok.expiresIn || 3600) || 3600;
  const idt = tok.id_token || tok.idToken || '';
  driveTok = { token: at, exp: Date.now() + exp * 1000, idToken: idt, idExp: idt ? Date.now() + exp * 1000 : 0 };
  driveTokSave();
  driveWanted = true;
  driveStoreWrite({ wanted: true, at: Date.now() });
  driveNoteSet('ok', '');
  driveAfterToken();
  return true;
}

/* التوكن ده كفاية للهوية كمان: لو مفيش حساب Firebase لسه، p6 بيحوّله لحساب. */
function driveAfterToken(){
  try { if (typeof fbMaybeAdoptGoogleToken === 'function') fbMaybeAdoptGoogleToken(); } catch (e) {}
}

function driveNativeRequest(mode){
  return new Promise((resolve, reject) => {
    const fn = window.__driveNativeRequest;
    if (typeof fn !== 'function') return reject({ code: 'auth', msg: 'no-native' });
    let done = false;
    const finish = (t) => {
      if (done) return;
      done = true;
      if (driveNativeAdopt(t)) resolve(driveTok.token);
      else reject({ code: 'auth', msg: 'native-empty' });
    };
    const timer = setTimeout(() => {
      if (done) return;
      done = true;
      reject({ code: 'auth', msg: 'native-timeout' });
    }, 45000);
    const wrap = (t) => { clearTimeout(timer); finish(t); };
    try {
      const r = fn(mode, wrap);
      if (r && typeof r.then === 'function') r.then(wrap, () => wrap(null));
    } catch (e) { clearTimeout(timer); if (!done){ done = true; reject({ code: 'auth', msg: 'native-throw' }); } }
  });
}

/* ---------- نداءات Drive ---------- */
async function driveReq(url, opt){
  if (navigator.onLine === false) throw { code: 'offline' };
  let r;
  try { r = await fetch(url, opt || {}); }
  catch (e) { throw { code: 'offline' }; }
  if (r.status === 401){ driveTok = null; throw { code: 'auth' }; }
  if (r.status === 403){ throw { code: 'denied' }; }
  if (r.status === 404){ throw { code: 'notfound' }; }
  if (!r.ok) throw { code: 'http', status: r.status };
  return r;
}

async function driveFolderId(){
  if (driveFolder) return driveFolder;
  const q = "name = '" + DRIVE_FOLDER_NAME + "' and mimeType = 'application/vnd.google-apps.folder' and trashed = false and 'root' in parents";
  const tok = await driveEnsureToken(false);
  const r = await driveReq(DRIVE_API + '?q=' + encodeURIComponent(q) + '&fields=' + encodeURIComponent('files(id,name)') + '&spaces=drive', {
    headers: { 'Authorization': 'Bearer ' + tok }
  });
  const d = await r.json().catch(() => ({}));
  const hit = d && d.files && d.files[0];
  if (hit && hit.id){ driveFolder = hit.id; return driveFolder; }
  const r2 = await driveReq(DRIVE_API + '?fields=' + encodeURIComponent('id'), {
    method: 'POST',
    headers: { 'Authorization': 'Bearer ' + tok, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: DRIVE_FOLDER_NAME, mimeType: 'application/vnd.google-apps.folder', appProperties: { mzkFolder: '1' } })
  });
  const d2 = await r2.json().catch(() => ({}));
  if (!d2 || !d2.id) throw { code: 'http', status: 'folder' };
  driveFolder = d2.id;
  return driveFolder;
}

async function driveFindByKey(key){
  const q = "appProperties has { key='mzkKey' and value='" + key + "' } and trashed = false";
  const tok = await driveEnsureToken(false);
  const r = await driveReq(DRIVE_API + '?q=' + encodeURIComponent(q) + '&fields=' + encodeURIComponent('files(id,name,size,trashed)') + '&spaces=drive', {
    headers: { 'Authorization': 'Bearer ' + tok }
  });
  const d = await r.json().catch(() => ({}));
  const hit = d && d.files && d.files[0];
  return hit && hit.id ? hit : null;
}

function driveExt(mime){
  const m = String(mime || '');
  if (m.indexOf('mp4') >= 0) return '.m4a';
  if (m.indexOf('ogg') >= 0) return '.ogg';
  return '.webm';
}
function driveFileName(l, a){
  const base = (l.title || 'درس').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 60) || 'درس';
  const nm = (a.name || 'تسجيل').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 40) || 'تسجيل';
  return base + ' — ' + nm + driveExt((a.data || '').slice(5, 40));
}

async function driveUploadOne(l, a){
  const tok = await driveEnsureToken(false);
  const res = await fetch(a.data);
  const blob = await res.blob();
  if (!blob.size) throw { code: 'empty' };
  a.key = a.key || uid();

  // لو التسجيل ده اترفع قبل كده (محاولة فاتت بعد ما الملف اتعمل) بنستخدم نفس الملف
  let id = '', name = '';
  const found = await driveFindByKey(a.key);
  if (found){ id = found.id; name = found.name || ''; }

  if (!id){
    const folder = await driveFolderId();
    const boundary = 'mzk' + Date.now().toString(36);
    const meta = {
      name: driveFileName(l, a),
      parents: [folder],
      mimeType: blob.type || 'audio/webm',
      appProperties: { mzkKey: a.key, mzkLesson: String(l.id || '') }
    };
    const body = new Blob([
      '--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n',
      JSON.stringify(meta),
      '\r\n--' + boundary + '\r\nContent-Type: ' + (blob.type || 'audio/webm') + '\r\n\r\n',
      blob,
      '\r\n--' + boundary + '--'
    ]);
    const r = await driveReq(DRIVE_UP + '?uploadType=multipart&fields=' + encodeURIComponent('id,name,size,appProperties'), {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + tok, 'Content-Type': 'multipart/form-data; boundary=' + boundary },
      body: body
    });
    const d = await r.json().catch(() => ({}));
    if (!d || !d.id) throw { code: 'upload' };
    id = d.id; name = d.name || meta.name;
  }

  // (١) الملف مقروء من حساب درايف ونفس البايتات
  await driveVerify(id, blob);
  return { id: id, name: name, size: blob.size, mime: blob.type || 'audio/webm' };
}

async function driveDigest(blob){
  try {
    if (!window.crypto || !crypto.subtle) return '';
    const buf = await blob.arrayBuffer();
    const h = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(h)).map(b => b.toString(16).padStart(2, '0')).join('');
  } catch (e) { return ''; }
}

async function driveVerify(id, blob){
  const tok = await driveEnsureToken(false);
  const r = await driveReq(DRIVE_API + '/' + encodeURIComponent(id) + '?fields=' + encodeURIComponent('id,name,size,trashed,mimeType'), {
    headers: { 'Authorization': 'Bearer ' + tok }
  });
  const meta = await r.json().catch(() => ({}));
  if (!meta || !meta.id || meta.trashed) throw { code: 'verify' };
  if (meta.size != null && +meta.size !== blob.size) throw { code: 'verify' };

  const r2 = await driveReq(DRIVE_API + '/' + encodeURIComponent(id) + '?alt=media', {
    headers: { 'Authorization': 'Bearer ' + tok }
  });
  const back = await r2.blob();
  if (back.size !== blob.size) throw { code: 'verify' };
  const a = await driveDigest(blob);
  const b = await driveDigest(back);
  if (a && b && a !== b) throw { code: 'verify' };
}

async function driveDownload(id){
  const tok = await driveEnsureToken(true);
  const r = await driveReq(DRIVE_API + '/' + encodeURIComponent(id) + '?alt=media', {
    headers: { 'Authorization': 'Bearer ' + tok }
  });
  return await r.blob();
}

/* ---------- (٢) حفظ المرجع في الدرس والتأكد إنه اتكتب ---------- */
function driveRefSaved(lessonId, audioId, fileId){
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return false;
    const s = JSON.parse(raw);
    const l = (s.lessons || []).find(x => x && x.id === lessonId);
    if (!l) return false;
    const a = (l.audio || []).find(x => x && x.id === audioId);
    return !!(a && a.drive && a.drive.id === fileId && !a.data);
  } catch (e) { return false; }
}

async function driveFinish(l, a, up){
  const localData = a.data;
  a.drive = { id: up.id, name: up.name || '', size: up.size || 0, mime: up.mime || '', at: Date.now() };
  delete a.data;
  touch(l);
  persist(true);
  if (!driveRefSaved(l.id, a.id, up.id)){
    a.data = localData;
    delete a.drive;
    touch(l);
    persist(true);
    throw { code: 'save' };
  }
}

/* ---------- الطابور ---------- */
function drivePending(){
  const out = [];
  (state.lessons || []).forEach(l => {
    (l.audio || []).forEach(a => {
      if (!a || !a.data) return;
      if (a.drive && a.drive.id) return;
      out.push({ l: l, a: a });
    });
  });
  out.sort((x, y) => (x.a.at || 0) - (y.a.at || 0));
  return out;
}
function driveLocalCount(){ return drivePending().length; }

function driveLater(ms){
  clearTimeout(driveTimer);
  driveTimer = setTimeout(() => { driveRunQueue(false); }, ms || 60000);
}
function driveBackoff(){
  const p = drivePending();
  const tries = p.length ? ((p[0].a.up && p[0].a.up.tries) || 1) : 1;
  return Math.min(30000 * Math.pow(2, Math.max(0, tries - 1)), 1800000);
}

async function driveRunQueue(manual){
  if (driveRunning) return;
  if (!driveConfigured() || !driveWanted) return;
  if (!drivePending().length){
    driveNoteSet(driveReady() ? 'ok' : 'off', '');
    return;
  }
  if (navigator.onLine === false){ driveNoteSet('offline', 'من غير نت'); driveLater(60000); return; }

  driveRunning = true;
  let failed = null;
  try {
    driveNoteSet('busy', 'بيترفع…');
    await driveEnsureToken(!!manual);
    let guard = 0;
    while (drivePending().length && guard++ < 50){
      const it = drivePending()[0];
      const a = it.a;
      a.up = a.up || { tries: 0 };
      try {
        const up = await driveUploadOne(it.l, a);
        await driveFinish(it.l, a, up);
        a.up = { tries: 0, ok: Date.now() };
      } catch (e) {
        a.up = { tries: (a.up.tries || 0) + 1, last: Date.now(), err: (e && e.code) || 'err' };
        touch(it.l); persist(true);
        failed = e;
        break;
      }
      if (typeof window.__audioRepaint === 'function') window.__audioRepaint();
    }
  } catch (e) { failed = e; }
  finally { driveRunning = false; }

  // محتاجين صلاحية وفيه حاجة مستنية → نجددها لوحدنا (مرة واحدة، ولو الصفحة تقدر ترجع)
  if (failed && failed.code === 'auth' && drivePending().length && !driveAutoBlocked()){
    if (driveNativeAvailable()){
      driveNativeRequest('none').then(() => driveRunQueue(false)).catch(() => driveNoAuto());
    } else if (driveCanRedirect()){
      driveSilentRedirect();
    }
    return;
  }
  if (typeof window.__audioRepaint === 'function') window.__audioRepaint();

  if (!drivePending().length){
    driveNoteSet('ok', '');
    toast('التسجيل بقى على درايف، واتشال من الجهاز');
  } else if (failed && (failed.code === 'auth' || failed.code === 'noconf')){
    driveNoteSet('auth', 'محتاج تسجيل دخول جوجل');
  } else if (failed && failed.code === 'offline'){
    driveNoteSet('offline', 'من غير نت — هيعيد لوحده');
    driveLater(60000);
  } else {
    driveNoteSet('warn', 'الرفع ماقفش — هيعيد لوحده');
    driveLater(driveBackoff());
  }
}

/* ---------- ربط الحساب ---------- */
async function driveConnect(){
  if (!driveConfigured()){
    toast('درايف لسه مش متظبط — محتاج Client ID من جوجل');
    return false;
  }
  if (navigator.onLine === false){ toast('محتاج نت عشان تربط درايف'); return false; }
  if (driveNativeAvailable()){
    try {
      await driveNativeRequest('consent');
      toast('اتربط بجوجل درايف');
      driveRunQueue(true);
      return true;
    } catch (e) {
      toast('الربط ماحصلش');
      return false;
    }
  }
  driveStartRedirect('consent');
  return true;
}
/* بيمسح التوكن بس (من غير رسالة): الخروج من الحساب بيستخدمه، لأن الهوية
   والدرايف على نفس حساب جوجل. */
function driveForget(){
  driveWanted = false;
  driveTok = null;
  driveTokSave();
  driveFolder = '';
  driveStoreWrite({ wanted: false });
  driveNoteSet('off', '');
  if (typeof window.__audioRepaint === 'function') window.__audioRepaint();
}
function driveDisconnect(){
  driveForget();
  toast('اتفصل عن درايف');
}

/* ---------- تشغيل التسجيل من درايف ---------- */
async function drivePlay(a, audioEl, btn){
  if (!a || !a.drive || !a.drive.id) return false;
  const id = a.drive.id;
  if (driveBlobs[id]){
    audioEl.src = driveBlobs[id];
    audioEl.play().catch(() => {});
    return true;
  }
  const old = btn ? btn.innerHTML : '';
  if (btn){ btn.disabled = true; btn.textContent = 'بينزّل…'; }
  let ok = false;
  try {
    const blob = await driveDownload(id);
    const url = URL.createObjectURL(blob);
    driveBlobs[id] = url;
    driveBlobOrder.push(id);
    while (driveBlobOrder.length > 5){
      const oldId = driveBlobOrder.shift();
      if (driveBlobs[oldId]){ try { URL.revokeObjectURL(driveBlobs[oldId]); } catch (e) {} delete driveBlobs[oldId]; }
    }
    audioEl.src = url;
    audioEl.play().catch(() => {});
    ok = true;
  } catch (e) {
    if (e && e.code === 'offline') toast('من غير نت — التسجيل ده على درايف');
    else if (e && e.code === 'auth' && !driveAutoBlocked()){
      driveIntentSet();
      toast('بنجدد صلاحية جوجل…');
      driveSilentRedirect();
    }
    else if (e && (e.code === 'auth' || e.code === 'redirect' || e.code === 'noconf')) toast('محتاج تسجيل دخول جوجل عشان تسمعه');
    else toast('مش قادر أجيب التسجيل من درايف');
  } finally {
    if (btn){ btn.disabled = false; btn.innerHTML = old || ICON.play; }
  }
  return ok;
}

/* ---------- شاشة درايف في الإعدادات ---------- */
function openDriveSheet(){
  openSheet((sheet, close) => {
    sheet.appendChild(el('h4', { text: 'جوجل درايف' }));
    if (!driveConfigured()){
      sheet.appendChild(el('p', { class: 'note', text: 'الرفع مش متاح دلوقتي — التسجيلات بتفضل على الجهاز.' }));
      return;
    }
    sheet.appendChild(el('p', { class: 'note', text: driveLinked() ? (driveReady() ? 'متصل بحسابك.' : 'متصل — هيطلب الصلاحية عند أول رفع.') : 'مش متصل — التسجيلات بتفضل على الجهاز.' }));

    const pending = driveLocalCount();
    if (!driveLinked()){
      const link = el('button', { class: 'list-row' });
      link.innerHTML = '<span class="ic">' + ICON.cloud + '</span><span class="lbl"><b>اربط جوجل درايف</b><small>بموافقة من جوجل</small></span>';
      link.addEventListener('click', async () => {
        const ok = await driveConnect();
        if (ok){ close(); openDriveSheet(); }
      });
      sheet.appendChild(link);
    } else {
      if (pending){
        const up = el('button', { class: 'list-row' });
        up.innerHTML = '<span class="ic">' + ICON.up + '</span><span class="lbl"><b>ارفع اللي على الجهاز</b><small>' + pending + ' تسجيل مستني الرفع</small></span>';
        up.addEventListener('click', () => { close(); driveRunQueue(true); });
        sheet.appendChild(up);
      }
      const off = el('button', { class: 'list-row' });
      off.innerHTML = '<span class="ic">' + ICON.close + '</span><span class="lbl"><b>افصل درايف</b><small>التسجيلات على الجهاز تفضل زي ما هي</small></span>';
      off.addEventListener('click', () => { close(); driveDisconnect(); });
      sheet.appendChild(off);
    }

    sheet.appendChild(el('p', { class: 'note', text: 'الملفات خاصة بحسابك، في فولدر «مذاكرة».' }));
  });
}

/* ---------- التشغيل مع التطبيق ---------- */
function driveBoot(){
  const st = driveStoreRead();
  driveWanted = !!st.wanted;
  driveTokLoad();
  try {
    const t = window.__driveNativeToken;
    if (t && typeof t !== 'function') driveNativeAdopt(t);
  } catch (e) {}
  window.addEventListener('mzakra:drive-token', (e) => {
    if (driveNativeAdopt(e && e.detail)) driveRunQueue(true);
  });
  driveHandleReturn();
  if (driveIntentFresh()){
    driveIntentClear();
    if (driveReady()) setTimeout(() => toast('الصلاحية اتجددت — دوس تشغيل'), 900);
  }
  window.addEventListener('online', () => {
    if (!driveWanted) return;
    driveNoteSet('busy', '');
    if (!driveReady() && drivePending().length && !driveAutoBlocked() && driveCanRedirect()) driveMaybeRenew();
    else driveRunQueue(false);
  });
  window.addEventListener('offline', () => { if (driveWanted) driveNoteSet('offline', 'من غير نت'); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && driveWanted && drivePending().length) driveRunQueue(false);
  });
  if (driveWanted && drivePending().length && !driveReady()) setTimeout(() => driveMaybeRenew(), 1500);
  else if (driveWanted && drivePending().length) driveLater(2500);
}

