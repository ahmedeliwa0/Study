'use strict';
/* ============================================================
   مذاكرة — تطبيق دفتر المذاكرة
   البيانات كلها محفوظة على الجهاز نفسه (localStorage).
   ============================================================ */

const KEY = 'mzakra.v1';
const APP_VER = '1.6.3';
const AR_MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
const BG_LIST = [
  { id:'lines', name:'سطور' },
  { id:'blank', name:'صفحة بيضاء' },
  { id:'grid',  name:'مربعات' },
  { id:'dots',  name:'نقاط' },
  { id:'cream', name:'ورق مصفر' }
];
const INK_COLORS = ['#1d1d1f','#c0392b','#1f5fa8','#2f6b53','#8e44ad','#e08a00'];
// نفس الألوان بدرجات فاتحة للوضع الغامق: الرسم القديم بيتحوّل للون المقابل له
const INK_COLORS_DARK = ['#f2efe6','#ff7b72','#7fb2ff','#5ad19a','#c8a2ff','#ffc65c'];

/* ---------- helpers ---------- */
const $  = (sel, root) => (root || document).querySelector(sel);
const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);

function pad2(n){ return String(n).padStart(2, '0'); }
function todayISO(){ const d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
function fmtDate(iso){
  if (!iso) return 'من غير تاريخ';
  const p = String(iso).split('-').map(Number);
  if (p.length !== 3 || !p[0] || !p[1] || !p[2]) return 'من غير تاريخ';
  return p[2] + ' ' + AR_MONTHS[p[1] - 1] + ' ' + p[0];
}
function fmtWhen(ts){
  if (!ts) return '';
  const d = new Date(ts), now = new Date();
  const diff = (now - d) / 60000;
  if (diff < 1) return 'دلوقتي';
  if (diff < 60) return 'من ' + Math.round(diff) + ' دقيقة';
  if (diff < 60 * 24 && d.getDate() === now.getDate()) return 'النهاردة ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  return fmtDate(d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()));
}
function esc(s){
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
}
function el(tag, attrs, html){
  const n = document.createElement(tag);
  if (attrs) for (const k in attrs) {
    if (k === 'class') n.className = attrs[k];
    else if (k === 'text') n.textContent = attrs[k];
    else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), attrs[k]);
    else n.setAttribute(k, attrs[k]);
  }
  if (html != null) n.innerHTML = html;
  return n;
}

/* ---------- icons ---------- */
const ICON = {
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 12.5l5 5 10-11"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13M10 11v6M14 11v6"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>',
  cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/></svg>',
  book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5A2.5 2.5 0 016.5 3H19v15H6.5A2.5 2.5 0 004 20.5z"/><path d="M19 18v3H6.5"/></svg>',
  steps: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h10M4 12h7M4 17h4"/><path d="M16 15l3 3 4-5"/></svg>',
  note: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3.5h9l4.5 4.5v12.5H6z"/><path d="M15 3.5V8h4.5M9 12h7M9 16h5"/></svg>',
  pen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M15.5 4.5l4 4L8 20l-5 1 1-5z"/><path d="M13 7l4 4"/></svg>',
  brush: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20c3 0 3-2 5-4l7-7-4-4-7 7c-2 2-4 2-4 5"/><path d="M14 5l2-2 4 4-2 2"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.6 1.6 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.6 1.6 0 00-1.8-.3 1.6 1.6 0 00-1 1.5V21a2 2 0 11-4 0v-.1A1.6 1.6 0 008 19.4a1.6 1.6 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.6 1.6 0 00.3-1.8 1.6 1.6 0 00-1.5-1H2a2 2 0 110-4h.1A1.6 1.6 0 004.6 8a1.6 1.6 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.6 1.6 0 001.8.3H9a1.6 1.6 0 001-1.5V2a2 2 0 114 0v.1a1.6 1.6 0 001 1.5 1.6 1.6 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.6 1.6 0 00-.3 1.8V9a1.6 1.6 0 001.5 1H22a2 2 0 110 4h-.1a1.6 1.6 0 00-1.5 1z"/></svg>',
  more: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="12" cy="19" r="1.9"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  expand: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4H5v4M15 4h4v4M15 20h4v-4M9 20H5v-4"/></svg>',
  undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10h9a5 5 0 010 10H8"/><path d="M8 6l-4 4 4 4"/></svg>',
  redo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10h-9a5 5 0 000 10h5"/><path d="M16 6l4 4-4 4"/></svg>',
  eraser: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 15.5l7-7a2.2 2.2 0 013.1 0l3.9 3.9a2.2 2.2 0 010 3.1L15 19H8.5l-4-4z"/><path d="M9 19l7.5-7.5"/></svg>',
  layers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/></svg>',
  down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v12M7 11l5 5 5-5"/><path d="M4 20h16"/></svg>',
  up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20V8M7 13l5-5 5 5"/><path d="M4 4h16"/></svg>',
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2"/></svg>',
  link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13.5a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1.6 1.6"/><path d="M14 10.5a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1.6-1.6"/></svg>',
  mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0013 0M12 18v3M9 21h6"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg>',
  cloud: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M7 18.5h10.2a3.8 3.8 0 00.4-7.6A5.6 5.6 0 007 9.7a4.4 4.4 0 000 8.8z"/></svg>',
  text: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M5 6h14M12 6v13M9 19h6"/></svg>'
};

/* ---------- state ---------- */
let state = null;
let route = { name: 'list', id: null };
let saveTimer = null;

function blankState(){
  return { v: 4, prefs: { bg: 'lines', fs: 1, theme: 'light' }, lessons: [], schedule: [], scheduleUpdated: 0, tombs: {}, big: {}, sync: { on: true, last: 0, idx: {} } };
}
function normalizeAudio(a){
  a = a || {};
  a.id = a.id || uid();
  a.name = a.name || 'تسجيل صوتي';
  a.dur = a.dur || 0;
  a.at = a.at || Date.now();
  // مفتاح ثابت للتسجيل: بيخلّي إعادة الرفع تستخدم نفس الملف على درايف بدل ما تعمل نسخة تانية
  a.key = a.key || a.id;
  if (a.drive && !a.drive.id) delete a.drive;
  if (!a.data && !(a.drive && a.drive.id)) a.data = '';
  return a;
}
function normalizeHeading(h){
  h = h || {};
  h.id = h.id || uid();
  h.text = typeof h.text === 'string' ? h.text : '';
  h.done = !!h.done;
  h.sub = !!h.sub;
  h.partId = h.sub ? (h.partId || null) : null;
  return h;
}
function normalizeLesson(l){
  l = l || {};
  l.id = l.id || uid();
  l.title = typeof l.title === 'string' ? l.title : '';
  l.date = l.date || todayISO();
  l.sources = Array.isArray(l.sources) ? l.sources.map(x => ({ id: (x && x.id) || uid(), text: (x && x.text) || '' })) : [];
  l.strokes = Array.isArray(l.strokes) ? l.strokes : [];
  l.subjectId = typeof l.subjectId === 'string' ? l.subjectId : '';
  l.subjectName = typeof l.subjectName === 'string' ? l.subjectName : '';
  l.chapterId = typeof l.chapterId === 'string' ? l.chapterId : '';
  l.chapterName = typeof l.chapterName === 'string' ? l.chapterName : '';
  l.created = l.created || Date.now();
  l.updated = l.updated || l.created;

  // النسخة 1.1 كانت بتخلي كل جزء درس لوحده (عناوين وخطوات وملخص وصوت).
  // بنلمّهم كلهم في الدرس الواحد: الأجزاء تبقى أسماء بس، والعناوين الفرعية هي اللي بتتوزّع عليها.
  const oldParts = Array.isArray(l.parts) ? l.parts : [];
  const partsOwnContent = oldParts.some(p => p && Array.isArray(p.headings));
  if (partsOwnContent){
    const headings = [], steps = [], audio = [];
    let summary = '';
    oldParts.forEach((p, i) => {
      const pid = p.id || uid();
      (p.headings || []).forEach(h => {
        const nh = normalizeHeading(h);
        nh.partId = nh.sub ? pid : null;
        headings.push(nh);
      });
      (p.steps || []).forEach(s => steps.push({ id: s.id || uid(), text: s.text || '', done: !!s.done }));
      if (typeof p.summary === 'string' && p.summary.trim()){
        summary += (summary ? '\n\n' : '') + (oldParts.length > 1 ? '— ' + (p.title || ('الجزء ' + (i + 1))) + ' —\n' : '') + p.summary;
      }
      (p.audio || []).forEach(a => audio.push(normalizeAudio(a)));
    });
    l.parts = oldParts.map((p, i) => ({ id: p.id || uid(), title: p.title || ('الجزء ' + (i + 1)) }));
    l.headings = headings;
    l.steps = steps;
    l.summary = summary;
    l.audio = audio;
  } else {
    l.parts = oldParts.filter(p => p && p.id).map(p => ({ id: p.id, title: p.title || '' }));
    l.headings = (Array.isArray(l.headings) ? l.headings : []).map(normalizeHeading);
    l.steps = (Array.isArray(l.steps) ? l.steps : []).map(s => ({ id: (s && s.id) || uid(), text: (s && s.text) || '', done: !!(s && s.done) }));
    l.summary = typeof l.summary === 'string' ? l.summary : '';
    l.audio = (Array.isArray(l.audio) ? l.audio : []).filter(a => a && (a.data || (a.drive && a.drive.id))).map(normalizeAudio);
  }
  // أي عنوان فرعي بيشاور على جزء مش موجود يبقى من غير جزء
  const ids = l.parts.map(p => p.id);
  l.headings.forEach(h => { if (h.partId && ids.indexOf(h.partId) < 0) h.partId = null; });
  delete l.__migrated;
  return l;
}

function loadState(){
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return blankState();
    const s = JSON.parse(raw);
    const base = blankState();
    s.prefs = Object.assign(base.prefs, s.prefs || {});
    s.lessons = Array.isArray(s.lessons) ? s.lessons.map(normalizeLesson) : [];
    s.tombs = (s.tombs && typeof s.tombs === 'object') ? s.tombs : {};
    s.big = (s.big && typeof s.big === 'object') ? s.big : {};
    s.schedule = normalizeSchedule(s.schedule);
    s.scheduleUpdated = Number(s.scheduleUpdated) || 0;
    s.sync = Object.assign({ on: true, last: 0, idx: {} }, s.sync || {});
    if (!s.sync.idx || typeof s.sync.idx !== 'object') s.sync.idx = {};
    s.__migrated = s.v !== 4;
    s.lessons.forEach(l => { delete l.__migrated; });
    s.v = 4;
    return s;
  } catch (e) {
    return blankState();
  }
}
function persist(now){
  clearTimeout(saveTimer);
  const write = () => {
    try { localStorage.setItem(KEY, JSON.stringify(state)); flashSaved(); }
    catch (e) { toast('مش قادر أحفظ: مساحة الجهاز امتلت'); }
    if (typeof syncTouch === 'function') syncTouch();
  };
  if (now) write(); else saveTimer = setTimeout(write, 300);
}
function flashSaved(){
  const p = $('#savedPill');
  if (!p) return;
  p.classList.add('on');
  clearTimeout(flashSaved._t);
  flashSaved._t = setTimeout(() => p.classList.remove('on'), 1100);
}
function lessonById(id){ return state.lessons.find(l => l.id === id) || null; }
function touch(l){
  l.updated = Date.now();
  // الدرس والفصل مربوطين: أي تعديل في الدرس بيوصل للفصل على طول
  if (typeof syncChapterFromLesson === 'function') syncChapterFromLesson(l);
}

