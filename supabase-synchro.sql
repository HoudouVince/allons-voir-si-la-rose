-- À coller une seule fois dans Supabase → SQL Editor → Run
create table if not exists public.rose_sync (
  grp text not null, k text not null, v text not null, dev text, seq bigint,
  primary key (grp, k));
create sequence if not exists public.rose_seq;
create index if not exists rose_sync_seq on public.rose_sync (grp, seq);
create or replace function public.rose_touch() returns trigger language plpgsql as $$
begin new.seq := nextval('public.rose_seq'); return new; end $$;
drop trigger if exists rose_touch on public.rose_sync;
create trigger rose_touch before insert or update on public.rose_sync
  for each row execute function public.rose_touch();
-- personne ne lit la table directement : seulement via les 2 fonctions, avec le n° de groupe
alter table public.rose_sync enable row level security;
revoke all on table public.rose_sync from anon, authenticated;
create or replace function public.rose_pull(g text, after bigint)
returns table (k text, v text, dev text, seq bigint)
language sql security definer set search_path = public as $$
  select k, v, dev, seq from rose_sync where grp = g and seq > after order by seq limit 300 $$;
create or replace function public.rose_push(g text, rows jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if g !~ '^[0-9a-f]{32}$' or jsonb_array_length(rows) > 50 then raise exception 'refusé'; end if;
  insert into rose_sync (grp, k, v, dev)
    select g, r->>'k', r->>'v', r->>'dev' from jsonb_array_elements(rows) r
    where length(r->>'v') < 200000
  on conflict (grp, k) do update set v = excluded.v, dev = excluded.dev;
end $$;
revoke all on function public.rose_pull(text, bigint), public.rose_push(text, jsonb) from public;
grant execute on function public.rose_pull(text, bigint), public.rose_push(text, jsonb) to anon;
