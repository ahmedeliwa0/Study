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

