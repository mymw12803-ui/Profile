-- =====================================================================
--  موقع فريق خيام — قاعدة البيانات (Supabase، نفس مشروع «متابعة الشيفت»)
--  شغّله مرة واحدة: Supabase → SQL Editor → New query → الصق → Run
--  آمن لإعادة التشغيل. لا يعدّل أي جدول من جداول «متابعة الشيفت»، يقرأ منها فقط
--  (employees / notes / ops / ops_actions) ليعرض لكل موظف أخطاءه وملاحظاته.
--
--  كل الجداول هنا مقفولة تماماً، ولا يصل لها الموقع إلا عبر الدالة public.kd(jsonb)
--  التي تتأكد من «مفتاح الفريق» (داخل الإضافة) أو «كلمة سر الإدارة».
-- =====================================================================

create table if not exists public.kd_secret (k text primary key, v text not null);

create table if not exists public.kd_emp (
  name         text primary key,
  phone        text not null default '',
  photo        text not null default '',
  shift        text not null default '',          -- morning | evening
  shift_start  text not null default '',          -- HH:MM
  tags_time    text not null default '',          -- HH:MM تذكير إزالة التاجس
  follow_time  text not null default '',          -- HH:MM تذكير رسائل الفولو اب
  onboarded    boolean not null default false,
  st_emp_id    text not null default '',          -- ربط يدوي بموظف «متابعة الشيفت» (اختياري)
  state        text not null default 'off',       -- working | rest | break | off  (من الإضافة)
  place        text not null default '',          -- meta | comments | whatsapp | instagram | operix | site | other | social | none | idle | locked
  ext_at       timestamptz,                       -- آخر نبضة من الإضافة
  site_at      timestamptz,                       -- آخر مرة الموقع مفتوح
  day          date,
  orders       int not null default 0,
  msgs         int not null default 0,
  comments     int not null default 0,
  cpm          int,                               -- سرعة الكتابة: حرف في الدقيقة
  manual_orders int,
  manual_note  text not null default '',
  version      text not null default '',
  created_at   timestamptz not null default now()
);

