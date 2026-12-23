-- Golden Day: споделен ден, отговори на гости, запитвания.
-- Таблиците са в схема app, която не се вижда отвън. До тях се стига само през функциите отдолу, с таен код.
create schema if not exists app;
revoke all on schema app from public, anon, authenticated;

create table app.keys (name text primary key, hash text not null);
create table app.days (
  id uuid primary key default gen_random_uuid(), edit_hash text unique not null, invite text unique not null,
  data jsonb not null, rev int not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table app.replies (
  id bigint generated always as identity primary key, day_id uuid not null references app.days on delete cascade,
  name text not null, coming boolean not null, others text not null default '', note text not null default '', created_at timestamptz not null default now());
create index on app.replies (day_id);
create table app.inquiries (
  id bigint generated always as identity primary key, name text not null, contact text not null, body text not null,
  total int, done boolean not null default false, created_at timestamptz not null default now());
create table app.photos (name text primary key, b64 text not null);
alter table app.keys enable row level security; alter table app.days enable row level security; alter table app.replies enable row level security;
alter table app.inquiries enable row level security; alter table app.photos enable row level security;

create function app.h(t text) returns text language sql immutable set search_path = '' as $$ select encode(sha256(convert_to(t, 'UTF8')), 'hex') $$;
create function app.token() returns text language sql volatile set search_path = '' as $$ select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') $$;
create function app.need(k text, v text) returns void language plpgsql stable set search_path = '' as $$
begin if v is null or not exists (select 1 from app.keys where name = k and hash = app.h(v)) then raise exception 'грешен код'; end if; end $$;

create function public.day_create(data jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare t text := app.token(); i text := left(app.token(), 32);
begin
  if length(data::text) > 600000 then raise exception 'твърде голямо'; end if;
  if (select count(*) from app.days where created_at > now() - interval '1 hour') > 200 then raise exception 'опитайте по-късно'; end if;
  insert into app.days (edit_hash, invite, data) values (app.h(t), i, data);
  return jsonb_build_object('token', t, 'invite', i, 'rev', 1);
end $$;

-- since: ако нищо не е ново, връща само номера
create function public.day_get(token text, since int default 0) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('rev', d.rev, 'invite', d.invite, 'data', case when d.rev > since then d.data end,
    'replies', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'coming', r.coming, 'others', r.others, 'note', r.note) order by r.id) from app.replies r where r.day_id = d.id), '[]'))
  from app.days d where d.edit_hash = app.h(token) $$;

-- Записва само ако никой друг не е записал междувременно; иначе връща новото, за да се слеят
create function public.day_save(token text, data jsonb, base int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare d app.days;
begin
  if length(data::text) > 600000 then raise exception 'твърде голямо'; end if;
  select * into d from app.days where edit_hash = app.h(token) for update;
  if not found then return null; end if;
  if d.rev <> base then return jsonb_build_object('ok', false, 'rev', d.rev, 'data', d.data); end if;
  update app.days set data = day_save.data, rev = d.rev + 1, updated_at = now() where id = d.id;
  return jsonb_build_object('ok', true, 'rev', d.rev + 1);
end $$;

-- Гостът вижда само картичката, никога списъка
create function public.invite_get(code text) returns jsonb language sql stable security definer set search_path = '' as $$
  select d.data -> 'card' from app.days d where d.invite = code $$;
create function public.invite_reply(code text, name text, coming boolean, others text default '', note text default '') returns boolean language plpgsql security definer set search_path = '' as $$
declare i uuid;
begin
  select id into i from app.days where invite = code; if i is null then return false; end if;
  if length(trim(invite_reply.name)) not between 2 and 60 or length(others) > 400 or length(note) > 300 then raise exception 'проверете полетата'; end if;
  if (select count(*) from app.replies r where r.day_id = i) >= 600 then raise exception 'твърде много отговори'; end if;
  insert into app.replies (day_id, name, coming, others, note) values (i, trim(invite_reply.name), invite_reply.coming, trim(invite_reply.others), trim(invite_reply.note));
  return true;
end $$;

create function public.inquiry_send(name text, contact text, body text, total int default null) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if length(trim(name)) not between 2 and 80 or length(trim(contact)) not between 5 and 120 or length(body) not between 1 and 12000 then raise exception 'проверете полетата'; end if;
  if (select count(*) from app.inquiries q where q.created_at > now() - interval '1 hour') > 60 then raise exception 'опитайте по-късно'; end if;
  insert into app.inquiries (name, contact, body, total) values (trim(inquiry_send.name), trim(inquiry_send.contact), inquiry_send.body, inquiry_send.total);
  return true;
end $$;
create function public.panel_list(key text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin perform app.need('panel', key);
  return jsonb_build_object('days', (select count(*) from app.days), 'list', coalesce((select jsonb_agg(to_jsonb(q) order by q.id desc) from (select * from app.inquiries order by id desc limit 300) q), '[]')); end $$;
create function public.panel_done(key text, id bigint, done boolean) returns void language plpgsql security definer set search_path = '' as $$
begin perform app.need('panel', key); update app.inquiries q set done = panel_done.done where q.id = panel_done.id; end $$;

-- Снимките на фирмите не са в хранилището: пазят се тук и влизат в сайта при качването му
create function public.photo_put(key text, name text, b64 text) returns void language plpgsql security definer set search_path = '' as $$
begin perform app.need('photo', key); insert into app.photos values (photo_put.name, photo_put.b64) on conflict on constraint photos_pkey do update set b64 = excluded.b64; end $$;
create function public.photo_get(key text, name text default null) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin perform app.need('photo', key);
  if photo_get.name is null then return (select jsonb_agg(p.name order by p.name) from app.photos p); end if;
  return (select to_jsonb(p.b64) from app.photos p where p.name = photo_get.name); end $$;
revoke execute on function public.photo_put(text, text, text) from public, anon, authenticated; -- пуска се само докато се качват снимки