function progressOf(l){
  const total = (l.headings ? l.headings.length : 0) + (l.steps ? l.steps.length : 0);
  const done = (l.headings ? l.headings.filter(h => h.done).length : 0) + (l.steps ? l.steps.filter(s => s.done).length : 0);
  return { total, done, pct: total ? Math.round(done / total * 100) : 0 };
}
function partProgress(l, partId){
  const hs = l.headings.filter(h => h.partId === partId);
  return { total: hs.length, done: hs.filter(h => h.done).length };
}
function fmtDur(sec){
  sec = Math.round(sec || 0);
  const m = Math.floor(sec / 60), s = sec % 60;
  return m + ':' + String(s).padStart(2, '0');
}
function allAudio(l){
  return (l.parts || []).reduce((n, p) => n + (p.audio ? p.audio.length : 0), 0);
}

/* ---------- toast ---------- */
let toastTimer = null;
function toast(msg, action){
  const t = $('#toast');
  t.innerHTML = '';
  t.appendChild(el('span', { text: msg }));
  if (action){
    const b = el('button', { text: action.label });
    b.addEventListener('click', () => { t.classList.remove('on'); action.run(); });
    t.appendChild(b);
  }
  t.hidden = false;
  requestAnimationFrame(() => t.classList.add('on'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.classList.remove('on'); setTimeout(() => { t.hidden = true; }, 250); }, action ? 6000 : 2600);
}

/* ---------- theme ---------- */
function themeNow(){ return (state && state.prefs && state.prefs.theme) === 'dark' ? 'dark' : 'light'; }
function applyTheme(){
  const t = themeNow();
  document.documentElement.setAttribute('data-theme', t);
  const m = document.querySelector('meta[name="theme-color"]');
  if (m) m.setAttribute('content', t === 'dark' ? '#14140f' : '#f7f2e8');
}
function setTheme(t){
  state.prefs.theme = (t === 'dark') ? 'dark' : 'light';
  persist(true);
  applyPrefs();
  if (route.name === 'lesson'){
    const l = lessonById(route.id);
    if (l) setTimeout(() => paintInk(l), 40);
  }
}
function inkPalette(){ return themeNow() === 'dark' ? INK_COLORS_DARK : INK_COLORS; }
function inkFor(c){
  if (themeNow() !== 'dark') return c;
  const i = INK_COLORS.indexOf(String(c || '').toLowerCase());
  return i >= 0 ? INK_COLORS_DARK[i] : c;
}
function applyPrefs(){
  document.documentElement.style.setProperty('--fs', (17 * state.prefs.fs) + 'px');
  document.documentElement.style.setProperty('--lh', Math.round(28 * state.prefs.fs) + 'px');
  applyTheme();
}

/* ---------- routing ---------- */
function go(name, id){
  route = { name: name, id: id || null };
  render();
  const sc = $('.screen');
  if (sc) sc.scrollTop = 0;
  window.scrollTo(0, 0);
}
function render(){
  // أي وضع مفتوح بيتقفل قبل ما الشاشة تتبني من جديد:
  // الرسم (شريط الأقلام) والملخص ملء الشاشة — عشان ما يفضلوش عايمين فوق شاشة تانية
  if (drawState.on && typeof window.__closeDraw === 'function') window.__closeDraw();
  if (typeof window.__closeSumFull === 'function') window.__closeSumFull(true);
  const app = $('#app');
  app.innerHTML = '';
  if (route.name === 'lesson'){
    const l = lessonById(route.id);
    if (!l) { route = { name: 'list', id: null }; return render(); }
    renderLesson(app, l);
  } else if (route.name === 'schedule'){
    renderSchedule(app);
  } else {
    renderList(app);
  }
  applyPrefs();
}
/* ============================================================
   شاشة الدروس
   ============================================================ */
let searchQuery = '';

function topbarList(mode){
  if (mode === 'schedule'){
    const subs = state.schedule.length;
    let sDone = 0, sTotal = 0;
    state.schedule.forEach(s => { const p = subjProgress(s); sDone += p.done; sTotal += p.total; });
    const bar = el('header', { class: 'topbar' });
    bar.innerHTML =
      '<div class="grow">' +
        '<h1>مذاكرة <span class="saved-pill" id="savedPill">محفوظ</span></h1>' +
        '<div class="sub">' + (subs ? (subs + (subs === 1 ? ' مادة' : ' مواد') + ' · ' + sDone + ' من ' + sTotal + ' فصول') : 'موادك وفصولها') + '</div>' +
        '<button class="sync-chip" id="syncChip"><i></i><span>المزامنة</span></button>' +
      '</div>' +
      '<button class="icon-btn" id="gearBtn" aria-label="الإعدادات">' + ICON.gear + '</button>';
    return bar;
  }
  const total = state.lessons.length;
  let allDone = 0, allTotal = 0;
  state.lessons.forEach(l => { const p = progressOf(l); allDone += p.done; allTotal += p.total; });
  const pct = allTotal ? Math.round(allDone / allTotal * 100) : 0;
  const bar = el('header', { class: 'topbar' });
  bar.innerHTML =
    '<div class="grow">' +
      '<h1>مذاكرة <span class="saved-pill" id="savedPill">محفوظ</span></h1>' +
      '<div class="sub">' + (total ? (total + (total === 1 ? ' درس' : ' دروس') + ' · ' + pct + '٪ مكتمل') : 'دفترك بطريقتك') + '</div>' +
      '<button class="sync-chip" id="syncChip"><i></i><span>المزامنة</span></button>' +
    '</div>' +
    '<button class="icon-btn" id="gearBtn" aria-label="الإعدادات">' + ICON.gear + '</button>';
  return bar;
}

function lessonCard(l){
  const p = progressOf(l);
  const card = el('button', { class: 'card', 'data-id': l.id });
  const done = p.total > 0 && p.done === p.total;
  const hasSummary = !!(l.summary && l.summary.trim());
  card.innerHTML =
    (done ? '<span class="done-badge">خلص</span>' : '') +
    '<div class="card-top"><h2>' + esc(l.title || 'درس من غير عنوان') + '</h2></div>' +
    '<div class="when">' + ICON.cal + '<span>' + esc(fmtDate(l.date)) + '</span>' +
      (l.parts.length > 1 ? '<span class="tag">' + l.parts.length + ' أجزاء</span>' : '') +
    '</div>' +
    (p.total ? '<div class="bar"><i style="width:' + p.pct + '%"></i></div>' : '') +
    '<div class="card-foot">' +
      '<span>' + (p.total ? p.done + ' من ' + p.total + ' خلصوا' : 'لسه فاضي') + '</span>' +
      '<span class="dot"></span>' +
      '<span>' + (l.sources.length ? l.sources.length + ' مصدر' : 'من غير مصادر') + '</span>' +
      '<span class="marks" style="margin-inline-start:auto">' +
        ((l.audio && l.audio.length) ? ICON.mic : '') + (l.strokes.length ? ICON.pen : '') + (hasSummary ? ICON.note : '') +
      '</span>' +
    '</div>';
  card.addEventListener('click', () => go('lesson', l.id));
  return card;
}

function renderList(app){
  app.appendChild(topbarList());

  const main = el('main', { class: 'screen' });
  const wrap = el('div', { class: 'wrap' });
  wrap.appendChild(tabsBar('list'));

  if (state.lessons.length){
    const search = el('div', { class: 'search' });
    search.innerHTML = ICON.search;
    const inp = el('input', { type: 'search', placeholder: 'دوّر على درس…', value: searchQuery });
    inp.addEventListener('input', () => { searchQuery = inp.value; paintCards(); });
    search.appendChild(inp);
    wrap.appendChild(search);
  }

  const cards = el('div', { class: 'cards', id: 'cards' });
  wrap.appendChild(cards);
  main.appendChild(wrap);
  app.appendChild(main);

  function paintCards(){
    const q = searchQuery.trim().toLowerCase();
    const list = state.lessons
      .slice()
      .sort((a, b) => String(b.date).localeCompare(String(a.date)) || b.updated - a.updated)
      .filter(l => !q || (l.title || '').toLowerCase().includes(q) || l.summary.toLowerCase().includes(q) ||
        l.headings.some(h => (h.text || '').toLowerCase().includes(q)) ||
        l.steps.some(s => (s.text || '').toLowerCase().includes(q)));
    cards.innerHTML = '';
    if (!list.length && q){
      cards.appendChild(el('div', { class: 'empty' },
        '<div class="art">' + ICON.search + '</div><h3>مفيش درس بالاسم ده</h3><p>جرّب كلمة تانية.</p>'));
      return;
    }
    if (!list.length){
      const em = el('div', { class: 'empty' });
      em.innerHTML =
        '<div class="art">' + ICON.book + '</div>' +
        '<h3>ابدأ أول درس</h3>' +
        '<p>عنوان، خطوات، وملخص — في درس واحد.</p>' +
        '<div class="cta"><button class="btn primary" id="newFirst">' + ICON.plus + ' درس جديد</button>' +
        '<button class="btn ghost" id="demoBtn">شوف مثال</button></div>';
      cards.appendChild(em);
      $('#newFirst', em).addEventListener('click', () => newLesson());
      $('#demoBtn', em).addEventListener('click', () => createDemoLesson());
      return;
    }
    list.forEach(l => cards.appendChild(lessonCard(l)));
  }

  paintCards();

  const fab = el('button', { class: 'fab', id: 'newLesson' });
  fab.innerHTML = ICON.plus + '<span>درس جديد</span>';
  fab.addEventListener('click', () => newLesson());
  app.appendChild(fab);

  $('#gearBtn', app).addEventListener('click', openSettings);
  const chip = $('#syncChip', app);
  if (chip) chip.addEventListener('click', openSyncSheet);
  paintSyncChip();
}

function newLesson(){
  const l = normalizeLesson({
    id: uid(),
    title: '',
    date: todayISO(),
    sources: [],
    parts: [],
    headings: [{ id: uid(), text: '', done: false, sub: false, partId: null }],
    steps: [],
    summary: '',
    audio: [],
    strokes: [],
    created: Date.now(),
    updated: Date.now()
  });
  state.lessons.unshift(l);
  persist(true);
  go('lesson', l.id);
  setTimeout(() => { const t = $('#titleInput'); if (t) t.focus(); }, 120);
}

function createDemoLesson(){
  const p1 = uid(), p2 = uid();
  const l = normalizeLesson({
    id: uid(),
    title: 'مثال: قانون أوم',
    date: todayISO(),
    sources: [
      { id: uid(), text: 'الكتاب — فصل الكهربية، صفحة ٤٥' },
      { id: uid(), text: 'ملزمة المحاضرة الرابعة' }
    ],
    parts: [{ id: p1, title: 'التعريفات' }, { id: p2, title: 'المسائل' }],
    headings: [
      { id: uid(), text: 'المقاومة الكهربية', done: false, sub: false, partId: null },
      { id: uid(), text: 'تعريف المقاومة ووحدة قياسها', done: false, sub: true, partId: p1 },
      { id: uid(), text: 'قانون أوم', done: false, sub: false, partId: null },
      { id: uid(), text: 'العلاقة بين الجهد والتيار', done: false, sub: true, partId: p1 },
      { id: uid(), text: 'المقاومات على التوالي والتوازي', done: false, sub: false, partId: null },
      { id: uid(), text: 'مسألة: مقاومتان على التوالي', done: false, sub: true, partId: p2 },
      { id: uid(), text: 'مسألة: مقاومتان على التوازي', done: false, sub: true, partId: p2 }
    ],
    steps: [
      { id: uid(), text: 'أقرا العنوان مرة وأكتب اللي فاكره من الأول', done: false },
      { id: uid(), text: 'أفكك العنوان لعناصره وأسأل نفسي: إيه اللي محتاجه عشان أفهمه؟', done: false },
      { id: uid(), text: 'أحل مسألتين على القانون وأقفل الكتاب وأعيدهم', done: false }
    ],
    summary: 'المقاومة هي معارضة المادة لمرور التيار، ووحدة قياسها الأوم. قانون أوم: الجهد = التيار × المقاومة.',
    audio: [],
    strokes: [],
    created: Date.now(),
    updated: Date.now()
  });
  state.lessons.unshift(l);
  persist(true);
  go('lesson', l.id);
  toast('ده مثال — عدّل فيه أو امسحه');
}
/* ============================================================
   شاشة الدرس
   ============================================================ */
