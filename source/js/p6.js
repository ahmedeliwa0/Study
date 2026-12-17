/* ============================================================
   الهوية والمزامنة مع Firebase (Firestore)
   ------------------------------------------------------------
   • الهوية: حساب جوجل حقيقي. نفس الحساب = نفس الدروس على أي جهاز.
     التوكن بييجي من الغلاف (Google Sign-In native) أو من مسار الويب،
     وبعدها بيتحوّل لحساب Firebase عن طريق accounts:signInWithIdp —
     ده نفس اللي signInWithCredential بيعمله في الـSDK، بس من غير ما
     نحمّل SDK (التطبيق ملف واحد من غير أي حاجة من برّه).
   • السحابة هي الأصل: أول ما التطبيق يفتح بيقرا من Firestore، وأول ما
     تحفظ بيتكتب فيه. الجهاز بقى كاش (localStorage) بيشتغل أوفلاين،
     وأي تغيير لسه ما اتزامنش بيتبعت لوحده أول ما النت يرجع.
   • الترحيل: أول دخول بحساب، دروس الجهاز بتترفع للحساب مرة واحدة بنفس
     المعرّفات (مفيش نسخ مكررة)، ولو الجهاز كان متزامن قبل كده بحساب
     مجهول، دروسه بتتلم كمان.
   • الصوت مابيتزامنش مع Firestore (حد المستند ١ ميجا): بيتحفظ على
     Google Drive ومرجعه في الدرس.
   ============================================================ */
const FB_CFG = { apiKey: 'AIzaSyBWHJgdb0G-3laNFEX0DIsoDwuoOYSQGYM', projectId: 'study-1e789' };
const SYNC_STORE = 'mzakra.sync.v1';          // كريدنشال الحساب الحالي
const SYNC_OLD = 'mzakra.sync.old.v1';        // حساب الجهاز القديم (المجهول) قبل ربط جوجل
const SYNC_MIG = 'mzakra.sync.migrated.v1';   // الحسابات اللي اتعمل لها ترحيل على الجهاز ده
const SYNC_OWNER = 'mzakra.sync.owner';       // صاحب الكاش اللي على الجهاز
const SYNC_SWITCH = 'mzakra.sync.switch';     // قرار مستني: الكاش بتاع حساب تاني
const FB_ROOT = 'https://firestore.googleapis.com/v1/projects/' + FB_CFG.projectId + '/databases/(default)/documents';
const FB_IDP = 'https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=' + FB_CFG.apiKey;
const FB_TOKEN = 'https://securetoken.googleapis.com/v1/token?key=' + FB_CFG.apiKey;
const DOC_LIMIT = 900000;

let syncBusy = false, syncTimer = null, syncWriting = false, syncSigningIn = false, syncAdoptTries = 0, syncQueued = false;
let syncState = { kind: 'idle', extra: '' };

function syncCreds(){ try { return JSON.parse(localStorage.getItem(SYNC_STORE)) || {}; } catch (e) { return {}; } }
function syncCredsSave(c){ try { localStorage.setItem(SYNC_STORE, JSON.stringify(c)); } catch (e) {} }
function syncUserId(){ return syncCreds().uid || ''; }
function syncHasAccount(){ const c = syncCreds(); return !!(c.refreshToken || c.idToken); }
/* الحساب اللي بيتحسب «داخل» في الواجهة: لازم يكون حساب جوجل حقيقي.
   (حساب الجهاز القديم من نسخة 1.5 لسه بيزامن لحد ما يدخل بجوجل.) */
function syncGoogle(){ const c = syncCreds(); return (c.uid && c.provider === 'google') ? c : null; }

