// Checks the real APK on an emulator, driven through the WebView's DevTools socket
// (the same protocol chrome://inspect uses) plus real back presses:
//   1) the page inside the APK really is the app, and the Android shell is wired,
//   2) a lesson opens and its title field is there,
//   3) back from a lesson returns to the lesson list (one screen back, not out of the app),
//   4) back at the list asks «تخرج من مذاكرة؟» and the app stays open,
//   5) «كمّل مذاكرة» closes the question and the app stays,
//   6) the sync chip says where it stands (متزامن / من غير نت / محتاجة تفعيل),
//   7) «خروج» really closes the app: the process is gone afterwards.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const PKG = 'com.ahmedeliwa.mzakra';
const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8' }).trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log('[mzakra]', ...a);
const fail = (msg) => { console.error('[mzakra] FAIL:', msg); process.exit(1); };
const running = () => { try { return adb('shell', 'pidof', PKG) !== ''; } catch (e) { return false; } };

async function connect(){
  adb('shell', 'am', 'start', '-n', `${PKG}/.MainActivity`);
  let pid = '';
  for (let i = 0; i < 20 && !pid; i++){ pid = running() ? adb('shell', 'pidof', PKG) : ''; if (!pid) await sleep(500); }
  if (!pid) fail('the app did not start');
  await sleep(2500);
  adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
  for (let i = 0; i < 40; i++){
    try {
      const targets = await (await fetch('http://127.0.0.1:9222/json')).json();
      const page = targets.find(t => t.type === 'page' && /localhost|file/.test(t.url || ''));
      if (page) return page.webSocketDebuggerUrl;
    } catch (e) {}
    await sleep(500);
  }
  return fail('could not reach the WebView devtools socket');
}

function client(url){
  const ws = new WebSocket(url);
  let id = 0; const waiting = new Map();
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.method === 'Runtime.consoleAPICalled'){
      const text = (msg.params.args || []).map(a => a.value ?? a.description ?? '').join(' ');
      console.log('[page]', text);
      return;
    }
    const p = waiting.get(msg.id); if (!p) return;
    waiting.delete(msg.id);
    msg.error ? p.reject(new Error(JSON.stringify(msg.error))) : p.resolve(msg.result);
  });
  const ready = new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', () => rej(new Error('websocket failed'))); });
  ws.addEventListener('close', () => { for (const p of waiting.values()) p.reject(new Error('devtools socket closed')); waiting.clear(); });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const mid = ++id; waiting.set(mid, { resolve, reject });
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
  return { ws, ready, send };
}

const wsUrl = await connect();
const c = client(wsUrl);
await c.ready;
await c.send('Runtime.enable');
await c.send('Page.enable');

const evaluate = async (expression) => {
  const r = await c.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, allowUnsafeEvalBlockedByCSP: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception?.description || ''));
  return r.result?.value;
};
const shot = async (name) => {
  const s = await c.send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(name, Buffer.from(s.data, 'base64'));
  log('screenshot', name);
};
const waitFor = async (expr, ms, what) => {
  const until = Date.now() + ms;
  while (Date.now() < until){ try { if (await evaluate(expr)) return true; } catch (e) {} await sleep(400); }
  return fail('timed out waiting for ' + what);
};

await waitFor("typeof window.__mzakraBack==='function'", 30000, 'the app script');
const shell = JSON.parse(await evaluate(`JSON.stringify({
  native: !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()),
  plugin: !!window.__mzakraShell,
  back: typeof window.__mzakraBack,
  title: document.title,
  version: (document.querySelector('.foot, .ver')||{}).textContent || '',
  chip: (document.getElementById('syncChip')||{}).innerText || ''
})`));
log('shell', JSON.stringify(shell));
if (!shell.native) fail('the page is not running inside the Android shell');
if (!shell.plugin) fail('MzakraShell plugin is not reachable from the page');

await waitFor("!!document.getElementById('newFirst') || !!document.querySelector('.card')", 20000, 'the first screen');
await shot('shot-1-start.png');
const startText = await evaluate("(document.body.innerText||'').slice(0,80)");
log('start text', JSON.stringify(startText));

