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
