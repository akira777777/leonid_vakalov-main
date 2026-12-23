begin;

-- Every NEW booking creates exactly one delivery job in the same transaction.
-- No backfill: installing this migration will not notify about historical requests.
create table private.booking_notification_outbox (
  booking_id uuid primary key references public.booking_requests(id) on delete cascade,
  available_at timestamptz not null default now(),
  attempts integer not null default 0 check (attempts >= 0),
  lease_token uuid,
  leased_until timestamptz,
  sent_at timestamptz
);
create index booking_notification_due on private.booking_notification_outbox(available_at)
  where sent_at is null;
revoke all on private.booking_notification_outbox from public, anon, authenticated, service_role;

create function private.enqueue_booking_notification() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into private.booking_notification_outbox(booking_id) values (new.id)
    on conflict do nothing;
  return new;
end;
$$;
revoke all on function private.enqueue_booking_notification() from public, anon, authenticated;
create trigger booking_notification_after_insert after insert on public.booking_requests
  for each row execute function private.enqueue_booking_notification();

-- Claim a small batch under row locks. A crashed worker's lease expires automatically.
-- Only the number of requests and the lease ID are returned; no client or dog data.
create function public.claim_booking_notifications() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  token uuid := gen_random_uuid();
  claimed integer;
begin
  with due as (
    select booking_id from private.booking_notification_outbox
    where sent_at is null and available_at <= now()
      and (leased_until is null or leased_until <= now())
    order by available_at, booking_id
    limit 30 for update skip locked
  )
  update private.booking_notification_outbox job
  set lease_token = token, leased_until = now() + interval '2 minutes', attempts = attempts + 1
  from due where job.booking_id = due.booking_id;
  get diagnostics claimed = row_count;
  return jsonb_build_object('token', token, 'count', claimed);
end;
$$;

-- A stale worker cannot complete a lease reclaimed by a newer worker.
-- Retry failed batches with bounded exponential backoff; honor longer retry hints.
create function public.finish_booking_notifications(token uuid, delivered boolean, retry_seconds integer default 0)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  updated integer;
begin
  update private.booking_notification_outbox job
  set sent_at = case when delivered then now() else null end,
      available_at = case when delivered then available_at else now() + make_interval(secs =>
        greatest(least(3600, 30 * (2 ^ least(job.attempts, 7))::integer),
          least(86400, greatest(0, coalesce(retry_seconds, 0))))) end,
      lease_token = null, leased_until = null
  where job.lease_token = token and job.sent_at is null;
  get diagnostics updated = row_count;
  return updated > 0;
end;
$$;

revoke all on function public.claim_booking_notifications() from public, anon, authenticated;
revoke all on function public.finish_booking_notifications(uuid, boolean, integer) from public, anon, authenticated;
grant execute on function public.claim_booking_notifications() to service_role;
grant execute on function public.finish_booking_notifications(uuid, boolean, integer) to service_role;
notify pgrst, 'reload schema';
commit;
