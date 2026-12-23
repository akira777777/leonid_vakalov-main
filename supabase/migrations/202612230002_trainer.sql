begin;

create schema if not exists private;
create table private.trainer (
  singleton boolean primary key default true check (singleton),
  user_id uuid unique not null references auth.users(id) on delete cascade
);
revoke all on private.trainer from public, anon, authenticated;

-- Only the server can look up the internal Supabase Auth identifier.
create function public.trainer_login() returns text
language sql stable security definer set search_path = '' as $$
  select u.email::text from private.trainer t join auth.users u on u.id = t.user_id;
$$;
revoke all on function public.trainer_login() from public, anon, authenticated;
grant execute on function public.trainer_login() to service_role;

-- The fixed account, activation and live session must all match, including after logout.
create function public.trainer_access() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from private.trainer t
    join auth.sessions s on s.user_id = t.user_id
    join auth.users u on u.id = t.user_id
    where t.user_id = auth.uid() and s.id = (auth.jwt()->>'session_id')::uuid
      and u.raw_app_meta_data->>'lv_role' = 'trainer'
      and auth.jwt()->'app_metadata'->>'lv_role' = 'trainer'
  );
$$;
revoke all on function public.trainer_access() from public, anon;
grant execute on function public.trainer_access() to authenticated;

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (length(btrim(name)) between 1 and 100),
  contact text not null check (length(contact) between 5 and 40),
  notes text not null default '' check (length(notes) <= 3000)
);
create unique index clients_contact on public.clients (lower(contact));
create table public.dogs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  client_id uuid not null references public.clients(id),
  name text not null check (length(btrim(name)) between 1 and 100),
  details text not null default '' check (length(details) <= 200),
  notes text not null default '' check (length(notes) <= 3000)
);
create index dogs_owner on public.dogs(client_id);
alter table public.booking_requests add column client_id uuid references public.clients(id),
  add column notes text not null default '' check (length(notes) <= 3000);
create index bookings_client on public.booking_requests(client_id);

alter table public.clients enable row level security;
alter table public.dogs enable row level security;
revoke all on public.clients, public.dogs from public, anon, authenticated;
grant select on public.clients, public.dogs, public.booking_requests to authenticated;
grant insert (name,contact,notes), update (name,contact,notes) on public.clients to authenticated;
grant insert (client_id,name,details,notes), update (client_id,name,details,notes) on public.dogs to authenticated;
grant update (status,notes,client_id) on public.booking_requests to authenticated;
create policy trainer_bookings on public.booking_requests for all to authenticated
  using ((select public.trainer_access())) with check ((select public.trainer_access()));
create policy trainer_clients on public.clients for all to authenticated
  using ((select public.trainer_access())) with check ((select public.trainer_access()));
create policy trainer_dogs on public.dogs for all to authenticated
  using ((select public.trainer_access())) with check ((select public.trainer_access()));

-- Create a client or reuse a matching contact without overwriting existing notes.
create function public.link_booking(booking_id uuid) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  b public.booking_requests;
  owner_id uuid;
begin
  select * into strict b from public.booking_requests where id = booking_id for update;
  if b.client_id is not null then return b.client_id; end if;
  insert into public.clients(name,contact) values (b.name,b.contact) on conflict do nothing;
  select id into strict owner_id from public.clients where lower(contact) = lower(b.contact);
  update public.booking_requests set client_id = owner_id where id = booking_id;
  return owner_id;
end;
$$;
revoke all on function public.link_booking(uuid) from public, anon;
grant execute on function public.link_booking(uuid) to authenticated;
notify pgrst, 'reload schema';
commit;