function autosize(ta){
  ta.style.height = 'auto';
  ta.style.height = Math.max(ta.scrollHeight, 26) + 'px';
}
function autosizeAll(root){
  $$('textarea.txt, textarea#titleInput, textarea#summaryInput', root).forEach(autosize);
}

function blockHead(iconSvg, title, countId, extra){
  const head = el('div', { class: 'block-head' });
  head.innerHTML =
    '<span class="ic">' + iconSvg + '</span>' +
    '<h3>' + title + '</h3>' +
    (extra || '') +
    '<span class="count" id="' + countId + '"></span>';
  return head;
}

function sumWords(l){
  return l.summary && l.summary.trim() ? (l.summary.trim().split(/\s+/).length + ' كلمة') : '';
}
function paintSumCount(l){
  const t = sumWords(l);
  const a = $('#sumCount');
  const b = $('#sumFullCount');
  if (a) a.textContent = t;
  if (b) b.textContent = t;
}

function renderLesson(app, l){
  if (route.partFilter && !l.parts.some(p => p.id === route.partFilter)) route.partFilter = null;
  const filter = route.partFilter || null;

  const bar = el('header', { class: 'topbar' });
  bar.innerHTML =
    '<button class="icon-btn" id="backBtn" aria-label="رجوع">' + ICON.back + '</button>' +
    '<div class="grow"><h1 id="barTitle">' + esc(l.title || 'درس جديد') + '</h1>' +
      '<div class="sub" id="barSub"></div></div>' +
    '<span class="saved-pill" id="savedPill">محفوظ</span>' +
    '<button class="icon-btn" id="menuBtn" aria-label="خيارات">' + ICON.more + '</button>';
  app.appendChild(bar);

  const partsBar = el('div', { class: 'parts', id: 'partsBar' });
  app.appendChild(partsBar);

  const main = el('main', { class: 'screen', id: 'scroller' });
  const page = el('div', { class: 'page', id: 'page' });
  const paper = el('div', { class: 'paper-wrap', id: 'paper' });

  /* ---- العنوان والتاريخ ---- */
  const head = el('div', { class: 'lesson-head' });
  const title = el('textarea', { class: 'title-input', id: 'titleInput', rows: '1', placeholder: 'عنوان الدرس' });
  title.value = l.title;
  title.addEventListener('input', () => {
    l.title = title.value; touch(l); persist();
    $('#barTitle').textContent = l.title || 'درس جديد';
    autosize(title);
  });
  title.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); title.blur(); } });
  head.appendChild(title);

  const meta = el('div', { class: 'meta-row' });
  const dateChip = el('label', { class: 'chip date' });
  dateChip.innerHTML = ICON.cal + '<span id="datePretty">' + esc(fmtDate(l.date)) + '</span>';
  const dateInput = el('input', { type: 'date', id: 'dateInput', class: 'ghost-date', 'aria-label': 'تاريخ الدرس' });
  dateInput.value = l.date || todayISO();
  dateInput.addEventListener('change', () => {
    l.date = dateInput.value || todayISO(); touch(l); persist(true);
    const pretty = $('#datePretty', dateChip);
    if (pretty) pretty.textContent = fmtDate(l.date);
    refreshCounts();
  });
  dateChip.appendChild(dateInput);
  dateChip.addEventListener('click', () => { try { dateInput.showPicker && dateInput.showPicker(); } catch (e) {} });
  meta.appendChild(dateChip);
  const subjInp = el('input', { class: 'chip-field', id: 'subjInput', placeholder: 'المادة' });
  subjInp.value = l.subjectName || '';
  subjInp.addEventListener('input', () => { l.subjectName = subjInp.value; touch(l); persist(); syncLinkedNames(l); });
  const chapInp = el('input', { class: 'chip-field', id: 'chapInput', placeholder: 'الفصل' });
  chapInp.value = l.chapterName || '';
  chapInp.addEventListener('input', () => { l.chapterName = chapInp.value; touch(l); persist(); syncLinkedNames(l); });
  head.appendChild(meta);
  // اسم المادة والفصل في سطر لوحدهم عشان يبقى فيه مساحة للكتابة
  const meta2 = el('div', { class: 'meta-row' });
  const subjWrap = el('label', { class: 'les-field' });
  subjWrap.appendChild(el('span', { text: 'المادة' }));
  subjWrap.appendChild(subjInp);
  const chapWrap = el('label', { class: 'les-field' });
  chapWrap.appendChild(el('span', { text: 'الفصل' }));
  chapWrap.appendChild(chapInp);
  meta2.appendChild(subjWrap);
  meta2.appendChild(chapWrap);
  head.appendChild(meta2);
  paper.appendChild(head);

  /* ---- المصادر ---- */
  const srcBlock = el('section', { class: 'block' });
  srcBlock.appendChild(blockHead(ICON.link, 'المصادر', 'srcCount'));
  const srcRows = el('div', { class: 'rows', id: 'srcRows' });
  srcBlock.appendChild(srcRows);
  paper.appendChild(srcBlock);

  /* ---- العناوين ---- */
  const hBlock = el('section', { class: 'block' });
  hBlock.appendChild(blockHead(ICON.book, 'العناوين', 'hCount'));
  const hRows = el('div', { class: 'rows', id: 'hRows' });
  hBlock.appendChild(hRows);
  paper.appendChild(hBlock);

  /* ---- الخطوات ---- */
  const sBlock = el('section', { class: 'block' });
  sBlock.appendChild(blockHead(ICON.steps, 'الخطوات', 'sCount'));
  const sRows = el('div', { class: 'rows', id: 'sRows' });
  sBlock.appendChild(sRows);
  paper.appendChild(sBlock);

  /* ---- الملخص + الصوت ---- */
  const sumBlock = el('section', { class: 'block', id: 'sumBlock' });
  const sumHead = blockHead(ICON.note, 'الملخص', 'sumCount');
  const sumExpand = el('button', { class: 'mini', id: 'sumExpand', 'aria-label': 'الملخص ملء الشاشة', title: 'ملء الشاشة' }, ICON.expand);
  sumExpand.addEventListener('click', () => openSumFull(l));
  sumHead.insertBefore(sumExpand, $('#sumCount', sumHead));
  sumBlock.appendChild(sumHead);
  const sumWrap = el('div', { class: 'summary bg-' + state.prefs.bg, id: 'sumPaper' });
  const sum = el('textarea', { id: 'summaryInput', placeholder: 'الملخص' });
  sum.value = l.summary;
  sum.addEventListener('input', () => {
    l.summary = sum.value; touch(l); persist();
    autosize(sum);
    paintSumCount(l);
    if (typeof scheduleInk === 'function') scheduleInk();
  });
  sumWrap.appendChild(sum);
  sumBlock.appendChild(sumWrap);
  const audioBox = el('div', { class: 'audio' });
  sumBlock.appendChild(audioBox);
  paper.appendChild(sumBlock);

  const foot = el('div', { class: 'lesson-foot', id: 'lessonFoot' });
  paper.appendChild(foot);

  page.appendChild(paper);
  main.appendChild(page);
  app.appendChild(main);


  /* ---- الشريط السفلي ---- */
  const dock = el('div', { class: 'dock' });
  const drawBtn = el('button', { class: 'btn', id: 'drawBtn' });
  drawBtn.innerHTML = ICON.pen + '<span>رسم</span>';
  drawBtn.addEventListener('click', () => openDraw(l));
  const bgBtn = el('button', { class: 'btn', id: 'bgBtn' });
  bgBtn.innerHTML = ICON.layers + '<span>الخلفية</span>';
  bgBtn.addEventListener('click', () => openBackgroundSheet(l));
  const sumBtn = el('button', { class: 'btn', id: 'sumBtn' });
  sumBtn.innerHTML = ICON.note + '<span>الملخص</span>';
  sumBtn.addEventListener('click', () => openSumFull(l));
  dock.appendChild(drawBtn); dock.appendChild(bgBtn); dock.appendChild(sumBtn);
  app.appendChild(dock);

  /* ---- الأجزاء (فلتر على العناوين الفرعية) ---- */
  function paintParts(){
    partsBar.innerHTML = '';
    const allChip = el('button', { class: 'pchip' + (!filter ? ' on' : '') });
    allChip.innerHTML = '<span>كل الدرس</span>';
    allChip.addEventListener('click', () => { route.partFilter = null; render(); });
    partsBar.appendChild(allChip);

    l.parts.forEach((p, i) => {
      const active = p.id === filter;
      const pp = partProgress(l, p.id);
      const chip = el('button', { class: 'pchip' + (active ? ' on' : '') });
      chip.innerHTML = '<span>' + esc(p.title || ('الجزء ' + (i + 1))) + '</span>' +
        '<i class="pcount">' + pp.done + '/' + pp.total + '</i>' +
        (active ? '<i class="px" data-act="edit" aria-label="غيّر الاسم">' + ICON.pen + '</i>' : '');
      chip.addEventListener('click', e => {
        if (e.target.closest('[data-act="edit"]')){ e.stopPropagation(); renamePart(p); return; }
        route.partFilter = active ? null : p.id;
        render();
      });
      partsBar.appendChild(chip);
    });

    const add = el('button', { class: 'pchip add', id: 'addPart' });
    add.innerHTML = ICON.plus + '<span>جزء</span>';
    add.addEventListener('click', () => {
      const np = { id: uid(), title: 'الجزء ' + (l.parts.length + 1) };
      l.parts.push(np); touch(l); persist(true);
      renamePart(np);
      route.partFilter = np.id;
      render();
    });
    partsBar.appendChild(add);
  }

  function renamePart(p){
    let name = null;
    try { name = window.prompt('اسم الجزء', p.title || ''); } catch (e) { name = null; }
    if (name == null) return;
    p.title = name.trim() || p.title;
    touch(l); persist(true);
    render();
  }

  /* ---- الصفوف ---- */
  function paintSources(){
    srcRows.innerHTML = '';
    l.sources.forEach(s => srcRows.appendChild(sourceRow(l, s, paintSources)));
    const add = el('button', { class: 'add-row', id: 'addSource' });
    add.innerHTML = ICON.plus + '<span>مصدر</span>';
    add.addEventListener('click', () => {
      const s = { id: uid(), text: '' };
      l.sources.push(s); touch(l); persist(); paintSources();
      focusRow(s.id);
    });
    srcRows.appendChild(add);
    autosizeAll(srcRows);
    refreshCounts();
  }

  function paintHeadings(){
    hRows.innerHTML = '';
    const list = visibleHeadings();
    if (!list.length){
      const empty = el('div', { class: 'rows-empty', text: 'مفيش عناوين في الجزء ده' });
      hRows.appendChild(empty);
    }
    list.forEach(h => hRows.appendChild(headingRow(l, h, paintHeadings)));
    const addMain = el('button', { class: 'add-row', id: 'addMain' });
    addMain.innerHTML = ICON.plus + '<span>عنوان رئيسي</span>';
    addMain.addEventListener('click', () => {
      const h = { id: uid(), text: '', done: false, sub: false, partId: null };
      l.headings.push(h); touch(l); persist(); paintHeadings();
      focusRow(h.id);
    });
    hRows.appendChild(addMain);
    autosizeAll(hRows);
    refreshCounts();
  }

  function visibleHeadings(){
    if (!filter) return l.headings;
    const groups = [];
    l.headings.forEach(h => {
      if (!h.sub) groups.push({ main: h, subs: [] });
      else if (groups.length) groups[groups.length - 1].subs.push(h);
    });
    const out = [];
    groups.forEach(g => {
      const subs = g.subs.filter(s => s.partId === filter);
      if (!g.subs.length || subs.length){ out.push(g.main); subs.forEach(s => out.push(s)); }
    });
    return out;
  }

  function paintSteps(){
    sRows.innerHTML = '';
    l.steps.forEach((s, i) => sRows.appendChild(stepRow(l, s, i, paintSteps)));
    const addStep = el('button', { class: 'add-row', id: 'addStep' });
    addStep.innerHTML = ICON.plus + '<span>خطوة</span>';
    addStep.addEventListener('click', () => {
      const s = { id: uid(), text: '', done: false };
      l.steps.push(s); touch(l); persist(); paintSteps();
      focusRow(s.id);
    });
    sRows.appendChild(addStep);
    autosizeAll(sRows);
    refreshCounts();
  }

  function paintAudio(){
    window.__audioRepaint = paintAudio;
    audioBox.innerHTML = '';
    const head2 = el('div', { class: 'audio-head' });
    const recBtn = el('button', { class: 'btn rec', id: 'recBtn' });
    recBtn.innerHTML = '<span class="dot-rec"></span> تسجيل صوتي';
    recBtn.addEventListener('click', () => {
      if (recState){ try { recState.mr.stop(); } catch (e) {} return; }
      startRec(l, paintAudio);
    });
    const fileBtn = el('button', { class: 'btn ghost', id: 'audioFileBtn' });
    fileBtn.innerHTML = ICON.up + '<span>ملف صوتي</span>';
    fileBtn.addEventListener('click', () => addAudioFile(l, paintAudio));
    head2.appendChild(recBtn); head2.appendChild(fileBtn);
    audioBox.appendChild(head2);
    // إدارة درايف مكانها الإعدادات (شاشة «جوجل درايف»)؛ هنا بنورّي حالة كل تسجيل بس

    if (l.audio.length){
      const list = el('div', { class: 'recs' });
      l.audio.forEach(a => {
        const row = el('div', { class: 'rec' });
        const top = el('div', { class: 'rec-top' });
        const onDrive = !!(a.drive && a.drive.id);
        let badge = '';
        if (onDrive) badge = '<i class="rec-badge ok">' + ICON.cloud + '<span>على درايف</span></i>';
        else if (a.data){
          const err = (a.up && a.up.err) || (driveNote.kind === 'offline' ? 'offline' : (driveNote.kind === 'auth' ? 'auth' : ''));
          if (driveRunning) badge = '<i class="rec-badge busy">بيترفع…</i>';
          else if (err === 'offline') badge = '<i class="rec-badge warn">هيترفع لما النت يرجع</i>';
          else if (err === 'auth' || err === 'noconf') badge = '<i class="rec-badge warn">محتاج دخول جوجل</i>';
          else if (err) badge = '<i class="rec-badge warn">لسه على الجهاز</i>';
          else if (driveLinked()) badge = '<i class="rec-badge">مستني الرفع</i>';
        }
        top.innerHTML = '<b>' + esc(a.name || 'تسجيل') + '</b>' +
          '<small>' + (a.dur ? fmtDur(a.dur) + ' · ' : '') + esc(fmtWhen(a.at)) + '</small>' + badge;
        const del = el('button', { class: 'mini', 'aria-label': 'امسح التسجيل' }, ICON.trash);
        del.addEventListener('click', () => {
          const idx = l.audio.indexOf(a);
          l.audio.splice(idx, 1); touch(l); persist(true); paintAudio();
          toast('اتمسح التسجيل', { label: 'تراجع', run: () => { l.audio.splice(idx, 0, a); touch(l); persist(true); paintAudio(); } });
        });
        top.appendChild(del);
        row.appendChild(top);

        if (a.data){
          row.appendChild(el('audio', { controls: 'controls', preload: 'none', src: a.data }));
          if (a.up && a.up.err && driveLinked()){
            const retry = el('button', { class: 'rec-retry', type: 'button', text: 'جرّب الرفع تاني' });
            retry.addEventListener('click', () => { a.up = { tries: 0 }; driveRunQueue(true); });
            row.appendChild(retry);
          }
        } else if (onDrive){
          const au = el('audio', { preload: 'none' });
          au.controls = 'controls';
          au.style.display = 'none';
          const playBtn = el('button', { class: 'rec-play', type: 'button' });
          playBtn.innerHTML = ICON.play + '<span>شغّل من درايف</span>';
          playBtn.addEventListener('click', async () => {
            const ok = await drivePlay(a, au, playBtn);
            if (ok){ au.style.display = ''; playBtn.style.display = 'none'; }
          });
          row.appendChild(playBtn);
          row.appendChild(au);
        }
        list.appendChild(row);
      });
      audioBox.appendChild(list);
    }
  }

  paintParts();
  paintSources();
  paintHeadings();
  paintSteps();
  paintAudio();
  refreshCounts();
  autosize(sum);
  /* ---- ترحيل رسم 1.5 ----
     الرسم في 1.5 كان بيتحفظ بإحداثيات الصفحة كلها (ومفيش inkW)، والرسم في 1.4+
     بإحداثيات ورقة الملخص (ومعاه inkW). فمرة واحدة بنزحزح الرسومات القديمة
     مسافة الورقة جوه الصفحة: اللي كان فوق الملخص يقعد مكانه بالظبط، واللي كان
     برة الورقة يفضل مخزّن زي ما هو بس مش بيبان (الورقة بتقصه).
     لازم بعد ما الصفحة تترسم كلها (العناوين والخطوات والملخص) عشان مكان الورقة يبقى نهائي. */
  function migratePageInk(){
    if (!l.strokes || !l.strokes.length || Number(l.inkW)) return;
    const host = $('#sumPaper');
    if (!host) return;
    const pb = page.getBoundingClientRect(), sb = host.getBoundingClientRect();
    if (!pb.width || !sb.width) return;
    const dx = sb.left - pb.left, dy = sb.top - pb.top;
    l.strokes.forEach(st => {
      if (!st || !Array.isArray(st.p)) return;
      for (let i = 0; i < st.p.length; i += 2){ st.p[i] -= dx; st.p[i + 1] -= dy; }
    });
    l.inkW = Math.round(sb.width);
    touch(l); persist(true);
  }

  requestAnimationFrame(() => {
    autosize(title); autosizeAll(paper);
    migratePageInk();
    paintInk(l);
  });

  $('#backBtn', bar).addEventListener('click', () => go('list'));
  $('#menuBtn', bar).addEventListener('click', () => openLessonMenu(l));

  function refreshCounts(){
    const p = progressOf(l);
    const hc = $('#hCount'), sc = $('#sCount'), sm = $('#sumCount'), sub = $('#barSub'), ft = $('#lessonFoot'), srcc = $('#srcCount');
    if (hc) hc.textContent = l.headings.length ? (l.headings.filter(h => h.done).length + ' من ' + l.headings.length) : '';
    if (sc) sc.textContent = l.steps.length ? (l.steps.filter(s => s.done).length + ' من ' + l.steps.length) : '';
    if (sm) sm.textContent = l.summary.trim() ? (l.summary.trim().split(/\s+/).length + ' كلمة') : '';
    if (srcc) srcc.textContent = l.sources.length ? String(l.sources.length) : '';
    if (sub) sub.textContent = fmtDate(l.date) + ' · ' + p.pct + '٪ خلص';
    if (ft) ft.textContent = 'الإصدار ' + APP_VER;
  }
  window.__refreshCounts = refreshCounts;
}

