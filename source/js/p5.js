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