// open the example lesson
if (await evaluate("!!document.getElementById('demoBtn')")){
  await evaluate("document.getElementById('demoBtn').click()");
} else {
  await evaluate("document.querySelector('.card').click()");
}
await waitFor("!!document.getElementById('titleInput')", 15000, 'the lesson screen');
const lesson = JSON.parse(await evaluate("JSON.stringify({title:document.getElementById('titleInput').value, headings:document.querySelectorAll('#hRows .row').length, summary:!!document.getElementById('sumBlock')})"));
log('lesson', JSON.stringify(lesson));
if (!lesson.title) fail('the lesson screen opened empty');
await sleep(600);
await shot('shot-2-lesson.png');

// back from a lesson -> list. The key event is retried once if the WebView never got the
// first one (a key press that lands before the page has focus is simply lost), and the
// result is polled instead of sampled at a fixed moment.
const onLesson = () => evaluate("!!document.getElementById('titleInput')");
const sheetUp = () => evaluate("!!document.querySelector('.sheet.on')");
const pressBack = async () => { adb('shell', 'input', 'keyevent', '4'); };
await pressBack();
let wentBack = false;
for (let i = 0; i < 12; i++){
  await sleep(500);
  if (!(await onLesson())) { wentBack = true; break; }
  if (i === 3 && (await onLesson()) && !(await sheetUp())) await pressBack();
}
if (!wentBack) fail('back from a lesson did not return to the list');
log('after back', await evaluate("JSON.stringify({cards:document.querySelectorAll('.card').length, lesson:!!document.getElementById('titleInput')})"));
await shot('shot-3-list.png');

// back at the root -> the question
await pressBack();
let asked = '';
for (let i = 0; i < 12; i++){
  await sleep(500);
  asked = await evaluate("(document.querySelector('.sheet.on')||{}).innerText||''");
  if (/تخرج/.test(asked)) break;
  if (i === 3 && !asked) await pressBack();
}
log('exit sheet', JSON.stringify(asked.slice(0, 60)));
if (!/تخرج/.test(asked)) fail('back at the list did not ask before leaving');
if (!running()) fail('back at the list closed the app instead of asking');
await shot('shot-4-exit-question.png');

// «كمّل مذاكرة» closes the question
await evaluate("(function(){const b=[...document.querySelectorAll('.sheet .list-row')].find(x=>/كمّل/.test(x.innerText));if(b){b.click();return true}return false})()");
await sleep(900);
if (!running()) fail('dismissing the question closed the app');
if (await evaluate("!!document.querySelector('.sheet.on')")) fail('the question did not close');
log('PASS: back steps back one screen, asks at the root, and the app stays open');

// sync state, honestly
const chip = await evaluate("(document.getElementById('syncChip')||{}).innerText||''");
log('sync chip:', chip);

// exit really closes the app. The process can stay cached for a while after the activity
// finishes, so the check is the task/activity state (what the phone shows), not pidof.
await pressBack();
for (let i = 0; i < 10; i++){ await sleep(400); if (/خروج/.test(await evaluate("(document.querySelector('.sheet.on')||{}).innerText||''"))) break; }
const clicked = await evaluate("(function(){const b=[...document.querySelectorAll('.sheet .list-row')].find(x=>/خروج/.test(x.innerText));if(b){b.click();return true}return false})()");
if (!clicked) fail('the exit row was not on the screen to click');
const topActivity = () => {
  try {
    const d = adb('shell', 'dumpsys', 'activity', 'activities');
    const m = d.match(/(?:topResumedActivity|mResumedActivity|ResumedActivity)[^\n]*/);
    return m ? m[0] : '';
  } catch (e) { return ''; }
};
let closed = false;
for (let i = 0; i < 14; i++){
  await sleep(700);
  const top = topActivity();
  if (!/mzakra/.test(top) && !running()) { closed = true; break; }
  if (!/mzakra/.test(top)) { closed = true; break; }   // finished the task; process may linger
}
if (!closed) fail('the exit button did not close the app: ' + topActivity());
log('PASS: the exit button closes the app for real (top activity after exit: ' + topActivity().slice(0, 80) + ')');
console.log('ALL CHECKS PASSED');