function focusRow(id){
  const row = $('.row[data-id="' + id + '"]');
  if (!row) return;
  const ta = $('.txt', row);
  if (ta){ ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
}

function sourceRow(l, s, repaint){
  const row = el('div', { class: 'row', 'data-id': s.id });
  const ic = el('span', { class: 'num src-ic' }, ICON.link);
  const ta = el('textarea', { class: 'txt', rows: '1', placeholder: 'مصدر' });
  ta.value = s.text;
  const acts = el('div', { class: 'acts' });
  const del = el('button', { class: 'mini', 'aria-label': 'امسح' }, ICON.trash);
  del.addEventListener('click', () => {
    const idx = l.sources.indexOf(s);
    if (idx < 0) return;
    l.sources.splice(idx, 1); touch(l); persist(); repaint();
    toast('اتمسح المصدر', { label: 'تراجع', run: () => { l.sources.splice(idx, 0, s); touch(l); persist(); repaint(); } });
  });
  acts.appendChild(del);
  ta.addEventListener('input', () => { s.text = ta.value; touch(l); persist(); autosize(ta); });
  ta.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey){
      e.preventDefault();
      const idx = l.sources.indexOf(s);
      const ns = { id: uid(), text: '' };
      l.sources.splice(idx + 1, 0, ns); touch(l); persist(); repaint();
      focusRow(ns.id);
    }
  });
  row.appendChild(ic); row.appendChild(ta); row.appendChild(acts);
  requestAnimationFrame(() => autosize(ta));
  return row;
}

function partName(l, id){
  const p = l.parts.find(x => x.id === id);
  return p ? (p.title || 'جزء') : '';
}

function headingRow(l, h, repaint){
  const row = el('div', { class: 'row' + (h.sub ? ' sub' : '') + (h.done ? ' done' : ''), 'data-id': h.id });
  const chk = el('button', { class: 'check' + (h.done ? ' on' : ''), 'aria-label': 'خلص' }, ICON.check);
  const ta = el('textarea', { class: 'txt', rows: '1', placeholder: h.sub ? 'عنوان فرعي' : 'عنوان رئيسي' });
  ta.value = h.text;
  const acts = el('div', { class: 'acts' });

  if (h.sub && l.parts.length){
    const chip = el('button', { class: 'ptag' + (h.partId ? ' on' : ''), text: h.partId ? partName(l, h.partId) : 'بدون جزء' });
    chip.addEventListener('click', () => {
      const idx = l.parts.findIndex(p => p.id === h.partId);
      const next = idx + 1 >= l.parts.length ? null : l.parts[idx + 1].id;
      h.partId = next; touch(l); persist(true); repaint();
      if (next) toast('بقى في ' + partName(l, next));
    });
    acts.appendChild(chip);
  }

  if (!h.sub){
    const b = el('button', { class: 'mini', 'data-act': 'sub', 'aria-label': 'أضف فرعي' }, ICON.plus);
    b.addEventListener('click', () => {
      const idx = l.headings.indexOf(h);
      let at = idx + 1;
      while (at < l.headings.length && l.headings[at].sub) at++;
      const nh = { id: uid(), text: '', done: false, sub: true, partId: route.partFilter || null };
      l.headings.splice(at, 0, nh); touch(l); persist(); repaint();
      focusRow(nh.id);
    });
    acts.appendChild(b);
  }

  const del = el('button', { class: 'mini', 'data-act': 'del', 'aria-label': 'امسح' }, ICON.trash);
  del.addEventListener('click', () => {
    const idx = l.headings.indexOf(h);
    if (idx < 0) return;
    const removed = [h];
    if (!h.sub){
      let j = idx + 1;
      while (j < l.headings.length && l.headings[j].sub){ removed.push(l.headings[j]); j++; }
    }
    l.headings.splice(idx, removed.length);
    touch(l); persist(); repaint();
    toast(removed.length > 1 ? 'اتمسح عنوان و' + (removed.length - 1) + ' فرعي' : 'اتمسح العنوان', {
      label: 'تراجع',
      run: () => { l.headings.splice(idx, 0, ...removed); touch(l); persist(); repaint(); }
    });
  });
  acts.appendChild(del);

  chk.addEventListener('click', () => {
    h.done = !h.done;
    chk.classList.toggle('on', h.done);
    row.classList.toggle('done', h.done);
    touch(l); persist();
    if (window.__refreshCounts) window.__refreshCounts();
  });
  ta.addEventListener('input', () => { h.text = ta.value; touch(l); persist(); autosize(ta); });
  ta.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey){
      e.preventDefault();
      const idx = l.headings.indexOf(h);
      const nh = { id: uid(), text: '', done: false, sub: h.sub, partId: h.sub ? (route.partFilter || null) : null };
      l.headings.splice(idx + 1, 0, nh); touch(l); persist(); repaint();
      focusRow(nh.id);
    }
    if (e.key === 'Backspace' && !ta.value){
      e.preventDefault();
      del.click();
    }
  });
  ta.addEventListener('focus', () => { if (ta.value === '') autosize(ta); });

  row.appendChild(chk); row.appendChild(ta); row.appendChild(acts);
  requestAnimationFrame(() => autosize(ta));
  return row;
}

