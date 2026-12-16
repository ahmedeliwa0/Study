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
const DRIVE_FOLDER_NAME = 'مذاكرة';
const DRIVE_API = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UP = 'https://www.googleapis.com/upload/drive/v3/files';
const DRIVE_STORE = 'mzakra.drive.v1';
const GIS_SRC = 'https://accounts.google.com/gsi/client';

let driveTok = null;          // { token, exp }
let driveWanted = false;      // المستخدم ربط درايف قبل كده
let driveFolder = '';         // id فولدر «مذاكرة»
let driveRunning = false;
let driveTimer = null;
let driveNote = { kind: 'off', text: '' };
let gisPromise = null;
let driveClient = null;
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

/* ---------- تحميل سكربت جوجل عند الحاجة بس ---------- */
function driveLoadGis(){
  if (gisPromise) return gisPromise;
  gisPromise = new Promise((resolve, reject) => {
    if (window.google && google.accounts && google.accounts.oauth2) return resolve();
    if (navigator.onLine === false) return reject({ code: 'offline' });
    const s = document.createElement('script');
    s.src = GIS_SRC;
    s.async = true;
    s.onload = () => {
      if (window.google && google.accounts && google.accounts.oauth2) resolve();
      else reject({ code: 'auth', msg: 'gis' });
    };
    s.onerror = () => { gisPromise = null; reject(navigator.onLine === false ? { code: 'offline' } : { code: 'auth', msg: 'gis' }); };
    document.head.appendChild(s);
  });
  return gisPromise;
}

function driveTokenRequest(interactive){
  // لازم عميل جديد لكل طلب: الـcallback بيتربط بالعميل وقت إنشائه، فلو استخدمنا نفس
  // العميل تاني، النتيجة بتروح للوعد القديم والتاني ما بيخلصش أبدًا (الرفع يعلّق).
  return new Promise((resolve, reject) => {
    let client = null;
    try {
      client = google.accounts.oauth2.initTokenClient({
        client_id: DRIVE_CLIENT_ID,
        scope: DRIVE_SCOPE,
        callback: (resp) => {
          if (resp && resp.access_token){
            driveTok = { token: resp.access_token, exp: Date.now() + (+resp.expires_in || 3600) * 1000 };
            resolve(driveTok.token);
          } else {
            reject({ code: 'auth', msg: (resp && resp.error) || 'auth' });
          }
        },
        error_callback: (err) => reject({ code: 'auth', msg: (err && (err.type || err.message)) || 'auth' })
      });
    } catch (e) { return reject({ code: 'auth', msg: 'init' }); }
    try { client.requestAccessToken({ prompt: interactive ? 'consent' : '' }); }
    catch (e) { reject({ code: 'auth', msg: 'request' }); }
  });
}

async function driveEnsureToken(interactive){
  if (driveReady()) return driveTok.token;
  if (!driveConfigured()) throw { code: 'noconf' };
  await driveLoadGis();
  try {
    return await driveTokenRequest(false);
  } catch (e) {
    if (!interactive) throw e;
    return await driveTokenRequest(true);
  }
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
  try {
    await driveLoadGis();
    await driveTokenRequest(true);
    driveWanted = true;
    driveStoreWrite({ wanted: true });
    driveNoteSet('ok', '');
    if (typeof window.__audioRepaint === 'function') window.__audioRepaint();
    toast('اتربط بجوجل درايف');
    driveRunQueue(true);
    return true;
  } catch (e) {
    if (e && e.code === 'offline') toast('محتاج نت عشان تربط درايف');
    else toast('الربط ماحصلش');
    return false;
  }
}
function driveDisconnect(){
  driveWanted = false;
  driveTok = null;
  driveClient = null;
  driveFolder = '';
  driveStoreWrite({ wanted: false });
  driveNoteSet('off', '');
  if (typeof window.__audioRepaint === 'function') window.__audioRepaint();
  toast('اتفصل عن درايف — التسجيلات اللي على الجهاز هتفضل زي ما هي');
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
    else if (e && (e.code === 'auth' || e.code === 'noconf')) toast('محتاج تسجيل دخول جوجل عشان تسمعه');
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
      sheet.appendChild(el('p', { class: 'note', text: 'محتاجين صلاحية من جوجل الأول (Client ID من Google Cloud) قبل ما التطبيق يقدر يرفع. لحد ما تتظبط، التسجيلات بتفضل على الجهاز وبتشتغل عادي.' }));
      return;
    }
    sheet.appendChild(el('p', { class: 'note', text: driveLinked() ? (driveReady() ? 'متصل بحسابك في جوجل.' : 'متصل — هيطلب الصلاحية أول ما ترفع.') : 'مش متصل. لما تربط، كل تسجيل بيخلص بيترفع على درايف ويتشال من الجهاز.' }));

    const pending = driveLocalCount();
    if (!driveLinked()){
      const link = el('button', { class: 'list-row' });
      link.innerHTML = '<span class="ic">' + ICON.cloud + '</span><span class="lbl"><b>اربط جوجل درايف</b><small>شاشة جوجل بتوافق فيها على ملفات التطبيق بس</small></span>';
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
      off.innerHTML = '<span class="ic">' + ICON.close + '</span><span class="lbl"><b>افصل درايف</b><small>التسجيلات اللي على الجهاز هتفضل زي ما هي</small></span>';
      off.addEventListener('click', () => { close(); driveDisconnect(); });
      sheet.appendChild(off);
    }

    sheet.appendChild(el('p', { class: 'note', text: 'الملفات بتتحفظ في فولدر «مذاكرة» على درايفك، خاصة بحسابك — مفيش أي مشاركة ولا لينك عام. اللي على درايف مبيتفتحش من غير نت.' }));
  });
}

/* ---------- التشغيل مع التطبيق ---------- */
function driveBoot(){
  const st = driveStoreRead();
  driveWanted = !!st.wanted;
  window.addEventListener('online', () => {
    if (driveWanted) { driveNoteSet('busy', ''); driveRunQueue(false); }
  });
  window.addEventListener('offline', () => { if (driveWanted) driveNoteSet('offline', 'من غير نت'); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && driveWanted && drivePending().length) driveRunQueue(false);
  });
  if (driveWanted && drivePending().length) driveLater(2500);
}
