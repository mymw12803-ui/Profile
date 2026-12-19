// موقع فريق خيام: صفحة كل موظف. يتزامن مع إضافة KhiamDesk عبر رسائل الصفحة (content script: site-bridge.js).
(function () {
  const C = window.KHIAM, API = window.KDAPI;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (s) => String(s || '').toLowerCase().replace(/[\sـ.\-_]+/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
  const LS = { get: (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (_) { return d; } }, set: (k, v) => localStorage.setItem(k, JSON.stringify(v)) };
  const todayKey = () => new Date().toLocaleDateString('en-CA');
  const clock = (t) => new Date(t).toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit' });
  const dayName = (t) => new Date(t).toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long' });
  const initials = (n) => esc(String(n || '?').trim().charAt(0));
  const avatar = (u, cls = '') => `<div class="av ${cls}">${u && u.photo ? `<img src="${esc(u.photo)}" alt="">` : initials(u && u.name)}${cls.includes('dotted') ? '' : ''}</div>`;

  const S = { name: '', key: '', ext: null, extSeen: false, data: null, tab: LS.get('kd_tab', 'home'), chat: { msgs: [], since: 0, room: 'all', unread: {} }, polling: 0 };

  // ------------------------------------------------------------ bridge with the extension
  const toExt = (cmd, extra = {}) => {
    if (S.viaId && !S.viaPage) return askExt(S.viaId, { cmd, ...extra }).then(() => { if (cmd === 'shift') setTimeout(pullExt, 700); });
    window.postMessage({ __khiam: 'site', cmd, ...extra }, '*');
  };
  // طريق تاني مباشر للإضافة (4.1.1)، لو سكربت الربط مش شغال في الصفحة
  const askExt = (id, msg) => new Promise((res) => {
    try { chrome.runtime.sendMessage(id, { type: 'site', ...msg }, (r) => { void chrome.runtime.lastError; res(r || null); }); } catch (_) { res(null); }
    setTimeout(() => res(null), 4000);
  });
  async function pullExt() {
    if (S.viaPage || API.DEMO || !(window.chrome && chrome.runtime && chrome.runtime.sendMessage)) return;
    for (const id of C.extensionIds || []) {
      const r = await askExt(id, { cmd: 'info' });
      if (r && r.ok && !S.viaPage) { S.viaId = id; onInfo(r.data); return; }
    }
  }
  window.addEventListener('message', (e) => {
    if (e.source !== window || !e.data || e.data.__khiam !== 'ext') return;
    const d = e.data;
    if (d.kind === 'info') { S.viaPage = true; onInfo(d.data); } else if (d.kind === 'ack') toast(d.text || 'تم', 'ok');
  });
  function onInfo(data) {
      const first = !S.extSeen;
      S.ext = data || {}; S.extSeen = true;
      if (first && !S.booted) boot();
      else if (S.data) { renderTop(); if (S.tab === 'home') renderHomeLive(); }
      // الحالة اتغيّرت في الإضافة (بدأ / بريك / أنهى): السيرفر يعرف فوراً
      if (S.data && S.ext.state !== S.beatState) siteBeat().then(() => setTimeout(refresh, 1500));
  }
  const hasExt = () => !!(S.ext && S.ext.name);
  // الإضافة شغالة وبتبلّغ السيرفر، حتى لو الصفحة دي مش شايفاها (متصفح أو بروفايل تاني)
  const extLive = () => hasExt() || !!(S.data && S.data.me && S.data.me.ext_at && Date.now() - new Date(S.data.me.ext_at) < 180000);
  // الموقع نفسه بيبلّغ السيرفر بحالة الوردية وأرقام الإضافة (احتياطي لنبضة الإضافة، بنفس إعدادات الموقع)
  async function siteBeat() {
    if (!hasExt() || !S.name || !S.key) return;
    const me = S.ext.me || {}, p = { state: S.ext.state || 'off', since: S.ext.since || 0, version: S.ext.version || '' };
    if (S.ext.me) Object.assign(p, { orders: me.orders || 0, msgs: me.msgs || 0, comments: me.comments || 0 });
    if (S.ext.cpm) p.cpm = S.ext.cpm;
    if (document.visibilityState === 'visible') p.place = 'site';
    S.beatState = p.state;
    try { await API.call({ a: 'beat', name: S.name, key: S.key, ...p }); } catch (_) {}
  }

  // ------------------------------------------------------------ helpers
  function toast(text, kind = '') {
    $$('.toast').forEach((t) => t.remove());
    const t = document.createElement('div'); t.className = 'toast ' + kind; t.textContent = text; document.body.appendChild(t);
    setTimeout(() => t.remove(), 3500);
  }
  function modal(html, { wide = false, close = true } = {}) {
    const m = document.createElement('div'); m.className = 'modal';
    m.innerHTML = `<div class="box ${wide ? 'wide' : ''}">${html}</div>`;
    if (close) m.addEventListener('click', (e) => { if (e.target === m) m.remove(); });
    document.body.appendChild(m);
    return m;
  }
  async function call(a, p = {}) {
    const r = await API.call({ a, name: S.name, key: S.key, ...p });
    if (r && r.ok === false && r.error === 'bad_key') { toast('مفتاح الفريق غير صحيح. حدّث الإضافة أو اكتب الكود الصحيح.', 'warn'); }
    return r;
  }
  function notify(title, body, tag) {
    try { if (Notification.permission === 'granted') new Notification(title, { body, tag, icon: 'assets/icon.png', requireInteraction: true }); } catch (_) {}
  }
  const myOrders = () => { const ext = hasExt() && S.ext.me ? S.ext.me.orders : null; const srv = S.data && S.data.me ? S.data.me.orders : 0; return Math.max(ext ?? 0, srv ?? 0); };
  const myState = () => (hasExt() && S.ext.state) || (S.data && S.data.me && S.data.me.state) || 'off';
  const myCpm = () => (hasExt() && S.ext.cpm) || (S.data && S.data.me && S.data.me.cpm) || null;

  // ------------------------------------------------------------ places / status words
  const PLACE = { meta: '💬 على ميتا (الرسائل)', comments: '💭 في التعليقات', whatsapp: '🟢 في واتساب', instagram: '📸 في إنستجرام', operix: '📦 على أوبريكس', site: '🏠 في موقع الفريق', shopify: '🛍️ على شوبيفاي', social: '📱 سوشيال ميديا', other: '🌐 صفحة خارج الشغل', none: '🖥️ خارج المتصفح', idle: '😴 مش بيتحرك', locked: '🔒 الجهاز مقفول' };
  const WORK_PLACES = new Set(['meta', 'comments', 'whatsapp', 'instagram', 'operix', 'site', 'shopify']);
  function status(u) {
    const fresh = u.ext_at && Date.now() - new Date(u.ext_at) < 150000;
    if (u.state === 'break') return { t: '🍽️ بريك', d: 'brk' };
    if (u.state === 'rest') return { t: '☕ استراحة', d: 'brk' };
    if (u.state === 'off') return u.orders > 0 || u.msgs > 0 ? { t: '✅ أنهى الشيفت', d: '' } : fresh ? { t: '⏸ خارج الشيفت', d: '' } : { t: '⚪ غائب', d: '' };
    if (!fresh) return { t: '📴 غير متصل (المتصفح مقفول)', d: 'away' };
    return { t: PLACE[u.place] || '🟢 في الشيفت', d: WORK_PLACES.has(u.place) ? 'on' : 'away' };
  }
  const STATE_AR = { working: '🟢 في الشيفت', rest: '☕ استراحة', break: '🍽️ بريك', off: '⏸ خارج الشيفت' };

  // ------------------------------------------------------------ tasks
  const BUILTIN = [
    { k: 'reply_meta', t: 'الرد على رسائل ماسنجر وإنستجرام (ميتا)', s: 'كل الرسائل الجديدة اترد عليها', open: 'https://business.facebook.com/latest/inbox/all' },
    { k: 'reply_comments', t: 'الرد على كومنتات ميتا', s: 'كومنتات البوستات والإعلانات', open: 'https://business.facebook.com/latest/inbox/facebook' },
    { k: 'reply_wa', t: 'الرد على رسائل واتساب', s: '', open: 'https://web.whatsapp.com/' },
    { k: 'review_comments', t: 'مراجعة التعليقات والتأكد من عدم تفويت أي كومنت', s: 'انزل لآخر كومنت في البوستات الشغالة' },
    { k: 'no_unread', t: 'التأكد من عدم وجود محادثات مفتوحة أو Unread', s: 'فلتر «غير مقروء» لازم يكون فاضي' },
    { k: 'remove_stars', t: 'إزالة النجمة ⭐ من المحادثات اللي اتسجل أوردرها بالفعل', s: 'المحادثة اللي خلصت ملهاش نجمة', help: true },
    { k: 'remove_tags', t: 'إزالة التاجس (Confirmation) من أوردراتك على أوبريكس', s: 'تذكير يومي في المعاد اللي اخترته', help: true, remind: 'tags_time', open: 'https://khiiam.operix.co/ar/orders' },
    { k: 'out_of_stock', t: 'متابعة الـ Out of Stock على أوبريكس', s: 'راجع الأوردرات الناقصة وبلّغ العميل', help: true, open: 'https://khiiam.operix.co/ar/orders' },
    { k: 'follow_up', t: 'إرسال رسائل الفولو أب للعملاء', s: 'تذكير في المعاد اللي اخترته', remind: 'follow_time' },
    { k: 'group_rules', t: 'مراجعة تعليمات الجروب', s: 'اقرا آخر تعليمات وتحديثات الإدارة' },
    { k: 'review_mistakes', t: 'مراجعة أخطاءك وتعديلها', s: 'من قسم «أخطائي وملحوظاتي»', tab: 'feed' },
    { k: 'review_orders', t: 'مراجعة أوردراتك والتأكد إن الحساب والأوردر متسجلين صح', s: 'الأسعار، الشحن، العنوان، الموبايل' },
    { k: 'no_backlog', t: 'عدم ترك تراكم رسائل وكومنتات للشيفت التالي', s: 'سلّم الشيفت نضيف 🙌', special: 'respect' },
  ];
  const ABANDONED = { k: 'abandoned_cart', t: 'مراجعة العملاء اللي بدأوا تسجيل أوردر ومكملوش (Abandoned Cart على Shopify)', s: 'مهمة خاصة بيكي', open: 'https://admin.shopify.com/', mine: true };
  function allTasks() {
    const d = S.data || {}, list = BUILTIN.map((x) => ({ ...x }));
    if ((C.abandonedCartNames || []).some((n) => norm(S.name).includes(norm(n)))) list.splice(5, 0, { ...ABANDONED });
    (d.tasks || []).forEach((t) => list.push({ k: 't' + t.id, id: t.id, t: t.title, s: t.details, source: t.source, admin: t.source === 'admin', self: t.source === 'self', remind_at: t.remind_at, daily: t.daily, created_at: t.created_at }));
    const done = new Set(d.done || []);
    list.forEach((x) => { x.done = done.has(x.k); });
    return list;
  }

  // ------------------------------------------------------------ boot
  async function boot() {
    if (S.booted) return;
    if (hasExt()) { S.name = S.ext.name; S.key = S.ext.key || ''; }
    else { const m = LS.get('kd_manual', null); if (m && m.name) { S.name = m.name; S.key = m.key; } }
    if (API.DEMO && !S.key) S.key = 'demo';
    if (!S.name) return renderLogin();
    S.booted = true;
    const r = await call('state');
    if (!r || r.ok === false) { S.booted = false; return renderLogin(r && r.error); }
    S.data = r;
    if (!r.me.phone) { S.booted = false; return renderLogin('need_phone'); }
    afterLogin();
  }
  function afterLogin() {
    S.booted = true;
    renderShell();
    if (!S.data.me.onboarded) startTour(true);
    clearInterval(S.polling);
    S.polling = setInterval(refresh, 15000);
    chatLoop();
    setInterval(reminderTick, 30000); reminderTick();
    sendReminders();
  }
  async function refresh() {
    if (!S.viaPage) await pullExt();
    await siteBeat();
    const r = await call('state').catch(() => null);
    if (!r || r.ok === false) return;
    const before = S.data;
    S.data = r;
    newStuff(before, r);
    renderTop(); renderSide();
    if (S.tab === 'home') renderHome();
    if (S.tab === 'feed') renderFeed();
    sendReminders();
  }
  // admin added a task / a new warning: colour + toast + notification
  function newStuff(before, now) {
    const seen = new Set(LS.get('kd_seen_admin_tasks', []));
    const fresh = (now.tasks || []).filter((t) => t.source === 'admin' && !seen.has(t.id));
    if (fresh.length && before) {
      toast('📌 الإدارة أضافت لك مهمة جديدة: ' + fresh[0].title, 'admin');
      notify('📌 مهمة جديدة من الإدارة', fresh[0].title, 'task' + fresh[0].id);
    }
    const oldP = new Set(((before && before.penalties) || []).map((p) => p.id));
    const newP = (now.penalties || []).filter((p) => !oldP.has(p.id));
    if (before && newP.length) { const p = newP[0]; notify(p.kind === 'positive' ? '🌟 ملحوظة إيجابية من الإدارة' : '⚠️ ' + (p.kind === 'deduction' ? 'خصم' : 'إنذار') + ' من الإدارة', p.reason, 'pen' + p.id); }
  }

  // ------------------------------------------------------------ login
  function renderLogin(err) {
    const ext = hasExt();
    const saved = LS.get('kd_manual', {}) || {};
    $('#app').innerHTML = `<div class="login"><form class="card" id="lf">
      <div class="logo"><b>خ</b><div>خيام<small>مساحة فريق خدمة العملاء</small></div></div>
      <h1 style="margin-top:18px">أهلاً بيك 👋</h1>
      <p class="muted" style="margin-top:0">${ext ? 'الإضافة متصلة، اسمك متسجل منها. كمّل بياناتك مرة واحدة بس.' : 'سجّل دخولك عشان تشوف مهامك وهدفك النهارده.'}</p>
      <label class="f">اسمك<input name="name" required maxlength="60" value="${esc(ext ? S.ext.name : saved.name || '')}" ${ext ? 'readonly' : ''}></label>
      <label class="f">رقم موبايلك <span class="muted">(عشان توصلك مهامك)</span><input name="phone" required inputmode="tel" pattern="[0-9+ ]{8,20}" placeholder="01xxxxxxxxx" value="${esc(saved.phone || '')}"></label>
      <div class="f"><b style="font-size:14px">صورتك <span class="muted">(اختياري)</span></b>
        <div class="photo-pick" style="margin-top:6px"><div class="av lg" id="pv">${initials(ext ? S.ext.name : saved.name || '؟')}</div><input type="file" accept="image/*" id="ph" style="flex:1"></div></div>
      ${ext || API.DEMO ? '' : `<div class="f" style="background:#fff7ed;border:1px solid #fed7aa;border-radius:12px;padding:10px 12px;font-size:13px">🧩 <b>الدخول بيتم من إضافة KhiamDesk.</b><br>لو الإضافة عندك، حدّثها لآخر نسخة (4.1) (من chrome://extensions اضغط «تحديث»)، وبعدين اعمل ريفريش للصفحة دي.<br><a href="${esc(C.extensionStoreUrl)}" target="_blank" rel="noopener">تثبيت KhiamDesk من كروم ويب ستور ↗</a></div>
      <details class="f" style="font-size:12px"${saved.key ? ' open' : ''}><summary class="muted" style="cursor:pointer">دخول بكود الفريق (للإدارة فقط)</summary><input name="key" value="${esc(saved.key || '')}" style="margin-top:6px"></details>`}
      <p class="muted" style="font-size:13px;color:#b91c1c;min-height:18px" id="le">${err === 'bad_key' ? 'كود الفريق غير صحيح.' : err === 'need_phone' ? 'اكتب رقم موبايلك لإكمال التسجيل.' : err && err !== 'not_registered' ? 'تعذّر الاتصال بالسيرفر: ' + esc(err) : ''}</p>
      <button class="btn pri" style="width:100%;padding:12px">دخول ←</button>
      
    </form></div>`;
    let photo = '';
    $('#ph').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; photo = await shrink(f, 200); $('#pv').innerHTML = `<img src="${photo}">`; };
    $('#lf').onsubmit = async (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      S.name = String(f.get('name')).trim(); S.key = ext ? S.ext.key : API.DEMO ? 'demo' : String(f.get('key') || '').trim();
      const phone = String(f.get('phone')).trim();
      if (!S.key) { $('#le').textContent = 'افتح الصفحة من كروم اللي فيه إضافة KhiamDesk (آخر نسخة)، والدخول هيتم باسمك من الإضافة.'; return; }
      $('#le').textContent = '⏳ جارٍ الدخول…';
      const r = await call('login', { phone, photo }).catch((x) => ({ ok: false, error: x.message }));
      if (!r || r.ok === false) { $('#le').textContent = r && r.error === 'bad_key' ? 'كود الفريق غير صحيح.' : 'تعذّر الدخول: ' + (r && r.error); return; }
      if (!ext) LS.set('kd_manual', { name: S.name, key: S.key, phone });
      S.data = r;
      afterLogin();
    };
  }
  function shrink(file, size) {
    return new Promise((res) => {
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => { const c = document.createElement('canvas'), s = Math.min(img.width, img.height); c.width = c.height = size; c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size); res(c.toDataURL('image/jpeg', 0.82)); URL.revokeObjectURL(url); };
      img.onerror = () => res('');
      img.src = url;
    });
  }

  // ------------------------------------------------------------ shell
  const TABS = [['home', '🏠 مهامي وهدفي'], ['chat', '💬 شات الفريق'], ['feed', '📋 أخطائي وملحوظاتي'], ['typing', '⌨️ تدريب الكتابة'], ['me', '⚙️ إعداداتي']];
  function renderShell() {
    $('#app').innerHTML = `
      <div class="top"><div class="in">
        <div class="logo"><b>خ</b><div>خيام<small>مساحة فريق خدمة العملاء</small></div></div>
        <div class="sp"></div>
        <div id="shiftBox" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"></div>
        <div class="me-chip">${avatar(S.data.me)}<b style="font-size:14px">${esc(S.name)}</b></div>
      </div><div id="extWarn"></div></div>
      <div class="wrap">
        <main><nav class="tabs" id="tabs"></nav><section id="view"></section></main>
        <aside class="side" id="side"></aside>
      </div>`;
    renderTop(); renderSide(); go(S.tab);
  }
  function renderTabs() {
    const pen = (S.data.penalties || []).filter((p) => !p.seen).length, un = Object.values(S.chat.unread || {}).reduce((a, b) => a + b, 0);
    $('#tabs').innerHTML = TABS.map(([k, l]) => `<button data-t="${k}" class="${S.tab === k ? 'on' : ''}">${l}${k === 'feed' && pen ? `<span class="badge">${pen}</span>` : ''}${k === 'chat' && un ? `<span class="badge">${un}</span>` : ''}</button>`).join('');
    $$('#tabs button').forEach((b) => (b.onclick = () => go(b.dataset.t)));
  }
  function go(t) {
    S.tab = t; LS.set('kd_tab', t); renderTabs();
    ({ home: renderHome, chat: renderChat, feed: renderFeed, typing: renderTyping, me: renderMe }[t] || renderHome)();
  }
  function renderTop() {
    if (!$('#shiftBox')) return;
    const st = myState(), ended = S.data.ended_today && st === 'off';
    const btn = (id, t, c = '') => `<button class="btn sm ${c}" id="${id}">${t}</button>`;
    $('#shiftBox').innerHTML = `<span class="state-chip ${st}">${STATE_AR[st] || st}${hasExt() && S.ext.since && st !== 'off' ? ' · ' + clock(S.ext.since) : ''}</span>` +
      (st === 'off' ? (ended ? '<span class="pill ok">✅ سلّمت الشيفت</span>' : '') + btn('sStart', '▶ بدأت الشيفت', 'go')
        : st === 'working' ? btn('sRest', '☕ استراحة') + btn('sBrk', '🍽️ بريك') + btn('sEnd', '⏹ إنهاء الشيفت', 'stop')
        : btn('sBack', '↩️ رجعت للشغل', 'go') + btn('sEnd', '⏹ إنهاء الشيفت', 'stop'));
    const set = (id, fn) => { const b = $('#' + id); if (b) b.onclick = fn; };
    set('sStart', () => shift('working'));
    set('sRest', () => shift('rest'));
    set('sBrk', () => shift('break'));
    set('sBack', () => shift('working'));
    set('sEnd', endShift);
    $('#extWarn').innerHTML = extLive() ? '' : `<div class="ext-warn">⚠️ الصفحة دي مش شايفة إضافة KhiamDesk. افتح الموقع من الإضافة نفسها: اضغط أيقونة KhiamDesk ثم «🌐 موقع الفريق»، من نفس المتصفح ونفس الحساب اللي شغال عليه ميتا (مش نافذة خفية). ولو نسخة الإضافة أقل من 4.1.1 <a href="${esc(C.extensionStoreUrl)}" target="_blank">حدّثها</a>.</div>`;
  }
  function shift(state) {
    if (!hasExt()) { toast(extLive() ? 'اضغط الزرار ده من شريط KhiamDesk في ميتا. إنهاء الشيفت بس هو اللي من هنا.' : 'الوردية بتتسجل من إضافة KhiamDesk، والصفحة دي مش شايفاها.', 'warn'); return; }
    const fresh = myState() === 'off' && state !== 'off';
    toExt('shift', { state });
    S.ext.state = state; S.ext.since = Date.now();
    renderTop();
    // شيفت جديد: المهام ترجع صفر (السيرفر بيصفّرها لما توصله الحالة من الإضافة)
    if (fresh) { S.data.done = []; if (S.tab === 'home') renderHome(); setTimeout(refresh, 4000); }
    toast(state === 'working' ? '▶ بالتوفيق في الشيفت!' : state === 'break' ? '🍽️ بريك سعيد' : state === 'rest' ? '☕ استراحة' : 'تم');
  }

  // ------------------------------------------------------------ side: team
  function renderSide() {
    if (!$('#side')) return;
    const team = (S.data.team || []).filter((u) => u.name !== S.name);
    const rank = (u) => { const s = status(u); return s.d === 'on' ? 0 : s.d === 'away' ? 1 : s.d === 'brk' ? 2 : 3; };
    team.sort((a, b) => rank(a) - rank(b) || (b.orders || 0) - (a.orders || 0));
    const live = team.filter((u) => u.ext_at && Date.now() - new Date(u.ext_at) < 150000).length;
    $('#side').innerHTML = `
      <div class="leader"><div class="av">👑</div><div><small>تيم ليدر</small><b>${esc(C.teamLeader)}</b></div><span class="pin">📌</span></div>
      <div class="card team"><h3><span>👥 زمايلك</span><span>${live} لايف الآن</span></h3>
        ${team.map((u) => { const s = status(u); return `<div class="mate" title="${esc(s.t)}">
          <div class="av">${u.photo ? `<img src="${esc(u.photo)}">` : initials(u.name)}<i class="dot ${s.d}"></i></div>
          <div class="info"><div class="nm">${esc(u.name)}</div><div class="pl">${esc(s.t)}</div></div>
          <div class="nums">🛒 <b>${u.orders || 0}</b><br>⌨️ <b>${u.cpm || '—'}</b></div></div>`; }).join('') || '<p class="muted" style="padding:6px">لسه مفيش زمايل مسجلين.</p>'}
      </div>`;
  }

  // ------------------------------------------------------------ home
  function renderHome() {
    const v = $('#view'), d = S.data, pen = (d.penalties || []).filter((p) => !p.seen && p.kind !== 'positive');
    v.innerHTML = `<div class="stack">
      ${pen.length ? `<div class="card" style="border-color:#fecaca;background:#fef2f2;cursor:pointer" id="penBan">⚠️ <b>عندك ${pen.length} ${pen.length > 1 ? 'إنذارات/خصومات' : pen[0].kind === 'deduction' ? 'خصم' : 'إنذار'} جديد من الإدارة.</b> اضغط للتفاصيل.</div>` : ''}
      <div class="grid2">
        <div class="card" id="goalCard"></div>
        <div class="card" id="speedCard"></div>
      </div>
      <div class="card" id="taskCard"></div>
    </div>`;
    if ($('#penBan')) $('#penBan').onclick = () => go('feed');
    renderHomeLive(); renderTasks();
  }
  function renderHomeLive() {
    if (!$('#goalCard')) return;
    const d = S.data, goal = d.goal || C.defaultGoal, o = myOrders(), pct = Math.min(100, Math.round((o / goal) * 100)), m = d.me.manual_orders;
    $('#goalCard').innerHTML = `<h2>🎯 هدف النهارده<span class="sp"></span><span class="pill ${o >= goal ? 'ok' : 'warn'}">${o >= goal ? 'حققت الهدف 🎉' : 'فاضل ' + (goal - o)}</span></h2>
      <div class="goal"><div class="ring" style="--p:${pct}"><div><div><b>${o}</b><br><small>من ${goal} أوردر</small></div></div></div>
      <div><div style="font-weight:700;font-size:16px">سجّلت ${o} أوردر النهارده</div>
      <div class="muted" style="font-size:13px;margin-top:4px">الرقم بيتحدّث لوحده من أوبريكس عن طريق الإضافة${hasExt() ? ' 🟢' : ' (الإضافة مش متصلة)'}.<br>الهدف بيتغير كل يوم حسب الإدارة.</div></div></div>
      <div class="manual"><b>اختياري:</b> لو شايف إن في خطأ في عدد أوردراتك، اعرف عددك الصح وسجّله هنا
        <div class="row"><input type="number" min="0" max="200" id="manIn" value="${m ?? ''}" placeholder="العدد"><button class="btn sm" id="manSave">حفظ</button>${m != null ? `<span class="pill info">مسجّل: ${m}</span>` : ''}</div>
        <div class="warn">⚠️ ملحوظة: الإدارة هتراجع الرقم ده وهتتأكد منه.</div></div>`;
    $('#manSave').onclick = async () => { const v = $('#manIn').value; const r = await call('manual_orders', { orders: v }); if (r.ok) { S.data = r; toast('تم الحفظ، الإدارة هتراجعه', 'ok'); renderHomeLive(); } };
    const me = myCpm(), team = (d.team || []).map((u) => ({ n: u.name, c: u.name === S.name ? me : u.cpm })).filter((x) => x.c).sort((a, b) => b.c - a.c);
    const max = Math.max(1, ...team.map((x) => x.c)), pos = team.findIndex((x) => x.n === S.name);
    $('#speedCard').innerHTML = `<h2>⌨️ سرعة الكتابة<span class="sp"></span>${me ? `<span class="pill info">${me} حرف/دقيقة</span>` : ''}</h2>
      ${me ? `<p style="margin:0 0 10px">ترتيبك <b>${pos + 1}</b> من ${team.length} النهارده ${pos === 0 ? '🥇' : pos === 1 ? '🥈' : pos === 2 ? '🥉' : ''}</p>` : '<p class="muted" style="margin:0 0 10px">سرعتك بتتحسب من ردودك على العملاء (الإضافة بتقيس الوقت وطول الرد بس، مش النص).</p>'}
      <div class="bars">${team.slice(0, 8).map((x) => `<div class="bar ${x.n === S.name ? 'me' : ''}"><span>${esc(x.n === S.name ? 'إنت' : x.n)}</span><div class="t"><i style="width:${Math.round((x.c / max) * 100)}%"></i></div><span>${x.c}</span></div>`).join('') || '<p class="muted">لسه مفيش أرقام النهارده.</p>'}</div>
      <button class="btn sm ghost" style="margin-top:10px" id="toTyping">⌨️ اتدرب على سرعة الكتابة (اختياري)</button>`;
    $('#toTyping').onclick = () => go('typing');
  }
  function renderTasks() {
    const list = allTasks(), done = list.filter((x) => x.done).length, seen = new Set(LS.get('kd_seen_admin_tasks', []));
    $('#taskCard').innerHTML = `<h2>✅ مهامي النهارده<span class="sp"></span><span class="pill ${done === list.length ? 'ok' : ''}">${done} / ${list.length}</span></h2>
      <div class="prog"><i style="width:${Math.round((done / list.length) * 100)}%"></i></div>
      <div id="tl">${list.map((x) => {
        const isNew = x.admin && !seen.has(x.id);
        const rem = x.remind ? S.data.me[x.remind] : x.remind_at;
        return `<div class="task ${x.done ? 'done' : ''} ${x.admin ? 'admin' : ''} ${isNew ? 'new' : ''}" data-k="${esc(x.k)}">
          <div class="ck" role="checkbox" aria-checked="${x.done}" tabindex="0">${x.done ? '✓' : ''}</div>
          <div><div class="tt">${esc(x.t)}</div>
            <div class="sub">${x.admin ? '<span class="pill pink">📌 من الإدارة' + (isNew ? ' · جديدة' : '') + '</span> ' : ''}${x.self ? '<span class="pill">✍️ مهمة أضفتها</span> ' : ''}${x.mine ? '<span class="pill pink">⭐ خاصة بيكي</span> ' : ''}${esc(x.s || '')}${rem ? ` · <span class="pill info">⏰ ${esc(rem)}</span>` : ''}</div>
            ${x.help ? `<button class="help" data-help="1">❓ لا تعرف كيف تفعل ذلك؟ اضغط هنا</button>` : ''}</div>
          <div class="act">${x.open ? `<a class="btn sm ghost" href="${esc(x.open)}" target="_blank" rel="noopener">فتح ↗</a>` : ''}${x.tab ? `<button class="btn sm ghost" data-tab="${x.tab}">افتح</button>` : ''}${x.remind ? `<button class="btn sm ghost" data-rem="${x.remind}">⏰ المعاد</button>` : ''}${x.self ? `<button class="btn sm ghost" data-del="${x.id}">🗑</button>` : ''}</div>
        </div>`; }).join('')}</div>
      <form class="addtask" id="addT"><input name="t" placeholder="➕ ضيف مهمة لنفسك…" maxlength="200" required><input type="time" name="r" title="تذكير (اختياري)"><label style="display:flex;align-items:center;gap:4px;font-size:13px;white-space:nowrap"><input type="checkbox" name="d" style="width:auto">كل يوم</label><button class="btn sm pri">إضافة</button></form>`;
    LS.set('kd_seen_admin_tasks', [...new Set([...seen, ...(S.data.tasks || []).filter((t) => t.source === 'admin').map((t) => t.id)])].slice(-300));
    $$('#tl .task').forEach((el) => {
      const k = el.dataset.k;
      const toggle = async () => {
        const x = allTasks().find((t) => t.k === k), on = !x.done;
        el.classList.toggle('done', on); $('.ck', el).textContent = on ? '✓' : '';
        const r = await call(on ? 'done' : 'undone', { task: k });
        if (!r || !r.ok) { toast('تعذّر الحفظ', 'warn'); return; }
        S.data = r;
        if (on) {
          const all = allTasks(), left = all.filter((t) => !t.done).length;
          if (x.special === 'respect') Celebrate.respect();
          else if (!left) Celebrate.all();
          else Celebrate.small();
          if (!left && x.special === 'respect') setTimeout(() => Celebrate.all(), 4300);
        }
        renderTasks();
      };
      $('.ck', el).onclick = toggle;
      $('.ck', el).onkeydown = (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(); } };
      const h = $('[data-help]', el); if (h) h.onclick = () => helpVideo(k);
      const tb = $('[data-tab]', el); if (tb) tb.onclick = () => go(tb.dataset.tab);
      const rm = $('[data-rem]', el); if (rm) rm.onclick = () => go('me');
      const dl = $('[data-del]', el); if (dl) dl.onclick = async () => { const r = await call('self_task_del', { id: dl.dataset.del }); if (r.ok) { S.data = r; renderTasks(); } };
    });
    $('#addT').onsubmit = async (e) => {
      e.preventDefault(); const f = new FormData(e.target);
      const r = await call('self_task', { title: f.get('t'), remind_at: f.get('r') || '', daily: !!f.get('d') });
      if (r.ok) { S.data = r; renderTasks(); sendReminders(); toast('تمت إضافة المهمة', 'ok'); }
    };
  }
  function helpVideo(k) {
    const what = { remove_stars: 'إزالة النجمة', out_of_stock: 'متابعة الأوت أوف ستوك', remove_tags: 'إزالة تاجس الكونفرميشن' }[k] || '';
    const m = modal(`<h3>🎬 فيديو الشرح${what ? ': ' + what : ''}</h3><div class="video"><iframe src="${esc(C.helpVideo)}" allow="autoplay; fullscreen" allowfullscreen></iframe></div>
      <div class="acts"><a class="btn" href="${esc(C.helpVideoOpen)}" target="_blank" rel="noopener">فتح في جوجل درايف ↗</a><button class="btn pri" data-x>تمام</button></div>`, { wide: true });
    $('[data-x]', m).onclick = () => m.remove();
  }

  // ------------------------------------------------------------ end of shift
  function endShift() {
    const list = allTasks(), left = list.filter((x) => !x.done), o = myOrders(), m = S.data.me.manual_orders;
    const md = modal(`<h3>⏹ إنهاء الشيفت</h3>
      <div class="kpis"><div class="kpi"><b>${o}</b><small>أوردر</small></div><div class="kpi"><b>${S.data.goal}</b><small>الهدف</small></div><div class="kpi"><b>${list.length - left.length}/${list.length}</b><small>مهام</small></div><div class="kpi"><b>${myCpm() || '—'}</b><small>سرعة الكتابة</small></div></div>
      ${left.length ? `<div class="manual" style="background:#fffbeb;border-color:#fde68a"><b>⚠️ لسه فاضل ${left.length} مهام:</b><br>${left.slice(0, 6).map((x) => '• ' + esc(x.t)).join('<br>')}</div>` : '<div class="manual" style="background:#f0fdf4;border-color:#bbf7d0">✅ خلّصت كل مهامك، عاش!</div>'}
      <label class="f">📝 ملحوظات تسليم الوردية <span style="color:var(--bad)">*</span>
        <textarea id="hn" placeholder="مين مستني رد؟ أوردرات معلقة؟ مشاكل؟ أي حاجة الشيفت اللي بعدك لازم يعرفها…" required>${esc(LS.get('kd_hand_draft', ''))}</textarea></label>
      <label class="f">عدد أوردراتك <span class="muted">(اختياري، لو الرقم ${o} فيه خطأ)</span><input type="number" id="hm" min="0" value="${m ?? ''}" placeholder="${o}"></label>
      <p class="muted" style="font-size:12px;margin:0">⚠️ الإدارة هتراجع أي رقم تكتبه يدوي. الملحوظات بتوصل للإدارة يومياً.</p>
      <div class="acts"><button class="btn" data-x>رجوع</button><button class="btn stop" id="hgo">⏹ إنهاء الشيفت</button></div>`, { close: false });
    $('#hn', md).oninput = (e) => LS.set('kd_hand_draft', e.target.value);
    $('[data-x]', md).onclick = () => md.remove();
    $('#hgo', md).onclick = async () => {
      const note = $('#hn', md).value.trim(), manual = $('#hm', md).value;
      if (note.length < 5) { $('#hn', md).focus(); $('#hn', md).style.borderColor = 'var(--bad)'; toast('اكتب ملحوظات التسليم الأول', 'warn'); return; }
      $('#hgo', md).disabled = true;
      const r = await call('end_shift', { note, orders: o, manual_orders: manual, done_count: list.length - left.length, task_count: list.length });
      if (!r || !r.ok) { $('#hgo', md).disabled = false; toast('تعذّر الإرسال، جرّب تاني', 'warn'); return; }
      if (hasExt()) { toExt('shift', { state: 'off', note }); S.ext.state = 'off'; }
      else toast('⏳ الإضافة هتقفل الشيفت عندها خلال دقيقة', 'ok');
      LS.set('kd_hand_draft', '');
      md.remove();
      const eff = manual !== '' ? Math.max(o, +manual) : o;
      if (eff < C.failUnder) music(eff); else { Celebrate.all(); toast('✅ تم إنهاء الشيفت وتسليم الملحوظات. تسلم إيدك!', 'ok'); }
      refresh();
    };
  }
  function music(n) {
    const m = document.createElement('div'); m.className = 'music';
    m.innerHTML = `<div><div class="note" style="text-align:center">🎵</div><p>${n} أوردر بس النهارده… بكرة أحسن إن شاء الله 💪</p></div>`;
    document.body.appendChild(m);
    const a = $('#failSound'); a.currentTime = 0;
    const p = a.play(); if (p && p.catch) p.catch(() => {});
    const close = () => m.remove();
    a.onended = () => setTimeout(close, 500);
    m.onclick = close;
    setTimeout(close, 20000);
  }

  // ------------------------------------------------------------ feed: mistakes & notes
  function renderFeed() {
    const d = S.data, pens = d.penalties || [], feed = d.feed || [];
    const PK = { warning: ['⚠️', 'إنذار', 'warn'], deduction: ['💸', 'خصم من الراتب', 'bad'], positive: ['🌟', 'ملحوظة إيجابية', 'good'] };
    const NT = { violation: ['❌', 'مخالفة', 'bad'], speed: ['⏱️', 'سرعة الرد', 'warn'], note: ['📝', 'ملاحظة', ''], ops: ['📦', 'خطأ أوبريشن', 'bad'] };
    $('#view').innerHTML = `<div class="stack">
      <div class="card"><h2>⚠️ الإنذارات والخصومات<span class="sp"></span><span class="muted" style="font-size:13px;font-weight:400">من الإدارة</span></h2>
        ${pens.length ? pens.map((p) => { const k = PK[p.kind] || PK.warning; return `<div class="fi ${k[2]} ${p.seen ? '' : 'new'}"><div class="ic">${k[0]}</div><div><b>${k[1]}${p.amount ? ': ' + esc(p.amount) : ''}</b>${p.seen ? '' : ' <span class="pill bad">جديد</span>'}<div>${esc(p.reason)}</div><div class="d">${dayName(p.created_at)}</div></div></div>`; }).join('') : '<p class="muted">مفيش إنذارات ولا خصومات 👏</p>'}</div>
      <div class="card"><h2>📋 أخطاءك وملحوظاتك من الإدارة<span class="sp"></span><span class="muted" style="font-size:13px;font-weight:400">من «متابعة الشيفت» · آخر 60 يوم</span></h2>
        ${feed.length ? feed.map((x) => { const pts = +x.points || 0, k = x.src === 'ops' ? NT.ops : x.type === 'note' && pts > 0 ? ['🌟', 'ملحوظة إيجابية', 'good'] : NT[x.type] || NT.note;
          return `<div class="fi ${k[2]}"><div class="ic">${k[0]}</div><div><b>${k[1]}</b> ${x.src === 'ops' && x.shipment ? `<span class="pill">شحنة ${esc(x.shipment)}</span>` : ''} ${pts ? `<span class="pill ${pts < 0 ? 'bad' : 'ok'}">${pts > 0 ? '+' : ''}${pts} نقطة</span>` : ''} ${x.src === 'ops' && x.pen != null ? `<span class="pill ${+x.pen ? 'bad' : 'ok'}">${+x.pen ? 'خصم نقطة' : 'بدون خصم'}</span>` : ''}
            <div>${esc(x.details || '')}</div>${x.action ? `<div class="muted" style="font-size:13px">إجراء التيم ليدر: ${esc(x.action)}</div>` : ''}${x.link ? `<a href="${esc(x.link)}" target="_blank" rel="noopener" style="font-size:13px">رابط المحادثة ↗</a>` : ''}<div class="d">${esc(x.date ? dayName(x.date) : '')}</div></div></div>`; }).join('') : '<p class="muted">مفيش أخطاء أو ملاحظات مسجلة عليك. استمر كده 💪</p>'}</div></div>`;
    if (pens.some((p) => !p.seen)) call('seen_penalty').then((r) => { if (r.ok) { S.data.penalties = r.penalties; renderTabs(); } });
  }

  // ------------------------------------------------------------ typing practice
  function renderTyping() {
    $('#view').innerHTML = `<div class="card typing"><h2>⌨️ تدريب على سرعة الكتابة<span class="sp"></span><span class="pill">اختياري</span><a class="btn sm" href="${esc(C.typingSite)}" target="_blank" rel="noopener">فتح في تبويب جديد ↗</a></h2>
      <p class="muted" style="margin-top:0">اتدرب في وقت فاضي. سرعتك الحقيقية بتتحسب من ردودك على العملاء${myCpm() ? ` (النهارده: <b>${myCpm()}</b> حرف/دقيقة)` : ''}.</p>
      <iframe src="${esc(C.typingSite)}" title="tybaa" referrerpolicy="no-referrer"></iframe></div>`;
  }

  // ------------------------------------------------------------ my settings
  function renderMe() {
    const me = S.data.me;
    $('#view').innerHTML = `<div class="grid2"><form class="card" id="pf"><h2>⚙️ بياناتي ومواعيدي</h2>
      <div class="photo-pick">${avatar(me, 'lg')}<input type="file" accept="image/*" id="ph2"></div>
      <label class="f">رقم الموبايل<input name="phone" value="${esc(me.phone)}" required></label>
      <label class="f">الشيفت<select name="shift"><option value="morning" ${me.shift === 'morning' ? 'selected' : ''}>☀️ صباحي</option><option value="evening" ${me.shift === 'evening' ? 'selected' : ''}>🌙 مسائي</option></select></label>
      <label class="f">معاد بداية الشيفت<input type="time" name="shift_start" value="${esc(me.shift_start)}" required></label>
      <label class="f">⏰ تذكير إزالة التاجس من أوردراتك (يومياً)<input type="time" name="tags_time" value="${esc(me.tags_time)}" required></label>
      <label class="f">⏰ تذكير رسائل الفولو أب للعملاء<input type="time" name="follow_time" value="${esc(me.follow_time)}"></label>
      <button class="btn pri">حفظ</button></form>
      <div class="stack"><div class="card"><h2>🔔 الإشعارات</h2><p id="nst" class="muted"></p><button class="btn" id="nOn">تفعيل الإشعارات</button> <button class="btn ghost" id="nTest">تجربة إشعار</button></div>
      <div class="card"><h2>🎓 العرض التقديمي</h2><p class="muted">شرح سريع للموقع وكل أقسامه.</p><button class="btn" id="tourAgain">▶ اعرض الشرح تاني</button></div>
      <div class="card"><h2>🧩 الإضافة</h2><p>${hasExt() ? `🟢 متصلة · إصدار ${esc(S.ext.version || '')}` : (extLive() ? '🟢 شغالة وبتبلّغ السيرفر (من متصفح أو بروفايل تاني)' : '🔴 غير متصلة')}</p>${hasExt() ? '' : '<button class="btn ghost" id="logout">تسجيل خروج</button>'}</div></div></div>`;
    let photo;
    $('#ph2').onchange = async (e) => { const f = e.target.files[0]; if (f) { photo = await shrink(f, 200); $('#pf .av').innerHTML = `<img src="${photo}">`; } };
    $('#pf').onsubmit = async (e) => {
      e.preventDefault(); const f = Object.fromEntries(new FormData(e.target));
      const r = await call('profile', { ...f, ...(photo ? { photo } : {}) });
      if (r.ok) { S.data = r; toast('تم الحفظ', 'ok'); sendReminders(); renderShell(); }
    };
    const ns = () => { $('#nst').textContent = !('Notification' in window) ? 'المتصفح مش بيدعم الإشعارات' : Notification.permission === 'granted' ? '✅ الإشعارات مفعّلة' : Notification.permission === 'denied' ? '⛔ الإشعارات مقفولة: اضغط على القفل 🔒 جنب عنوان الموقع ← الإشعارات ← سماح' : 'الإشعارات لسه مش مفعّلة'; };
    ns();
    $('#nOn').onclick = async () => { await Notification.requestPermission(); ns(); };
    $('#nTest').onclick = () => { notify('🔔 تجربة', 'الإشعارات شغالة تمام', 'test'); toExt('test-notify'); };
    $('#tourAgain').onclick = () => startTour(false);
    if ($('#logout')) $('#logout').onclick = () => { localStorage.removeItem('kd_manual'); location.reload(); };
  }

  // ------------------------------------------------------------ onboarding tour + setup
  const SLIDES = [
    ['👋', 'أهلاً بيك في مساحة فريق خيام', 'ده موقعك الشخصي: مهامك اليومية، هدفك، أرقامك، وزمايلك، كله في مكان واحد ومتزامن مع إضافة KhiamDesk.'],
    ['✅', 'مهامك كل يوم', 'قائمة بكل المطلوب منك: الرد على ميتا وواتساب، مراجعة الكومنتات، إزالة النجوم والتاجس، الأوت أوف ستوك، الفولو أب… اضغط ✓ على كل مهمة تخلصها. ولما تخلّص الكل هيظهرلك احتفال مختلف كل يوم 🎉'],
    ['📌', 'مهام من الإدارة', 'الإدارة ممكن تضيفلك مهمة جديدة في أي وقت، هتظهرلك ملوّنة بالبنفسجي وهيوصلك إشعار. وتقدر كمان تضيف مهام لنفسك بتذكير.'],
    ['🎯', 'هدفك وأوردراتك', 'كل يوم ليك هدف أوردرات بيتغير. الإضافة بتعد أوردراتك من أوبريكس لوحدها. لو شايف الرقم غلط تقدر تكتب رقمك الصح (والإدارة بتراجعه).'],
    ['⌨️', 'سرعة الكتابة', 'الإضافة بتقيس سرعة كتابتك في الردود (الوقت وعدد الحروف بس) وبتقارنها بزمايلك. وفيه قسم اختياري للتدريب على الكتابة.'],
    ['👥', 'زمايلك لايف', 'على الجنب هتشوف كل زميل: في ميتا؟ في التعليقات؟ في واتساب؟ بريك؟ خارج المتصفح؟ وأوردراته وسرعته. والتيم ليدر حسام رمضان مثبت فوق.'],
    ['💬', 'شات الفريق', 'كلّم الفريق كله أو أي زميل أو الإدارة، كتابة أو رسالة صوتية 🎙️.'],
    ['📋', 'أخطاءك وملحوظاتك', 'أي خطأ أو ملحوظة إيجابية أو إنذار أو خصم من الإدارة بيظهرلك هنا، عشان تعرف وتصلّح.'],
    ['🛑', 'إنهاء الشيفت من هنا', 'زرار «إنهاء الشيفت» بقى في الموقع. قبل ما تنهي لازم تكتب ملحوظات تسليم الوردية، وبتوصل للإدارة. وخلي بالك: أقل من 5 أوردرات ليها صوت مخصوص 🎵😅'],
  ];
  function startTour(first) {
    let i = 0;
    const md = modal('', { close: !first });
    const draw = () => {
      const [e, t, p] = SLIDES[i];
      $('.box', md).innerHTML = `<div class="slide"><div class="big">${e}</div><h3>${t}</h3><p>${p}</p></div>
        <div class="dots">${SLIDES.map((_, j) => `<i class="${j === i ? 'on' : ''}"></i>`).join('')}</div>
        <div class="acts">${i ? '<button class="btn" data-p>→ السابق</button>' : ''}<button class="btn pri" data-n>${i === SLIDES.length - 1 ? (first ? 'يلا نظبط مواعيدك ←' : 'تمام 👍') : 'التالي ←'}</button></div>`;
      const prev = $('[data-p]', md); if (prev) prev.onclick = () => { i--; draw(); };
      $('[data-n]', md).onclick = () => { if (i < SLIDES.length - 1) { i++; draw(); } else { md.remove(); if (first) setup(); } };
    };
    draw();
  }
  function setup() {
    const me = S.data.me;
    const md = modal(`<h3>⏰ مواعيدك</h3><p class="muted" style="margin-top:0">مرة واحدة بس، وتقدر تغيرها بعدين من «إعداداتي».</p>
      <form id="sf">
      <label class="f">الشيفت بتاعك<div style="display:flex;gap:8px;margin-top:6px"><label class="btn" style="flex:1;text-align:center"><input type="radio" name="shift" value="morning" required ${me.shift === 'morning' ? 'checked' : ''} style="width:auto"> ☀️ صباحي</label><label class="btn" style="flex:1;text-align:center"><input type="radio" name="shift" value="evening" ${me.shift === 'evening' ? 'checked' : ''} style="width:auto"> 🌙 مسائي</label></div></label>
      <label class="f">معاد بداية الشيفت<input type="time" name="shift_start" required value="${esc(me.shift_start)}"></label>
      <label class="f">⏰ معاد تذكيرك اليومي بـ <u>إزالة التاجس</u> من أوردراتك <span style="color:var(--bad)">* أساسي</span><input type="time" name="tags_time" required value="${esc(me.tags_time)}"></label>
      <label class="f">⏰ معاد تذكيرك بإرسال <u>رسائل الفولو أب</u> للعملاء<input type="time" name="follow_time" required value="${esc(me.follow_time)}"></label>
      <div class="manual" style="background:#eff6ff;border-color:#bfdbfe"><b>🔔 لازم تفعّل الإشعارات</b> عشان يوصلك التذكير كل يوم في معاده.
        <div class="row"><button type="button" class="btn pri" id="sN">🔔 تفعيل الإشعارات</button><span id="sNs" class="muted"></span></div></div>
      <div class="acts"><button class="btn go" id="sGo">حفظ وابدأ ←</button></div></form>`, { close: false });
    let asked = false;
    const upd = () => { const p = 'Notification' in window ? Notification.permission : 'denied'; $('#sNs', md).textContent = p === 'granted' ? '✅ مفعّلة' : p === 'denied' ? '⛔ مقفولة من المتصفح: اضغط القفل 🔒 جنب العنوان ← الإشعارات ← سماح' : ''; };
    upd();
    $('#sN', md).onclick = async () => { asked = true; try { await Notification.requestPermission(); } catch (_) {} upd(); if (Notification.permission === 'granted') notify('✅ تمام!', 'هيوصلك تذكير إزالة التاجس كل يوم', 'welcome'); };
    $('#sf', md).onsubmit = async (e) => {
      e.preventDefault();
      if (!asked && Notification.permission !== 'granted') { toast('اضغط «تفعيل الإشعارات» الأول 🔔', 'warn'); $('#sN', md).focus(); return; }
      const f = Object.fromEntries(new FormData(e.target));
      const r = await call('profile', { ...f, onboarded: true });
      if (r.ok) { S.data = r; md.remove(); sendReminders(); renderShell(); Celebrate.styles.confetti(); toast('أهلاً بيك في الفريق 🎉', 'ok'); }
    };
  }

  // ------------------------------------------------------------ reminders (extension alarms; the site too while open)
  function reminderList() {
    const me = S.data.me, list = [];
    if (me.tags_time) list.push({ id: 'tags', time: me.tags_time, title: '🏷️ معاد إزالة التاجس', body: 'شيل تاجس الكونفرميشن من أوردراتك على أوبريكس دلوقتي' });
    if (me.follow_time) list.push({ id: 'follow', time: me.follow_time, title: '📨 رسائل الفولو أب', body: 'ابعت رسائل الفولو أب للعملاء' });
    (S.data.tasks || []).filter((t) => t.remind_at).forEach((t) => list.push({ id: 'task' + t.id, time: t.remind_at, title: '⏰ تذكير مهمة', body: t.title }));
    return list;
  }
  function sendReminders() { if (S.data && hasExt()) toExt('reminders', { list: reminderList(), url: location.href.split('#')[0] }); }
  function reminderTick() {
    if (!S.data || (hasExt() && (S.ext.caps || []).includes('reminders'))) return;   // the extension notifies even with the site closed
    const now = new Date(), hm = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
    const fired = LS.get('kd_fired', {});
    reminderList().forEach((r) => { const k = todayKey() + r.id; if (r.time === hm && !fired[k]) { fired[k] = 1; notify(r.title, r.body, r.id); toast(r.title + ': ' + r.body, 'admin'); } });
    LS.set('kd_fired', Object.fromEntries(Object.entries(fired).filter(([k]) => k.startsWith(todayKey()))));
  }

  // ------------------------------------------------------------ chat
  const roomOf = (other) => (other === 'all' ? 'all' : [S.name, other].sort().join('|'));
  const roomTitle = (room) => (room === 'all' ? 'الفريق كله' : room.split('|').find((x) => x !== S.name) || room);
  async function chatLoop() {
    clearTimeout(S.chatT);
    try {
      const r = await call('chat_list', { since: S.chat.since, open: S.tab === 'chat' && document.visibilityState === 'visible' ? S.chat.room : '' });
      if (r && r.ok) {
        const fresh = r.msgs.filter((m) => m.id > S.chat.since);
        if (fresh.length) {
          const known = S.chat.since > 0;
          S.chat.msgs.push(...fresh); S.chat.msgs = S.chat.msgs.slice(-600);
          S.chat.since = Math.max(...fresh.map((m) => m.id));
          const other = fresh.filter((m) => m.sender !== S.name);
          if (known && other.length && (S.tab !== 'chat' || document.visibilityState !== 'visible')) notify('💬 ' + other[0].sender, other[0].body || '🎙️ رسالة صوتية', 'chat');
        }
        S.chat.unread = r.unread || {};
        if (S.tab === 'chat') { delete S.chat.unread[S.chat.room]; drawMsgs(fresh.length > 0); drawRooms(); }
        renderTabs();
      }
    } catch (_) {}
    S.chatT = setTimeout(chatLoop, S.tab === 'chat' ? 3500 : 10000);
  }
  function renderChat() {
    $('#view').innerHTML = `<div class="card chat"><div class="rooms" id="rooms"></div><div class="conv"><div class="hd" id="chd"></div><div class="msgs" id="msgs"></div>
      <form class="compose" id="cf"><button type="button" class="rec" id="rec" title="اضغط للتسجيل، واضغط تاني للإرسال">🎙️</button><textarea id="ct" placeholder="اكتب رسالة… (Enter للإرسال)"></textarea><button class="btn pri">إرسال</button></form></div></div>`;
    drawRooms(); drawMsgs(true);
    $('#ct').onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#cf').requestSubmit(); } };
    $('#cf').onsubmit = async (e) => { e.preventDefault(); const t = $('#ct').value.trim(); if (!t) return; $('#ct').value = ''; await sendChat({ text: t }); };
    $('#rec').onclick = toggleRec;
    chatLoop();
  }
  function drawRooms() {
    if (!$('#rooms')) return;
    const team = (S.data.team || []).filter((u) => u.name !== S.name);
    const rooms = [{ k: 'all', n: '👥 الفريق كله', pl: (S.data.team || []).length + ' أعضاء' }, { k: roomOf('الإدارة'), n: '🛡️ الإدارة', pl: 'تيم ليدر: ' + C.teamLeader }, ...team.map((u) => ({ k: roomOf(u.name), n: u.name, pl: status(u).t, u }))];
    $('#rooms').innerHTML = rooms.map((r) => `<div class="room ${S.chat.room === r.k ? 'on' : ''}" data-r="${esc(r.k)}">${r.u ? `<div class="av">${r.u.photo ? `<img src="${esc(r.u.photo)}">` : initials(r.u.name)}<i class="dot ${status(r.u).d}"></i></div>` : ''}<div><div class="nm">${esc(r.n)}</div><div class="pl">${esc(r.pl)}</div></div>${S.chat.unread[r.k] ? `<span class="n">${S.chat.unread[r.k]}</span>` : ''}</div>`).join('');
    $$('#rooms .room').forEach((el) => (el.onclick = () => { S.chat.room = el.dataset.r; delete S.chat.unread[S.chat.room]; drawRooms(); drawMsgs(true); chatLoop(); }));
    const cur = rooms.find((r) => r.k === S.chat.room);
    $('#chd').innerHTML = cur ? `${esc(cur.n)} <span class="muted" style="font-weight:400;font-size:13px">${esc(cur.pl)}</span>` : '';
  }
  function drawMsgs(scroll) {
    const box = $('#msgs'); if (!box) return;
    const list = S.chat.msgs.filter((m) => m.room === S.chat.room);
    const atEnd = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
    box.innerHTML = list.map((m) => `<div class="msg ${m.sender === S.name ? 'mine' : ''}">${m.sender !== S.name ? `<div class="s">${esc(m.sender)}</div>` : ''}${m.body ? `<div>${esc(m.body).replace(/\n/g, '<br>')}</div>` : ''}${m.audio ? `<audio controls preload="none" src="${esc(m.audio)}"></audio>` : ''}<div class="tm">${clock(m.at || m.created_at)}</div></div>`).join('') || '<p class="muted" style="text-align:center">ابدأ المحادثة 👋</p>';
    if (scroll || atEnd) box.scrollTop = box.scrollHeight;
  }
  async function sendChat(x) {
    const r = await call('chat_send', { room: S.chat.room, since: S.chat.since, ...x });
    if (!r || !r.ok) { toast('الرسالة ما اتبعتتش', 'warn'); return; }
    const fresh = r.msgs.filter((m) => m.id > S.chat.since);
    S.chat.msgs.push(...fresh); if (fresh.length) S.chat.since = Math.max(...fresh.map((m) => m.id));
    drawMsgs(true);
  }
  let rec = null;
  async function toggleRec() {
    const b = $('#rec');
    if (rec) { rec.stop(); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks = [], mr = new MediaRecorder(stream, { mimeType: MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : '', audioBitsPerSecond: 32000 });
      rec = mr; b.classList.add('on'); b.textContent = '⏹';
      const stopT = setTimeout(() => mr.state === 'recording' && mr.stop(), 60000);
      mr.ondataavailable = (e) => chunks.push(e.data);
      mr.onstop = async () => {
        clearTimeout(stopT); stream.getTracks().forEach((t) => t.stop()); rec = null; b.classList.remove('on'); b.textContent = '🎙️';
        const blob = new Blob(chunks, { type: mr.mimeType || 'audio/webm' });
        if (blob.size < 1500) return;
        const url = await new Promise((res) => { const f = new FileReader(); f.onload = () => res(f.result); f.readAsDataURL(blob); });
        await sendChat({ audio: url });
      };
      mr.start();
      toast('🎙️ بيسجل… اضغط ⏹ للإرسال (حد أقصى دقيقة)');
    } catch (_) { toast('اسمح للمتصفح باستخدام الميكروفون', 'warn'); }
  }

  // ------------------------------------------------------------ start
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.booted) { refresh(); chatLoop(); } });
  toExt('hello'); pullExt();
  const helloT = setInterval(() => { if (S.extSeen) clearInterval(helloT); else toExt('hello'); }, 400);
  setTimeout(() => { clearInterval(helloT); if (!S.extSeen) boot(); }, 1600);
})();