function stepRow(l, s, i, repaint){
  const row = el('div', { class: 'row' + (s.done ? ' done' : ''), 'data-id': s.id });
  const num = el('span', { class: 'num', text: String(i + 1) });
  const chk = el('button', { class: 'check' + (s.done ? ' on' : ''), 'aria-label': 'خلصت' }, ICON.check);
  const ta = el('textarea', { class: 'txt', rows: '1', placeholder: 'خطوة' });
  ta.value = s.text;
  const acts = el('div', { class: 'acts' });
  const del = el('button', { class: 'mini', 'aria-label': 'امسح' }, ICON.trash);
  del.addEventListener('click', () => {
    const idx = l.steps.indexOf(s);
    if (idx < 0) return;
    l.steps.splice(idx, 1); touch(l); persist(); repaint();
    toast('اتمسحت الخطوة', { label: 'تراجع', run: () => { l.steps.splice(idx, 0, s); touch(l); persist(); repaint(); } });
  });
  acts.appendChild(del);

  chk.addEventListener('click', () => {
    s.done = !s.done;
    chk.classList.toggle('on', s.done);
    row.classList.toggle('done', s.done);
    touch(l); persist();
    if (window.__refreshCounts) window.__refreshCounts();
  });
  ta.addEventListener('input', () => { s.text = ta.value; touch(l); persist(); autosize(ta); });
  ta.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey){
      e.preventDefault();
      const idx = l.steps.indexOf(s);
      const ns = { id: uid(), text: '', done: false };
      l.steps.splice(idx + 1, 0, ns); touch(l); persist(); repaint();
      focusRow(ns.id);
    }
    if (e.key === 'Backspace' && !ta.value){
      e.preventDefault();
      del.click();
    }
  });

  row.appendChild(num); row.appendChild(chk); row.appendChild(ta); row.appendChild(acts);
  requestAnimationFrame(() => autosize(ta));
  return row;
}
/* ============================================================
   الرسم جوه الملخص
   ============================================================ */
const drawState = { on: false, color: inkPalette()[0], size: 3, erasing: false, lesson: null };

function inkHost(){ return $('#sumPaper'); }

function ensureInk(l){
  const host = inkHost();
  if (!host) return null;
  let c = $('#ink');
  if (!c) c = el('canvas', { id: 'ink' });
  if (c.parentNode !== host) host.appendChild(c);
  return c;
}

/* الرسم محفوظ بإحداثيات ورقة الملخص وقت الرسم (l.inkW = عرض الورقة ساعتها)،
   فلو الورقة اتوسّعت (ملء الشاشة) أو اتضيّقت، الرسم يتحجّم معاها. */
function inkScale(l, w){
  const base = Number(l && l.inkW) || 0;
  return (base > 0 && w > 0) ? (w / base) : 1;
}

function paintInk(l){
  const host = inkHost();
  const c = ensureInk(l);
  if (!host || !c) return;
  const w = host.clientWidth || 1;
  // الكانفس نفسه بيدخل في scrollHeight بتاع الورقة، فبنشيله وانت بتقيس:
  // من غير كده الارتفاع بيكبر مع كل رسم ومش بيرجع يصغر بعد ما تقفل ملء الشاشة.
  const prevDisplay = c.style.display;
  c.style.display = 'none';
  const h = Math.max(host.scrollHeight, host.clientHeight, 1);
  c.style.display = prevDisplay;
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  const s = inkScale(l, w);
  c.width = Math.round(w * dpr);
  c.height = Math.round(h * dpr);
  c.style.width = w + 'px';
  c.style.height = h + 'px';
  const ctx = c.getContext('2d');
  ctx.setTransform(dpr * s, 0, 0, dpr * s, 0, 0);
  ctx.clearRect(0, 0, w / s, h / s);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  (l.strokes || []).forEach(st => paintStroke(ctx, st, 1 / s));
}

function paintStroke(ctx, s, k){
  k = k || 1;
  if (!s || !Array.isArray(s.p) || !s.p.length) return;
  if (s.p.length === 2){
    ctx.beginPath();
    ctx.arc(s.p[0], s.p[1], Math.max(s.w * k / 2, 0.6), 0, Math.PI * 2);
    ctx.fillStyle = inkFor(s.c);
    ctx.fill();
    return;
  }
  ctx.beginPath();
  ctx.strokeStyle = inkFor(s.c);
  ctx.lineWidth = s.w * k;
  ctx.moveTo(s.p[0], s.p[1]);
  for (let i = 2; i < s.p.length; i += 2) ctx.lineTo(s.p[i], s.p[i + 1]);
  ctx.stroke();
}

function openDraw(l){
  const host = inkHost();
  const c = ensureInk(l);
  if (!host || !c) return;
  // لو فيه شريط أقلام قديم عايم (بعد تنقّل غريب) نشيله قبل ما نفتح واحد جديد
  $$('.draw-tools').forEach(t => t.remove());
  drawState.on = true;
  drawState.lesson = l;
  drawState.erasing = false;
  const undo = [];
  const redo = [];
  let cur = null;
  let last = null;

  const width = host.clientWidth || 1;
  const k = inkScale(l, width);
  if (!Number(l.inkW)) l.inkW = width;

  host.classList.add('drawing');
  document.body.classList.add('is-drawing');
  paintInk(l);
  c.classList.add('active');
  // لو ورقة الملخص مش باينة في الشاشة، نقرّبها عشان تشوف مكان الرسم
  const r0 = host.getBoundingClientRect();
  if (r0.bottom < 120 || r0.top > window.innerHeight - 120){
    try { host.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { host.scrollIntoView(); }
  }

  const pr0 = () => host.getBoundingClientRect();
  const toPage = e => {
    const r = pr0();
    return [(e.clientX - r.left) / k, (e.clientY - r.top) / k];
  };

  const tools = el('div', { class: 'draw-tools', id: 'drawTools' });
  const sw = el('div', { class: 'sw' });
  inkPalette().forEach((col, i) => {
    const b = el('button', { class: 'swatch' + (i === 0 ? ' on' : ''), 'data-c': col });
    b.style.background = col;
    b.addEventListener('click', () => {
      drawState.color = col; drawState.erasing = false;
      $$('.swatch', sw).forEach(x => x.classList.toggle('on', x === b));
      eraserBtn.classList.remove('on');
    });
    sw.appendChild(b);
  });
  const eraserBtn = el('button', { class: 'tbtn', id: 'eraserBtn', style: 'flex:0 0 46px', 'aria-label': 'ممحاة' }, ICON.eraser);
  eraserBtn.addEventListener('click', () => {
    drawState.erasing = !drawState.erasing;
    eraserBtn.classList.toggle('on', drawState.erasing);
  });
  sw.appendChild(eraserBtn);

  const row = el('div', { class: 'tr' });
  const undoBtn = el('button', { class: 'tbtn', 'aria-label': 'تراجع' }, ICON.undo);
  const redoBtn = el('button', { class: 'tbtn', 'aria-label': 'إعادة' }, ICON.redo);
  const clearBtn = el('button', { class: 'tbtn', 'aria-label': 'امسح الكل' }, ICON.trash);
  const sizeBtn = el('button', { class: 'tbtn', id: 'sizeBtn', style: 'flex:0 0 46px', 'aria-label': 'حجم القلم' });
  const doneBtn = el('button', { class: 'tbtn done', text: 'خلصت' });

  function paintSize(){
    const s = drawState.size;
    sizeBtn.innerHTML = '<span style="display:inline-block;width:' + Math.min(18, s + 6) + 'px;height:' + Math.min(18, s + 6) + 'px;border-radius:50%;background:currentColor"></span>';
  }
  paintSize();
  sizeBtn.addEventListener('click', () => {
    drawState.size = drawState.size >= 9 ? 2 : drawState.size + 3.5;
    paintSize();
  });

  undoBtn.addEventListener('click', () => {
    if (!l.strokes.length) return;
    redo.push(l.strokes.pop());
    touch(l); persist(); paintInk(l);
  });
  redoBtn.addEventListener('click', () => {
    if (!redo.length) return;
    l.strokes.push(redo.pop());
    touch(l); persist(); paintInk(l);
  });
  clearBtn.addEventListener('click', () => {
    if (!l.strokes.length) return;
    const backup = l.strokes.slice();
    l.strokes = []; touch(l); persist(); paintInk(l);
    toast('اتمسح الرسم', { label: 'تراجع', run: () => { l.strokes = backup; touch(l); persist(); paintInk(l); } });
  });
  doneBtn.addEventListener('click', () => closeDraw());

  row.appendChild(undoBtn); row.appendChild(redoBtn); row.appendChild(clearBtn); row.appendChild(sizeBtn); row.appendChild(doneBtn);
  tools.appendChild(sw); tools.appendChild(row);
  document.body.appendChild(tools);

  function closeDraw(){
    drawState.on = false;
    host.classList.remove('drawing');
    document.body.classList.remove('is-drawing');
    c.classList.remove('active');
    detach();
    tools.remove();
    paintInk(l);
    persist(true);
  }
  window.__closeDraw = closeDraw;

  function localStroke(){
    return { c: drawState.color, w: drawState.size, p: [] };
  }

  const onDown = e => {
    if (!drawState.on) return;
    e.preventDefault();
    c.setPointerCapture(e.pointerId);
    const [x, y] = toPage(e);
    if (drawState.erasing){ eraseAt(x, y); return; }
    cur = localStroke();
    cur.p.push(x, y);
    last = [x, y];
    l.strokes.push(cur);
  };

  const onMove = e => {
    if (!drawState.on) return;
    const [x, y] = toPage(e);
    if (drawState.erasing){ eraseAt(x, y); return; }
    if (!cur) return;
    const dx = x - last[0], dy = y - last[1];
    if (dx * dx + dy * dy < 1.2) return;
    cur.p.push(x, y);
    last = [x, y];
    const ctx = c.getContext('2d');
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = inkFor(cur.c); ctx.lineWidth = cur.w / k;
    ctx.beginPath();
    const n = cur.p.length;
    ctx.moveTo(cur.p[n - 4], cur.p[n - 3]);
    ctx.lineTo(cur.p[n - 2], cur.p[n - 1]);
    ctx.stroke();
  };

  function endStroke(){
    if (!cur) return;
    if (cur.p.length < 2) l.strokes.pop();
    cur = null; last = null;
    touch(l); persist();
  }
  const onLeave = e => { if (cur && e.buttons === 0) endStroke(); };

  // المستمعين بيتشالوا مع القفل — من غير كده كل مرة تفتح الرسم بيتضاف مستمع جديد
  // والخط الواحد يتسجل مرتين.
  c.addEventListener('pointerdown', onDown);
  c.addEventListener('pointermove', onMove);
  c.addEventListener('pointerup', endStroke);
  c.addEventListener('pointercancel', endStroke);
  c.addEventListener('pointerleave', onLeave);
  function detach(){
    c.removeEventListener('pointerdown', onDown);
    c.removeEventListener('pointermove', onMove);
    c.removeEventListener('pointerup', endStroke);
    c.removeEventListener('pointercancel', endStroke);
    c.removeEventListener('pointerleave', onLeave);
  }

  function eraseAt(x, y){
    const r = (drawState.size + 12) / k;
    let changed = false;
    for (let i = l.strokes.length - 1; i >= 0; i--){
      const s = l.strokes[i];
      if (!s.p) continue;
      for (let j = 0; j < s.p.length; j += 2){
        const dx = s.p[j] - x, dy = s.p[j + 1] - y;
        if (dx * dx + dy * dy <= r * r){ l.strokes.splice(i, 1); changed = true; break; }
      }
    }
    if (changed){ touch(l); persist(); paintInk(l); }
  }
}

/* ============================================================
   الملخص ملء الشاشة
   ============================================================ */
let sumFullHome = null;

function openSumFull(l){
  const paper = $('#sumPaper');
  const input = $('#summaryInput');
  if (!paper || !input || $('#sumFull')) return;
  if (drawState.on && window.__closeDraw) window.__closeDraw();
  // مساحة فاضية مكان الورقة عشان الصفحة ما تقصرش والاسكرول ما ينطش لفوق
  const spacer = el('div', { class: 'sum-spacer' });
  spacer.style.height = paper.getBoundingClientRect().height + 'px';
  const next = paper.nextSibling;
  paper.parentNode.insertBefore(spacer, paper);
  sumFullHome = { parent: paper.parentNode, next: next, spacer: spacer, scrollY: window.scrollY };

  const wrap = el('div', { class: 'sum-full', id: 'sumFull' });
  const bar = el('div', { class: 'sum-full-bar' });
  const closeBtn = el('button', { class: 'icon-btn', id: 'sumFullClose', 'aria-label': 'اقفل الملخص' }, ICON.close);
  const head = el('div', { class: 'grow' });
  head.innerHTML = '<h1>الملخص</h1><div class="sub" id="sumFullCount"></div>';
  const drawBtn = el('button', { class: 'icon-btn', id: 'sumFullDraw', 'aria-label': 'رسم' }, ICON.pen);
  bar.appendChild(closeBtn); bar.appendChild(head); bar.appendChild(drawBtn);
  const body = el('div', { class: 'sum-full-body' });
  wrap.appendChild(bar); wrap.appendChild(body);
  body.appendChild(paper);
  document.body.appendChild(wrap);
  document.body.classList.add('sum-full');

  if (l) paintSumCount(l);
  closeBtn.addEventListener('click', () => closeSumFull());
  drawBtn.addEventListener('click', () => { if (l) openDraw(l); });

  window.__closeSumFull = closeSumFull;
  requestAnimationFrame(() => { if (l) paintInk(l); });
}

function closeSumFull(immediate){
  const wrap = $('#sumFull');
  const paper = $('#sumPaper');
  window.__closeSumFull = null;
  document.body.classList.remove('sum-full');
  if (!wrap) return;
  if (drawState.on && window.__closeDraw) window.__closeDraw();
  const home = sumFullHome;
  if (!immediate && paper && home && home.parent){
    home.parent.insertBefore(paper, home.next || null);
    if (home.spacer) home.spacer.remove();
  }
  sumFullHome = null;
  wrap.remove();
  if (immediate) return;
  const input = $('#summaryInput');
  if (input) autosize(input);
  if (home && typeof home.scrollY === 'number') window.scrollTo(0, home.scrollY);
  if (route.name === 'lesson'){
    const l = lessonById(route.id);
    if (l) requestAnimationFrame(() => paintInk(l));
  }
}

/* ============================================================
   التسجيل الصوتي في الملخص
   ============================================================ */
let recState = null;
const MAX_AUDIO = 2400000; // ~1.8 ميجا للصوت الواحد، عشان مساحة الحفظ على الجهاز

function pickAudioMime(){
  if (!window.MediaRecorder) return '';
  const list = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
  for (let i = 0; i < list.length; i++){
    try { if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(list[i])) return list[i]; } catch (e) {}
  }
  return '';
}

