// لوحة الإدارة: كلمة سر خاصة (مخزنة في Supabase كبصمة sha256، لا تُكتب في هذا الملف).
(function () {
  const C = window.KHIAM, API = window.KDAPI;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (s) => String(s || '').toLowerCase().replace(/[\sـ.\-_]+/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
  const clock = (t) => (t ? new Date(t).toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit' }) : '—');
  const dayName = (t) => new Date(t).toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long' });
  const ini = (n) => esc(String(n || '?').trim().charAt(0));
  const av = (u) => `<div class="av">${u.photo ? `<img src="${esc(u.photo)}">` : ini(u.name)}</div>`;
  const S = { pass: sessionStorage.getItem('kd_admin') || '', d: null, tab: sessionStorage.getItem('kd_admin_tab') || 'live', chat: { msgs: [], since: 0, room: 'all' } };
  const ADMIN_NAME = 'الإدارة';

  const PLACE = { meta: '💬 على ميتا (الرسائل)', comments: '💭 في التعليقات', whatsapp: '🟢 في واتساب', instagram: '📸 في إنستجرام', operix: '📦 على أوبريكس', site: '🏠 في موقع الفريق', shopify: '🛍️ على شوبيفاي', social: '📱 سوشيال ميديا', other: '🌐 صفحة خارج الشغل', none: '🖥️ خارج المتصفح', idle: '😴 مش بيتحرك', locked: '🔒 الجهاز مقفول' };
  function status(u) {
    const fresh = u.ext_at && Date.now() - new Date(u.ext_at) < 150000;
    if (u.state === 'break') return ['🍽️ بريك', 'warn'];
    if (u.state === 'rest') return ['☕ استراحة', 'warn'];
    if (u.state === 'off') return u.orders > 0 || u.msgs > 0 ? ['✅ أنهى الشيفت', ''] : fresh ? ['⏸ خارج الشيفت', ''] : ['⚪ غائب', ''];
    if (!fresh) return ['📴 غير متصل', 'bad'];
    return [PLACE[u.place] || '🟢 في الشيفت', ['other', 'social', 'none', 'idle', 'locked'].includes(u.place) ? 'bad' : 'ok'];
  }
  const BUILTIN_COUNT = 13;
  const taskCount = (u) => BUILTIN_COUNT + ((C.abandonedCartNames || []).some((n) => norm(u.name).includes(norm(n))) ? 1 : 0) + (S.d.tasks || []).filter((t) => t.source === 'admin' && (!t.name || t.name === u.name)).length + (S.d.tasks || []).filter((t) => t.source === 'self' && t.name === u.name).length;

  function toast(t, k = '') { $$('.toast').forEach((x) => x.remove()); const e = document.createElement('div'); e.className = 'toast ' + k; e.textContent = t; document.body.appendChild(e); setTimeout(() => e.remove(), 3000); }
  async function call(a, p = {}) { return API.call({ a, pass: S.pass, ...p }); }

  // ------------------------------------------------------------ login
  function login(err) {
    $('#app').innerHTML = `<div class="login"><form class="card" id="lf"><div class="logo"><b>خ</b><div>خيام<small>لوحة الإدارة</small></div></div>
      <h1 style="margin-top:18px">🛡️ دخول الإدارة</h1>
      <label class="f">كلمة السر<input type="password" id="pw" required autofocus></label>
      <p style="color:#b91c1c;min-height:18px;font-size:13px">${err ? esc(err) : ''}</p>
      <button class="btn pri" style="width:100%;padding:12px">دخول</button>${API.DEMO ? '<p class="muted" style="font-size:12px">وضع تجريبي: كلمة السر demo</p>' : ''}</form></div>`;
    $('#lf').onsubmit = async (e) => { e.preventDefault(); S.pass = $('#pw').value; const r = await call('admin_state').catch((x) => ({ ok: false, error: x.message })); if (!r.ok) return login(r.error === 'bad_password' ? 'كلمة السر غلط' : 'خطأ: ' + r.error); sessionStorage.setItem('kd_admin', S.pass); S.d = r; shell(); };
  }

  // ------------------------------------------------------------ shell
  const TABS = [['live', '🔴 الفريق لايف'], ['tasks', '📌 المهام'], ['goal', '🎯 الهدف اليومي'], ['pen', '⚠️ إنذارات وخصومات'], ['hand', '📝 ملاحظات التسليم'], ['chat', '💬 الشات'], ['cfg', '🔗 الربط والإعدادات']];
  function shell() {
    $('#app').innerHTML = `<div class="top"><div class="in"><div class="logo"><b>خ</b><div>خيام<small>لوحة الإدارة · ${esc(C.teamLeader)}</small></div></div><div class="sp"></div>
      <span class="muted" id="upd" style="font-size:13px"></span><a class="btn sm ghost" href="https://shift-tracker-83l.pages.dev/#ops" target="_blank">متابعة الشيفت ↗</a><button class="btn sm" id="out">خروج</button></div></div>
      <div class="wrap adm"><main><nav class="tabs" id="tabs"></nav><section id="view"></section></main></div>`;
    $('#out').onclick = () => { sessionStorage.removeItem('kd_admin'); location.reload(); };
    go(S.tab);
    clearInterval(S.t); S.t = setInterval(refresh, 10000);
    chatLoop();
  }
  function go(t) {
    S.tab = t; sessionStorage.setItem('kd_admin_tab', t);
    $('#tabs').innerHTML = TABS.map(([k, l]) => `<button data-t="${k}" class="${k === t ? 'on' : ''}">${l}</button>`).join('');
    $$('#tabs button').forEach((b) => (b.onclick = () => go(b.dataset.t)));
    draw();
  }
  function draw() { ({ live, tasks, goal, pen, hand, chat, cfg }[S.tab] || live)(); $('#upd').textContent = 'آخر تحديث ' + clock(Date.now()); }
  async function refresh() {
    const r = await call('admin_state').catch(() => null);
    if (!r || !r.ok) return;
    S.d = r;
    if (['live', 'hand'].includes(S.tab) && !document.querySelector('.modal')) draw();
  }

  // ------------------------------------------------------------ live
  function live() {
    const E = S.d.emps || [], on = E.filter((u) => status(u)[1] === 'ok').length, brk = E.filter((u) => ['break', 'rest'].includes(u.state)).length;
    const ord = E.reduce((s, u) => s + (u.orders || 0), 0), goalAll = (S.d.goals || []).find((g) => g.day === S.d.today && g.name === '*');
    const sorted = E.slice().sort((a, b) => (b.orders || 0) - (a.orders || 0));
    $('#view').innerHTML = `<div class="sum"><div class="card"><b>${on}</b>شغالين دلوقتي</div><div class="card"><b>${brk}</b>بريك/استراحة</div><div class="card"><b>${E.filter((u) => status(u)[1] === 'bad').length}</b>خارج الشغل/غير متصل</div><div class="card"><b>${ord}</b>أوردرات النهارده</div><div class="card"><b>${goalAll ? goalAll.orders : C.defaultGoal}</b>هدف اليوم للفرد</div></div>
      <div class="card" style="padding:0;overflow:auto"><table><thead><tr><th>الموظف</th><th>الحالة الآن</th><th>الشيفت</th><th>أوردرات</th><th>يدوي</th><th>سرعة الكتابة</th><th>رسائل / كومنتات</th><th>المهام</th><th>آخر ظهور</th></tr></thead><tbody>
      ${sorted.map((u) => { const s = status(u), tc = taskCount(u), dn = (u.done_today || []).length; return `<tr class="click" data-n="${esc(u.name)}"><td><div class="who">${av(u)}${esc(u.name)}</div></td><td><span class="pill ${s[1]}">${esc(s[0])}</span></td>
        <td>${u.shift === 'morning' ? '☀️ صباحي' : u.shift === 'evening' ? '🌙 مسائي' : '—'} ${esc(u.shift_start || '')}</td><td><b>${u.orders || 0}</b></td>
        <td>${u.manual_orders != null ? `<span class="flag" title="${esc(u.manual_note || '')}">✍️ ${u.manual_orders}${u.manual_orders !== u.orders ? ' ⚠️' : ''}</span>` : '—'}</td>
        <td>${u.cpm ? u.cpm + ' ح/د' : '—'}</td><td>${u.msgs || 0} / ${u.comments || 0}</td>
        <td><span class="pill ${dn >= tc ? 'ok' : dn ? 'warn' : ''}">${dn}/${tc}</span></td><td class="muted">${u.ext_at ? clock(u.ext_at) : '—'}</td></tr>`; }).join('') || '<tr><td colspan="9" class="muted">لسه مفيش موظفين سجلوا دخول.</td></tr>'}
      </tbody></table></div>`;
    $$('tr.click').forEach((tr) => (tr.onclick = () => person(tr.dataset.n)));
  }
  async function person(name) {
    const u = S.d.emps.find((x) => x.name === name); if (!u) return;
    const m = document.createElement('div'); m.className = 'modal';
    m.innerHTML = `<div class="box wide"><div class="who" style="font-size:20px">${av(u)}${esc(u.name)} <span class="pill">${esc(u.phone || 'بدون رقم')}</span></div>
      <p class="muted">تذكير التاجس: ${esc(u.tags_time || '—')} · الفولو أب: ${esc(u.follow_time || '—')} · الإضافة ${esc(u.version || '—')}</p>
      <h3 style="font-size:16px">✅ المهام اللي خلّصها النهارده (${(u.done_today || []).length})</h3><p>${(u.done_today || []).map((k) => `<span class="pill ok">${esc(k)}</span>`).join(' ') || '<span class="muted">ولا مهمة</span>'}</p>
      <h3 style="font-size:16px">📋 من «متابعة الشيفت»</h3><div id="pf" class="muted">⏳</div>
      <div class="acts"><button class="btn" id="pr">↺ إعادة العرض التقديمي له</button><button class="btn stop" id="pd">حذف من الموقع</button><button class="btn pri" id="px">إغلاق</button></div></div>`;
    document.body.appendChild(m);
    m.onclick = (e) => { if (e.target === m) m.remove(); };
    $('#px', m).onclick = () => m.remove();
    $('#pr', m).onclick = async () => { await call('admin_reset_onboarding', { to: name }); toast('هيظهرله الشرح أول ما يفتح الموقع', 'ok'); };
    $('#pd', m).onclick = async () => { if (!confirm('حذف ' + name + ' من الموقع؟ (بياناته في متابعة الشيفت لا تتأثر)')) return; await call('admin_emp_del', { to: name }); m.remove(); refresh(); };
    const r = await call('admin_feed', { to: name });
    $('#pf', m).innerHTML = r.ok && r.feed.length ? r.feed.slice(0, 20).map((x) => `<div class="fi ${x.src === 'ops' || +x.points < 0 ? 'bad' : +x.points > 0 ? 'good' : ''}"><div>${esc(x.date)} · <b>${x.src === 'ops' ? 'خطأ أوبريشن ' + esc(x.shipment || '') : esc(x.type)}</b> ${x.points ? '(' + x.points + ')' : ''}<div>${esc(x.details || '')}</div></div></div>`).join('') : 'لا يوجد (أو الاسم غير مربوط، اربطه من «الربط والإعدادات»).';
  }

  // ------------------------------------------------------------ tasks
  function empOptions(all = true) { return (all ? '<option value="">👥 كل الموظفين</option>' : '') + (S.d.emps || []).map((u) => `<option>${esc(u.name)}</option>`).join(''); }
  function tasks() {
    const T = (S.d.tasks || []).filter((t) => t.source === 'admin'), self = (S.d.tasks || []).filter((t) => t.source === 'self');
    $('#view').innerHTML = `<div class="grid2"><form class="card" id="tf"><h2>➕ إضافة مهمة</h2>
      <label class="f">لمين؟<select name="to">${empOptions()}</select></label>
      <label class="f">المهمة<input name="title" required maxlength="200" placeholder="مثلاً: تصوير منتجات العرض الجديد"></label>
      <label class="f">تفاصيل (اختياري)<textarea name="details" maxlength="2000"></textarea></label>
      <label style="display:flex;gap:6px;align-items:center"><input type="checkbox" name="daily" style="width:auto"> تتكرر كل يوم (وإلا النهارده بس)</label>
      <div class="acts"><button class="btn pri">إضافة · هتظهرله ملوّنة مع إشعار</button></div></form>
      <div class="card"><h2>📌 مهام الإدارة الحالية</h2>${T.map((t) => `<div class="task admin"><div><div class="tt">${esc(t.title)}</div><div class="sub">${t.name ? '👤 ' + esc(t.name) : '👥 الكل'} · ${t.daily ? '🔁 يومياً' : '📅 ' + esc(t.day)} ${t.details ? '· ' + esc(t.details) : ''}</div></div><div class="act"><button class="btn sm" data-del="${t.id}">🗑</button></div></div>`).join('') || '<p class="muted">مفيش</p>'}
      <h2 style="margin-top:18px">✍️ مهام أضافها الموظفين لنفسهم</h2>${self.map((t) => `<div class="task"><div><div class="tt">${esc(t.title)}</div><div class="sub">👤 ${esc(t.name)}${t.remind_at ? ' · ⏰ ' + esc(t.remind_at) : ''}</div></div></div>`).join('') || '<p class="muted">مفيش</p>'}</div></div>`;
    $('#tf').onsubmit = async (e) => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); const r = await call('admin_task_add', { ...f, daily: !!f.daily }); if (r.ok) { toast('تمت إضافة المهمة', 'ok'); await refresh(); tasks(); } };
    $$('[data-del]').forEach((b) => (b.onclick = async () => { await call('admin_task_del', { id: b.dataset.del }); await refresh(); tasks(); }));
  }

  // ------------------------------------------------------------ goal
  function goal() {
    const tomorrow = new Date(S.d.today); tomorrow.setDate(tomorrow.getDate() + 1); const tm = tomorrow.toISOString().slice(0, 10);
    const G = (S.d.goals || []).slice().sort((a, b) => (a.day + a.name).localeCompare(b.day + b.name));
    $('#view').innerHTML = `<div class="grid2"><form class="card" id="gf"><h2>🎯 تحديد الهدف</h2>
      <label class="f">اليوم<select name="day"><option value="${esc(S.d.today)}">النهارده (${esc(S.d.today)})</option><option value="${tm}">بكرة (${tm})</option></select></label>
      <label class="f">لمين؟<select name="to">${empOptions()}</select></label>
      <label class="f">عدد الأوردرات<input type="number" name="orders" min="0" max="500" required value="5"></label>
      <div class="acts"><button class="btn pri">حفظ الهدف</button></div><p class="muted" style="font-size:13px">لو ماحددتش هدف ليوم، الافتراضي ${C.defaultGoal} أوردر.</p></form>
      <div class="card"><h2>📅 الأهداف المسجلة</h2><table><tr><th>اليوم</th><th>لمين</th><th>الهدف</th></tr>${G.map((g) => `<tr><td>${esc(g.day)}</td><td>${g.name === '*' ? '👥 الكل' : esc(g.name)}</td><td><b>${g.orders}</b></td></tr>`).join('')}</table></div></div>`;
    $('#gf').onsubmit = async (e) => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); const r = await call('admin_goal', f); if (r.ok) { toast('تم حفظ الهدف', 'ok'); await refresh(); goal(); } };
  }

  // ------------------------------------------------------------ penalties
  function pen() {
    const K = { warning: '⚠️ إنذار', deduction: '💸 خصم من الراتب', positive: '🌟 ملحوظة إيجابية' };
    $('#view').innerHTML = `<div class="grid2"><form class="card" id="pf"><h2>➕ إنذار / خصم / ملحوظة إيجابية</h2>
      <label class="f">الموظف<select name="to" required>${empOptions(false)}</select></label>
      <label class="f">النوع<select name="kind"><option value="warning">⚠️ إنذار</option><option value="deduction">💸 خصم من الراتب</option><option value="positive">🌟 ملحوظة إيجابية</option></select></label>
      <label class="f">قيمة الخصم (اختياري)<input name="amount" placeholder="مثلاً: ربع يوم / 50 جنيه"></label>
      <label class="f">السبب<textarea name="reason" required></textarea></label>
      <div class="acts"><button class="btn pri">إرسال للموظف</button></div>
      <p class="muted" style="font-size:13px">بيظهر للموظف فوراً في «أخطائي وملحوظاتي» مع إشعار. الأخطاء والملاحظات اللي بتسجلها في «متابعة الشيفت» بتظهرله تلقائياً كمان.</p></form>
      <div class="card"><h2>📜 السجل</h2>${(S.d.penalties || []).map((p) => `<div class="fi ${p.kind === 'positive' ? 'good' : p.kind === 'deduction' ? 'bad' : 'warn'}"><div style="flex:1"><b>${K[p.kind] || p.kind}</b> · ${esc(p.name)} ${p.amount ? '· ' + esc(p.amount) : ''} ${p.seen ? '<span class="pill ok">شافه</span>' : '<span class="pill">لسه</span>'}<div>${esc(p.reason)}</div><div class="d">${dayName(p.created_at)}</div></div><button class="btn sm" data-del="${p.id}">🗑</button></div>`).join('') || '<p class="muted">فاضي</p>'}</div></div>`;
    $('#pf').onsubmit = async (e) => { e.preventDefault(); const r = await call('admin_penalty', Object.fromEntries(new FormData(e.target))); if (r.ok) { toast('تم الإرسال', 'ok'); await refresh(); pen(); } };
    $$('[data-del]').forEach((b) => (b.onclick = async () => { if (!confirm('حذف؟')) return; await call('admin_penalty_del', { id: b.dataset.del }); await refresh(); pen(); }));
  }

  // ------------------------------------------------------------ handovers
  function hand() {
    const H = S.d.handovers || [], days = [...new Set(H.map((h) => h.day))];
    $('#view').innerHTML = days.map((d) => `<div class="card" style="margin-bottom:14px"><h2>📝 ملاحظات تسليم الوردية · ${dayName(d)}</h2>${H.filter((h) => h.day === d).map((h) => `<div class="hand"><div class="h"><b>${esc(h.name)}</b><span class="muted">${clock(h.created_at)}</span><span class="pill ${h.orders >= C.failUnder ? 'ok' : 'bad'}">🛒 ${h.orders ?? '—'}</span>${h.manual_orders != null ? `<span class="pill warn">✍️ يدوي: ${h.manual_orders}</span>` : ''}<span class="pill">✅ ${h.done_count ?? '—'}/${h.task_count ?? '—'} مهام</span></div><div>${esc(h.note).replace(/\n/g, '<br>')}</div></div>`).join('')}</div>`).join('') || '<div class="card muted">لسه مفيش ملاحظات تسليم.</div>';
  }

  // ------------------------------------------------------------ chat (as الإدارة)
  async function chatLoop() {
    clearTimeout(S.ct);
    try {
      const r = await call('admin_chat', { sub: 'chat_list', since: S.chat.since, open: S.tab === 'chat' ? S.chat.room : '' });
      if (r.ok) { const f = r.msgs.filter((m) => m.id > S.chat.since); if (f.length) { S.chat.msgs.push(...f); S.chat.since = Math.max(...f.map((m) => m.id)); } S.chat.unread = r.unread || {}; if (S.tab === 'chat') drawChat(f.length > 0); }
    } catch (_) {}
    S.ct = setTimeout(chatLoop, S.tab === 'chat' ? 3500 : 12000);
  }
  const roomOf = (o) => (o === 'all' ? 'all' : [ADMIN_NAME, o].sort().join('|'));
  function chat() {
    $('#view').innerHTML = `<div class="card chat"><div class="rooms" id="rooms"></div><div class="conv"><div class="hd" id="chd"></div><div class="msgs" id="msgs"></div><form class="compose" id="cf"><textarea id="ct" placeholder="اكتب رسالة كـ «الإدارة»…"></textarea><button class="btn pri">إرسال</button></form></div></div>`;
    $('#ct').onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#cf').requestSubmit(); } };
    $('#cf').onsubmit = async (e) => { e.preventDefault(); const t = $('#ct').value.trim(); if (!t) return; $('#ct').value = ''; const r = await call('admin_chat', { sub: 'chat_send', room: S.chat.room, text: t, since: S.chat.since }); if (r.ok) { const f = r.msgs.filter((m) => m.id > S.chat.since); S.chat.msgs.push(...f); if (f.length) S.chat.since = Math.max(...f.map((m) => m.id)); drawChat(true); } };
    drawChat(true); chatLoop();
  }
  function drawChat(scroll) {
    if (!$('#rooms')) return;
    const rooms = [{ k: 'all', n: '👥 الفريق كله' }, ...(S.d.emps || []).map((u) => ({ k: roomOf(u.name), n: u.name, u }))];
    $('#rooms').innerHTML = rooms.map((r) => `<div class="room ${S.chat.room === r.k ? 'on' : ''}" data-r="${esc(r.k)}">${r.u ? av(r.u) : ''}<div><div class="nm">${esc(r.n)}</div>${r.u ? `<div class="pl">${esc(status(r.u)[0])}</div>` : ''}</div>${(S.chat.unread || {})[r.k] ? `<span class="n">${S.chat.unread[r.k]}</span>` : ''}</div>`).join('');
    $$('#rooms .room').forEach((el) => (el.onclick = () => { S.chat.room = el.dataset.r; drawChat(true); chatLoop(); }));
    $('#chd').textContent = (rooms.find((r) => r.k === S.chat.room) || {}).n || '';
    const box = $('#msgs');
    box.innerHTML = S.chat.msgs.filter((m) => m.room === S.chat.room).map((m) => `<div class="msg ${m.sender === ADMIN_NAME ? 'mine' : ''}">${m.sender !== ADMIN_NAME ? `<div class="s">${esc(m.sender)}</div>` : ''}${m.body ? `<div>${esc(m.body).replace(/\n/g, '<br>')}</div>` : ''}${m.audio ? `<audio controls preload="none" src="${esc(m.audio)}"></audio>` : ''}<div class="tm">${clock(m.at || m.created_at)}</div></div>`).join('') || '<p class="muted" style="text-align:center">مفيش رسائل</p>';
    if (scroll) box.scrollTop = box.scrollHeight;
  }

  // ------------------------------------------------------------ link with shift-tracker + settings
  function cfg() {
    const st = S.d.st_emps || [];
    $('#view').innerHTML = `<div class="grid2"><div class="card"><h2>🔗 الربط مع «متابعة الشيفت»</h2>
      <p class="muted">الأخطاء والملاحظات اللي بتسجلها في <a href="https://shift-tracker-83l.pages.dev/#ops" target="_blank">متابعة الشيفت</a> بتظهر للموظف تلقائياً لو الاسم متطابق. لو مش متطابق، اختار الموظف المقابل هنا.</p>
      <table><tr><th>الاسم في الموقع</th><th>في متابعة الشيفت</th></tr>${(S.d.emps || []).map((u) => `<tr><td>${esc(u.name)}</td><td><select data-st="${esc(u.name)}"><option value="">تلقائي (بالاسم)</option>${st.map((s) => `<option value="${esc(s.id)}" ${u.st_emp_id === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></td></tr>`).join('')}</table></div>
      <div class="card"><h2>🔑 كود الفريق</h2><p class="muted">للموظف اللي معندوش الإضافة يقدر يدخل الموقع بالكود ده. (الإضافة بتدخل بيه تلقائياً)</p><code style="direction:ltr;display:block;background:#faf7f2;padding:10px;border-radius:10px;word-break:break-all">${esc(S.d.team_key || '')}</code>
      <h2 style="margin-top:18px">🔒 تغيير كلمة سر الإدارة</h2><p class="muted">من Supabase ← SQL Editor:</p><code style="direction:ltr;display:block;background:#faf7f2;padding:10px;border-radius:10px">select public.kd_set_admin_password('NEW-PASSWORD');</code></div></div>`;
    $$('[data-st]').forEach((s) => (s.onchange = async () => { await call('admin_emp', { to: s.dataset.st, st_emp_id: s.value }); toast('تم الربط', 'ok'); refresh(); }));
  }

  // ------------------------------------------------------------ start
  (async () => {
    if (!S.pass) return login();
    const r = await call('admin_state').catch(() => null);
    if (!r || !r.ok) { sessionStorage.removeItem('kd_admin'); return login(); }
    S.d = r; shell();
  })();
})();