function syncLabel(){
  const k = syncState.kind;
  if (k === 'ok') return 'متزامن';
  if (k === 'busy') return 'بيتزامن…';
  if (k === 'offline') return 'من غير نت';
  if (k === 'signin') return 'سجّل دخول بحساب جوجل';
  if (k === 'google') return 'محتاج صلاحية جوجل';
  if (k === 'scope') return 'صلاحية جوجل ناقصة';
  if (k === 'switch') return 'اختار دروس مين';
  if (k === 'denied') return 'المزامنة واقفة';
  if (k === 'badkey') return 'المزامنة واقفة';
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

/* ---------- الحساب ---------- */
/* التوكن جاي من درايف نفسه (نفس التوكن للاتنين): الغلاف أو تنقّل الويب. */
async function fbGoogleToken(mode){
  if (driveReady()) return { access: driveTok.token, id: driveTok.idToken || '' };
  if (driveNativeAvailable()){
    await driveNativeRequest(mode || 'consent');
    if (driveReady()) return { access: driveTok.token, id: driveTok.idToken || '' };
  }
  if (mode === 'consent' && driveCanRedirect()){
    driveStartRedirect('consent');
    throw fbErr('redirect');
  }
  throw fbErr('google');
}

function fbRememberOld(c){
  const prev = syncCreds();
  if (!prev || !prev.uid || prev.uid === c.uid) return;
  if (prev.provider === 'google') return;            // مش حساب جهاز مجهول
  if (!prev.refreshToken) return;
  try { localStorage.setItem(SYNC_OLD, JSON.stringify({ uid: prev.uid, refreshToken: prev.refreshToken, at: Date.now() })); } catch (e) {}
}
function syncOldCreds(){ try { return JSON.parse(localStorage.getItem(SYNC_OLD) || 'null') || null; } catch (e) { return null; } }

async function fbIdpExchange(cred){
  const post = cred.id
    ? ('id_token=' + encodeURIComponent(cred.id) + '&providerId=google.com')
    : ('access_token=' + encodeURIComponent(cred.access || '') + '&providerId=google.com');
  let r;
  try {
    r = await fbReq(FB_IDP, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ postBody: post, requestUri: 'http://localhost', returnSecureToken: true })
    });
  } catch (e) { throw fbErr('offline'); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok){
    const msg = ((d.error && d.error.message) || '').toUpperCase();
    if (msg.indexOf('API_KEY') >= 0) throw fbErr('badkey');
    if (msg.indexOf('OPERATION_NOT_ALLOWED') >= 0 || msg.indexOf('ADMIN_ONLY') >= 0) throw fbErr('auth-off');
    if (msg.indexOf('INVALID_IDP_RESPONSE') >= 0 || msg.indexOf('INVALID_CREDENTIAL') >= 0) throw fbErr('scope');
    throw fbErr('signin');
  }
  const c = {
    idToken: d.idToken,
    refreshToken: d.refreshToken,
    uid: d.localId,
    exp: Date.now() + (+d.expiresIn || 3600) * 1000,
    email: d.email || '',
    name: d.displayName || '',
    photo: d.photoUrl || '',
    provider: 'google',
    at: Date.now()
  };
  fbRememberOld(c);
  syncCredsSave(c);
  return c;
}

/* دخول بحساب جوجل: توكن واحد بيعمل الهوية ورفع الصوت مع بعض. */
async function fbSignInGoogle(interactive){
  if (syncSigningIn) return null;
  syncSigningIn = true;
  setSync('busy');
  try {
    const cred = await fbGoogleToken(interactive ? 'consent' : 'none');
    const c = await fbIdpExchange(cred);
    await fbAfterSignIn(c);
    return c;
  } catch (e) {
    const code = (e && e.code) || 'err';
    if (code === 'offline') setSync('offline');
    else if (code === 'scope') setSync('scope');
    else if (code === 'google') setSync('google');
    else if (code === 'badkey') setSync('badkey');
    else if (code === 'redirect') setSync('busy');
    else if (code !== 'signin') setSync('err');
    throw e;
  } finally {
    syncSigningIn = false;
  }
}

/* لو التوكن وصل من الغلاف أو من رجوع جوجل ومفيش حساب Firebase لسه، نحوّله لحساب. */
function fbMaybeAdoptGoogleToken(){
  if (syncSigningIn) return;
  if (syncHasAccount()) return;
  if (!driveReady()) return;
  if (syncAdoptTries >= 3) return;
  syncAdoptTries++;
  fbSignInGoogle(false).catch(() => {});
}

async function fbAuth(force){
  let c = syncCreds();
  if (!force && c.idToken && c.exp - 90000 > Date.now()) return c;
  if (!c.refreshToken) throw fbErr('signin');
  let r;
  try {
    r = await fbReq(FB_TOKEN, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(c.refreshToken)
    });
  } catch (e) { throw fbErr('offline'); }
  if (r.ok){
    const d = await r.json();
    c = Object.assign({}, c, {
      idToken: d.id_token,
      refreshToken: d.refresh_token || c.refreshToken,
      uid: d.user_id || c.uid,
      exp: Date.now() + (+d.expires_in || 3600) * 1000
    });
    syncCredsSave(c);
    return c;
  }
  if (r.status >= 500) throw fbErr('offline');
  // التوكن اتلغى/اتشال → محتاج دخول تاني
  syncCredsSave(Object.assign({}, c, { idToken: '', refreshToken: '', exp: 0 }));
  throw fbErr('signin');
}

