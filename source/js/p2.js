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
