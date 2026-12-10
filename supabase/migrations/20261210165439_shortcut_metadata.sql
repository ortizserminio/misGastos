alter table public.shortcut_events add column if not exists direction text;
alter table public.shortcut_events add column if not exists channel text;
alter table public.shortcut_events add column if not exists raw_text text;
alter table public.shortcut_events add column if not exists parser text;
