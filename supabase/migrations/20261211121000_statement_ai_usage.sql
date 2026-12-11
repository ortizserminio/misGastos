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
