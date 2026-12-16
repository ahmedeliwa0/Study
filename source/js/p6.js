/* ============================================================
   المزامنة مع Firebase (Firestore)
   الجهاز هو الأصل: كل حاجة بتتحفظ محليًا الأول، وبعدين بتتزامن.
   القراءة والكتابة على مسارات معروفة بالظبط (مفيش استعلامات).
   الصوت مابيتزامنش — بيتحفظ على الجهاز وفي النسخة الاحتياطية بس.
   ============================================================ */
const FB_CFG = { apiKey: 'AIzaSyBWHJgdb0G-3laNFEX0DIsoDwuoOYSQGYM', projectId: 'study-1e789' };
const SYNC_STORE = 'mzakra.sync.v1';
const FB_ROOT = 'https://firestore.googleapis.com/v1/projects/' + FB_CFG.projectId + '/databases/(default)/documents';
const DOC_LIMIT = 900000;

let syncBusy = false, syncTimer = null, syncWriting = false;
let syncState = { kind: 'idle', extra: '' };

function syncCreds(){ try { return JSON.parse(localStorage.getItem(SYNC_STORE)) || {}; } catch (e) { return {}; } }
function syncCredsSave(c){ try { localStorage.setItem(SYNC_STORE, JSON.stringify(c)); } catch (e) {} }
function syncUserId(){ return syncCreds().uid || ''; }

function syncLabel(){
  const k = syncState.kind;
  if (k === 'ok') return 'متزامن';
  if (k === 'busy') return 'بيتزامن…';
  if (k === 'offline') return 'من غير نت';
  if (k === 'auth-off') return 'المزامنة محتاجة تفعيل';
  if (k === 'denied') return 'القواعد رافضة';
  if (k === 'badkey') return 'مفتاح Firebase غلط';
  if (k === 'partial') return 'متزامن — فيه درس كبير';
  if (k === 'err') return 'المزامنة واقفة';
  if (k === 'off') return 'المزامنة مقفولة';
  return 'لسه مزامنش';
}
function syncTone(){
  const k = syncState.kind;
  if (k === 'ok') return 'ok';
  if (k === 'busy' || k === 'idle') return 'busy';
  if (k === 'offline' || k === 'off') return 'off';
  return 'warn';
}
function setSync(kind, extra){
  syncState = { kind: kind, extra: extra || '' };
  paintSyncChip();
}
function paintSyncChip(){
  const chip = $('#syncChip');
  if (!chip) return;
  chip.className = 'sync-chip ' + syncTone();
  chip.innerHTML = '<i></i><span>' + esc(syncLabel()) + '</span>';
  chip.title = syncState.extra || syncLabel();
}

/* ---------- شبكة ---------- */
async function fbReq(url, opt){
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 12000);
  try {
    return await fetch(url, Object.assign({ cache: 'no-store', signal: ctl.signal }, opt || {}));
  } finally { clearTimeout(t); }
}
function fbErr(code){ const e = new Error(code); e.code = code; return e; }

async function fbAuth(force){
  let c = syncCreds();
  if (!force && c.idToken && c.exp - 90000 > Date.now()) return c;
  if (c.refreshToken){
    let r;
    try {
      r = await fbReq('https://securetoken.googleapis.com/v1/token?key=' + FB_CFG.apiKey, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(c.refreshToken)
      });
    } catch (e) { throw fbErr('offline'); }
    if (r.ok){
      const d = await r.json();
      c = { idToken: d.id_token, refreshToken: d.refresh_token || c.refreshToken, uid: d.user_id, exp: Date.now() + (+d.expires_in || 3600) * 1000 };
      syncCredsSave(c);
      return c;
    }
    if (r.status >= 500) throw fbErr('offline');
    c.refreshToken = ''; c.idToken = ''; syncCredsSave(c);
  }
  let r;
  try {
    r = await fbReq('https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=' + FB_CFG.apiKey, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ returnSecureToken: true })
    });
  } catch (e) { throw fbErr('offline'); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok){
    const code = ((d.error && d.error.message) || '').toUpperCase();
    if (code.indexOf('OPERATION_NOT_ALLOWED') >= 0 || code.indexOf('ADMIN_ONLY') >= 0 || code.indexOf('CONFIGURATION_NOT_FOUND') >= 0) throw fbErr('auth-off');
    if (code.indexOf('API_KEY') >= 0 || code.indexOf('BAD_REQUEST') >= 0) throw fbErr('badkey');
    throw fbErr('auth');
  }
  c = { idToken: d.idToken, refreshToken: d.refreshToken, uid: d.localId, exp: Date.now() + (+d.expiresIn || 3600) * 1000 };
  syncCredsSave(c);
  return c;
}

