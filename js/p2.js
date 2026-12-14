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
