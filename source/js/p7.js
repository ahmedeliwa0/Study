/* ============================================================
   شل الأندرويد (APK): زرار الرجوع والخروج
   الكود ده بيشتغل جوه الـ APK بس؛ في المتصفح مفيش MzakraShell فبيسكت.
   ============================================================ */
(function () {
  const Cap = window.Capacitor;
  const shell = (Cap && Cap.Plugins && Cap.Plugins.MzakraShell) || null;

  function askExit(){
    openSheet((sheet, close) => {
      sheet.appendChild(el('h4', { text: 'تخرج من مذاكرة؟' }));
      sheet.appendChild(el('p', { class: 'note', text: 'دروسك محفوظة على الجهاز، وهتلاقيها زي ما هي لما تفتح تاني.' }));
      const out = el('button', { class: 'list-row danger' });
      out.innerHTML = '<span class="ic">' + ICON.close + '</span><span class="lbl"><b>خروج</b><small>هقفل التطبيق</small></span>';
      out.addEventListener('click', () => {
        close();
        if (shell){ try { shell.exit().catch(() => {}); } catch (e) {} }
        else toast('اقفل التطبيق من زرار الهوم');
      });
      const stay = el('button', { class: 'list-row' });
      stay.innerHTML = '<span class="ic">' + ICON.book + '</span><span class="lbl"><b>كمّل مذاكرة</b><small>أرجع زي ما كنت</small></span>';
      stay.addEventListener('click', close);
      sheet.appendChild(out);
      sheet.appendChild(stay);
    });
  }

  /* زرار الرجوع في الأندرويد بينده الدالة دي: خطوة واحدة لورا،
     وفي أول شاشة بيسأل قبل ما يخرج بدل ما يقفل التطبيق من ورا ظهره. */
  window.__mzakraBack = function () {
    try {
      if (window.__sheetClose){ window.__sheetClose(); return true; }
      if (typeof drawState !== 'undefined' && drawState.on && window.__closeDraw){ window.__closeDraw(); return true; }
      if ($('#sumFull') && typeof window.__closeSumFull === 'function'){ window.__closeSumFull(); return true; }
      if (route.name === 'lesson'){ go('list'); return true; }
      askExit();
      return true;
    } catch (e) { return false; }
  };

  window.__mzakraShell = !!shell;
})();
