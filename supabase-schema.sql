-- Run this in Supabase SQL Editor

create table if not exists public.email_leads (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  source text default 'signup',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.user_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text,
  plan text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.films (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  poster_url text not null,
  video_url text,
  category text default 'Popular',
  release_year int,
  created_by uuid references auth.users(id),
  created_at timestamptz default now()
);

alter table public.email_leads enable row level security;
alter table public.user_profiles enable row level security;
alter table public.films enable row level security;

drop policy if exists "public can capture leads" on public.email_leads;
create policy "public can capture leads"
on public.email_leads for insert to anon, authenticated
with check (true);

drop policy if exists "public can read leads for upsert flow" on public.email_leads;
create policy "public can read leads for upsert flow"
on public.email_leads for select to anon, authenticated
using (true);

drop policy if exists "public can update own lead by email" on public.email_leads;
create policy "public can update own lead by email"
on public.email_leads for update to anon, authenticated
using (true) with check (true);

drop policy if exists "users can manage own profile" on public.user_profiles;
create policy "users can manage own profile"
on public.user_profiles for all to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "everyone can read films" on public.films;
create policy "everyone can read films"
on public.films for select to anon, authenticated
using (true);

drop policy if exists "authenticated can upload films" on public.films;
create policy "authenticated can upload films"
on public.films for insert to authenticated
with check (auth.uid() = created_by);
