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
