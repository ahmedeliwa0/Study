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
/* ============================================================
   شاشة الدروس
   ============================================================ */
let searchQuery = '';

function topbarList(){
  const total = state.lessons.length;
  let allDone = 0, allTotal = 0;
  state.lessons.forEach(l => { const p = progressOf(l); allDone += p.done; allTotal += p.total; });
  const pct = allTotal ? Math.round(allDone / allTotal * 100) : 0;
  const bar = el('header', { class: 'topbar' });
  bar.innerHTML =
    '<div class="grow">' +
      '<h1>مذاكرة <span class="saved-pill" id="savedPill">محفوظ</span></h1>' +
      '<div class="sub">' + (total ? (total + (total === 1 ? ' درس' : ' دروس') + ' · ' + pct + '٪ مكتمل') : 'دفترك بطريقتك') + '</div>' +
    '</div>' +
    '<button class="icon-btn" id="gearBtn" aria-label="الإعدادات">' + ICON.gear + '</button>';
  return bar;
}

function lessonCard(l){
  const p = progressOf(l);
  const card = el('button', { class: 'card', 'data-id': l.id });
  const done = p.total > 0 && p.done === p.total;
  card.innerHTML =
    (done ? '<span class="done-badge">خلص</span>' : '') +
    '<div class="card-top"><h2>' + esc(l.title || 'درس من غير عنوان') + '</h2></div>' +
    '<div class="when">' + ICON.cal + '<span>' + esc(fmtDate(l.date)) + '</span></div>' +
    (p.total ? '<div class="bar"><i style="width:' + p.pct + '%"></i></div>' : '') +
    '<div class="card-foot">' +
      '<span>' + (p.total ? p.done + ' من ' + p.total + ' خلصوا' : 'لسه فاضي') + '</span>' +
      '<span class="dot"></span>' +
      '<span>' + (l.strokes.length ? 'فيه رسم' : 'من غير رسم') + '</span>' +
      '<span class="marks" style="margin-inline-start:auto">' +
        (l.headings.length ? ICON.book : '') + (l.summary ? ICON.note : '') +
      '</span>' +
    '</div>';
  card.addEventListener('click', () => go('lesson', l.id));
  return card;
}

function renderList(app){
  app.appendChild(topbarList());

  const main = el('main', { class: 'screen' });
  const wrap = el('div', { class: 'wrap' });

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
        '<p>عنوان الدرس وتاريخه، العناوين الرئيسية والفرعية، الخطوات اللي هتمشي عليها، والملخص في الآخر. كله محفوظ ويرجعلك في أي وقت.</p>' +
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
}

