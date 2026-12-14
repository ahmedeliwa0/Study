'use strict';
/* ============================================================
   مذاكرة — تطبيق دفتر المذاكرة
   البيانات كلها محفوظة على الجهاز نفسه (localStorage).
   ============================================================ */

const KEY = 'mzakra.v1';
const APP_VER = '1.0';
const AR_MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
const BG_LIST = [
  { id:'lines', name:'سطور' },
  { id:'blank', name:'صفحة بيضاء' },
  { id:'grid',  name:'مربعات' },
  { id:'dots',  name:'نقاط' },
  { id:'cream', name:'ورق مصفر' },
  { id:'dark',  name:'ليلي' }
];
const INK_COLORS = ['#1d1d1f','#c0392b','#1f5fa8','#2f6b53','#8e44ad','#e08a00'];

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
  undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10h9a5 5 0 010 10H8"/><path d="M8 6l-4 4 4 4"/></svg>',
  redo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10h-9a5 5 0 000 10h5"/><path d="M16 6l4 4-4 4"/></svg>',
  eraser: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M8 20l-4-4a2 2 0 010-3L12 5l7 7-6 6z"/><path d="M9 20h11"/></svg>',
  layers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/></svg>',
  down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v12M7 11l5 5 5-5"/><path d="M4 20h16"/></svg>',
  up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20V8M7 13l5-5 5 5"/><path d="M4 4h16"/></svg>',
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2"/></svg>',
  text: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M5 6h14M12 6v13M9 19h6"/></svg>'
};

/* ---------- state ---------- */
let state = null;
let route = { name: 'list', id: null };
let saveTimer = null;

function blankState(){
  return { v: 1, prefs: { bg: 'lines', fs: 1 }, lessons: [] };
}
function normalizeLesson(l){
  l.id = l.id || uid();
  l.title = typeof l.title === 'string' ? l.title : '';
  l.date = l.date || todayISO();
  l.headings = Array.isArray(l.headings) ? l.headings : [];
  l.steps = Array.isArray(l.steps) ? l.steps : [];
  l.summary = typeof l.summary === 'string' ? l.summary : '';
  l.strokes = Array.isArray(l.strokes) ? l.strokes : [];
  l.created = l.created || Date.now();
  l.updated = l.updated || l.created;
  l.headings.forEach(h => { h.id = h.id || uid(); h.text = h.text || ''; h.done = !!h.done; h.sub = !!h.sub; });
  l.steps.forEach(s => { s.id = s.id || uid(); s.text = s.text || ''; s.done = !!s.done; });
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
    s.v = 1;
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
function touch(l){ l.updated = Date.now(); }

function progressOf(l){
  const total = l.headings.length + l.steps.length;
  const done = l.headings.filter(h => h.done).length + l.steps.filter(s => s.done).length;
  return { total, done, pct: total ? Math.round(done / total * 100) : 0 };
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
function applyPrefs(){
  document.documentElement.style.setProperty('--fs', (17 * state.prefs.fs) + 'px');
  document.documentElement.style.setProperty('--lh', Math.round(28 * state.prefs.fs) + 'px');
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
  const app = $('#app');
  app.innerHTML = '';
  if (route.name === 'lesson'){
    const l = lessonById(route.id);
    if (!l) { route = { name: 'list', id: null }; return render(); }
    renderLesson(app, l);
  } else {
    renderList(app);
  }
  applyPrefs();
}
