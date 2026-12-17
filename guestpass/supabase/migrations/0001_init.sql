-- Guestpass thin-slice MVP schema.
-- Privacy by design: no third-party tracking tables, location stored only for events (never for people),
-- every table protected by row-level security, and users can export or delete their own data.

create extension if not exists postgis;
create extension if not exists citext;
create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  handle citext not null unique check (handle ~ '^[a-z0-9_.]{3,24}$'),
  display_name text not null check (length(trim(display_name)) between 1 and 60),
  bio text not null default '' check (length(bio) <= 280),
  avatar_url text,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
create policy "profiles are public" on public.profiles for select using (true);
create policy "update own profile" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

-- Create the profile from sign-up metadata.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, handle, display_name)
  values (
    new.id,
    lower(coalesce(new.raw_user_meta_data ->> 'handle', 'guest' || substr(new.id::text, 1, 8))),
    coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), 'Guest')
  );
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Events
-- ---------------------------------------------------------------------------
create function public.events_search_text(title text, venue text, address text, description text, tags text[])
returns tsvector language sql immutable as $$
  select setweight(to_tsvector('english', coalesce(title, '')), 'A')
      || setweight(to_tsvector('english', coalesce(venue, '') || ' ' || coalesce(array_to_string(tags, ' '), '')), 'B')
      || setweight(to_tsvector('english', coalesce(address, '') || ' ' || coalesce(description, '')), 'C')
$$;

create table public.events (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 120),
  venue text not null check (length(trim(venue)) between 1 and 120),
  address text not null default '',
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  location geography(point, 4326) generated always as (
    case when lat is not null and lng is not null
      then st_setsrid(st_makepoint(lng, lat), 4326)::geography end
  ) stored,
  starts_at timestamptz not null,
  ends_at timestamptz check (ends_at is null or ends_at >= starts_at),
  image_url text,
  tags text[] not null default '{}',
  description text not null default '' check (length(description) <= 4000),
  category text not null default 'other'
    check (category in ('music', 'food', 'family', 'arts', 'community', 'sports', 'other')),
  visibility text not null default 'public' check (visibility in ('public', 'private')),
  badge text check (badge in ('limited', 'invite')),
  status text not null default 'active' check (status in ('active', 'canceled')),
  -- Paid tickets are a later phase; the column exists so the schema does not change.
  price_cents integer not null default 0 check (price_cents >= 0),
  created_at timestamptz not null default now(),
  search tsvector generated always as (public.events_search_text(title, venue, address, description, tags)) stored
);

create index events_starts_at_idx on public.events (starts_at);
create index events_location_idx on public.events using gist (location);
create index events_search_idx on public.events using gin (search);
create index events_host_idx on public.events (host_id);

-- ---------------------------------------------------------------------------
-- Tickets (free RSVP passes)
-- ---------------------------------------------------------------------------
create table public.tickets (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  holder_id uuid not null references public.profiles (id) on delete cascade,
  code text not null unique check (code ~ '^[0-9A-HJKMNP-TV-Z]{10}$'),
  status text not null default 'valid' check (status in ('valid', 'checked_in', 'removed')),
  created_at timestamptz not null default now(),
  checked_in_at timestamptz,
  unique (event_id, holder_id)
);

create index tickets_holder_idx on public.tickets (holder_id);

-- Helper used by policies. Security definer avoids recursive RLS between events and tickets.
create function public.is_event_host(p_event_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from events where id = p_event_id and host_id = auth.uid())
$$;

create function public.holds_ticket(p_event_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from tickets where event_id = p_event_id and holder_id = auth.uid())
$$;

alter table public.events enable row level security;
create policy "read public, hosted or ticketed events" on public.events for select
  using (visibility = 'public' or host_id = auth.uid() or public.holds_ticket(id));
create policy "host creates public events" on public.events for insert
  with check (host_id = auth.uid() and visibility = 'public' and price_cents = 0);
create policy "host updates own events" on public.events for update
  using (host_id = auth.uid()) with check (host_id = auth.uid() and visibility = 'public' and price_cents = 0);
create policy "host deletes own events" on public.events for delete using (host_id = auth.uid());

alter table public.tickets enable row level security;
create policy "holder or host reads tickets" on public.tickets for select
  using (holder_id = auth.uid() or public.is_event_host(event_id));
create policy "holder cancels unused ticket" on public.tickets for delete
  using (holder_id = auth.uid() and status = 'valid');
-- Inserts and status changes only go through the functions below.

create function public.event_going_count(p_event_id uuid) returns integer
language sql stable security definer set search_path = public as $$
  select count(*)::int from tickets where event_id = p_event_id and status <> 'removed'
$$;

create view public.events_view with (security_invoker = true) as
  select e.id, e.host_id, e.title, e.venue, e.address, e.lat, e.lng, e.starts_at, e.ends_at, e.image_url,
         e.tags, e.description, e.category, e.visibility, e.badge, e.status, e.price_cents, e.created_at,
         p.display_name as host_name,
         public.event_going_count(e.id) as going_count
  from public.events e
  join public.profiles p on p.id = e.host_id;

