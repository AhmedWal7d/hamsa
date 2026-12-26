'use strict';

// Server-rendered HTML. Everything user-supplied goes through esc().

const esc = (value) =>
  String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const FAVICON =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="#111827"/><path d="M18 22h28a4 4 0 0 1 4 4v14a4 4 0 0 1-4 4H30l-9 8v-8h-3a4 4 0 0 1-4-4V26a4 4 0 0 1 4-4z" fill="#fbbf24"/></svg>'
  );

const CSS = `
:root{--ink:#111827;--muted:#6b7280;--line:#e5e7eb;--bg:#f6f5f2;--card:#fff;--accent:#fbbf24;--accent-ink:#3f2d00;--danger:#b91c1c}
*{box-sizing:border-box}
html,body{margin:0;padding:0}
body{background:var(--bg);color:var(--ink);font-family:"Segoe UI",Tahoma,"Noto Kufi Arabic",Arial,sans-serif;line-height:1.7;font-size:17px;min-height:100vh;display:flex;flex-direction:column}
a{color:var(--ink)}
.wrap{width:100%;max-width:620px;margin:0 auto;padding:20px}
header.top{padding:18px 0 6px;display:flex;align-items:center;justify-content:space-between;gap:12px}
.brand{display:flex;align-items:center;gap:10px;font-weight:800;font-size:20px;text-decoration:none}
.brand .dot{width:34px;height:34px;border-radius:11px;background:var(--ink);color:var(--accent);display:grid;place-items:center;font-size:18px}
nav.top{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
nav.top a{font-size:15px;text-decoration:none;color:var(--muted);padding:6px 10px;border-radius:10px}
nav.top a:hover{background:#ecebe7;color:var(--ink)}
main{flex:1;padding:8px 0 28px}
.card{background:var(--card);border:1px solid var(--line);border-radius:20px;padding:22px;box-shadow:0 1px 2px rgba(17,24,39,.04),0 8px 24px rgba(17,24,39,.04)}
h1{font-size:26px;line-height:1.35;margin:6px 0 10px}
h2{font-size:20px;margin:0 0 10px}
p{margin:0 0 14px;color:var(--muted)}
p.lead{color:var(--ink);font-size:18px}
label{display:block;font-weight:700;font-size:15px;margin:0 0 6px}
input[type=text],input[type=password],textarea{width:100%;padding:13px 14px;border:1px solid var(--line);border-radius:14px;font:inherit;background:#fcfcfb;color:var(--ink)}
input:focus,textarea:focus{outline:none;border-color:var(--ink);background:#fff}
textarea{min-height:140px;resize:vertical}
.field{margin-bottom:16px}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;background:var(--ink);color:#fff;border:0;border-radius:14px;padding:13px 22px;font:inherit;font-weight:700;cursor:pointer;text-decoration:none}
.btn:hover{opacity:.92}
.btn.alt{background:var(--accent);color:var(--accent-ink)}
.btn.ghost{background:transparent;color:var(--ink);border:1px solid var(--line)}
.btn.small{padding:8px 14px;font-size:14px;border-radius:11px}
.btn.danger{background:transparent;color:var(--danger);border:1px solid #f3d0d0;font-weight:600}
.btn.danger:hover{background:#fdf2f2}
.row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
.muted{color:var(--muted);font-size:15px}
.err{background:#fdf2f2;border:1px solid #f3d0d0;color:var(--danger);padding:11px 14px;border-radius:13px;margin-bottom:16px;font-size:15px}
.ok{background:#f0f9f2;border:1px solid #cfe9d6;color:#166534;padding:11px 14px;border-radius:13px;margin-bottom:16px;font-size:15px}
.linkbox{display:flex;gap:8px;align-items:center;background:#fbfaf7;border:1px dashed #d9d5cb;border-radius:14px;padding:12px 14px;margin-bottom:16px;direction:ltr;text-align:left;overflow-wrap:anywhere}
.linkbox code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:14px;color:var(--ink)}
.msg{border:1px solid var(--line);border-radius:16px;padding:14px 16px;margin-bottom:12px;background:#fff}
.msg .body{white-space:pre-wrap;overflow-wrap:anywhere;margin-bottom:8px}
.msg .foot{display:flex;justify-content:space-between;align-items:center;gap:10px;font-size:13px;color:var(--muted)}
.empty{text-align:center;padding:34px 10px;color:var(--muted)}
.steps{list-style:none;padding:0;margin:0 0 18px}
.steps li{display:flex;gap:12px;align-items:flex-start;margin-bottom:12px}
.steps .n{flex:0 0 28px;height:28px;border-radius:9px;background:#f1efe9;display:grid;place-items:center;font-weight:800;font-size:14px}
footer.foot{padding:18px 0 30px;color:var(--muted);font-size:13px;text-align:center}
.counter{font-size:13px;color:var(--muted);text-align:left;direction:ltr}
.badge{display:inline-block;background:#f1efe9;color:var(--ink);border-radius:999px;padding:3px 10px;font-size:13px;font-weight:700}
`;