function fbFields(obj){
  const f = {};
  for (const k in obj){
    const v = obj[k];
    if (typeof v === 'string') f[k] = { stringValue: v };
    else if (typeof v === 'boolean') f[k] = { booleanValue: v };
    else if (typeof v === 'number') f[k] = { integerValue: String(Math.round(v)) };
  }
  return f;
}
function fbIdxUrl(uid){ return FB_ROOT + '/users/' + uid + '/meta/index'; }
function fbLesUrl(uid, id){ return FB_ROOT + '/users/' + uid + '/lessons/' + encodeURIComponent(id); }

async function fbGet(c, url){
  let r;
  try { r = await fbReq(url, { headers: { 'Authorization': 'Bearer ' + c.idToken } }); }
  catch (e) { throw fbErr('offline'); }
  if (r.status === 404) return null;
  if (r.status === 401) throw fbErr('auth');
  if (r.status === 403) throw fbErr('denied');
  if (!r.ok) throw fbErr('read');
  return await r.json();
}
async function fbPatch(c, url, fields){
  let r;
  try {
    r = await fbReq(url, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + c.idToken },
      body: JSON.stringify({ fields: fbFields(fields) })
    });
  } catch (e) { throw fbErr('offline'); }
  if (r.status === 401) throw fbErr('auth');
  if (r.status === 403) throw fbErr('denied');
  if (!r.ok) throw fbErr('write');
  return await r.json().catch(() => ({}));
}

async function fbReadIndex(c){
  const d = await fbGet(c, fbIdxUrl(c.uid));
  const raw = d && d.fields && d.fields.ids && d.fields.ids.stringValue;
  if (!raw) return [];
  try { const a = JSON.parse(raw); return Array.isArray(a) ? a : []; } catch (e) { return []; }
}
async function fbWriteIndex(c, entries){
  return fbPatch(c, fbIdxUrl(c.uid), { ids: JSON.stringify(entries), updatedAt: Date.now() });
}

/* ---------- المزامنة نفسها ---------- */
function syncPayload(l){ return JSON.stringify(Object.assign({}, l, { audio: [] })); }

async function syncRun(){
  if (!state.sync.on) { setSync('off'); return; }
  if (syncBusy) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false){ setSync('offline'); return; }
  syncBusy = true;
  setSync('busy');
  try {
    let c = await fbAuth();
    let idx;
    try { idx = await fbReadIndex(c); }
    catch (e){
      if (e.code !== 'auth') throw e;
      c = await fbAuth(true);
      idx = await fbReadIndex(c);
    }
    const imap = {};
    idx.forEach(e => { if (e && e.id) imap[e.id] = { id: e.id, ts: +(e.ts || 0), del: !!e.del }; });
    let dirty = false, changed = false, skipped = 0;

    // السحب: بس وانت في شاشة الدروس، عشان مبنمسحش حاجة بتكتبها دلوقتي
    if (route.name === 'list'){
      for (const id in imap){
        const e = imap[id], local = lessonById(id), tomb = state.tombs[id] || 0;
        if (e.del){
          if (local && e.ts >= (local.updated || 0)){ state.lessons.splice(state.lessons.indexOf(local), 1); changed = true; }
          if (e.ts >= tomb) delete state.tombs[id];
          continue;
        }
        if (local && (local.updated || 0) >= e.ts) continue;
        if (!local && tomb > e.ts) continue;
        const doc = await fbGet(c, fbLesUrl(c.uid, id));
        const p = doc && doc.fields && doc.fields.payload && doc.fields.payload.stringValue;
        if (!p) continue;
        try {
          const l2 = normalizeLesson(JSON.parse(p));
          if (local) state.lessons[state.lessons.indexOf(local)] = l2;
          else state.lessons.push(l2);
          changed = true;
        } catch (err) {}
      }
    }

    // الدفع
    for (const l of state.lessons.slice()){
      const e = imap[l.id];
      if (e && e.ts >= (l.updated || 0)) continue;
      const payload = syncPayload(l);
      if (payload.length > DOC_LIMIT){ skipped++; state.big[l.id] = 1; continue; }
      const ts = l.updated || Date.now();
      await fbPatch(c, fbLesUrl(c.uid, l.id), { payload: payload, updatedAt: ts, deleted: false });
      if (state.big[l.id]) delete state.big[l.id];
      imap[l.id] = { id: l.id, ts: ts, del: false };
      dirty = true;
    }

    // المسح
    for (const id in state.tombs){
      const e = imap[id];
      if (lessonById(id)) { delete state.tombs[id]; continue; }
      if (e && e.ts >= state.tombs[id]) { delete state.tombs[id]; continue; }
      await fbPatch(c, fbLesUrl(c.uid, id), { payload: '', updatedAt: state.tombs[id], deleted: true });
      imap[id] = { id: id, ts: state.tombs[id], del: true };
      dirty = true;
    }

    if (dirty) await fbWriteIndex(c, Object.keys(imap).map(k => imap[k]));

    syncWriting = true;
    state.sync.last = Date.now();
    persist(true);
    syncWriting = false;
    if (changed && route.name === 'list') render();
    setSync(skipped ? 'partial' : 'ok', skipped ? (skipped + ' درس أكبر من حد Firebase') : '');
  } catch (e){
    const code = (e && e.code) || 'err';
    if (code === 'offline') setSync('offline');
    else if (code === 'auth-off' || code === 'auth') setSync('auth-off');
    else if (code === 'denied') setSync('denied');
    else if (code === 'badkey') setSync('badkey');
    else setSync('err');
  } finally {
    syncBusy = false;
  }
}