async function fbRefreshWith(rt){
  let r;
  try {
    r = await fbReq(FB_TOKEN, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(rt)
    });
  } catch (e) { throw fbErr('offline'); }
  if (!r.ok) throw fbErr('auth');
  const d = await r.json();
  return { idToken: d.id_token, uid: d.user_id, exp: Date.now() + (+d.expires_in || 3600) * 1000 };
}

/* ---------- صاحب الكاش والترحيل ---------- */
function syncOwnerGet(){ try { return localStorage.getItem(SYNC_OWNER) || ''; } catch (e) { return ''; } }
function syncOwnerSet(uid){ try { if (uid) localStorage.setItem(SYNC_OWNER, uid); else localStorage.removeItem(SYNC_OWNER); } catch (e) {} }
function syncMigrated(){ try { return JSON.parse(localStorage.getItem(SYNC_MIG)) || {}; } catch (e) { return {}; } }
function syncMarkMigrated(uid, info){
  const m = syncMigrated(); m[uid] = info || { at: Date.now() };
  try { localStorage.setItem(SYNC_MIG, JSON.stringify(m)); } catch (e) {}
}
function syncSwitchGet(){ try { return JSON.parse(localStorage.getItem(SYNC_SWITCH) || 'null'); } catch (e) { return null; } }
function syncSwitchSet(o){ try { localStorage.setItem(SYNC_SWITCH, JSON.stringify(o)); } catch (e) {} }
function syncSwitchClear(){ try { localStorage.removeItem(SYNC_SWITCH); } catch (e) {} }

async function fbAfterSignIn(c){
  const prev = syncOwnerGet();
  const sw = syncSwitchGet();
  const other = (prev && prev !== c.uid) ? prev : ((sw && sw.uid === c.uid && sw.prevUid && sw.prevUid !== c.uid) ? sw.prevUid : '');
  const hasLocal = state.lessons.length > 0 || Object.keys(state.tombs || {}).length > 0;
  if (other && hasLocal){
    // الكاش ده بتاع حساب تاني — مش بنرفعه بالغلط، بنسأل
    syncSwitchSet({ prevUid: other, uid: c.uid, at: Date.now() });
    setSync('switch', c.email || '');
    paintSyncChip();
    openAccountSwitchSheet(other, c);
    return;
  }
  syncSwitchClear();
  syncOwnerSet(c.uid);
  if (!syncMigrated()[c.uid]) await fbMigrate(c);
  await syncRun();
}

/* الترحيل: دروس الجهاز تترفع للحساب، وحساب الجهاز القديم (المجهول) يتلم. */
async function fbMigrate(c){
  let merged = 0;
  try { merged = await fbMergeOld(c); } catch (e) { merged = 0; }
  syncMarkMigrated(c.uid, { at: Date.now(), merged: merged, lessons: state.lessons.length });
  if (merged) toast('اتلمّت ' + merged + ' درس من حساب الجهاز القديم');
}

async function fbMergeOld(c){
  const old = syncOldCreds();
  if (!old || !old.refreshToken || old.uid === c.uid) return 0;
  let oc;
  try { oc = await fbRefreshWith(old.refreshToken); } catch (e) { return 0; }
  if (!oc.uid || oc.uid !== old.uid) return 0;
  const idx = await fbReadIndex(oc);
  let n = 0;
  for (const e of idx){
    if (!e || !e.id || e.del) continue;
    const ts = +(e.ts || 0);
    const local = lessonById(e.id);
    if (local && (local.updated || 0) >= ts) continue;
    if ((state.tombs[e.id] || 0) >= ts) continue;
    const doc = await fbGet(oc, fbLesUrl(oc.uid, e.id));
    const p = doc && doc.fields && doc.fields.payload && doc.fields.payload.stringValue;
    if (!p) continue;
    let l2;
    try { l2 = normalizeLesson(JSON.parse(p)); } catch (err) { continue; }
    if (local) state.lessons[state.lessons.indexOf(local)] = l2;
    else state.lessons.push(l2);
    n++;
  }
  if (n){ state.lessons.sort((a, b) => (b.updated || 0) - (a.updated || 0)); persist(true); }
  return n;
}