function layout({ title, body, user, active = '' }) {
  const nav = user
    ? `<nav class="top">
         <a href="/inbox">الرسائل</a>
         <a href="/me">رابطي</a>
         <form method="post" action="/signout" style="display:inline"><button class="btn ghost small" type="submit">خروج</button></form>
       </nav>`
    : `<nav class="top">
         <a href="/signin">دخول</a>
         <a href="/signup">حساب جديد</a>
       </nav>`;

  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>${esc(title)} · همسة</title>
<link rel="icon" href="${FAVICON}">
<style>${CSS}</style>
</head>
<body>
<div class="wrap">
  <header class="top">
    <a class="brand" href="/"><span class="dot">ه</span><span>همسة</span></a>
    ${nav}
  </header>
  <main>${body}</main>
  <footer class="foot">همسة · رسائل مجهولة الهوية · لا نعرف من أرسل، ولا نُظهره لأحد</footer>
</div>
</body>
</html>`;
}

function home(user) {
  const body = `
  <div class="card">
    <h1>رسائل من غير اسم.</h1>
    <p class="lead">اعمل حسابك، وخد رابط خاص بيك، وانشره. أي حد يفتح الرابط يبعتلك رسالة من غير ما تسجّل دخول ومن غير ما تعرف مين هو.</p>
    <ol class="steps">
      <li><span class="n">1</span><div>اعمل اسم مستخدم وكلمة سر — دقيقة واحدة.</div></li>
      <li><span class="n">2</span><div>هتاخد رابط زي <code dir="ltr">/u/ahmed</code> تنشره في البايو أو الاستوري.</div></li>
      <li><span class="n">3</span><div>الرسائل توصلك في صندوقك، وتقدر تمسح أي رسالة.</div></li>
    </ol>
    <div class="row">
      ${user
        ? `<a class="btn" href="/inbox">رسايلي (${''}${''})</a><a class="btn ghost" href="/me">رابطي</a>`.replace('رسايلي ()', 'رسايلي')
        : `<a class="btn" href="/signup">اعمل حسابك</a><a class="btn ghost" href="/signin">عندي حساب</a>`}
    </div>
  </div>`;
  return layout({ title: 'رسائل مجهولة', body, user });
}

function signup({ error = '', username = '' } = {}) {
  const body = `
  <div class="card">
    <h1>حساب جديد</h1>
    <p>اختار اسم مستخدم — هو اللي هيبقى في رابطك، والناس هتبعته عليه.</p>
    ${error ? `<div class="err">${esc(error)}</div>` : ''}
    <form method="post" action="/signup" autocomplete="off">
      <div class="field">
        <label for="username">اسم المستخدم</label>
        <input id="username" name="username" type="text" dir="ltr" inputmode="latin" value="${esc(username)}" placeholder="ahmed" maxlength="20" required>
        <div class="muted" style="margin-top:6px">حروف إنجليزي صغيرة وأرقام و _ ، من ٣ لـ ٢٠ حرف.</div>
      </div>
      <div class="field">
        <label for="password">كلمة السر</label>
        <input id="password" name="password" type="password" dir="ltr" minlength="6" required>
      </div>
      <button class="btn" type="submit">إنشاء الحساب</button>
    </form>
    <p class="muted" style="margin-top:16px">عندك حساب؟ <a href="/signin">ادخل من هنا</a></p>
  </div>`;
  return layout({ title: 'حساب جديد', body, user: null });
}

function signin({ error = '' } = {}) {
  const body = `
  <div class="card">
    <h1>تسجيل الدخول</h1>
    ${error ? `<div class="err">${esc(error)}</div>` : ''}
    <form method="post" action="/signin">
      <div class="field">
        <label for="username">اسم المستخدم</label>
        <input id="username" name="username" type="text" dir="ltr" required autofocus>
      </div>
      <div class="field">
        <label for="password">كلمة السر</label>
        <input id="password" name="password" type="password" dir="ltr" required>
      </div>
      <button class="btn" type="submit">دخول</button>
    </form>
    <p class="muted" style="margin-top:16px">لسه معندكش حساب؟ <a href="/signup">اعمل واحد</a></p>
  </div>`;
  return layout({ title: 'دخول', body, user: null });
}

function profile({ user, link, count }) {
  const body = `
  <div class="card">
    <h1>رابطك</h1>
    <p>انشر الرابط ده في البايو أو الاستوري. أي حد يفتحه يبعتلك رسالة من غير اسم.</p>
    <div class="linkbox"><code id="share">${esc(link)}</code></div>
    <div class="row" style="margin-bottom:18px">
      <button class="btn alt small" type="button" id="copy">انسخ الرابط</button>
      <a class="btn ghost small" href="/u/${esc(user.username)}">شوف صفحتك</a>
      <a class="btn ghost small" href="/inbox">الرسائل (${esc(count)})</a>
    </div>
    <p class="muted">اسم المستخدم بتاعك: <span class="badge" dir="ltr">@${esc(user.username)}</span></p>
  </div>
  <script>
    document.getElementById('copy').addEventListener('click', function () {
      var text = document.getElementById('share').textContent;
      var done = function () { this.textContent = 'اتنسخ'; }.bind(this);
      if (navigator.clipboard) { navigator.clipboard.writeText(text).then(done); }
      else { var t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove(); done(); }
    });
  </script>`;
  return layout({ title: 'رابطك', body, user });
}

function sendPage({ to, sent = false, error = '', value = '' }) {
  const body = `
  <div class="card">
    <h1>ابعت رسالة لـ <span dir="ltr">@${esc(to)}</span></h1>
    <p>${sent ? '' : 'رسالتك هتوصل من غير اسمك، ومحدش هيعرف إنها منك.'}</p>
    ${sent ? `<div class="ok">وصلت. شكرًا إنك كتبت.</div>` : ''}
    ${error ? `<div class="err">${esc(error)}</div>` : ''}
    ${sent
      ? `<div class="row"><a class="btn ghost" href="/u/${esc(to)}">ابعت رسالة تانية</a><a class="btn" href="/">اعمل حسابك</a></div>`
      : `<form method="post" action="/u/${esc(to)}/send">
           <div class="field">
             <label for="body">رسالتك</label>
             <textarea id="body" name="body" maxlength="1000" required placeholder="اكتب هنا...">${esc(value)}</textarea>
             <div class="counter"><span id="left">1000</span> / 1000</div>
           </div>
           <button class="btn" type="submit">ابعت</button>
         </form>
         <script>
           var box = document.getElementById('body'), left = document.getElementById('left');
           var update = function () { left.textContent = String(1000 - box.value.length); };
           box.addEventListener('input', update); update();
         </script>`}
  </div>`;
  return layout({ title: 'ابعت رسالة', body, user: null });
}

function inbox({ user, messages }) {
  const items = messages.length
    ? messages
        .map(
          (m) => `
      <div class="msg">
        <div class="body">${esc(m.body)}</div>
        <div class="foot">
          <span>${esc(m.when)}</span>
          <form method="post" action="/inbox/${esc(m.id)}/delete">
            <button class="btn danger small" type="submit">امسح</button>
          </form>
        </div>
      </div>`
        )
        .join('')
    : `<div class="empty">مفيش رسائل لسه. انشر رابطك وهتيجي.</div>`;

  const body = `
  <div class="card">
    <div class="row" style="justify-content:space-between;margin-bottom:6px">
      <h1 style="margin:0">رسايلي</h1>
      <a class="btn ghost small" href="/me">رابطي</a>
    </div>
    <p class="muted">${messages.length ? `${esc(messages.length)} رسالة` : ''}</p>
    ${items}
  </div>`;
  return layout({ title: 'رسايلي', body, user });
}

function errorPage({ title, message, user }) {
  const body = `
  <div class="card">
    <h1>${esc(title)}</h1>
    <p>${esc(message)}</p>
    <a class="btn ghost" href="/">الرئيسية</a>
  </div>`;
  return layout({ title, body, user });
}

module.exports = { layout, home, signup, signin, profile, sendPage, inbox, errorPage, esc };
