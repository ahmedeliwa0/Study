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
  // أول فتح بعد التحديث: نحوّل بيانات النسخة القديمة للشكل الجديد ونحفظها مرة واحدة
  if (state.__migrated){ delete state.__migrated; persist(true); }
  applyPrefs();
  render();
  syncBoot();
  driveBoot();

  window.addEventListener('resize', handleResize);
  window.addEventListener('orientationchange', () => setTimeout(handleResize, 250));

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape'){
      if (drawState.on && window.__closeDraw){ window.__closeDraw(); return; }
      if (typeof window.__closeSumFull === 'function' && $('#sumFull')) window.__closeSumFull();
    }
  });

  window.addEventListener('popstate', () => {
    if (drawState.on && window.__closeDraw){ window.__closeDraw(); return; }
    if ($('#sumFull') && typeof window.__closeSumFull === 'function'){ window.__closeSumFull(); return; }
    if (route.name === 'lesson' || route.name === 'schedule'){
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
