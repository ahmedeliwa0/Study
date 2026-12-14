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
