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
