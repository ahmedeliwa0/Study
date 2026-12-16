/* ============================================================
   الرسم جوه الملخص
   ============================================================ */
const drawState = { on: false, color: INK_COLORS[0], size: 3, erasing: false, lesson: null };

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
    ctx.fillStyle = s.c;
    ctx.fill();
    return;
  }
  ctx.beginPath();
  ctx.strokeStyle = s.c;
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
    ctx.strokeStyle = cur.c; ctx.lineWidth = cur.w / k;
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
    sheet.appendChild(el('p', { class: 'note', text: 'النسخ الاحتياطي وبياناتك' }));
    sheet.appendChild(el('p', { class: 'note', style: 'margin-top:-8px', text: 'دروسك محفوظة جوه المتصفح اللي فاتح منه الملف. لو مسحت بيانات المتصفح هتروح، فخد نسخة احتياطية من وقت للتاني.' }));

    const syncRow = el('button', { class: 'list-row' });
    syncRow.innerHTML = '<span class="ic">' + ICON.layers + '</span><span class="lbl"><b>المزامنة</b><small>' + esc(syncLabel()) + (state.sync.last ? ' · ' + esc(fmtWhen(state.sync.last)) : '') + '</small></span>';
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

    // المساحة اللي دروسك واخداها على الجهاز فعلاً (بايتات النص المحفوظ)،
    // مش كوتا المتصفح — الكوتا رقم مش مفيد للمستخدم
    let used = 0;
    try { used = new TextEncoder().encode(localStorage.getItem(KEY) || '').length; } catch (e) {}
    const kb = used / 1024;
    const usedTxt = kb < 1 ? 'أقل من كيلو' : (kb < 1000 ? Math.round(kb) + ' كيلو' : (kb / 1024).toFixed(1) + ' ميجا');
    const pendingTxt = driveLocalCount() ? ' · ' + driveLocalCount() + ' تسجيل لسه على الجهاز' : '';
    const audioTxt = driveLinked() ? 'التسجيلات الصوتية بتترفع على Google Drive'
      : driveConfigured() ? 'التسجيلات الصوتية على جهازك — اربط Google Drive من فوق'
      : 'التسجيلات الصوتية بتفضل على جهازك';
    const about = el('div', { class: 'list-row' });
    about.innerHTML = '<span class="ic">' + ICON.book + '</span><span class="lbl"><b>مذاكرة · الإصدار ' + APP_VER + '</b>' +
      '<small>المساحة المستخدمة على جهازك: ' + usedTxt + pendingTxt + '</small>' +
      '<small>' + audioTxt + '</small></span>';

    sheet.appendChild(exp); sheet.appendChild(imp); sheet.appendChild(file); sheet.appendChild(about);

    // خلفية الملخص مكانها صفحة الدرس (زرار «الخلفية» في الشريط السفلي)، مش الإعدادات
  });
}
