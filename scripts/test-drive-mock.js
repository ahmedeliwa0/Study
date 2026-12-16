// يُحقن في الصفحة قبل ما كود التطبيق يشتغل (اختبار بس — مش جزء من التطبيق).
// بيعمل بديل لـ Google Identity Services و Drive API في الذاكرة، عشان الاختبار
// يعدي على نفس مسار الكود الحقيقي (رفع → تأكيد قراءة → حفظ المرجع → مسح المحلي).
(function () {
  const M = {
    mode: 'ok',            // ok | offline | authfail | upload500 | verifyBad
    files: [],             // {id, name, mimeType, parents, appProperties, bytes, trashed}
    folders: [],
    tokenCalls: 0,
    permissionsCalls: 0,
    uploads: 0,
    reads: 0,
    failPersist: 0,        // عدد مرات فشل الحفظ القادمة (محاكاة امتلاء المساحة)
    seq: 0
  };
  window.__driveMock = M;

  // الحالة بتفضل موجودة بعد إعادة تحميل الصفحة (sessionStorage) عشان الاختبار يقدر يتأكد
  // إن الملفات اللي على «درايف» هي نفسها قبل وبعد الريستارت.
  M.save = function () {
    try {
      sessionStorage.setItem('__driveMockState', JSON.stringify({
        files: M.files, folders: M.folders, seq: M.seq, uploads: M.uploads,
        reads: M.reads, tokenCalls: M.tokenCalls, permissionsCalls: M.permissionsCalls
      }));
    } catch (e) {}
  };
  try {
    const saved = JSON.parse(sessionStorage.getItem('__driveMockState') || 'null');
    if (saved) {
      M.files = saved.files || [];
      M.folders = saved.folders || [];
      M.seq = saved.seq || 0;
      M.uploads = saved.uploads || 0;
      M.reads = saved.reads || 0;
      M.tokenCalls = saved.tokenCalls || 0;
      M.permissionsCalls = saved.permissionsCalls || 0;
    }
  } catch (e) {}

  const enc = new TextEncoder();

  function json(obj, status) {
    return new Response(JSON.stringify(obj), {
      status: status || 200,
      headers: { 'Content-Type': 'application/json' }
    });
  }
  function bytesResponse(bytes, type) {
    return new Response(new Blob([new Uint8Array(bytes)], { type: type || 'audio/webm' }), {
      status: 200,
      headers: { 'Content-Type': type || 'audio/webm' }
    });
  }

  // ---- بديل Google Identity Services ----
  window.google = {
    accounts: {
      oauth2: {
        initTokenClient: function (cfg) {
          return {
            requestAccessToken: function (opts) {
              M.tokenCalls++;
              setTimeout(function () {
                if (M.mode === 'authfail') {
                  if (cfg.error_callback) cfg.error_callback({ type: 'interaction_required' });
                  return;
                }
                cfg.callback({ access_token: 'fake-token', expires_in: 3600, scope: cfg.scope });
              }, 5);
            }
          };
        }
      }
    }
  };

  // ---- تحليل multipart بسيط على مستوى البايتات ----
  function parseMultipart(buf, boundary) {
    const dash = enc.encode('--' + boundary);
    const out = { json: null, media: null, mediaType: '' };
    let i = 0;
    const marks = [];
    while (true) {
      const at = indexOf(buf, dash, i);
      if (at < 0) break;
      marks.push(at);
      i = at + dash.length;
    }
    for (let k = 0; k < marks.length; k++) {
      const start = marks[k] + dash.length;
      const end = (k + 1 < marks.length) ? marks[k + 1] : buf.length;
      let seg = buf.subarray(start, end);
      // نشيل CRLF اللي بعد الحد
      if (seg[0] === 13 && seg[1] === 10) seg = seg.subarray(2);
      if (seg.length < 4) continue;
      const hdrEnd = indexOf(seg, enc.encode('\r\n\r\n'), 0);
      if (hdrEnd < 0) continue;
      const head = new TextDecoder().decode(seg.subarray(0, hdrEnd)).toLowerCase();
      let body = seg.subarray(hdrEnd + 4);
      // نشيل CRLF اللي قبل الحد الجاي
      if (body.length >= 2 && body[body.length - 2] === 13 && body[body.length - 1] === 10) {
        body = body.subarray(0, body.length - 2);
      }
      if (head.indexOf('application/json') >= 0) {
        try { out.json = JSON.parse(new TextDecoder().decode(body)); } catch (e) {}
      } else {
        out.media = body;
        const m = head.match(/content-type:\s*([^\r\n]+)/);
        out.mediaType = m ? m[1].trim() : 'audio/webm';
      }
    }
    return out;
  }
  function indexOf(hay, needle, from) {
    for (let i = from; i <= hay.length - needle.length; i++) {
      let ok = true;
      for (let j = 0; j < needle.length; j++) { if (hay[i + j] !== needle[j]) { ok = false; break; } }
      if (ok) return i;
    }
    return -1;
  }
  function qValue(q, re) {
    const m = String(q || '').match(re);
    return m ? m[1] : '';
  }

  // ---- بديل fetch لمسارات جوجل ----
  const realFetch = window.fetch.bind(window);
  window.fetch = async function (url, opt) {
    const u = String(url && url.url ? url.url : url);
    opt = opt || {};

    if (u.indexOf('firestore.googleapis.com') >= 0 || u.indexOf('identitytoolkit.googleapis.com') >= 0 ||
        u.indexOf('securetoken.googleapis.com') >= 0 || u.indexOf('accounts.google.com') >= 0) {
      throw new TypeError('Failed to fetch (offline in test)');
    }
    if (u.indexOf('www.googleapis.com') < 0) return realFetch(url, opt);

    const headers = opt.headers || {};
    const auth = headers.Authorization || headers.authorization || '';

    if (u.indexOf('/permissions') >= 0) { M.permissionsCalls++; M.save(); }
    if (M.mode === 'offline') throw new TypeError('Failed to fetch (offline)');
    if (M.mode === 'authfail' || auth !== 'Bearer fake-token') {
      return json({ error: { code: 401, message: 'Invalid Credentials' } }, 401);
    }

    const isUpload = u.indexOf('/upload/drive/v3/files') >= 0;
    const isList = !isUpload && /\/drive\/v3\/files\?/.test(u);
    const isMeta = !isUpload && /\/drive\/v3\/files\/[^?]+/.test(u) && u.indexOf('alt=media') < 0;
    const isMedia = u.indexOf('alt=media') >= 0;

    // فولدر جديد
    if (!isUpload && opt.method === 'POST' && u.indexOf('/drive/v3/files') >= 0) {
      const meta = JSON.parse(opt.body);
      const id = 'folder-' + (++M.seq);
      const f = { id: id, name: meta.name, mimeType: meta.mimeType, parents: [], appProperties: meta.appProperties || {}, bytes: [], trashed: false };
      M.folders.push(f); M.files.push(f); M.save();
      return json({ id: id, name: f.name });
    }

    if (isUpload) {
      if (M.mode === 'upload500') return json({ error: { code: 500 } }, 500);
      const boundary = (headers['Content-Type'] || headers['content-type'] || '').split('boundary=')[1];
      const buf = new Uint8Array(await new Response(opt.body).arrayBuffer());
      const parts = parseMultipart(buf, boundary);
      if (!parts.json || !parts.media) return json({ error: { code: 400, message: 'bad multipart' } }, 400);
      const id = 'file-' + (++M.seq);
      const f = {
        id: id,
        name: parts.json.name,
        mimeType: parts.mediaType || parts.json.mimeType || 'audio/webm',
        parents: parts.json.parents || [],
        appProperties: parts.json.appProperties || {},
        bytes: Array.from(parts.media),
        trashed: false
      };
      M.files.push(f);
      M.uploads++; M.save();
      return json({ id: id, name: f.name, size: f.bytes.length, appProperties: f.appProperties });
    }

    if (isList) {
      const q = decodeURIComponent(qValue(u, /[?&]q=([^&]*)/));
      let found = [];
      if (q.indexOf('appProperties has') >= 0) {
        const key = qValue(q, /value='([^']*)'/);
        found = M.files.filter(function (f) { return !f.trashed && f.appProperties && f.appProperties.mzkKey === key; });
      } else if (q.indexOf('application/vnd.google-apps.folder') >= 0) {
        found = M.folders.filter(function (f) { return !f.trashed; });
      }
      return json({ files: found.map(function (f) { return { id: f.id, name: f.name, size: f.bytes.length, trashed: f.trashed }; }) });
    }

    if (isMedia) {
      const id = qValue(u, /\/drive\/v3\/files\/([^?]+)/);
      const f = M.files.find(function (x) { return x.id === id; });
      if (!f) return json({ error: { code: 404 } }, 404);
      M.reads++; M.save();
      if (M.mode === 'verifyBad') {
        const bad = f.bytes.slice();
        bad[0] = 7;
        return bytesResponse(bad, f.mimeType);
      }
      return bytesResponse(f.bytes, f.mimeType);
    }

    if (isMeta) {
      const id = qValue(u, /\/drive\/v3\/files\/([^?]+)/);
      const f = M.files.find(function (x) { return x.id === id; });
      if (!f) return json({ error: { code: 404 } }, 404);
      return json({ id: f.id, name: f.name, size: f.bytes.length, trashed: f.trashed, mimeType: f.mimeType });
    }

    return json({ error: { code: 404, message: 'unhandled ' + u } }, 404);
  };

  // ---- محاكاة امتلاء مساحة الحفظ ----
  const realSet = Storage.prototype.setItem;
  Storage.prototype.setItem = function (k, v) {
    if (M.failPersist > 0 && String(k) === 'mzakra.v1') {
      M.failPersist--;
      const e = new Error('QuotaExceededError');
      e.name = 'QuotaExceededError';
      throw e;
    }
    return realSet.call(this, k, v);
  };
})();
