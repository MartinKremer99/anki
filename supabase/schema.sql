-- Karteikarten: the whole database. Run once in the Supabase SQL editor.
-- One table holds every kind of row as the app stores it, so the app can grow without changes here.

create sequence if not exists public.change_number;

create table if not exists public.app_rows (
  user_id    uuid   not null default auth.uid() references auth.users (id) on delete cascade,
  kind       text   not null check (kind in ('epochs','works','cards','rounds','reviews','topics','theses','plans','settings')),
  id         text   not null check (length(id) between 1 and 80),
  updated_at bigint not null,
  data       jsonb  not null check (pg_column_size(data) < 100000),
  seq        bigint not null default nextval('public.change_number'),
  primary key (user_id, kind, id)
);

create index if not exists app_rows_changes on public.app_rows (user_id, seq);

-- The newest version of a row wins. An older or equal one is ignored, so sending twice does no harm.
-- Each change gets the next number while its user is locked until the end of the transaction. So numbers become
-- visible in order, and a device that asks for "everything after 120" can't miss a change that is still being written.
create or replace function public.keep_newest() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.user_id::text, 0));
  if tg_op = 'UPDATE' and new.updated_at <= old.updated_at then
    return null;
  end if;
  new.seq := nextval('public.change_number');
  return new;
end $$;

drop trigger if exists keep_newest on public.app_rows;
create trigger keep_newest before insert or update on public.app_rows for each row execute function public.keep_newest();

-- Each signed-in user sees and changes only their own rows. Nobody can delete; the app marks rows as deleted.
alter table public.app_rows enable row level security;

drop policy if exists "read own rows" on public.app_rows;
create policy "read own rows" on public.app_rows for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "add own rows" on public.app_rows;
create policy "add own rows" on public.app_rows for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "change own rows" on public.app_rows;
create policy "change own rows" on public.app_rows for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.app_rows from anon, authenticated;
grant select, insert, update on public.app_rows to authenticated;
revoke all on sequence public.change_number from anon;
grant usage on sequence public.change_number to authenticated;
