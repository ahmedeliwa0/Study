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