function syncTouch(){
  if (syncWriting) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => { syncRun(); }, 2500);
}

function markDeleted(id){ state.tombs[id] = Date.now(); delete state.big[id]; }
function unmarkDeleted(id){ delete state.tombs[id]; }

/* ---------- واجهة ---------- */
function openSyncSheet(){
  openSheet((sheet, close) => {
    sheet.appendChild(el('h4', { text: 'المزامنة' }));
    sheet.appendChild(el('p', { class: 'note', text: syncLabel() + (syncState.extra ? ' · ' + syncState.extra : '') }));
    sheet.appendChild(el('p', { class: 'note', style: 'margin-top:-8px', text: state.sync.last ? 'آخر مزامنة: ' + fmtWhen(state.sync.last) : 'لسه مزامنش ولا مرة.' }));
    if (syncState.kind === 'auth-off'){
      sheet.appendChild(el('p', { class: 'note', style: 'margin-top:-8px', text: 'لازم تفعّل Anonymous من Firebase ← Authentication ← Sign-in method، وبعدها المزامنة هتشتغل لوحدها. دروسك محفوظة على الجهاز زي ما هي.' }));
    }

    const now = el('button', { class: 'list-row' });
    now.innerHTML = '<span class="ic">' + ICON.up + '</span><span class="lbl"><b>زامن دلوقتي</b><small>بياخد ثانية لو فيه نت</small></span>';
    now.addEventListener('click', () => { close(); syncRun(); });
    sheet.appendChild(now);

    const code = el('button', { class: 'list-row' });
    code.innerHTML = '<span class="ic">' + ICON.copy + '</span><span class="lbl"><b>كود الجهاز</b><small>تنقله لجهاز تاني عشان دروسك تبقى معاك</small></span>';
    code.addEventListener('click', async () => {
      const c = syncCreds();
      if (!c.refreshToken) return toast('لسه مفيش حساب مزامنة');
      try { await navigator.clipboard.writeText(c.refreshToken); toast('اتنسخ — حافظ عليه زي كلمة السر'); }
      catch (e) { toast('مش قادر أنسخ'); }
    });
    sheet.appendChild(code);

    const linkWrap = el('div', { class: 'link-box' });
    const ta = el('textarea', { rows: '3', placeholder: 'الصق كود الجهاز التاني هنا' });
    const go = el('button', { class: 'btn primary', text: 'اربط' });
    go.addEventListener('click', async () => {
      const v = String(ta.value || '').trim();
      if (v.length < 20) return toast('الكود ناقص');
      const old = syncCreds();
      syncCredsSave({ idToken: '', refreshToken: v, uid: '', exp: 0 });
      try { await fbAuth(true); }
      catch (e){ syncCredsSave(old); return toast('الكود مش شغال'); }
      close();
      await syncRun();
      toast('اتربط — بننزّل دروسك');
    });
    linkWrap.appendChild(el('p', { class: 'note', text: 'لو عندك جهاز تاني وعايز دروسه تيجي هنا، هات كود الجهاز من هناك والصقه:' }));
    linkWrap.appendChild(ta);
    linkWrap.appendChild(go);
    sheet.appendChild(linkWrap);

    sheet.appendChild(el('p', { class: 'note', text: 'التسجيلات الصوتية بتترفع على Google Drive بتاعك، ومرجع الملف مش بيتزامن بين الأجهزة.' }));
  });
}

function syncBoot(){
  window.addEventListener('online', () => { setSync('busy'); syncRun(); });
  window.addEventListener('offline', () => setSync('offline'));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && state.sync.on) syncRun();
  });
  setSync(navigator.onLine === false ? 'offline' : 'busy');
  setTimeout(() => syncRun(), 1200);
}
