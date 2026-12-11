-- misGastos · esquema para cuentas de usuario (fase C).
-- Se puede ejecutar varias veces en el SQL Editor de Supabase.

-- Datos de cada usuario: un documento por persona.
create table if not exists public.user_data (
  user_id uuid primary key references auth.users on delete cascade,
  data jsonb not null,
  version integer not null default 1,
  updated_at timestamptz not null default now()
);
alter table public.user_data enable row level security;
drop policy if exists "user_data select own" on public.user_data;
drop policy if exists "user_data insert own" on public.user_data;
drop policy if exists "user_data update own" on public.user_data;
create policy "user_data select own" on public.user_data for select to authenticated using (auth.uid() = user_id);
create policy "user_data insert own" on public.user_data for insert to authenticated with check (auth.uid() = user_id);
create policy "user_data update own" on public.user_data for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Códigos de invitación: solo los usa la API de Vercel con la clave de servicio.
create table if not exists public.invite_codes (
  code text primary key,
  uses_left integer not null check (uses_left >= 0),
  created_at timestamptz not null default now()
);
alter table public.invite_codes enable row level security;

create or replace function public.consume_invite(p_code text) returns boolean
language sql security definer set search_path = public as $$
  update public.invite_codes set uses_left = uses_left - 1 where code = p_code and uses_left > 0 returning true;
$$;
create or replace function public.refund_invite(p_code text) returns void
language sql security definer set search_path = public as $$
  update public.invite_codes set uses_left = uses_left + 1 where code = p_code;
$$;
revoke all on function public.consume_invite(text) from public, anon, authenticated;
revoke all on function public.refund_invite(text) from public, anon, authenticated;
grant execute on function public.consume_invite(text) to service_role;
grant execute on function public.refund_invite(text) to service_role;