-- Discoverable = public, active and not over.
create function public.search_events(q text)
returns setof public.events_view language sql stable as $$
  select v.* from public.events_view v
  join public.events e on e.id = v.id
  where e.visibility = 'public' and e.status = 'active'
    and coalesce(e.ends_at, e.starts_at + interval '3 hours') >= now()
    and e.search @@ websearch_to_tsquery('english', q)
  order by ts_rank(e.search, websearch_to_tsquery('english', q)) desc, e.starts_at
  limit 50
$$;

create function public.nearby_events(p_lat double precision, p_lng double precision, p_miles double precision default 50)
returns table (event public.events_view, distance_miles double precision) language sql stable as $$
  select v, st_distance(e.location, st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography) / 1609.344
  from public.events e
  join public.events_view v on v.id = e.id
  where e.visibility = 'public' and e.status = 'active'
    and coalesce(e.ends_at, e.starts_at + interval '3 hours') >= now()
    and e.location is not null
    and st_dwithin(e.location, st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography, least(p_miles, 50) * 1609.344)
  order by 2, e.starts_at
  limit 100
$$;

-- RSVP: issues one free pass per person with an unguessable code.
create function public.rsvp(p_event_id uuid) returns public.tickets
language plpgsql security definer set search_path = public, extensions as $$
declare
  ev events;
  t tickets;
  alphabet constant text := '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  new_code text;
begin
  if auth.uid() is null then raise exception 'unauthorized' using errcode = '28000'; end if;
  select * into ev from events where id = p_event_id;
  if not found or (ev.visibility <> 'public' and ev.host_id <> auth.uid()) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if ev.status = 'canceled' then raise exception 'This event was canceled.' using errcode = 'P0001'; end if;
  if coalesce(ev.ends_at, ev.starts_at + interval '3 hours') < now() then
    raise exception 'This event has already ended.' using errcode = 'P0001';
  end if;
  select * into t from tickets where event_id = p_event_id and holder_id = auth.uid();
  if found then
    if t.status = 'removed' then raise exception 'The host removed you from this event.' using errcode = '42501'; end if;
    return t;
  end if;
  loop
    select string_agg(substr(alphabet, 1 + (get_byte(b, i) % 32), 1), '')
      into new_code
      from (select gen_random_bytes(10) as b) r, generate_series(0, 9) i;
    begin
      insert into tickets (event_id, holder_id, code) values (p_event_id, auth.uid(), new_code) returning * into t;
      return t;
    exception when unique_violation then
      -- extremely unlikely code collision: try again
    end;
  end loop;
end $$;

create function public.check_in_ticket(p_event_id uuid, p_code text) returns public.tickets
language plpgsql security definer set search_path = public as $$
declare t tickets;
begin
  if not public.is_event_host(p_event_id) then raise exception 'Only the host can do that.' using errcode = '42501'; end if;
  select * into t from tickets where event_id = p_event_id and code = upper(p_code) for update;
  if not found then raise exception 'No pass with that code for this event.' using errcode = 'P0002'; end if;
  if t.status = 'removed' then raise exception 'This guest was removed from the event.' using errcode = '42501'; end if;
  if t.status = 'checked_in' then raise exception 'This pass was already checked in.' using errcode = 'P0001'; end if;
  update tickets set status = 'checked_in', checked_in_at = now() where id = t.id returning * into t;
  return t;
end $$;

create function public.remove_attendee(p_ticket_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare ev_id uuid;
begin
  select event_id into ev_id from tickets where id = p_ticket_id;
  if ev_id is null or not public.is_event_host(ev_id) then raise exception 'Only the host can do that.' using errcode = '42501'; end if;
  update tickets set status = 'removed' where id = p_ticket_id;
end $$;

-- ---------------------------------------------------------------------------
-- First-party analytics: only the MVP success metrics, nothing about devices.
-- ---------------------------------------------------------------------------
create table public.analytics_events (
  id bigint generated always as identity primary key,
  name text not null check (name in ('sign_up', 'sign_in', 'event_created', 'event_viewed', 'search',
    'nearby_opened', 'rsvp', 'check_in', 'app_open')),
  user_id uuid references public.profiles (id) on delete cascade,
  props jsonb not null default '{}' check (pg_column_size(props) < 2048),
  created_at timestamptz not null default now()
);

alter table public.analytics_events enable row level security;
create policy "record own analytics" on public.analytics_events for insert
  with check (user_id is null or user_id = auth.uid());
create policy "read own analytics for export" on public.analytics_events for select using (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Account deletion (profile, events, tickets and analytics cascade)
-- ---------------------------------------------------------------------------
create function public.delete_my_account() returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception 'unauthorized' using errcode = '28000'; end if;
  delete from auth.users where id = auth.uid();
end $$;

revoke execute on function public.delete_my_account() from anon;
revoke execute on function public.rsvp(uuid) from anon;
revoke execute on function public.check_in_ticket(uuid, text) from anon;
revoke execute on function public.remove_attendee(uuid) from anon;

-- ---------------------------------------------------------------------------
-- Event images: public read, owners write into their own folder, 10MB limit.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-images', 'event-images', true, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "event images are public" on storage.objects for select using (bucket_id = 'event-images');
create policy "upload into own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'event-images' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "delete own images" on storage.objects for delete to authenticated
  using (bucket_id = 'event-images' and (storage.foldername(name))[1] = auth.uid()::text);