create table if not exists public.kd_task (
  id         bigserial primary key,
  name       text,                                 -- null = لكل الموظفين
  title      text not null,
  details    text not null default '',
  source     text not null default 'admin',        -- admin | self
  daily      boolean not null default false,       -- يتكرر كل يوم
  day        date,                                 -- لمهمة اليوم فقط
  remind_at  text not null default '',
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.kd_done (
  name     text not null,
  task_key text not null,
  day      date not null,
  done_at  timestamptz not null default now(),
  primary key (name, task_key, day)
);

create table if not exists public.kd_goal (
  day    date not null,
  name   text not null default '*',               -- * = هدف كل الفريق
  orders int  not null,
  primary key (day, name)
);

create table if not exists public.kd_chat (
  id         bigserial primary key,
  room       text not null,                        -- all  أو  اسم1|اسم2 (مرتبين)
  sender     text not null,
  body       text not null default '',
  audio      text,                                 -- data:audio/... (حد أقصى ~ 1.5 ميجا)
  created_at timestamptz not null default now()
);
create index if not exists kd_chat_room_idx on public.kd_chat (room, id);

create table if not exists public.kd_read (name text not null, room text not null, last_id bigint not null default 0, primary key (name, room));

create table if not exists public.kd_handover (
  id            bigserial primary key,
  name          text not null,
  day           date not null,
  note          text not null default '',
  orders        int,
  manual_orders int,
  done_count    int,
  task_count    int,
  created_at    timestamptz not null default now()
);

create table if not exists public.kd_penalty (
  id         bigserial primary key,
  name       text not null,
  kind       text not null default 'warning',     -- warning | deduction | positive
  amount     text not null default '',
  reason     text not null default '',
  seen       boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.kd_secret   enable row level security;
alter table public.kd_emp      enable row level security;
alter table public.kd_task     enable row level security;
alter table public.kd_done     enable row level security;
alter table public.kd_goal     enable row level security;
alter table public.kd_chat     enable row level security;
alter table public.kd_read     enable row level security;
alter table public.kd_handover enable row level security;
alter table public.kd_penalty  enable row level security;
revoke all on public.kd_secret, public.kd_emp, public.kd_task, public.kd_done, public.kd_goal,
              public.kd_chat, public.kd_read, public.kd_handover, public.kd_penalty from anon, authenticated;

-- ---------------------------------------------------------------------
-- مساعدات
-- ---------------------------------------------------------------------
create or replace function public.kd_norm(t text) returns text language sql immutable as $$
  select translate(regexp_replace(lower(coalesce(t, '')), '[\sـ\.\-_]+', '', 'g'), 'أإآةى', 'اااهي');
$$;

create or replace function public.kd_today() returns date language sql stable as $$
  select (now() at time zone 'Africa/Cairo')::date;
$$;

create or replace function public.kd_hash(t text) returns text language sql immutable as $$
  select encode(sha256(convert_to('khiam:' || coalesce(t, ''), 'UTF8')), 'hex');
$$;

-- غيّر كلمة سر الإدارة:   select public.kd_set_admin_password('كلمة_السر_الجديدة');
create or replace function public.kd_set_admin_password(p text) returns text language plpgsql security definer set search_path = public as $$
begin
  if length(coalesce(p, '')) < 6 then raise exception '6 حروف على الأقل'; end if;
  insert into kd_secret (k, v) values ('admin', kd_hash(p)) on conflict (k) do update set v = excluded.v;
  return 'ok';
end $$;
revoke all on function public.kd_set_admin_password(text) from anon, authenticated, public;

-- أخطاء وملاحظات الموظف من «متابعة الشيفت»
create or replace function public.kd_st_feed(p_name text, p_link text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare eid text; res jsonb;
begin
  if to_regclass('public.employees') is null then return '[]'::jsonb; end if;
  eid := nullif(p_link, '');
  if eid is null then
    select e.id into eid from employees e where kd_norm(e.data ->> 'name') = kd_norm(p_name) limit 1;
  end if;
  if eid is null then
    select e.id into eid from employees e
     where kd_norm(e.data ->> 'name') like kd_norm(p_name) || '%' or kd_norm(p_name) like kd_norm(e.data ->> 'name') || '%' limit 1;
  end if;
  if eid is null then return '[]'::jsonb; end if;
  select coalesce(jsonb_agg(x order by x ->> 'date' desc, x ->> 'at' desc), '[]'::jsonb) into res from (
    select jsonb_build_object('src', 'note', 'id', n.id, 'date', n.data ->> 'date', 'type', n.data ->> 'type',
             'points', n.data -> 'points', 'details', n.data ->> 'details', 'link', n.data ->> 'link',
             'at', coalesce(n.data ->> 'createdAt', '0')) x
      from notes n where n.data ->> 'empId' = eid and (n.data ->> 'date') >= to_char(kd_today() - 60, 'YYYY-MM-DD')
    union all
    select jsonb_build_object('src', 'ops', 'id', o.id, 'date', coalesce(o.data ->> 'date', to_char(to_timestamp((o.data ->> 'createdAt')::numeric / 1000) at time zone 'Africa/Cairo', 'YYYY-MM-DD'), ''), 'type', 'ops',
             'shipment', o.data ->> 'shipment', 'cat', o.data ->> 'cat', 'details', o.data ->> 'description',
             'pen', a.data -> 'pen', 'action', a.data ->> 'action', 'at', coalesce(o.data ->> 'createdAt', '0'))
      from ops o left join ops_actions a on a.id = o.id
     where o.data ->> 'empId' = eid and (case when coalesce(o.data ->> 'date', to_char(to_timestamp((o.data ->> 'createdAt')::numeric / 1000) at time zone 'Africa/Cairo', 'YYYY-MM-DD'), '') = '' then '9999' else coalesce(o.data ->> 'date', to_char(to_timestamp((o.data ->> 'createdAt')::numeric / 1000) at time zone 'Africa/Cairo', 'YYYY-MM-DD'), '') end) >= to_char(kd_today() - 60, 'YYYY-MM-DD')
  ) s;
  return res;
exception when others then
  return '[]'::jsonb;
end $$;
revoke all on function public.kd_st_feed(text, text) from anon, authenticated, public;

create or replace function public.kd_pub(e kd_emp) returns jsonb language sql stable as $$
  select jsonb_build_object('name', e.name, 'photo', e.photo, 'shift', e.shift, 'shift_start', e.shift_start,
    'state', e.state, 'place', e.place, 'ext_at', e.ext_at, 'site_at', e.site_at,
    'orders', case when e.day = kd_today() then e.orders else 0 end,
    'msgs', case when e.day = kd_today() then e.msgs else 0 end,
    'comments', case when e.day = kd_today() then e.comments else 0 end,
    'cpm', case when e.day = kd_today() then e.cpm end);
$$;

-- ---------------------------------------------------------------------
-- الدالة الوحيدة المفتوحة للموقع والإضافة
-- ---------------------------------------------------------------------
create or replace function public.kd(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  act   text := coalesce(p ->> 'a', '');
  nm    text := left(btrim(coalesce(p ->> 'name', '')), 60);
  today date := kd_today();
  isadm boolean := false;
  isteam boolean := false;
  e     kd_emp;
  res   jsonb;
  rm    text;
  lid   bigint;
begin
  isteam := exists (select 1 from kd_secret where k = 'team' and v = coalesce(p ->> 'key', ''));
  isadm  := exists (select 1 from kd_secret where k = 'admin' and v = kd_hash(coalesce(p ->> 'pass', '')));

  -- ============================ الإدارة
  if act like 'admin%' then
    if not isadm then return jsonb_build_object('ok', false, 'error', 'bad_password'); end if;

    if act = 'admin_state' then
      return jsonb_build_object('ok', true, 'today', today,
        'team_key', (select v from kd_secret where k = 'team'),
        'emps', (select coalesce(jsonb_agg(to_jsonb(x) - 'photo' || jsonb_build_object('photo', x.photo,
                    'done_today', (select coalesce(jsonb_agg(d.task_key), '[]') from kd_done d where d.name = x.name and d.day = today),
                    'orders', case when x.day = today then x.orders else 0 end,
                    'msgs', case when x.day = today then x.msgs else 0 end,
                    'comments', case when x.day = today then x.comments else 0 end,
                    'cpm', case when x.day = today then x.cpm end,
                    'manual_orders', case when x.day = today then x.manual_orders end) order by x.name), '[]') from kd_emp x),
        'tasks', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id desc), '[]') from kd_task t where t.active and (t.day is null or t.day >= today - 1)),
        'goals', (select coalesce(jsonb_agg(to_jsonb(g)), '[]') from kd_goal g where g.day >= today - 1),
        'handovers', (select coalesce(jsonb_agg(to_jsonb(h) order by h.id desc), '[]') from (select * from kd_handover where day >= today - 7 order by id desc limit 200) h),
        'penalties', (select coalesce(jsonb_agg(to_jsonb(q) order by q.id desc), '[]') from (select * from kd_penalty order by id desc limit 200) q),
        'st_emps', (select case when to_regclass('public.employees') is null then '[]'::jsonb else
                     (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', data ->> 'name')), '[]') from employees) end));
    elsif act = 'admin_task_add' then
      insert into kd_task (name, title, details, source, daily, day)
      values (nullif(p ->> 'to', ''), left(p ->> 'title', 200), left(coalesce(p ->> 'details', ''), 2000), 'admin',
              coalesce((p ->> 'daily')::boolean, false), case when coalesce((p ->> 'daily')::boolean, false) then null else today end);
      return jsonb_build_object('ok', true);
    elsif act = 'admin_task_del' then
      update kd_task set active = false where id = (p ->> 'id')::bigint;
      return jsonb_build_object('ok', true);
    elsif act = 'admin_goal' then
      insert into kd_goal (day, name, orders) values (coalesce((p ->> 'day')::date, today), coalesce(nullif(p ->> 'to', ''), '*'), (p ->> 'orders')::int)
      on conflict (day, name) do update set orders = excluded.orders;
      return jsonb_build_object('ok', true);
    elsif act = 'admin_penalty' then
      insert into kd_penalty (name, kind, amount, reason) values (p ->> 'to', coalesce(p ->> 'kind', 'warning'), left(coalesce(p ->> 'amount', ''), 40), left(coalesce(p ->> 'reason', ''), 1000));
      return jsonb_build_object('ok', true);
    elsif act = 'admin_penalty_del' then
      delete from kd_penalty where id = (p ->> 'id')::bigint;
      return jsonb_build_object('ok', true);
    elsif act = 'admin_emp' then
      update kd_emp set st_emp_id = coalesce(p ->> 'st_emp_id', st_emp_id) where name = p ->> 'to';
      return jsonb_build_object('ok', true);
    elsif act = 'admin_emp_del' then
      delete from kd_emp where name = p ->> 'to';
      return jsonb_build_object('ok', true);
    elsif act = 'admin_reset_onboarding' then
      update kd_emp set onboarded = false where name = p ->> 'to';
      return jsonb_build_object('ok', true);
    elsif act = 'admin_feed' then
      return jsonb_build_object('ok', true, 'feed', kd_st_feed(p ->> 'to', (select st_emp_id from kd_emp where name = p ->> 'to')));
    elsif act = 'admin_chat' then
      nm := 'الإدارة'; isteam := true; act := coalesce(p ->> 'sub', 'chat_list');
    else
      return jsonb_build_object('ok', false, 'error', 'unknown');
    end if;
  end if;

  -- ============================ الموظفين (مفتاح الفريق)
  if not isteam then return jsonb_build_object('ok', false, 'error', 'bad_key'); end if;
  if nm = '' then return jsonb_build_object('ok', false, 'error', 'no_name'); end if;

  if act = 'beat' then   -- من الإضافة كل دقيقة
    insert into kd_emp (name) values (nm) on conflict (name) do nothing;
    update kd_emp set
      state = coalesce(nullif(p ->> 'state', ''), state),
      place = coalesce(p ->> 'place', place),
      ext_at = now(),
      orders = coalesce((p ->> 'orders')::int, case when day = today then orders else 0 end),
      msgs = coalesce((p ->> 'msgs')::int, case when day = today then msgs else 0 end),
      comments = coalesce((p ->> 'comments')::int, case when day = today then comments else 0 end),
      cpm = case when p ? 'cpm' then (p ->> 'cpm')::int when day = today then cpm end,
      manual_orders = case when day = today then manual_orders end,
      version = coalesce(p ->> 'version', version),
      day = today
    where name = nm;
    return jsonb_build_object('ok', true);
  end if;

  if act = 'login' then
    insert into kd_emp (name, phone, photo) values (nm, left(coalesce(p ->> 'phone', ''), 30), left(coalesce(p ->> 'photo', ''), 400000))
    on conflict (name) do update set
      phone = case when coalesce(p ->> 'phone', '') <> '' then left(p ->> 'phone', 30) else kd_emp.phone end,
      photo = case when coalesce(p ->> 'photo', '') <> '' then left(p ->> 'photo', 400000) else kd_emp.photo end,
      site_at = now();
    act := 'state';
  end if;

  if act = 'profile' then
    update kd_emp set
      phone = coalesce(left(p ->> 'phone', 30), phone),
      photo = coalesce(left(p ->> 'photo', 400000), photo),
      shift = coalesce(p ->> 'shift', shift),
      shift_start = coalesce(p ->> 'shift_start', shift_start),
      tags_time = coalesce(p ->> 'tags_time', tags_time),
      follow_time = coalesce(p ->> 'follow_time', follow_time),
      onboarded = coalesce((p ->> 'onboarded')::boolean, onboarded)
    where name = nm;
    act := 'state';
  end if;

  if act in ('done', 'undone') then
    if act = 'done' then
      insert into kd_done (name, task_key, day) values (nm, left(p ->> 'task', 80), today) on conflict do nothing;
    else
      delete from kd_done where name = nm and task_key = p ->> 'task' and day = today;
    end if;
    act := 'state';
  end if;

  if act = 'self_task' then
    insert into kd_task (name, title, source, daily, day, remind_at)
    values (nm, left(p ->> 'title', 200), 'self', coalesce((p ->> 'daily')::boolean, false),
            case when coalesce((p ->> 'daily')::boolean, false) then null else today end, left(coalesce(p ->> 'remind_at', ''), 5));
    act := 'state';
  end if;

  if act = 'self_task_del' then
    update kd_task set active = false where id = (p ->> 'id')::bigint and name = nm and source = 'self';
    act := 'state';
  end if;

  if act = 'seen_penalty' then
    update kd_penalty set seen = true where name = nm;
    act := 'state';
  end if;

  if act = 'manual_orders' then
    update kd_emp set manual_orders = nullif(p ->> 'orders', '')::int, manual_note = left(coalesce(p ->> 'note', ''), 300) where name = nm;
    act := 'state';
  end if;

  if act = 'end_shift' then
    insert into kd_handover (name, day, note, orders, manual_orders, done_count, task_count)
    values (nm, today, left(coalesce(p ->> 'note', ''), 4000), (p ->> 'orders')::int, nullif(p ->> 'manual_orders', '')::int,
            (p ->> 'done_count')::int, (p ->> 'task_count')::int);
    update kd_emp set state = 'off' where name = nm;
    return jsonb_build_object('ok', true);
  end if;

  if act = 'chat_send' then
    rm := coalesce(nullif(p ->> 'room', ''), 'all');
    if rm <> 'all' and position(nm in rm) = 0 then return jsonb_build_object('ok', false, 'error', 'room'); end if;
    if coalesce(p ->> 'audio', '') <> '' and length(p ->> 'audio') > 1600000 then return jsonb_build_object('ok', false, 'error', 'too_long'); end if;
    insert into kd_chat (room, sender, body, audio) values (rm, nm, left(coalesce(p ->> 'text', ''), 3000), nullif(p ->> 'audio', '')) returning id into lid;
    insert into kd_read (name, room, last_id) values (nm, rm, lid) on conflict (name, room) do update set last_id = greatest(kd_read.last_id, lid);
    act := 'chat_list';
  end if;

  if act = 'chat_list' then   -- الرسائل الجديدة في كل غرفي + عدد غير المقروء
    lid := coalesce((p ->> 'since')::bigint, 0);
    if coalesce(p ->> 'open', '') <> '' then
      insert into kd_read (name, room, last_id)
      values (nm, p ->> 'open', coalesce((select max(id) from kd_chat where room = p ->> 'open'), 0))
      on conflict (name, room) do update set last_id = excluded.last_id;
    end if;
    return jsonb_build_object('ok', true,
      'msgs', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'room', c.room, 'sender', c.sender, 'body', c.body,
                 'audio', case when lid > 0 or c.id > (select coalesce(max(id), 0) - 60 from kd_chat) then c.audio end, 'at', c.created_at) order by c.id), '[]')
               from (select * from kd_chat c where c.id > lid and (c.room = 'all' or position('|' || nm || '|' in '|' || c.room || '|') > 0)
                     and c.created_at > now() - interval '14 days' order by c.id desc limit 300) c),
      'unread', (select coalesce(jsonb_object_agg(r.room, r.n), '{}') from (
                   select c.room, count(*) n from kd_chat c left join kd_read k on k.name = nm and k.room = c.room
                    where (c.room = 'all' or position('|' || nm || '|' in '|' || c.room || '|') > 0) and c.sender <> nm
                      and c.id > coalesce(k.last_id, 0) and c.created_at > now() - interval '14 days' group by c.room) r));
  end if;

  if act = 'state' then
    update kd_emp set site_at = now() where name = nm returning * into e;
    if not found then return jsonb_build_object('ok', false, 'error', 'not_registered'); end if;
    return jsonb_build_object('ok', true, 'today', today, 'now', now(),
      'me', to_jsonb(e) || kd_pub(e) || jsonb_build_object('manual_orders', case when e.day = today then e.manual_orders end),
      'team', (select coalesce(jsonb_agg(kd_pub(x) order by x.name), '[]') from kd_emp x),
      'goal', coalesce((select orders from kd_goal where day = today and name = nm), (select orders from kd_goal where day = today and name = '*'), 5),
      'tasks', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'title', t.title, 'details', t.details, 'source', t.source,
                  'daily', t.daily, 'remind_at', t.remind_at, 'created_at', t.created_at, 'personal', t.name is not null) order by t.id), '[]')
                from kd_task t where t.active and (t.name is null or t.name = nm) and (t.daily or t.day = today)),
      'done', (select coalesce(jsonb_agg(d.task_key), '[]') from kd_done d where d.name = nm and d.day = today),
      'penalties', (select coalesce(jsonb_agg(to_jsonb(q) order by q.id desc), '[]') from (select * from kd_penalty where name = nm order by id desc limit 50) q),
      'feed', kd_st_feed(nm, e.st_emp_id),
      'ended_today', exists (select 1 from kd_handover where name = nm and day = today));
  end if;

  return jsonb_build_object('ok', false, 'error', 'unknown');
end $$;

revoke all on function public.kd(jsonb) from public;
grant execute on function public.kd(jsonb) to anon, authenticated;

-- مفتاح الفريق: يُكتب مرة واحدة (نفس القيمة داخل config.js في الإضافة)
insert into public.kd_secret (k, v) values ('team', '__TEAM_KEY__') on conflict (k) do nothing;
