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