function openAccountSwitchSheet(prevUid, c){
  openSheet((sheet, close) => {
    sheet.appendChild(el('h4', { text: 'دروس الجهاز مش بتاعة الحساب ده' }));
    sheet.appendChild(el('p', { class: 'note', text: 'دخلت بحساب ' + (c.email || 'جوجل') + ' والكاش بتاع حساب تاني.' }));
    const up = el('button', { class: 'list-row', id: 'switchUpload' });
    up.innerHTML = '<span class="ic">' + ICON.up + '</span><span class="lbl"><b>ارفع دروس الجهاز للحساب ده</b><small>هتبقى موجودة على الحساب ده كمان</small></span>';
    up.addEventListener('click', () => { close(); fbAdoptLocalIntoAccount(c); });
    sheet.appendChild(up);
    const fresh = el('button', { class: 'list-row', id: 'switchFresh' });
    fresh.innerHTML = '<span class="ic">' + ICON.down + '</span><span class="lbl"><b>ابدأ من دروس الحساب</b><small>اللي على الجهاز هيتشال (خد نسخة احتياطية الأول لو محتاجها)</small></span>';
    fresh.addEventListener('click', () => { close(); fbStartFromAccount(c); });
    sheet.appendChild(fresh);
  });
}

async function fbAdoptLocalIntoAccount(c){
  syncSwitchClear();
  syncOwnerSet(c.uid);
  syncMarkMigrated(c.uid, { at: Date.now(), adopted: true, lessons: state.lessons.length });
  await syncRun();
}
async function fbStartFromAccount(c){
  syncSwitchClear();
  state.lessons = [];
  state.tombs = {};
  state.big = {};
  state.sync.idx = {};
  syncOwnerSet(c.uid);
  syncMarkMigrated(c.uid, { at: Date.now(), fresh: true });
  persist(true);
  if (route.name === 'lesson') route = { name: 'list', id: null };
  render();
  await syncRun();
  toast('بننزّل دروس الحساب');
}

async function fbSignOut(){
  const c = syncCreds();
  if (c.uid) syncOwnerSet(c.uid);        // الكاش ده بتاع الحساب ده، مش هيترفع لحساب تاني
  syncCredsSave({});
  syncSwitchClear();
  if (typeof driveForget === 'function') driveForget();   // نفس حساب جوجل، فالصلاحية بتمشي معاه
  setSync(navigator.onLine === false ? 'offline' : 'signin');
  toast('خرجت من الحساب — دروسك لسه على الجهاز');
  render();
}

/* ---------- Firestore ---------- */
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

async function fbReadMeta(c){
  const d = await fbGet(c, fbIdxUrl(c.uid));
  const f = (d && d.fields) || {};
  let ids = [];
  try { ids = JSON.parse((f.ids && f.ids.stringValue) || '[]'); } catch (e) { ids = []; }
  return {
    ids: Array.isArray(ids) ? ids : [],
    schedule: (f.schedule && f.schedule.stringValue) || '',
    scheduleAt: Number((f.scheduleAt && f.scheduleAt.integerValue) || 0)
  };
}
async function fbReadIndex(c){ return (await fbReadMeta(c)).ids; }
// نفس المستند فيه فهرس الدروس والجدول — عشان الجدول يتزامن من غير مسار جديد
async function fbWriteMeta(c, entries, schedule, scheduleAt){
  return fbPatch(c, fbIdxUrl(c.uid), {
    ids: JSON.stringify(entries),
    updatedAt: Date.now(),
    schedule: schedule || '',
    scheduleAt: scheduleAt || 0
  });
}

/* اللي بيتبعت للسحابة: الدرس كله، والتسجيلات بمعلوماتها بس (مرجع درايف) — مش البايتات.
   كده تسجيل مرفوع على درايف بيتفتح من أي جهاز. */
function syncPayload(l){
  const audio = (l.audio || [])
    .filter(a => a && a.drive && a.drive.id)
    .map(a => ({ id: a.id, name: a.name, dur: a.dur, at: a.at, key: a.key, drive: a.drive }));
  return JSON.stringify(Object.assign({}, l, { audio: audio }));
}

/* درس جاي من السحابة مش بيمسح تسجيل لسه على الجهاز ومش مرفوع.
   (التسجيل المرفوع مرجعه جوه الدرس، واللي لسه على الجهاز مش بيتبعت لحد ما يترفع.) */