async function startRec(l, repaint){
  if (recState) return;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder){
    toast('التسجيل مش متاح هنا — استخدم «ملف صوتي»');
    return;
  }
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch (e) { toast('محتاج إذن الميكروفون عشان تسجّل'); return; }

  const mime = pickAudioMime();
  const opts = mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : undefined;
  let mr;
  try { mr = new MediaRecorder(stream, opts); } catch (e) { mr = new MediaRecorder(stream); }
  const chunks = [];
  const startedAt = Date.now();
  mr.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
  mr.onstop = () => {
    try { stream.getTracks().forEach(t => t.stop()); } catch (e) {}
    clearInterval(recState && recState.timer);
    const dur = Math.round((Date.now() - startedAt) / 1000);
    recState = null;
    const blob = new Blob(chunks, { type: mime || 'audio/webm' });
    const fr = new FileReader();
    fr.onload = () => {
      const data = String(fr.result);
      if (data.length > MAX_AUDIO){ toast('التسجيل طويل أوي — سجّل حتة أقصر'); }
      else {
        l.audio.push({ id: uid(), name: 'تسجيل ' + (l.audio.length + 1), data: data, dur: dur, at: Date.now() });
        touch(l); persist(true);
        if (driveLinked()) driveRunQueue(false);
      }
      repaint();
    };
    fr.readAsDataURL(blob);
  };
  mr.start();

  const btn = $('#recBtn');
  const tick = () => {
    const sec = Math.round((Date.now() - startedAt) / 1000);
    if (btn) btn.innerHTML = '<span class="dot-rec"></span> وقف التسجيل · ' + fmtDur(sec);
    if (sec >= 300) { try { mr.stop(); } catch (e) {} }
  };
  recState = { mr: mr, startedAt: startedAt, timer: setInterval(tick, 500) };
  if (btn) btn.classList.add('recording');
  tick();
}

function addAudioFile(l, repaint){
  const input = el('input', { type: 'file', accept: 'audio/*', style: 'display:none' });
  input.addEventListener('change', () => {
    const f = input.files && input.files[0];
    if (!f) return;
    if (f.size > MAX_AUDIO * 0.75){ toast('الملف كبير — خليه أقل من حوالي ١.٨ ميجا'); return; }
    const fr = new FileReader();
    fr.onload = () => {
      l.audio.push({
        id: uid(),
        name: (f.name || 'تسجيل').replace(/\.[^.]+$/, ''),
        data: String(fr.result),
        dur: 0,
        at: Date.now()
      });
      touch(l); persist(true); repaint();
      if (driveLinked()) driveRunQueue(false);
    };
    fr.readAsDataURL(f);
  });
  document.body.appendChild(input);
  input.click();
  setTimeout(() => input.remove(), 2000);
}

/* ============================================================
   الشرائح (sheets)
   ============================================================ */
function openSheet(build){
  const scrim = el('div', { class: 'scrim' });
  const sheet = el('div', { class: 'sheet' });
  const grab = el('div', { class: 'grab' });
  sheet.appendChild(grab);
  document.body.appendChild(scrim);
  document.body.appendChild(sheet);
  requestAnimationFrame(() => { scrim.classList.add('on'); sheet.classList.add('on'); });
  const close = () => {
    if (window.__sheetClose === close) window.__sheetClose = null;
    scrim.classList.remove('on'); sheet.classList.remove('on');
    setTimeout(() => { scrim.remove(); sheet.remove(); }, 280);
    if (history.state && history.state.sheet){ try { history.back(); } catch (e) {} }
  };
  scrim.addEventListener('click', close);
  window.__sheetClose = close;
  build(sheet, close);
  return close;
}

function applyBg(id){
  state.prefs.bg = id; persist(true);
  const el2 = $('#sumPaper');
  if (el2){
    el2.className = el2.className.replace(/bg-\w+/g, '').trim() + ' bg-' + id;
  }
  $$('.bg-opt').forEach(x => x.classList.toggle('on', x.getAttribute('data-bg') === id));
}

function openBackgroundSheet(l){
  openSheet((sheet, close) => {
    sheet.appendChild(el('h4', { text: 'خلفية الملخص' }));
    const grid = el('div', { class: 'opt-grid' });
    BG_LIST.forEach(bg => {
      const o = el('button', { class: 'opt bg-opt' + (state.prefs.bg === bg.id ? ' on' : ''), 'data-bg': bg.id });
      o.innerHTML = '<span class="prev bg-' + bg.id + '"></span><span>' + bg.name + '</span>';
      o.addEventListener('click', () => applyBg(bg.id));
      grid.appendChild(o);
    });
    sheet.appendChild(grid);

    sheet.appendChild(el('h4', { text: 'حجم الخط' }));
    const seg = el('div', { class: 'seg' });
    [['صغير', 0.92], ['عادي', 1], ['كبير', 1.12]].forEach(([name, v]) => {
      const b = el('button', { class: state.prefs.fs === v ? 'on' : '', text: name });
      b.addEventListener('click', () => {
        state.prefs.fs = v; persist(true); applyPrefs();
        $$('button', seg).forEach(x => x.classList.remove('on'));
        b.classList.add('on');
        if (l) setTimeout(() => paintInk(l), 60);
      });
      seg.appendChild(b);
    });
    sheet.appendChild(seg);
  });
}

function openLessonMenu(l){
  openSheet((sheet, close) => {
    sheet.appendChild(el('h4', { text: l.title || 'الدرس' }));

    const dup = el('button', { class: 'list-row' });
    dup.innerHTML = '<span class="ic">' + ICON.copy + '</span><span class="lbl"><b>نسخة من الدرس</b><small>تبدأ منها درس جديد</small></span>';
    dup.addEventListener('click', () => {
      const copy = normalizeLesson(JSON.parse(JSON.stringify(l)));
      copy.id = uid(); copy.title = (l.title || 'درس') + ' — نسخة'; copy.created = Date.now(); copy.updated = Date.now();
      state.lessons.unshift(copy); persist(true); close(); go('list');
      toast('اتعملت نسخة');
    });

    const txt = el('button', { class: 'list-row' });
    txt.innerHTML = '<span class="ic">' + ICON.text + '</span><span class="lbl"><b>نسخ الدرس كنص</b><small>عناوين وخطوات وملخص</small></span>';
    txt.addEventListener('click', async () => {
      const t = lessonToText(l);
      try { await navigator.clipboard.writeText(t); toast('اتنسخ'); }
      catch (e) { downloadFile((l.title || 'درس') + '.txt', t, 'text/plain'); }
      close();
    });

    const del = el('button', { class: 'list-row danger' });
    del.innerHTML = '<span class="ic">' + ICON.trash + '</span><span class="lbl"><b>امسح الدرس</b><small>مش هيرجع بعد كده</small></span>';
    del.addEventListener('click', () => {
      const idx = state.lessons.indexOf(l);
      state.lessons.splice(idx, 1); markDeleted(l.id); persist(true); close(); go('list');
      toast('اتمسح الدرس', { label: 'تراجع', run: () => { state.lessons.splice(idx, 0, l); unmarkDeleted(l.id); persist(true); go('list'); } });
    });

    sheet.appendChild(dup); sheet.appendChild(txt); sheet.appendChild(del);
  });
}

