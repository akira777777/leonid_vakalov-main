begin;

create table public.booking_requests (
  id uuid primary key,
  created_at timestamptz not null default now(),
  status text not null default 'new' check (status in ('new', 'contacted', 'closed')),
  name text not null check (length(name) between 1 and 100),
  contact text not null check (length(contact) between 5 and 40),
  service text not null check (length(service) between 1 and 180),
  location text not null check (length(location) between 1 and 120),
  dog text not null check (length(dog) <= 200),
  tasks text[] not null check (cardinality(tasks) <= 12),
  note text not null check (length(note) <= 1000),
  lang text not null check (lang in ('ru', 'sr', 'en'))
);
create index booking_requests_created_at_idx on public.booking_requests (created_at desc);
alter table public.booking_requests enable row level security;
revoke all on public.booking_requests from public, anon, authenticated, service_role;
grant select, insert on public.booking_requests to service_role;

-- Serialize the short check-and-insert step, including across Vercel instances.
create function public.submit_booking(payload jsonb) returns text
language plpgsql security invoker set search_path = '' as $$
declare
  request_id uuid := (payload->>'id')::uuid;
begin
  perform pg_advisory_xact_lock(626110, 1);
  if exists (select 1 from public.booking_requests where id = request_id) then
    return 'received';
  end if;
  if (select count(*) from public.booking_requests
      where created_at > now() - interval '1 minute') >= 30
    or (select count(*) from public.booking_requests
        where created_at > now() - interval '10 minutes'
        and lower(contact) = lower(payload->>'contact')) >= 3 then
    return 'limited';
  end if;
  insert into public.booking_requests (id, name, contact, service, location, dog, tasks, note, lang)
  values (request_id, payload->>'name', payload->>'contact', payload->>'service',
    payload->>'location', payload->>'dog', array(select jsonb_array_elements_text(payload->'tasks')),
    payload->>'note', payload->>'lang');
  return 'received';
end;
$$;
revoke all on function public.submit_booking(jsonb) from public, anon, authenticated;
grant execute on function public.submit_booking(jsonb) to service_role;
notify pgrst, 'reload schema';
commit;