-- Tokens personales del atajo de Apple Pay (solo se guarda el SHA-256).
create table if not exists public.shortcut_tokens (
  token_hash text primary key,
  user_id uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists shortcut_tokens_user_idx on public.shortcut_tokens (user_id);
alter table public.shortcut_tokens enable row level security;
drop policy if exists "shortcut_tokens select own" on public.shortcut_tokens;
drop policy if exists "shortcut_tokens insert own" on public.shortcut_tokens;
drop policy if exists "shortcut_tokens delete own" on public.shortcut_tokens;
create policy "shortcut_tokens select own" on public.shortcut_tokens for select to authenticated using (auth.uid() = user_id);
create policy "shortcut_tokens insert own" on public.shortcut_tokens for insert to authenticated with check (auth.uid() = user_id);
create policy "shortcut_tokens delete own" on public.shortcut_tokens for delete to authenticated using (auth.uid() = user_id);

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
drop policy if exists "push_subscriptions select own" on public.push_subscriptions;
drop policy if exists "push_subscriptions insert own" on public.push_subscriptions;
drop policy if exists "push_subscriptions delete own" on public.push_subscriptions;
create policy "push_subscriptions select own" on public.push_subscriptions for select to authenticated using (auth.uid() = user_id);
create policy "push_subscriptions insert own" on public.push_subscriptions for insert to authenticated with check (auth.uid() = user_id);
create policy "push_subscriptions delete own" on public.push_subscriptions for delete to authenticated using (auth.uid() = user_id);

-- Gastos recibidos del atajo: ahora pertenecen a un usuario.
alter table public.shortcut_events add column if not exists user_id uuid references auth.users on delete cascade;
create index if not exists shortcut_events_user_idx on public.shortcut_events (user_id);
alter table public.shortcut_events enable row level security;
drop policy if exists "shortcut_events select own" on public.shortcut_events;
create policy "shortcut_events select own" on public.shortcut_events for select to authenticated using (auth.uid() = user_id);

-- Crear un código (ejemplo, cámbialo):
-- insert into public.invite_codes (code, uses_left) values ('AMIGOS-2026', 10);
-- Asignar a tu usuario los gastos antiguos del atajo (tras registrarte):
-- update public.shortcut_events set user_id = (select id from auth.users where email = 'tu@email.com') where user_id is null;

-- Permisos de la API para usuarios con sesión (los proyectos nuevos no los conceden solos).
grant usage on schema public to authenticated;
grant select, insert, update on public.user_data to authenticated;
grant select, insert, delete on public.shortcut_tokens to authenticated;
grant select, insert, delete on public.push_subscriptions to authenticated;
grant select on public.shortcut_events to authenticated;
-- La API de Vercel usa la clave de servicio; en proyectos nuevos también hay que concedérselo.
grant select on public.shortcut_tokens to service_role;
grant select, delete on public.push_subscriptions to service_role;
grant select, insert on public.shortcut_events to service_role;
grant select, insert, update on public.user_data to service_role;
grant select, update on public.invite_codes to service_role;

-- Chat con IA: contador de preguntas por usuario y día (límite diario contra sustos en la cuota gratuita).
create table if not exists public.chat_usage (
  user_id uuid not null references auth.users on delete cascade,
  day date not null,
  count integer not null default 0,
  primary key (user_id, day)
);
alter table public.chat_usage enable row level security;
-- Suma una pregunta de forma atómica. Devuelve el nuevo total, o -1 si ya se había llegado al límite.
create or replace function public.bump_chat_usage(p_user uuid, p_day date, p_limit integer)
returns integer language plpgsql security definer set search_path = public as $$
declare result integer;
begin
  insert into public.chat_usage (user_id, day, count) values (p_user, p_day, 1)
  on conflict (user_id, day) do update set count = public.chat_usage.count + 1
  where public.chat_usage.count < p_limit
  returning count into result;
  return coalesce(result, -1);
end $$;
revoke all on function public.bump_chat_usage(uuid, date, integer) from public, anon, authenticated;
grant execute on function public.bump_chat_usage(uuid, date, integer) to service_role;
grant select, insert, update on public.chat_usage to service_role;

alter table public.shortcut_events add column if not exists kind text not null default 'expense';
alter table public.shortcut_events add column if not exists origin text not null default 'wallet';
alter table public.shortcut_events add column if not exists direction text;
alter table public.shortcut_events add column if not exists channel text;
alter table public.shortcut_events add column if not exists raw_text text;
alter table public.shortcut_events add column if not exists parser text;
do $$ begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.shortcut_events'::regclass and conname = 'shortcut_events_kind_check') then
    alter table public.shortcut_events add constraint shortcut_events_kind_check check (kind in ('expense','income'));
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.shortcut_events'::regclass and conname = 'shortcut_events_origin_check') then
    alter table public.shortcut_events add constraint shortcut_events_origin_check check (origin in ('wallet','notificacion'));
  end if;
end $$;

-- Fase 4: dispositivos, l?mite at?mico y caducidad del texto original.
alter table public.shortcut_tokens add column if not exists device_name text not null default 'Dispositivo actual';
alter table public.shortcut_tokens add column if not exists last_used_at timestamptz;
create index if not exists shortcut_events_raw_retention_idx on public.shortcut_events(created_at) where raw_text is not null;
create table if not exists public.shortcut_usage (
 token_hash text not null references public.shortcut_tokens(token_hash) on delete cascade,
 hour timestamptz not null,
 count integer not null default 0,
 primary key(token_hash,hour)
);
alter table public.shortcut_usage enable row level security;
create or replace function public.bump_shortcut_usage(p_hash text,p_limit integer)
returns integer language plpgsql security definer set search_path=public as $$
declare n integer; h timestamptz := date_trunc('hour',now());
begin
 insert into public.shortcut_usage(token_hash,hour,count) values(p_hash,h,1)
 on conflict(token_hash,hour) do update set count=public.shortcut_usage.count+1
 where public.shortcut_usage.count < least(p_limit,60)
 returning count into n;
 if n is not null then update public.shortcut_tokens set last_used_at=now() where token_hash=p_hash; end if;
 return coalesce(n,-1);
end $$;
revoke all on function public.bump_shortcut_usage(text,integer) from public,anon,authenticated;
grant execute on function public.bump_shortcut_usage(text,integer) to service_role;
create or replace function public.cleanup_shortcut_text() returns void
language sql security definer set search_path=public as $$
 update public.shortcut_events set raw_text=null where raw_text is not null and created_at < now()-interval '30 days';
 update public.user_data u set
  data=jsonb_set(u.data,'{transactions}',(
   select jsonb_agg(case when (item->>'date') < (current_date-30)::text then item-'rawText' else item end order by ord)
   from jsonb_array_elements(u.data->'transactions') with ordinality as x(item,ord)
  )),version=u.version+1,updated_at=now()
 where jsonb_typeof(u.data->'transactions')='array'
 and exists(select 1 from jsonb_array_elements(u.data->'transactions') item
  where item ? 'rawText' and (item->>'date') < (current_date-30)::text);

 delete from public.shortcut_usage where hour < now()-interval '2 days';
$$;
revoke all on function public.cleanup_shortcut_text() from public,anon,authenticated;
grant execute on function public.cleanup_shortcut_text() to service_role;
grant select,insert,update,delete on public.shortcut_usage to service_role;
grant update on public.shortcut_tokens to service_role;
grant update on public.shortcut_events to service_role;

create table if not exists public.statement_ai_usage (user_id uuid not null references auth.users on delete cascade,day date not null,count integer not null default 0,primary key(user_id,day));
alter table public.statement_ai_usage enable row level security;
create or replace function public.bump_statement_ai_usage(p_user uuid,p_limit integer) returns integer language plpgsql security definer set search_path=public as $$
declare n integer;
begin
 insert into public.statement_ai_usage(user_id,day,count) values(p_user,current_date,1)
 on conflict(user_id,day) do update set count=public.statement_ai_usage.count+1 where public.statement_ai_usage.count<least(p_limit,20)
 returning count into n;
 return coalesce(n,-1);
end $$;
revoke all on function public.bump_statement_ai_usage(uuid,integer) from public,anon,authenticated;
grant execute on function public.bump_statement_ai_usage(uuid,integer) to service_role;
grant select,insert,update on public.statement_ai_usage to service_role;