function lessonToText(l){
  const out = [];
  out.push(l.title || 'درس من غير عنوان');
  out.push(fmtDate(l.date));
  if (l.sources.length){
    out.push('');
    out.push('— المصادر —');
    l.sources.forEach(s => out.push('• ' + s.text));
  }
  out.push('');
  out.push('— العناوين —');
  l.headings.forEach(h => {
    if (h.sub){
      const pn = h.partId ? partName(l, h.partId) : '';
      out.push((h.done ? '[x] ' : '[ ] ') + '   - ' + h.text + (pn ? '   (' + pn + ')' : ''));
    } else {
      out.push((h.done ? '[x] ' : '[ ] ') + '• ' + h.text);
    }
  });
  out.push('');
  out.push('— الخطوات —');
  l.steps.forEach((s, i) => out.push((s.done ? '[x] ' : '[ ] ') + (i + 1) + '. ' + s.text));
  out.push('');
  out.push('— الملخص —');
  out.push(l.summary || '');
  if (l.audio && l.audio.length) out.push('(تسجيلات صوتية: ' + l.audio.length + ')');
  return out.join('\n');
}

function downloadFile(name, text, type){
  const blob = new Blob([text], { type: type || 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}

function openSettings(){
  openSheet((sheet, close) => {
    sheet.appendChild(el('h4', { text: 'الإعدادات' }));

    sheet.appendChild(el('h4', { text: 'المظهر', style: 'margin-top:14px' }));
    const themeSeg = el('div', { class: 'seg' });
    [['فاتح', 'light'], ['غامق', 'dark']].forEach(([name, val]) => {
      const b = el('button', { class: themeNow() === val ? 'on' : '', text: name });
      b.addEventListener('click', () => {
        setTheme(val);
        $$('button', themeSeg).forEach(x => x.classList.remove('on'));
        b.classList.add('on');
      });
      themeSeg.appendChild(b);
    });
    sheet.appendChild(themeSeg);

    const syncRow = el('button', { class: 'list-row' });
    const acc = syncGoogle();
    syncRow.innerHTML = '<span class="ic">' + ICON.layers + '</span><span class="lbl"><b>الحساب والمزامنة</b><small>' + esc(acc ? (acc.email || 'حساب جوجل') : 'سجّل دخول بحساب جوجل') + ' · ' + esc(syncLabel()) + '</small></span>';
    syncRow.addEventListener('click', () => { close(); openSyncSheet(); });
    sheet.appendChild(syncRow);

    const driveRow = el('button', { class: 'list-row', id: 'driveRow' });
    let dstat;
    if (!driveConfigured()) dstat = 'لسه محتاج صلاحية من جوجل';
    else if (!driveLinked()) dstat = 'مش متصل — التسجيلات بتفضل على الجهاز';
    else if (driveLocalCount()) dstat = driveLocalCount() + ' تسجيل مستني الرفع';
    else dstat = 'متصل — التسجيلات بتترفع لوحدها';
    driveRow.innerHTML = '<span class="ic">' + ICON.cloud + '</span><span class="lbl"><b>جوجل درايف</b><small>' + esc(dstat) + '</small></span>';
    driveRow.addEventListener('click', () => { close(); openDriveSheet(); });
    sheet.appendChild(driveRow);

    const exp = el('button', { class: 'list-row' });
    exp.innerHTML = '<span class="ic">' + ICON.down + '</span><span class="lbl"><b>نسخة احتياطية</b><small>ملف بكل دروسك</small></span>';
    exp.addEventListener('click', () => {
      const d = new Date();
      downloadFile('mzakra-' + d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '.json', JSON.stringify(state, null, 1), 'application/json');
      toast('اتنزلت النسخة');
    });

    const imp = el('button', { class: 'list-row' });
    imp.innerHTML = '<span class="ic">' + ICON.up + '</span><span class="lbl"><b>استرجاع نسخة</b><small>يضيف دروس الملف</small></span>';
    const file = el('input', { type: 'file', accept: 'application/json,.json', style: 'display:none' });
    file.addEventListener('change', () => {
      const f = file.files && file.files[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        try {
          const data = JSON.parse(String(r.result));
          const lessons = (data.lessons || []).map(normalizeLesson);
          if (!lessons.length) return toast('الملف مفيهوش دروس');
          lessons.forEach(x => { x.id = uid(); state.lessons.unshift(x); });
          persist(true); close(); go('list');
          toast('اتضاف ' + lessons.length + ' درس');
        } catch (e) { toast('الملف مش مقروء'); }
      };
      r.readAsText(f);
    });
    imp.addEventListener('click', () => file.click());

    const about = el('div', { class: 'list-row' });
    about.innerHTML = '<span class="ic">' + ICON.book + '</span><span class="lbl"><b>مذاكرة · الإصدار ' + APP_VER + '</b></span>';

    sheet.appendChild(exp); sheet.appendChild(imp); sheet.appendChild(file); sheet.appendChild(about);

    // خلفية الملخص مكانها صفحة الدرس (زرار «الخلفية» في الشريط السفلي)، مش الإعدادات
  });
}
/* ============================================================
   التشغيل
   ============================================================ */
let inkTimer = null;
function scheduleInk(){
  clearTimeout(inkTimer);
  inkTimer = setTimeout(() => {
    if (route.name === 'lesson'){
      const l = lessonById(route.id);
      if (l) paintInk(l);
    }
  }, 160);
}

function handleResize(){
  if (route.name === 'lesson'){
    const l = lessonById(route.id);
    if (l) paintInk(l);
  }
}

function boot(){
  state = loadState();
  // أول فتح بعد التحديث: نحوّل بيانات النسخة القديمة للشكل الجديد ونحفظها مرة واحدة
  if (state.__migrated){ delete state.__migrated; persist(true); }
  applyPrefs();
  render();
  syncBoot();
  driveBoot();

  window.addEventListener('resize', handleResize);
  window.addEventListener('orientationchange', () => setTimeout(handleResize, 250));

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape'){
      if (drawState.on && window.__closeDraw){ window.__closeDraw(); return; }
      if (typeof window.__closeSumFull === 'function' && $('#sumFull')) window.__closeSumFull();
    }
  });

  window.addEventListener('popstate', () => {
    if (drawState.on && window.__closeDraw){ window.__closeDraw(); return; }
    if ($('#sumFull') && typeof window.__closeSumFull === 'function'){ window.__closeSumFull(); return; }
    if (route.name === 'lesson' || route.name === 'schedule'){
      route = { name: 'list', id: null };
      render();
      window.scrollTo(0, 0);
    }
  });

  const ro = new MutationObserver(() => scheduleInk());
  ro.observe(document.body, { childList: true, subtree: true });

  if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0){
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  // أول مرة: لو مفيش ولا درس، منعملش حاجة — الشاشة الفاضية بتشرح نفسها
}

document.addEventListener('DOMContentLoaded', boot);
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
/* ============================================================
   شل الأندرويد (APK): زرار الرجوع والخروج
   الكود ده بيشتغل جوه الـ APK بس؛ في المتصفح مفيش MzakraShell فبيسكت.
   ============================================================ */
(function () {
  const Cap = window.Capacitor;
  const shell = (Cap && Cap.Plugins && Cap.Plugins.MzakraShell) || null;

  function askExit(){
    openSheet((sheet, close) => {
      sheet.appendChild(el('h4', { text: 'تخرج من مذاكرة؟' }));
      sheet.appendChild(el('p', { class: 'note', text: 'دروسك محفوظة وهترجع زي ما هي.' }));
      const out = el('button', { class: 'list-row danger' });
      out.innerHTML = '<span class="ic">' + ICON.close + '</span><span class="lbl"><b>خروج</b><small>هقفل التطبيق</small></span>';
      out.addEventListener('click', () => {
        close();
        if (shell){ try { shell.exit().catch(() => {}); } catch (e) {} }
        else toast('اقفل التطبيق من زرار الهوم');
      });
      const stay = el('button', { class: 'list-row' });
      stay.innerHTML = '<span class="ic">' + ICON.book + '</span><span class="lbl"><b>كمّل مذاكرة</b><small>أرجع زي ما كنت</small></span>';
      stay.addEventListener('click', close);
      sheet.appendChild(out);
      sheet.appendChild(stay);
    });
  }

  /* زرار الرجوع في الأندرويد بينده الدالة دي: خطوة واحدة لورا،
     وفي أول شاشة بيسأل قبل ما يخرج بدل ما يقفل التطبيق من ورا ظهره. */
  window.__mzakraBack = function () {
    try {
      if (window.__sheetClose){ window.__sheetClose(); return true; }
      if (typeof drawState !== 'undefined' && drawState.on && window.__closeDraw){ window.__closeDraw(); return true; }
      if ($('#sumFull') && typeof window.__closeSumFull === 'function'){ window.__closeSumFull(); return true; }
      if (route.name === 'lesson' || route.name === 'schedule'){ go('list'); return true; }
      askExit();
      return true;
    } catch (e) { return false; }
  };

  window.__mzakraShell = !!shell;
})();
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

/* ============================================================
   تاب الجدول: المواد وفصولها
   ============================================================ */
function normalizeChapter(c){
  c = c || {};
  return {
    id: c.id || uid(),
    name: typeof c.name === 'string' ? c.name : '',
    done: !!c.done,
    date: typeof c.date === 'string' ? c.date : '',
    lessonId: typeof c.lessonId === 'string' ? c.lessonId : ''
  };
}
function normalizeSubject(s){
  s = s || {};
  return {
    id: s.id || uid(),
    name: typeof s.name === 'string' ? s.name : '',
    chapters: Array.isArray(s.chapters) ? s.chapters.map(normalizeChapter) : []
  };
}
function normalizeSchedule(a){
  return Array.isArray(a) ? a.map(normalizeSubject) : [];
}
function subjProgress(s){
  const total = s.chapters.length;
  const done = s.chapters.filter(c => c.done).length;
  return { done: done, total: total, pct: total ? Math.round(done / total * 100) : 0 };
}
function scheduleTouch(){ state.scheduleUpdated = Date.now(); persist(); }
function subjectById(id){ return state.schedule.filter(s => s.id === id)[0] || null; }
function chapterLesson(c){ return (c && c.lessonId) ? lessonById(c.lessonId) : null; }

/* اسم المادة/الفصل في الدرس بيتكتب على الفصل في الجدول */
function syncLinkedNames(l){
  if (!l) return;
  const s = l.subjectId ? subjectById(l.subjectId) : null;
  if (s && l.subjectName && s.name !== l.subjectName){ s.name = l.subjectName; state.scheduleUpdated = Date.now(); }
  const c = (s && l.chapterId) ? s.chapters.filter(x => x.id === l.chapterId)[0] : null;
  if (c && l.chapterName && c.name !== l.chapterName){ c.name = l.chapterName; state.scheduleUpdated = Date.now(); }
}

/* والتقدم: الدرس لما يخلص بيعلّم الفصل خلص */
function syncChapterFromLesson(l){
  if (!l || !l.subjectId || !l.chapterId) return;
  const s = subjectById(l.subjectId);
  if (!s) return;
  const c = s.chapters.filter(x => x.id === l.chapterId)[0];
  if (!c || c.done) return;
  const p = progressOf(l);
  if (p.total && p.done === p.total){ c.done = true; state.scheduleUpdated = Date.now(); }
}

/* فصل من غير درس يفتح درس جديد جاهز بالاسمين، وفصل ليه درس يفتحه */
function openChapterLesson(s, c, repaint){
  let l = chapterLesson(c);
  if (!l){
    l = normalizeLesson({
      id: uid(),
      title: c.name || s.name || 'درس جديد',
      date: todayISO(),
      subjectId: s.id, subjectName: s.name || '',
      chapterId: c.id, chapterName: c.name || '',
      sources: [], parts: [], headings: [], steps: [], summary: '', audio: [], strokes: [],
      created: Date.now(), updated: Date.now()
    });
    state.lessons.unshift(l);
    c.lessonId = l.id;
    scheduleTouch(); persist(true);
    toast('اتعمل درس للفصل');
  }
  go('lesson', l.id);
}

