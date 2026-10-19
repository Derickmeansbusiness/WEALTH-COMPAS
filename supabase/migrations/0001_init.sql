-- Wealth Compass — cloud synchronisation schema (v1)
--
-- DESIGN
--  * Each client record is stored whole as JSONB in `data`; the server never interprets
--    financial fields and never needs to. Columns outside `data` exist only for
--    ownership (user_id), ordering (updated_at) and tombstones (deleted_at).
--  * Record ids are generated on the device (UUID v4) so offline writes never collide.
--  * Conflict resolution is last-writer-wins by `updated_at`. Deletes are tombstones
--    (`deleted_at` set) so every device learns about them; rows are never hard-deleted
--    by the sync engine. A user can wipe all their rows with the "Delete my cloud data" action.
--  * Row Level Security isolates every user: no query can read or write another user's rows,
--    and the application contains no administrator read path. Conference organisers and the
--    app owner cannot see attendee records through the app.
--  * Attachments (receipt images/PDFs) are NOT synchronised in v1; they stay on the device.
--
-- Apply with the Supabase SQL editor or `supabase db push`.

create extension if not exists "pgcrypto";

create or replace function public.wc_set_owner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if new.user_id is null then
      new.user_id := auth.uid();
    end if;
    if new.user_id is distinct from auth.uid() then
      raise exception 'user_id must equal the authenticated user';
    end if;
    if new.created_at is null then
      new.created_at := now();
    end if;
  elsif tg_op = 'UPDATE' then
    if new.user_id is distinct from old.user_id then
      raise exception 'user_id cannot be changed';
    end if;
  end if;
  return new;
end;
$$;

do $$
declare
  t text;
  tables text[] := array[
    'profiles', 'accounts', 'categories', 'transactions', 'budgets', 'goals', 'goal_contributions',
    'investments', 'investment_valuations', 'assets', 'liabilities', 'projects', 'recurring_rules',
    'reminders', 'currency_rates', 'snapshots', 'scenarios'
  ];
begin
  foreach t in array tables loop
    execute format($f$
      create table if not exists public.%1$I (
        id uuid primary key,
        user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
        data jsonb not null,
        updated_at timestamptz not null,
        deleted_at timestamptz null,
        created_at timestamptz not null default now()
      )$f$, t);

    execute format('create index if not exists %1$I on public.%2$I (user_id, updated_at)', t || '_user_updated_idx', t);

    execute format('alter table public.%1$I enable row level security', t);
    execute format('alter table public.%1$I force row level security', t);

    execute format('revoke all on public.%1$I from anon', t);
    execute format('revoke all on public.%1$I from public', t);
    execute format('grant select, insert, update, delete on public.%1$I to authenticated', t);

    execute format('drop policy if exists %1$I on public.%2$I', t || '_select_own', t);
    execute format('create policy %1$I on public.%2$I for select to authenticated using (user_id = auth.uid())', t || '_select_own', t);

    execute format('drop policy if exists %1$I on public.%2$I', t || '_insert_own', t);
    execute format('create policy %1$I on public.%2$I for insert to authenticated with check (user_id = auth.uid())', t || '_insert_own', t);

    execute format('drop policy if exists %1$I on public.%2$I', t || '_update_own', t);
    execute format('create policy %1$I on public.%2$I for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t || '_update_own', t);

    execute format('drop policy if exists %1$I on public.%2$I', t || '_delete_own', t);
    execute format('create policy %1$I on public.%2$I for delete to authenticated using (user_id = auth.uid())', t || '_delete_own', t);

    execute format('drop trigger if exists %1$I on public.%2$I', t || '_set_owner', t);
    execute format('create trigger %1$I before insert or update on public.%2$I for each row execute function public.wc_set_owner()', t || '_set_owner', t);
  end loop;
end $$;

-- The profile row id equals the user's auth id (one profile per user).
alter table public.profiles drop constraint if exists profiles_id_matches_user;
alter table public.profiles add constraint profiles_id_matches_user check (id = user_id);