function syncMergeAudio(local, pulled){
  if (!local || !local.audio || !local.audio.length) return pulled;
  const have = {};
  (pulled.audio || []).forEach(a => { if (a && a.id) have[a.id] = 1; });
  const keep = local.audio.filter(a => a && a.data && !have[a.id]);
  if (keep.length) pulled.audio = (pulled.audio || []).concat(keep);
  return pulled;
}

/* كام درس على الجهاز لسه محتاج يتزامن (بيتحسب من آخر لستة عرفناها من السحابة) */
function syncPendingCount(){
  const idx = state.sync.idx || {};
  let n = 0;
  (state.lessons || []).forEach(l => {
    if (state.big[l.id]) return;
    const e = idx[l.id];
    if (!e || e.del || (l.updated || 0) > (+e.ts || 0)) n++;
  });
  Object.keys(state.tombs || {}).forEach(id => {
    const e = idx[id];
    if (!e || (!e.del && (state.tombs[id] || 0) > (+e.ts || 0))) n++;
  });
  return n;
}

async function syncRun(){
  if (!state.sync.on) { setSync('off'); return; }
  if (syncBusy){ syncQueued = true; return; }
  if (navigator.onLine === false){ setSync('offline'); return; }
  const sw = syncSwitchGet();
  if (sw && syncCreds().uid === sw.uid){ setSync('switch'); return; }
  if (!syncHasAccount()){ setSync('signin'); return; }
  syncBusy = true;
  setSync('busy');
  try {
    let c = await fbAuth();
    let meta;
    try { meta = await fbReadMeta(c); }
    catch (e){
      if (e.code !== 'auth') throw e;
      c = await fbAuth(true);
      meta = await fbReadMeta(c);
    }
    const imap = {};
    meta.ids.forEach(e => { if (e && e.id) imap[e.id] = { id: e.id, ts: +(e.ts || 0), del: !!e.del }; });
    let dirty = false, changed = false, skipped = 0;

    // الجدول: الأحدث يكسب، زي الدروس
    let schChanged = false, schDirty = false;
    if (meta.schedule && meta.scheduleAt > (state.scheduleUpdated || 0)){
      try {
        const arr = JSON.parse(meta.schedule);
        if (Array.isArray(arr)){
          state.schedule = normalizeSchedule(arr);
          state.scheduleUpdated = meta.scheduleAt;
          schChanged = true;
        }
      } catch (e) {}
    } else if ((state.scheduleUpdated || 0) > meta.scheduleAt){
      schDirty = true;
    }

    // السحب: السحابة هي الأصل. الدرس المفتوح دلوقتي مش بنلمسه عشان الكتابة ماتتقطعش.
    for (const id in imap){
      const e = imap[id], local = lessonById(id), tomb = state.tombs[id] || 0;
      if (route.name === 'lesson' && route.id === id) continue;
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
        const l2 = syncMergeAudio(local, normalizeLesson(JSON.parse(p)));
        if (local) state.lessons[state.lessons.indexOf(local)] = l2;
        else state.lessons.push(l2);
        changed = true;
      } catch (err) {}
    }

    // الدفع: أي درس محلي أحدث من السحابة — وده كمان طابور الأوفلاين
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

    if (dirty || schDirty){
      await fbWriteMeta(c, Object.keys(imap).map(k => imap[k]),
        schDirty ? JSON.stringify(state.schedule) : meta.schedule,
        schDirty ? state.scheduleUpdated : meta.scheduleAt);
    }

    syncWriting = true;
    state.sync.last = Date.now();
    state.sync.idx = imap;
    persist(true);
    syncWriting = false;
    if ((changed || schChanged) && (route.name === 'list' || route.name === 'schedule')) render();
    setSync(skipped ? 'partial' : 'ok', skipped ? (skipped + ' درس أكبر من حد Firebase') : '');
  } catch (e){
    const code = (e && e.code) || 'err';
    if (code === 'offline') setSync('offline');
    else if (code === 'signin') setSync('signin');
    else if (code === 'denied') setSync('denied');
    else if (code === 'badkey') setSync('badkey');
    else if (code === 'auth') setSync('signin');
    else setSync('err');
  } finally {
    syncBusy = false;
    // لو اتطلب تزامن وانت في نص الشغل، بنعمله مرة كمان على طول (التغيير مايستناش)
    if (syncQueued){ syncQueued = false; setTimeout(syncRun, 60); }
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
function syncErrorToast(e){
  const code = (e && e.code) || '';
  if (code === 'redirect') return;
  if (code === 'offline') return toast('من غير نت — جرّب لما النت يرجع');
  if (code === 'scope') return toast('جوجل رجّع توكن من غير بيانات الحساب — لازم توكن جديد بالصلاحيات');
  if (code === 'google') return toast('الربط بجوجل محتاج توكن من الغلاف أو من نسخة الويب');
  if (code === 'badkey') return toast('مفتاح Firebase غلط');
  if (code === 'auth-off') return toast('تسجيل جوجل مش مفعّل في Firebase');
  return toast('تسجيل الدخول ماحصلش');
}

function openSyncSheet(){
  openSheet((sheet, close) => {
    const g = syncGoogle();
    const signed = !!g;
    sheet.appendChild(el('h4', { text: 'الحساب والمزامنة' }));

    if (signed){
      const acc = el('div', { class: 'list-row', id: 'syncAccount' });
      acc.innerHTML = '<span class="ic">' + ICON.cloud + '</span><span class="lbl"><b>' + esc(g.email || 'حساب جوجل') + '</b><small>' +
        esc(syncLabel()) + (state.sync.last ? ' · ' + esc(fmtWhen(state.sync.last)) : '') + '</small></span>';
      sheet.appendChild(acc);
    } else {
      const go2 = el('button', { class: 'list-row', id: 'googleSignIn' });
      go2.innerHTML = '<span class="ic">' + ICON.cloud + '</span><span class="lbl"><b>سجّل دخول بحساب جوجل</b><small>دروسك في السحابة على حسابك</small></span>';
      go2.addEventListener('click', async () => {
        close();
        try { await fbSignInGoogle(true); }
        catch (e) { syncErrorToast(e); }
      });
      sheet.appendChild(go2);
      if (syncHasAccount()){
        sheet.appendChild(el('p', { class: 'note', text: 'الجهاز لسه على حساب قديم.' }));
      }
    }

    sheet.appendChild(el('p', { class: 'note', text: syncLabel() + (syncState.extra ? ' · ' + syncState.extra : '') }));

    if (syncState.kind === 'switch'){
      const sw = el('button', { class: 'list-row', id: 'switchRow' });
      sw.innerHTML = '<span class="ic">' + ICON.layers + '</span><span class="lbl"><b>دروس الجهاز مش بتاعة الحساب ده</b><small>ارفعها ولا ابدأ من الحساب</small></span>';
      sw.addEventListener('click', () => {
        const cur = syncCreds();
        const s = syncSwitchGet() || {};
        close();
        openAccountSwitchSheet(s.prevUid || '', cur);
      });
      sheet.appendChild(sw);
    }

    const pending = syncPendingCount();
    if (signed){
      const now = el('button', { class: 'list-row', id: 'syncNow' });
      now.innerHTML = '<span class="ic">' + ICON.up + '</span><span class="lbl"><b>زامن دلوقتي</b><small>' +
        (pending ? pending + ' تغيير مستني الرفع' : 'كله متزامن') + '</small></span>';
      now.addEventListener('click', () => { close(); syncRun(); });
      sheet.appendChild(now);

      const out = el('button', { class: 'list-row', id: 'signOut' });
      out.innerHTML = '<span class="ic">' + ICON.close + '</span><span class="lbl"><b>خروج من الحساب</b><small>الدروس على الجهاز تفضل زي ما هي</small></span>';
      out.addEventListener('click', () => { close(); fbSignOut(); });
      sheet.appendChild(out);
    }

    if (syncState.kind === 'scope'){
      sheet.appendChild(el('p', { class: 'note', text: 'الغلاف لازم يرجّع id_token مع التوكن.' }));
    }
    sheet.appendChild(el('p', { class: 'note', text: 'الدروس في السحابة على حسابك، والجهاز كاش للأوفلاين.' }));
  });
}

function syncBoot(){
  window.addEventListener('online', () => { setSync('busy'); syncRun(); });
  window.addEventListener('offline', () => setSync('offline'));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && state.sync.on) syncRun();
  });
  const sw = syncSwitchGet();
  if (sw && syncCreds().uid === sw.uid) setSync('switch');
  else if (navigator.onLine === false) setSync('offline');
  else setSync(syncHasAccount() ? 'busy' : 'signin');
  setTimeout(() => syncRun(), 1200);
  // لو الصفحة رجعت من جوجل بتوكن ومفيش حساب Firebase لسه، نحوّله لحساب
  setTimeout(() => { try { fbMaybeAdoptGoogleToken(); } catch (e) {} }, 900);
}