/* الفصول اللي عليها دور (النهاردة أو فاتت) الأول، وبعدين اللي جاي، وبعدين اللي من غير تاريخ */
function chaptersInOrder(s){
  const today = todayISO();
  const idx = s.chapters.map((c, i) => i);
  return idx.sort((a, b) => {
    const ca = s.chapters[a], cb = s.chapters[b];
    const da = !!ca.date, db = !!cb.date;
    if (da !== db) return da ? -1 : 1;
    if (da && ca.date !== cb.date) return ca.date < cb.date ? -1 : 1;
    return a - b;
  }).map(i => s.chapters[i]);
}
function dueChaptersToday(){
  const today = todayISO();
  let n = 0;
  state.schedule.forEach(s => s.chapters.forEach(c => { if (c.date === today && !c.done) n++; }));
  return n;
}
function todayLineText(){
  const n = dueChaptersToday();
  if (!n) return 'مفيش فصول النهاردة';
  if (n === 1) return 'النهاردة عندك فصل واحد';
  if (n === 2) return 'النهاردة عندك فصلين';
  if (n <= 10) return 'النهاردة عندك ' + n + ' فصول';
  return 'النهاردة عندك ' + n + ' فصل';
}
function shortDate(iso){
  const p = String(iso).split('-');
  if (p.length !== 3) return '';
  return Number(p[2]) + '/' + Number(p[1]);
}

function tabsBar(active){
  const wrap = el('div', { class: 'tabs' });
  const seg = el('div', { class: 'seg' });
  [['list', 'الدروس'], ['schedule', 'الجدول']].forEach(pair => {
    const b = el('button', { class: pair[0] === active ? 'on' : '', text: pair[1] });
    b.addEventListener('click', () => { if (route.name !== pair[0]) go(pair[0]); });
    seg.appendChild(b);
  });
  wrap.appendChild(seg);
  return wrap;
}

function renderSchedule(app){
  app.appendChild(topbarList('schedule'));

  const main = el('main', { class: 'screen' });
  const wrap = el('div', { class: 'wrap' });
  wrap.appendChild(tabsBar('schedule'));
  const todayLine = el('div', { class: 'today-line', id: 'todayLine' });
  wrap.appendChild(todayLine);
  const list = el('div', { class: 'cards', id: 'subjCards' });
  wrap.appendChild(list);
  main.appendChild(wrap);
  app.appendChild(main);

  const fab = el('button', { class: 'fab', id: 'newSubject', 'aria-label': 'مادة جديدة' }, ICON.plus);
  fab.addEventListener('click', addSubject);
  app.appendChild(fab);

  function paint(){
    todayLine.textContent = todayLineText();
    list.innerHTML = '';
    if (!state.schedule.length){
      const em = el('div', { class: 'empty' });
      em.innerHTML =
        '<div class="art">' + ICON.book + '</div>' +
        '<h3>ابدأ بمادة</h3>' +
        '<div class="cta"><button class="btn primary" id="newFirstSubj">' + ICON.plus + ' مادة</button></div>';
      list.appendChild(em);
      $('#newFirstSubj', em).addEventListener('click', addSubject);
      return;
    }
    state.schedule.forEach(s => list.appendChild(subjectCard(s, paint)));
  }
  paint();

  $('#gearBtn', app).addEventListener('click', openSettings);
  const chip = $('#syncChip', app);
  if (chip) chip.addEventListener('click', openSyncSheet);
  paintSyncChip();
}

function addSubject(){
  const s = normalizeSubject({ id: uid(), name: '', chapters: [normalizeChapter({ name: '' })] });
  state.schedule.push(s);
  scheduleTouch(); persist(true);
  render();
  setTimeout(() => {
    const cards = $$('#subjCards .subj');
    const last = cards[cards.length - 1];
    const t = last ? $('.subj-name', last) : null;
    if (t) t.focus();
  }, 120);
}

function subjectCard(s, repaint){
  const p = subjProgress(s);
  const card = el('section', { class: 'subj', 'data-id': s.id });

  const head = el('div', { class: 'subj-head' });
  const name = el('textarea', { class: 'subj-name', rows: '1', placeholder: 'اسم المادة' });
  name.value = s.name || '';
  name.addEventListener('input', () => { s.name = name.value; autosize(name); scheduleTouch(); });
  const count = el('span', { class: 'subj-count', text: p.total ? (p.done + ' من ' + p.total + ' فصول') : 'مفيش فصول' });
  const del = el('button', { class: 'mini', 'aria-label': 'امسح المادة' }, ICON.trash);
  del.addEventListener('click', () => {
    const i = state.schedule.indexOf(s);
    if (i < 0) return;
    state.schedule.splice(i, 1);
    scheduleTouch(); persist(true); repaint();
    toast('اتمسحت المادة', { label: 'تراجع', run: () => { state.schedule.splice(i, 0, s); scheduleTouch(); persist(true); repaint(); } });
  });
  head.appendChild(name); head.appendChild(count); head.appendChild(del);
  card.appendChild(head);
  if (p.total) card.appendChild(el('div', { class: 'bar' }, '<i style="width:' + p.pct + '%"></i>'));

  const chaps = el('div', { class: 'subj-chaps' });
  chaptersInOrder(s).forEach(c => chaps.appendChild(chapterRow(s, c, repaint)));

  const add = el('button', { class: 'add-row', 'aria-label': 'فصل جديد' });
  add.innerHTML = ICON.plus + '<span>فصل</span>';
  add.addEventListener('click', () => {
    s.chapters.push(normalizeChapter({ name: '' }));
    scheduleTouch(); persist(true); repaint();
    setTimeout(() => {
      const rows = $$('#subjCards .subj[data-id="' + s.id + '"] .row .txt');
      const t = rows[rows.length - 1];
      if (t) t.focus();
    }, 90);
  });
  chaps.appendChild(add);
  card.appendChild(chaps);

  requestAnimationFrame(() => autosize(name));
  return card;
}

function chapterRow(s, c, repaint){
  const today = todayISO();
  const isToday = c.date === today;
  const isLate = !!c.date && c.date < today;
  const row = el('div', { class: 'row' + (c.done ? ' done' : '') + (isLate || isToday ? ' due' : '') });

  const chk = el('button', { class: 'check' + (c.done ? ' on' : ''), 'aria-label': 'خلص' }, ICON.check);
  chk.addEventListener('click', () => { c.done = !c.done; scheduleTouch(); persist(); repaint(); });

  const ta = el('textarea', { class: 'txt', rows: '1', placeholder: 'اسم الفصل' });
  ta.value = c.name || '';
  ta.addEventListener('input', () => { c.name = ta.value; autosize(ta); scheduleTouch(); });

  const dateBtn = el('button', {
    class: 'date-chip' + (c.date ? '' : ' empty') + (isLate || isToday ? ' due' : ''),
    type: 'button',
    text: c.date ? shortDate(c.date) : 'تاريخ'
  });
  dateBtn.addEventListener('click', () => openDateSheet(c, repaint));

  const acts = el('div', { class: 'acts' });
  const linked = chapterLesson(c);
  const openBtn = el('button', { class: 'mini lesson-btn' + (linked ? ' on' : ''), 'aria-label': 'درس الفصل', type: 'button' }, ICON.book);
  if (linked){
    const lp = progressOf(linked);
    if (lp.total) openBtn.appendChild(el('i', { class: 'lp', text: lp.pct + '٪' }));
  }
  openBtn.addEventListener('click', e => { e.stopPropagation(); openChapterLesson(s, c, repaint); });
  acts.appendChild(openBtn);
  acts.appendChild(dateBtn);
  if (isLate || isToday) acts.appendChild(el('span', { class: 'due-tag' + (isToday ? ' now' : ''), text: isToday ? 'النهاردة' : 'متأخر' }));
  const del = el('button', { class: 'mini', 'aria-label': 'امسح الفصل' }, ICON.trash);
  del.addEventListener('click', () => {
    const i = s.chapters.indexOf(c);
    if (i < 0) return;
    s.chapters.splice(i, 1);
    scheduleTouch(); persist(true); repaint();
    toast('اتمسح الفصل', { label: 'تراجع', run: () => { s.chapters.splice(i, 0, c); scheduleTouch(); persist(true); repaint(); } });
  });
  acts.appendChild(del);

  row.appendChild(chk); row.appendChild(ta); row.appendChild(acts);
  // الضغط على الفصل نفسه بيفتح درسه (من غير ما يعطل الكتابة أو الأزرار)
  row.addEventListener('click', e => {
    if (e.target.closest('textarea,button,input')) return;
    openChapterLesson(s, c, repaint);
  });
  requestAnimationFrame(() => autosize(ta));
  return row;
}

/* تقويم صغير لاختيار تاريخ الفصل */
function openDateSheet(c, repaint){
  openSheet((sheet, close) => {
    sheet.appendChild(el('h4', { text: 'تاريخ الفصل' }));
    const box = el('div', { class: 'cal' });
    sheet.appendChild(box);
    const start = c.date ? new Date(c.date + 'T00:00:00') : new Date();
    let y = start.getFullYear(), m = start.getMonth();

    function pick(iso){
      c.date = iso;
      scheduleTouch(); persist(true);
      close();
      repaint();
    }

    function paint(){
      box.innerHTML = '';
      const head = el('div', { class: 'cal-head' });
      const prev = el('button', { class: 'mini', 'aria-label': 'الشهر اللي فات', type: 'button' }, ICON.back);
      const next = el('button', { class: 'mini flip', 'aria-label': 'الشهر اللي جاي', type: 'button' }, ICON.back);
      const label = el('b', { text: AR_MONTHS[m] + ' ' + y });
      prev.addEventListener('click', () => { m--; if (m < 0){ m = 11; y--; } paint(); });
      next.addEventListener('click', () => { m++; if (m > 11){ m = 0; y++; } paint(); });
      head.appendChild(prev); head.appendChild(label); head.appendChild(next);
      box.appendChild(head);

      const grid = el('div', { class: 'cal-grid' });
      ['س', 'ح', 'ن', 'ث', 'ر', 'خ', 'ج'].forEach(w => grid.appendChild(el('span', { class: 'wd', text: w })));
      const first = new Date(y, m, 1);
      const offset = (first.getDay() + 1) % 7;      // الأسبوع بيبدأ السبت
      for (let i = 0; i < offset; i++) grid.appendChild(el('span', { class: 'cal-day blank' }));
      const days = new Date(y, m + 1, 0).getDate();
      const today = todayISO();
      for (let d = 1; d <= days; d++){
        const iso = y + '-' + pad2(m + 1) + '-' + pad2(d);
        const b = el('button', {
          class: 'cal-day' + (iso === c.date ? ' on' : '') + (iso === today ? ' today' : ''),
          type: 'button',
          text: String(d)
        });
        b.addEventListener('click', () => pick(iso));
        grid.appendChild(b);
      }
      box.appendChild(grid);

      const actions = el('div', { class: 'cal-actions' });
      const tBtn = el('button', { class: 'btn ghost', type: 'button', text: 'النهاردة' });
      tBtn.addEventListener('click', () => pick(todayISO()));
      const cBtn = el('button', { class: 'btn ghost', type: 'button', text: 'من غير تاريخ' });
      cBtn.addEventListener('click', () => pick(''));
      actions.appendChild(tBtn); actions.appendChild(cBtn);
      box.appendChild(actions);
    }
    paint();
  });
}
