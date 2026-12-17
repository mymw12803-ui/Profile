// الاتصال بالسيرفر (دالة kd في Supabase). مع ?demo=1 يعمل الموقع ببيانات تجريبية محلية.
(function () {
  const C = window.KHIAM;
  const DEMO = /[?&]demo=1/.test(location.search) || localStorage.getItem('kd_demo') === '1';
  if (/[?&]demo=1/.test(location.search)) localStorage.setItem('kd_demo', '1');
  if (/[?&]demo=0/.test(location.search)) localStorage.removeItem('kd_demo');

  async function real(p) {
    const r = await fetch(C.supabaseUrl + '/rest/v1/rpc/kd', {
      method: 'POST',
      headers: { 'content-type': 'application/json', apikey: C.supabaseKey },
      body: JSON.stringify({ p }),
      cache: 'no-store',
    });
    if (!r.ok) throw new Error('server ' + r.status + ' ' + (await r.text()).slice(0, 200));
    return r.json();
  }

  // ------------------------------------------------------------ demo (localStorage)
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const ago = (m) => new Date(Date.now() - m * 60000).toISOString();
  function seed() {
    const t = today();
    const av = (n, c) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="${c}"/><text x="32" y="42" font-size="30" text-anchor="middle" fill="#fff" font-family="sans-serif">${n}</text></svg>`);
    return {
      emps: [
        { name: 'منار', phone: '01000000001', photo: av('م', '#e76f51'), shift: 'morning', shift_start: '10:00', state: 'working', place: 'meta', ext_at: ago(0.3), site_at: ago(1), day: t, orders: 7, msgs: 64, comments: 12, cpm: 212, onboarded: true },
        { name: 'شيماء بكر', phone: '', photo: av('ش', '#2a9d8f'), shift: 'morning', shift_start: '10:00', state: 'working', place: 'comments', ext_at: ago(0.5), day: t, orders: 4, msgs: 41, comments: 30, cpm: 185, onboarded: true },
        { name: 'إيمان شعبان', phone: '', photo: '', shift: 'morning', shift_start: '11:00', state: 'break', place: 'other', ext_at: ago(1), day: t, orders: 3, msgs: 22, comments: 4, cpm: 160, onboarded: true },
        { name: 'نهى البربري', phone: '', photo: av('ن', '#8e5cf7'), shift: 'evening', shift_start: '17:00', state: 'working', place: 'whatsapp', ext_at: ago(0.2), day: t, orders: 5, msgs: 38, comments: 2, cpm: 240, onboarded: true },
        { name: 'فاطمة عبد النبي', phone: '', photo: '', shift: 'evening', shift_start: '17:00', state: 'working', place: 'none', ext_at: ago(1.2), day: t, orders: 2, msgs: 15, comments: 1, cpm: 131, onboarded: true },
        { name: 'ريهام عبده', phone: '', photo: '', shift: 'morning', shift_start: '09:00', state: 'off', place: '', ext_at: ago(300), day: t, orders: 6, msgs: 50, comments: 9, cpm: 175, onboarded: true },
      ],
      tasks: [{ id: 1, name: null, title: 'تصوير منتجات العرض الجديد وإرسالها في الجروب', details: 'قبل الساعة 4', source: 'admin', daily: false, day: t, active: true, created_at: ago(20) }],
      done: [], goals: [{ day: t, name: '*', orders: 5 }], chat: [
        { id: 1, room: 'all', sender: 'شيماء بكر', body: 'صباح الخير يا جماعة ☀️', created_at: ago(90) },
        { id: 2, room: 'all', sender: 'الإدارة', body: 'العرض الجديد نازل الساعة 2، ركزوا على كومنتات البوست', created_at: ago(45) },
        { id: 3, room: 'all', sender: 'نهى البربري', body: 'تمام 👍', created_at: ago(44) },
      ], read: {}, handovers: [{ id: 1, name: 'ريهام عبده', day: t, note: 'سلمت كل المحادثات، فيه 3 عملاء مستنيين رد على المقاسات', orders: 6, manual_orders: null, done_count: 13, task_count: 13, created_at: ago(60) }],
      penalties: [
        { id: 1, name: '__ME__', kind: 'warning', amount: '', reason: 'تأخير 25 دقيقة عن معاد الشيفت يوم الأحد', seen: false, created_at: ago(60 * 26) },
        { id: 2, name: '__ME__', kind: 'positive', amount: '', reason: 'شكر من عميلة على سرعة الرد والذوق 🌟', seen: false, created_at: ago(60 * 50) },
        { id: 3, name: '__ME__', kind: 'deduction', amount: 'ربع يوم', reason: 'أوردر مسجل بعنوان خاطئ (شحنة SH-10293)', seen: true, created_at: ago(60 * 72) },
      ],
      feed: [
        { src: 'note', date: t, type: 'violation', points: -1, details: 'ترك محادثة 40 دقيقة بدون رد' },
        { src: 'note', date: t, type: 'note', points: 1, details: 'رد ممتاز ومقنع على عميلة كانت مترددة' },
        { src: 'ops', date: t, type: 'ops', shipment: 'SH-10293', details: 'تم تسجيل عنوان خاطئ للعميل', pen: 1, action: 'تم التنبيه' },
      ],
      id: 10,
    };
  }
  const load = () => { try { return JSON.parse(localStorage.getItem('kd_demo_db')) || seed(); } catch (_) { return seed(); } };
  const save = (db) => localStorage.setItem('kd_demo_db', JSON.stringify(db));
  const pub = (e) => ({ name: e.name, photo: e.photo, shift: e.shift, shift_start: e.shift_start, state: e.state, place: e.place, ext_at: e.ext_at, site_at: e.site_at, orders: e.orders || 0, msgs: e.msgs || 0, comments: e.comments || 0, cpm: e.cpm });
  async function demo(p) {
    await new Promise((r) => setTimeout(r, 80));
    const db = load(), a = p.a, nm = (p.name || '').trim(), t = today();
    db.penalties.forEach((x) => { if (x.name === '__ME__' && nm && !a.startsWith('admin')) x.name = nm; });
    let e = db.emps.find((x) => x.name === nm);
    const out = (o) => { save(db); return o; };
    if (a.startsWith('admin')) {
      if (p.pass !== 'demo' && p.pass !== localStorage.getItem('kd_demo_pass')) return { ok: false, error: 'bad_password' };
      if (a === 'admin_state') return out({ ok: true, today: t, team_key: 'demo-key', emps: db.emps.map((x) => ({ ...x, done_today: db.done.filter((d) => d.name === x.name && d.day === t).map((d) => d.task_key) })), tasks: db.tasks.filter((x) => x.active), goals: db.goals, handovers: db.handovers.slice().reverse(), penalties: db.penalties.slice().reverse(), st_emps: [{ id: 'e1', name: 'منار' }, { id: 'e2', name: 'شيماء' }] });
      if (a === 'admin_task_add') { db.tasks.push({ id: ++db.id, name: p.to || null, title: p.title, details: p.details || '', source: 'admin', daily: !!p.daily, day: p.daily ? null : t, active: true, created_at: new Date().toISOString() }); return out({ ok: true }); }
      if (a === 'admin_task_del') { const x = db.tasks.find((x) => x.id === +p.id); if (x) x.active = false; return out({ ok: true }); }
      if (a === 'admin_goal') { db.goals = db.goals.filter((g) => !(g.day === (p.day || t) && g.name === (p.to || '*'))); db.goals.push({ day: p.day || t, name: p.to || '*', orders: +p.orders }); return out({ ok: true }); }
      if (a === 'admin_penalty') { db.penalties.push({ id: ++db.id, name: p.to, kind: p.kind, amount: p.amount || '', reason: p.reason || '', seen: false, created_at: new Date().toISOString() }); return out({ ok: true }); }
      if (a === 'admin_penalty_del') { db.penalties = db.penalties.filter((x) => x.id !== +p.id); return out({ ok: true }); }
      if (a === 'admin_emp_del') { db.emps = db.emps.filter((x) => x.name !== p.to); return out({ ok: true }); }
      if (a === 'admin_reset_onboarding') { const x = db.emps.find((x) => x.name === p.to); if (x) x.onboarded = false; return out({ ok: true }); }
      if (a === 'admin_emp') { const x = db.emps.find((x) => x.name === p.to); if (x) x.st_emp_id = p.st_emp_id; return out({ ok: true }); }
      if (a === 'admin_feed') return out({ ok: true, feed: db.feed });
      if (a === 'admin_chat') return demo({ ...p, a: p.sub || 'chat_list', name: 'الإدارة', key: 'x', _adm: 1 });
      return { ok: false, error: 'unknown' };
    }
    if (!nm) return { ok: false, error: 'no_name' };
    if (a === 'beat') return { ok: true };
    if (a === 'login') {
      if (!e) { e = { name: nm, phone: p.phone || '', photo: p.photo || '', shift: '', shift_start: '', tags_time: '', follow_time: '', onboarded: false, state: 'off', place: 'site', ext_at: null, day: t, orders: 0, msgs: 0, comments: 0, cpm: null }; db.emps.push(e); }
      if (p.phone) e.phone = p.phone; if (p.photo) e.photo = p.photo;
    }
    if (a === 'profile' && e) ['phone', 'photo', 'shift', 'shift_start', 'tags_time', 'follow_time', 'onboarded'].forEach((k) => { if (p[k] !== undefined) e[k] = p[k]; });
    if (a === 'done') { if (!db.done.some((d) => d.name === nm && d.task_key === p.task && d.day === t)) db.done.push({ name: nm, task_key: p.task, day: t }); }
    if (a === 'undone') db.done = db.done.filter((d) => !(d.name === nm && d.task_key === p.task && d.day === t));
    if (a === 'self_task') db.tasks.push({ id: ++db.id, name: nm, title: p.title, details: '', source: 'self', daily: !!p.daily, day: p.daily ? null : t, remind_at: p.remind_at || '', active: true, created_at: new Date().toISOString() });
    if (a === 'self_task_del') { const x = db.tasks.find((x) => x.id === +p.id && x.name === nm); if (x) x.active = false; }
    if (a === 'seen_penalty') db.penalties.forEach((x) => { if (x.name === nm) x.seen = true; });
    if (a === 'manual_orders' && e) { e.manual_orders = p.orders === '' ? null : +p.orders; e.manual_note = p.note || ''; }
    if (a === 'end_shift') { db.handovers.push({ id: ++db.id, name: nm, day: t, note: p.note, orders: p.orders, manual_orders: p.manual_orders === '' ? null : p.manual_orders, done_count: p.done_count, task_count: p.task_count, created_at: new Date().toISOString() }); if (e) e.state = 'off'; return out({ ok: true }); }
    if (a === 'chat_send' || a === 'chat_list') {
      if (a === 'chat_send') db.chat.push({ id: ++db.id, room: p.room || 'all', sender: nm, body: p.text || '', audio: p.audio || null, created_at: new Date().toISOString() });
      const mine = (c) => c.room === 'all' || ('|' + c.room + '|').includes('|' + nm + '|');
      if (p.open) db.read[nm + '#' + p.open] = Math.max(0, ...db.chat.filter((c) => c.room === p.open).map((c) => c.id));
      const unread = {};
      db.chat.filter((c) => mine(c) && c.sender !== nm && c.id > (db.read[nm + '#' + c.room] || 0)).forEach((c) => { unread[c.room] = (unread[c.room] || 0) + 1; });
      return out({ ok: true, msgs: db.chat.filter((c) => mine(c) && c.id > (+p.since || 0)).map((c) => ({ ...c, at: c.created_at })), unread });
    }
    if (!e) return out({ ok: false, error: 'not_registered' });
    if (p.ext) Object.assign(e, { state: p.ext.state || e.state, orders: p.ext.orders ?? e.orders, cpm: p.ext.cpm ?? e.cpm, ext_at: new Date().toISOString(), place: 'site' });
    e.site_at = new Date().toISOString();
    const goal = (db.goals.find((g) => g.day === t && g.name === nm) || db.goals.find((g) => g.day === t && g.name === '*') || { orders: 5 }).orders;
    return out({
      ok: true, today: t, now: new Date().toISOString(), me: { ...e }, team: db.emps.map(pub), goal,
      tasks: db.tasks.filter((x) => x.active && (!x.name || x.name === nm) && (x.daily || x.day === t)).map((x) => ({ ...x, personal: !!x.name })),
      done: db.done.filter((d) => d.name === nm && d.day === t).map((d) => d.task_key),
      penalties: db.penalties.filter((x) => x.name === nm).slice().reverse(), feed: db.feed,
      ended_today: db.handovers.some((h) => h.name === nm && h.day === t),
    });
  }

  window.KDAPI = { call: (p) => (DEMO ? demo(p) : real(p)), DEMO, reset: () => localStorage.removeItem('kd_demo_db') };
})();
