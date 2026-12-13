// مزامنة أداة لجان الاختبارات مع Supabase + تسجيل الدخول + تحديث التطبيق
(function () {
  'use strict';
  var CFG = window.LJ_CFG || {};
  var configured = !!(CFG.url && CFG.key && window.supabase);
  var sb = configured ? window.supabase.createClient(CFG.url, CFG.key, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: 'lj_auth' }
  }) : null;
  var user = null;
  var ready = sb ? sb.auth.getSession().then(function (r) {
    user = (r.data && r.data.session && r.data.session.user) || null; return user;
  }).catch(function () { return null; }) : Promise.resolve(null);

  var T = 'lj_docs';
  var keyOf = function (p) { return String(p).split('/').pop(); }; // idx أو s_<id>

  // واجهة مطابقة لما تتوقعه الأداة: db.doc(path).get/set/delete
  var dbApi = {
    doc: function (p) {
      var k = keyOf(p);
      return {
        get: async function () {
          var r = await sb.from(T).select('t,json').eq('path', k).maybeSingle();
          if (r.error) throw r.error;
          var d = r.data;
          return { exists: !!d, data: function () { return d; }, metadata: { fromCache: false } };
        },
        set: async function (v) {
          var r = await sb.from(T).upsert({ user_id: user.id, path: k, t: v.t, json: v.json, updated_at: new Date().toISOString() });
          if (r.error) throw r.error;
          markSynced();
        },
        delete: async function () {
          var r = await sb.from(T).delete().eq('path', k);
          if (r.error) throw r.error;
        }
      };
    }
  };
  window.ljCloud = {
    use: async function (n) {
      var u = await ready;
      if (!u) return null;
      return n === 'db' ? dbApi : { id: async function () { return u.id; } };
    }
  };

  // ---------- واجهة الحساب ----------
  var css = '#ljc{position:fixed;left:14px;bottom:14px;z-index:50;display:flex;align-items:center;gap:6px;border:1px solid #2a3441;background:#121a26;color:#e9eef4;border-radius:999px;padding:8px 14px;font:600 14px/1.2 inherit;font-family:inherit;cursor:pointer;box-shadow:0 2px 10px #0004;min-height:44px}' +
    '#ljc i{width:10px;height:10px;border-radius:50%;background:#8b98a8;display:inline-block}#ljc.on i{background:#3ccf7a}#ljc.err i{background:#e8a21a}' +
    '#ljd{border:0;border-radius:14px;padding:22px;width:min(92vw,400px);font-family:inherit}#ljd::backdrop{background:#0008}' +
    '#ljd h3{margin:0 0 6px;font-size:20px}#ljd p{margin:0 0 12px;font-size:14px;opacity:.8}#ljd label{display:block;font-size:14px;margin:10px 0 4px}' +
    '#ljd input{width:100%;box-sizing:border-box;font:inherit;font-size:16px;padding:10px;border:1px solid #c5ccd6;border-radius:8px}' +
    '#ljd .r{display:flex;gap:8px;margin-top:16px;flex-wrap:wrap}#ljd button{font:inherit;font-weight:600;padding:10px 16px;border-radius:8px;border:1px solid #c5ccd6;background:transparent;color:inherit;cursor:pointer;min-height:44px}' +
    '#ljd button.p{background:#d9462b;border-color:#d9462b;color:#fff}#ljd .e{color:#c0392b;font-size:14px;min-height:1.2em;margin-top:8px}' +
    '#ljn{position:fixed;left:50%;transform:translateX(-50%);top:12px;z-index:60;background:#1f6fd1;color:#fff;border-radius:10px;padding:10px 14px;font:600 15px/1.4 inherit;font-family:inherit;display:flex;gap:10px;align-items:center;box-shadow:0 4px 16px #0005}' +
    '#ljn button{font:inherit;border:0;border-radius:8px;padding:6px 12px;background:#fff;color:#1f6fd1;cursor:pointer}' +
    '@media print{#ljc,#ljd,#ljn{display:none!important}}';

  var btn, dlg, lastSync = 0;
  function el(h) { var d = document.createElement('div'); d.innerHTML = h; return d.firstElementChild; }
  function markSynced() { lastSync = Date.now(); if (btn) { btn.className = 'on'; } }
  function setBtn() {
    if (!btn) return;
    if (!configured) { btn.className = ''; btn.lastChild.textContent = 'بدون مزامنة'; return; }
    btn.className = user ? 'on' : '';
    btn.lastChild.textContent = user ? 'متزامن' : 'تسجيل الدخول';
  }

  function openDlg() {
    if (!configured) {
      dlg.innerHTML = '<h3>المزامنة غير مفعّلة</h3><p>لم يُضبط ربط قاعدة البيانات بعد، لذلك تُحفظ بياناتك على هذا الجهاز فقط.</p><div class="r"><button class="p" data-x>حسنًا</button></div>';
    } else if (user) {
      dlg.innerHTML = '<h3>حسابك</h3><p>' + esc(user.email || '') + '</p><p>بياناتك تُحفظ في حسابك وتظهر على كل أجهزتك.' +
        (lastSync ? '<br>آخر حفظ: ' + new Date(lastSync).toLocaleTimeString('ar-SA') : '') + '</p>' +
        '<div class="r"><button class="p" data-sync>تحديث من الحساب الآن</button><button data-out>تسجيل الخروج</button><button data-x>إغلاق</button></div>';
    } else {
      dlg.innerHTML = '<h3>تسجيل الدخول</h3><p>سجّل الدخول ليُحفظ عملك في حسابك ويظهر على الآيباد والكمبيوتر.</p>' +
        '<form><label>البريد الإلكتروني</label><input type="email" name="e" autocomplete="username" dir="ltr" required>' +
        '<label>كلمة المرور</label><input type="password" name="p" autocomplete="current-password" dir="ltr" required>' +
        '<div class="e"></div><div class="r"><button class="p" type="submit">دخول</button><button type="button" data-skip>متابعة بدون مزامنة</button></div></form>';
    }
    dlg.onclick = async function (ev) {
      var b = ev.target.closest('button'); if (!b) return;
      if (b.hasAttribute('data-x')) dlg.close();
      if (b.hasAttribute('data-skip')) { localStorage.setItem('lj_skip', '1'); dlg.close(); }
      if (b.hasAttribute('data-sync')) location.reload();
      if (b.hasAttribute('data-out')) { await sb.auth.signOut(); location.reload(); }
    };
    var f = dlg.querySelector('form');
    if (f) f.onsubmit = async function (ev) {
      ev.preventDefault();
      var e = f.querySelector('.e'), sbm = f.querySelector('[type=submit]');
      e.textContent = ''; sbm.disabled = true; sbm.textContent = 'جارٍ الدخول…';
      var r = await sb.auth.signInWithPassword({ email: f.e.value.trim(), password: f.p.value });
      sbm.disabled = false; sbm.textContent = 'دخول';
      if (r.error) {
        var m = String(r.error.message || '');
        e.textContent = /invalid/i.test(m) ? 'البريد أو كلمة المرور غير صحيحة.' :
          /fetch|network/i.test(m) ? 'تعذّر الاتصال بالإنترنت.' : 'تعذّر الدخول: ' + m;
        return;
      }
      localStorage.removeItem('lj_skip');
      user = r.data.user;
      try { await adoptRemote(); } catch (x) {}
      location.reload();
    };
    if (!dlg.open) { try { dlg.showModal(); } catch (x) { dlg.setAttribute('open', ''); } }
  }
  // عند أول دخول من جهاز جديد: افتح موسم الحساب بدل موسم فارغ أنشأه هذا الجهاز
  async function adoptRemote() {
    var r = await sb.from(T).select('json').eq('path', 'idx').maybeSingle();
    if (r.error || !r.data) return;
    var ri = JSON.parse(r.data.json), li = null;
    try { li = JSON.parse(localStorage.getItem('lj_idx')); } catch (x) {}
    var has = function (id) { try { var s = JSON.parse(localStorage.getItem('lj_s_' + id)); return !!(s && s.t); } catch (x) { return false; } };
    if (li && has(li.cur)) return; // على هذا الجهاز عمل محفوظ: تتولى الأداة الدمج
    var ni = { cur: ri.cur, seasons: ri.seasons.slice() };
    if (li) li.seasons.forEach(function (s) { if (has(s.id) && !ni.seasons.some(function (x) { return x.id === s.id; })) ni.seasons.push(s); });
    if (li && li.cur && !has(li.cur)) localStorage.removeItem('lj_s_' + li.cur);
    localStorage.setItem('lj_idx', JSON.stringify(ni));
  }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }

  // ---------- اكتشاف تعديلات من جهاز آخر ----------
  function localT() {
    try {
      var ix = JSON.parse(localStorage.getItem('lj_idx'));
      var s = JSON.parse(localStorage.getItem('lj_s_' + ix.cur));
      return { cur: ix.cur, t: (s && s.t) || 0 };
    } catch (x) { return null; }
  }
  var checking = false, notified = false;
  async function check(auto) {
    if (!user || checking || !navigator.onLine) return;
    var l = localT(); if (!l) return;
    checking = true;
    try {
      var r = await sb.from(T).select('t').eq('path', 's_' + l.cur).maybeSingle();
      if (!r.error) markSynced();
      if (!r.error && r.data && Number(r.data.t) > l.t + 500) {
        if (auto) { location.reload(); return; }
        if (!notified) {
          notified = true;
          var n = el('<div id="ljn">توجد تعديلات أحدث من جهاز آخر <button>تحديث</button></div>');
          n.querySelector('button').onclick = function () { location.reload(); };
          document.body.appendChild(n);
        }
      }
    } catch (x) { if (btn) btn.className = 'err'; }
    checking = false;
  }

  function init() {
    if (!configured) return; // نسخة الجهاز فقط: بلا زر مزامنة
    var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    btn = el('<button id="ljc" type="button" aria-label="المزامنة والحساب"><i></i><span></span></button>');
    dlg = document.createElement('dialog'); dlg.id = 'ljd'; dlg.dir = 'rtl';
    document.body.appendChild(btn); document.body.appendChild(dlg);
    btn.onclick = openDlg;
    setBtn();
    ready.then(function () {
      setBtn();
      if (configured && !user && !localStorage.getItem('lj_skip')) openDlg();
      if (user) {
        setInterval(function () { if (document.visibilityState === 'visible') check(false); }, 20000);
        document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') check(true); });
      }
    });
    if (sb) sb.auth.onAuthStateChange(function (ev, s) { user = (s && s.user) || null; setBtn(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();

  // ---------- تثبيت التطبيق والعمل دون إنترنت ----------
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    var had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js').catch(function () {});
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (had && !sessionStorage.getItem('lj_upd')) { sessionStorage.setItem('lj_upd', '1'); location.reload(); }
    });
  }
})();