function newLesson(){
  const l = normalizeLesson({
    id: uid(),
    title: '',
    date: todayISO(),
    headings: [{ id: uid(), text: '', done: false, sub: false }],
    steps: [],
    summary: '',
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
  const l = normalizeLesson({
    id: uid(),
    title: 'مثال: قانون أوم',
    date: todayISO(),
    headings: [
      { id: uid(), text: 'المقاومة الكهربية', done: false, sub: false },
      { id: uid(), text: 'تعريف المقاومة ووحدة قياسها', done: false, sub: true },
      { id: uid(), text: 'قانون أوم', done: false, sub: false },
      { id: uid(), text: 'العلاقة بين الجهد والتيار', done: false, sub: true },
      { id: uid(), text: 'المقاومات على التوالي والتوازي', done: false, sub: false }
    ],
    steps: [
      { id: uid(), text: 'أقرا العنوان مرة وأكتب اللي فاكره من الأول', done: false },
      { id: uid(), text: 'أفكك العنوان لعناصره وأسأل نفسي: إيه اللي محتاجه عشان أفهمه؟', done: false },
      { id: uid(), text: 'أذاكر كل عنوان فرعي وأقفل الكتاب وأشرحه لنفسي', done: false },
      { id: uid(), text: 'أحل مسألتين على القانون', done: false }
    ],
    summary: 'المقاومة هي معارضة المادة لمرور التيار، ووحدة قياسها الأوم. قانون أوم: الجهد = التيار × المقاومة. وكل ما المقاومة تزيد والتيار ثابت، الجهد يزيد.',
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

function blockHead(iconSvg, title, hint, countId){
  const head = el('div', { class: 'block-head' });
  head.innerHTML =
    '<span class="ic">' + iconSvg + '</span>' +
    '<div><h3>' + title + '</h3><span class="hint">' + hint + '</span></div>' +
    '<span class="count" id="' + countId + '"></span>';
  return head;
}

function renderLesson(app, l){
  const bar = el('header', { class: 'topbar' });
  bar.innerHTML =
    '<button class="icon-btn" id="backBtn" aria-label="رجوع">' + ICON.back + '</button>' +
    '<div class="grow"><h1 id="barTitle">' + esc(l.title || 'درس جديد') + '</h1>' +
      '<div class="sub" id="barSub"></div></div>' +
    '<span class="saved-pill" id="savedPill">محفوظ</span>' +
    '<button class="icon-btn" id="menuBtn" aria-label="خيارات">' + ICON.more + '</button>';
  app.appendChild(bar);

  const main = el('main', { class: 'screen', id: 'scroller' });
  const page = el('div', { class: 'page', id: 'page' });
  const paper = el('div', { class: 'paper-wrap bg-' + state.prefs.bg, id: 'paper' });

  /* ---- head ---- */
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
  dateChip.innerHTML = ICON.cal;
  const dateInput = el('input', { type: 'date', id: 'dateInput' });
  dateInput.value = l.date || todayISO();
  const pretty = el('span', { id: 'datePretty', text: fmtDate(dateInput.value) });
  dateInput.addEventListener('change', () => {
    l.date = dateInput.value; touch(l); persist(true);
    pretty.textContent = fmtDate(l.date);
  });
  dateChip.appendChild(dateInput);
  meta.appendChild(dateChip);
  meta.appendChild(pretty);
  head.appendChild(meta);
  paper.appendChild(head);

  /* ---- headings ---- */
  const hBlock = el('section', { class: 'block' });
  hBlock.appendChild(blockHead(ICON.book, 'العناوين', 'الرئيسية والفرعية زي ما هي في الدرس', 'hCount'));
  const hRows = el('div', { class: 'rows', id: 'hRows' });
  hBlock.appendChild(hRows);
  paper.appendChild(hBlock);

  /* ---- steps ---- */
  const sBlock = el('section', { class: 'block' });
  sBlock.appendChild(blockHead(ICON.steps, 'خطوات المذاكرة', 'الخطوات اللي هتمشي عليها انت', 'sCount'));
  const sRows = el('div', { class: 'rows', id: 'sRows' });
  sBlock.appendChild(sRows);
  paper.appendChild(sBlock);

  /* ---- summary ---- */
  const sumBlock = el('section', { class: 'block', id: 'sumBlock' });
  sumBlock.appendChild(blockHead(ICON.note, 'الملخص', 'ملخص الدرس بطريقتك في الآخر', 'sumCount'));
  const sumWrap = el('div', { class: 'summary' });
  const sum = el('textarea', { id: 'summaryInput', placeholder: 'اكتب هنا ملخص الدرس بكلامك انت…' });
  sum.value = l.summary;
  sum.addEventListener('input', () => {
    l.summary = sum.value; touch(l); persist();
    autosize(sum);
    $('#sumCount').textContent = l.summary.trim() ? (l.summary.trim().split(/\s+/).length + ' كلمة') : '';
  });
  sumWrap.appendChild(sum);
  sumBlock.appendChild(sumWrap);
  paper.appendChild(sumBlock);

  const foot = el('div', { class: 'lesson-foot', id: 'lessonFoot' });
  paper.appendChild(foot);

  page.appendChild(paper);
  main.appendChild(page);
  app.appendChild(main);

  /* ---- dock ---- */
  const dock = el('div', { class: 'dock' });
  const drawBtn = el('button', { class: 'btn', id: 'drawBtn' });
  drawBtn.innerHTML = ICON.pen + '<span>رسم</span>';
  drawBtn.addEventListener('click', () => openDraw(l));
  const bgBtn = el('button', { class: 'btn', id: 'bgBtn' });
  bgBtn.innerHTML = ICON.layers + '<span>الخلفية</span>';
  bgBtn.addEventListener('click', () => openBackgroundSheet(l));
  const sumBtn = el('button', { class: 'btn', id: 'sumBtn' });
  sumBtn.innerHTML = ICON.note + '<span>الملخص</span>';
  sumBtn.addEventListener('click', () => {
    sumBlock.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(() => sum.focus(), 320);
  });
  dock.appendChild(drawBtn); dock.appendChild(bgBtn); dock.appendChild(sumBtn);
  app.appendChild(dock);

  /* ---- rows ---- */
  function paintHeadings(){
    hRows.innerHTML = '';
    l.headings.forEach(h => hRows.appendChild(headingRow(l, h, paintHeadings)));
    const addMain = el('button', { class: 'add-row', id: 'addMain' });
    addMain.innerHTML = ICON.plus + '<span>عنوان رئيسي</span>';
    addMain.addEventListener('click', () => {
      const h = { id: uid(), text: '', done: false, sub: false };
      l.headings.push(h); touch(l); persist(); paintHeadings();
      focusRow(h.id);
    });
    hRows.appendChild(addMain);
    autosizeAll(hRows);
    refreshCounts(l);
  }
  function paintSteps(){
    sRows.innerHTML = '';
    l.steps.forEach((s, i) => sRows.appendChild(stepRow(l, s, i, paintSteps)));
    const addStep = el('button', { class: 'add-row', id: 'addStep' });
    addStep.innerHTML = ICON.plus + '<span>خطوة جديدة</span>';
    addStep.addEventListener('click', () => {
      const s = { id: uid(), text: '', done: false };
      l.steps.push(s); touch(l); persist(); paintSteps();
      focusRow(s.id);
    });
    sRows.appendChild(addStep);
    autosizeAll(sRows);
    refreshCounts(l);
  }

  paintHeadings();
  paintSteps();
  refreshCounts(l);
  autosize(sum);
  requestAnimationFrame(() => { autosize(title); autosizeAll(paper); });

  /* ---- topbar actions ---- */
  $('#backBtn', bar).addEventListener('click', () => go('list'));
  $('#menuBtn', bar).addEventListener('click', () => openLessonMenu(l));

  function refreshCounts(ll){
    const hDone = ll.headings.filter(h => h.done).length;
    const sDone = ll.steps.filter(s => s.done).length;
    const hc = $('#hCount'), sc = $('#sCount'), sm = $('#sumCount'), sub = $('#barSub'), ft = $('#lessonFoot');
    if (hc) hc.textContent = ll.headings.length ? (hDone + ' من ' + ll.headings.length) : '';
    if (sc) sc.textContent = ll.steps.length ? (sDone + ' من ' + ll.steps.length) : '';
    if (sm) sm.textContent = ll.summary.trim() ? (ll.summary.trim().split(/\s+/).length + ' كلمة') : '';
    const p = progressOf(ll);
    if (sub) sub.textContent = fmtDate(ll.date) + (p.total ? ' · ' + p.pct + '٪ خلص' : '');
    if (ft) ft.textContent = 'آخر تعديل ' + fmtWhen(ll.updated);
  }
  window.__refreshCounts = () => refreshCounts(l);
}

function focusRow(id){
  const row = $('.row[data-id="' + id + '"]');
  if (!row) return;
  const ta = $('.txt', row);
  if (ta){ ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
}

function headingRow(l, h, repaint){
  const row = el('div', { class: 'row' + (h.sub ? ' sub' : '') + (h.done ? ' done' : ''), 'data-id': h.id });
  const chk = el('button', { class: 'check' + (h.done ? ' on' : ''), 'aria-label': 'خلص' }, ICON.check);
  const ta = el('textarea', { class: 'txt', rows: '1', placeholder: h.sub ? 'عنوان فرعي' : 'عنوان رئيسي' });
  ta.value = h.text;
  const acts = el('div', { class: 'acts' });
  if (!h.sub){
    const b = el('button', { class: 'mini', 'data-act': 'sub', 'aria-label': 'أضف فرعي' }, ICON.plus);
    b.addEventListener('click', () => {
      const idx = l.headings.indexOf(h);
      let at = idx + 1;
      while (at < l.headings.length && l.headings[at].sub) at++;
      const nh = { id: uid(), text: '', done: false, sub: true };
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
      const nh = { id: uid(), text: '', done: false, sub: h.sub };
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
  const ta = el('textarea', { class: 'txt', rows: '1', placeholder: 'خطوة…' });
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
   الرسم على الصفحة
   ============================================================ */
const drawState = { on: false, color: INK_COLORS[0], size: 3, erasing: false, lesson: null };

function ensureInk(l){
  const page = $('#page');
  if (!page) return null;
  let c = $('#ink');
  if (!c){
    c = el('canvas', { id: 'ink' });
    page.appendChild(c);
  }
  return c;
}

function paintInk(l){
  const page = $('#page');
  const c = ensureInk(l);
  if (!page || !c) return;
  const w = page.clientWidth || 1;
  const h = Math.max(page.scrollHeight, page.clientHeight, 1);
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  c.width = Math.round(w * dpr);
  c.height = Math.round(h * dpr);
  c.style.width = w + 'px';
  c.style.height = h + 'px';
  const ctx = c.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  (l.strokes || []).forEach(s => paintStroke(ctx, s));
}

function paintStroke(ctx, s){
  if (!s || !Array.isArray(s.p) || !s.p.length) return;
  if (s.p.length === 2){
    ctx.beginPath();
    ctx.arc(s.p[0], s.p[1], Math.max(s.w / 2, 0.6), 0, Math.PI * 2);
    ctx.fillStyle = s.c;
    ctx.fill();
    return;
  }
  ctx.beginPath();
  ctx.strokeStyle = s.c;
  ctx.lineWidth = s.w;
  ctx.moveTo(s.p[0], s.p[1]);
  for (let i = 2; i < s.p.length; i += 2) ctx.lineTo(s.p[i], s.p[i + 1]);
  ctx.stroke();
}

function openDraw(l){
  const page = $('#page');
  const c = ensureInk(l);
  if (!page || !c) return;
  drawState.on = true;
  drawState.lesson = l;
  drawState.erasing = false;
  const undo = [];
  const redo = [];
  let cur = null;
  let last = null;

  page.classList.add('drawing');
  paintInk(l);
  c.classList.add('active');

  const pr0 = () => page.getBoundingClientRect();
  const toPage = e => {
    const r = pr0();
    return [e.clientX - r.left, e.clientY - r.top];
  };

  const tools = el('div', { class: 'draw-tools', id: 'drawTools' });
  const sw = el('div', { class: 'sw' });
  INK_COLORS.forEach((col, i) => {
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
    page.classList.remove('drawing');
    c.classList.remove('active');
    tools.remove();
    paintInk(l);
    persist(true);
  }

  function localStroke(){
    return { c: drawState.color, w: drawState.size, p: [] };
  }

  c.addEventListener('pointerdown', e => {
    if (!drawState.on) return;
    e.preventDefault();
    c.setPointerCapture(e.pointerId);
    const [x, y] = toPage(e);
    if (drawState.erasing){ eraseAt(x, y); return; }
    cur = localStroke();
    cur.p.push(x, y);
    last = [x, y];
    l.strokes.push(cur);
  });

  c.addEventListener('pointermove', e => {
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
    ctx.strokeStyle = cur.c; ctx.lineWidth = cur.w;
    ctx.beginPath();
    const n = cur.p.length;
    ctx.moveTo(cur.p[n - 4], cur.p[n - 3]);
    ctx.lineTo(cur.p[n - 2], cur.p[n - 1]);
    ctx.stroke();
  });

  function endStroke(){
    if (!cur) return;
    if (cur.p.length < 2) l.strokes.pop();
    cur = null; last = null;
    touch(l); persist();
  }
  c.addEventListener('pointerup', endStroke);
  c.addEventListener('pointercancel', endStroke);
  c.addEventListener('pointerleave', e => { if (cur && e.buttons === 0) endStroke(); });

  function eraseAt(x, y){
    const r = drawState.size + 12;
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
    scrim.classList.remove('on'); sheet.classList.remove('on');
    setTimeout(() => { scrim.remove(); sheet.remove(); }, 280);
    if (history.state && history.state.sheet){ try { history.back(); } catch (e) {} }
  };
  scrim.addEventListener('click', close);
  build(sheet, close);
  return close;
}

function openBackgroundSheet(l){
  openSheet((sheet, close) => {
    sheet.appendChild(el('h4', { text: 'خلفية الصفحة' }));
    sheet.appendChild(el('p', { class: 'note', text: 'اختار شكل الورقة اللي بتحب تذاكر عليها' }));
    const grid = el('div', { class: 'opt-grid' });
    BG_LIST.forEach(bg => {
      const o = el('button', { class: 'opt' + (state.prefs.bg === bg.id ? ' on' : '') });
      o.innerHTML = '<span class="prev bg-' + bg.id + '"></span><span>' + bg.name + '</span>';
      o.addEventListener('click', () => {
        state.prefs.bg = bg.id; persist(true);
        $$('.opt', grid).forEach(x => x.classList.remove('on'));
        o.classList.add('on');
        const paper = $('#paper');
        if (paper){ paper.className = paper.className.replace(/bg-\w+/g, '').trim() + ' bg-' + bg.id; }
        if (l) paintInk(l);
      });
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
    sheet.appendChild(el('p', { class: 'note', text: 'خيارات الدرس' }));

    const dup = el('button', { class: 'list-row' });
    dup.innerHTML = '<span class="ic">' + ICON.copy + '</span><span class="lbl"><b>نسخة من الدرس</b><small>عشان تبدأ منه في درس تاني</small></span>';
    dup.addEventListener('click', () => {
      const copy = normalizeLesson(JSON.parse(JSON.stringify(l)));
      copy.id = uid(); copy.title = (l.title || 'درس') + ' — نسخة'; copy.created = Date.now(); copy.updated = Date.now();
      state.lessons.unshift(copy); persist(true); close(); go('list');
      toast('اتعملت نسخة');
    });

    const txt = el('button', { class: 'list-row' });
    txt.innerHTML = '<span class="ic">' + ICON.text + '</span><span class="lbl"><b>نسخ الدرس كنص</b><small>عناوين وخطوات وملخص — للصق في أي حتة</small></span>';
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
      state.lessons.splice(idx, 1); persist(true); close(); go('list');
      toast('اتمسح الدرس', { label: 'تراجع', run: () => { state.lessons.splice(idx, 0, l); persist(true); go('list'); } });
    });

    sheet.appendChild(dup); sheet.appendChild(txt); sheet.appendChild(del);
  });
}

function lessonToText(l){
  const out = [];
  out.push(l.title || 'درس من غير عنوان');
  out.push(fmtDate(l.date));
  out.push('');
  out.push('— العناوين —');
  l.headings.forEach(h => out.push((h.done ? '[x] ' : '[ ] ') + (h.sub ? '   - ' : '• ') + h.text));
  out.push('');
  out.push('— الخطوات —');
  l.steps.forEach((s, i) => out.push((s.done ? '[x] ' : '[ ] ') + (i + 1) + '. ' + s.text));
  out.push('');
  out.push('— الملخص —');
  out.push(l.summary || '');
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
    sheet.appendChild(el('p', { class: 'note', text: 'النسخ الاحتياطي وبياناتك' }));

    const exp = el('button', { class: 'list-row' });
    exp.innerHTML = '<span class="ic">' + ICON.down + '</span><span class="lbl"><b>نسخة احتياطية</b><small>ملف فيه كل دروسك — احفظه في أي حتة</small></span>';
    exp.addEventListener('click', () => {
      const d = new Date();
      downloadFile('mzakra-' + d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '.json', JSON.stringify(state, null, 1), 'application/json');
      toast('اتنزلت النسخة');
    });

    const imp = el('button', { class: 'list-row' });
    imp.innerHTML = '<span class="ic">' + ICON.up + '</span><span class="lbl"><b>استرجاع نسخة</b><small>هيضيف الدروس اللي في الملف</small></span>';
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
    about.innerHTML = '<span class="ic">' + ICON.book + '</span><span class="lbl"><b>مذاكرة</b><small>الإصدار ' + APP_VER + ' · بياناتك محفوظة على جهازك بس</small></span>';

    sheet.appendChild(exp); sheet.appendChild(imp); sheet.appendChild(file); sheet.appendChild(about);

    sheet.appendChild(el('h4', { text: 'خلفية الصفحة', style: 'margin-top:18px' }));
    const grid = el('div', { class: 'opt-grid' });
    BG_LIST.forEach(bg => {
      const o = el('button', { class: 'opt' + (state.prefs.bg === bg.id ? ' on' : '') });
      o.innerHTML = '<span class="prev bg-' + bg.id + '"></span><span>' + bg.name + '</span>';
      o.addEventListener('click', () => {
        state.prefs.bg = bg.id; persist(true);
        $$('.opt', grid).forEach(x => x.classList.remove('on'));
        o.classList.add('on');
      });
      grid.appendChild(o);
    });
    sheet.appendChild(grid);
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
  applyPrefs();
  render();

  window.addEventListener('resize', handleResize);
  window.addEventListener('orientationchange', () => setTimeout(handleResize, 250));

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape'){
      if (drawState.on && window.__closeDraw) window.__closeDraw();
    }
  });

  window.addEventListener('popstate', () => {
    if (drawState.on && window.__closeDraw){ window.__closeDraw(); return; }
    if (route.name === 'lesson'){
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
