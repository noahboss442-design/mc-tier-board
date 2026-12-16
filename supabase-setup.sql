create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  username text not null,
  region text not null default '',
  discord text not null default '',
  tiers jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create unique index if not exists players_username_lower_key
  on public.players (lower(username));

alter table public.players enable row level security;

drop policy if exists "Anyone can read MCPVP rankings" on public.players;
drop policy if exists "Anyone can add MCPVP players" on public.players;
drop policy if exists "Anyone can edit MCPVP players" on public.players;
drop policy if exists "Anyone can delete MCPVP players" on public.players;

create policy "Anyone can read MCPVP rankings"
  on public.players for select to anon using (true);

create policy "Anyone can add MCPVP players"
  on public.players for insert to anon with check (true);

create policy "Anyone can edit MCPVP players"
  on public.players for update to anon using (true) with check (true);

create policy "Anyone can delete MCPVP players"
  on public.players for delete to anon using (true);

grant usage on schema public to anon;
grant select, insert, update, delete on public.players to anon;
