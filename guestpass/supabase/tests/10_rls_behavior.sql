\set ON_ERROR_STOP 1
-- Supabase grants these by default.
grant usage on schema public, auth, storage, extensions to anon, authenticated;
grant all on all tables in schema public to anon, authenticated;
grant all on all sequences in schema public to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;

insert into auth.users (id, email, raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000000a', 'host@example.com', '{"display_name":"Host","handle":"host1"}'),
 ('00000000-0000-0000-0000-00000000000b', 'guest@example.com', '{"display_name":"Guest","handle":"guest1"}'),
 ('00000000-0000-0000-0000-00000000000c', 'other@example.com', '{"display_name":"Other","handle":"other1"}');
select handle, display_name from profiles order by handle;

-- Host creates an event
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
insert into events (id, host_id, title, venue, address, lat, lng, starts_at, ends_at, tags, description, category)
values ('11111111-1111-1111-1111-111111111111', auth.uid(), 'Oishi', '915 Dupont', '915 Dupont St', 43.6713, -79.4342,
        now() + interval '2 hours', now() + interval '6 hours', '{Jazz,Neo-soul,Disco}', 'Vinyl all night', 'music');
\echo 'host cannot create a private event:'
do $$ begin
  insert into events (host_id, title, venue, starts_at, visibility) values (auth.uid(), 'x', 'y', now(), 'private');
  raise exception 'FAIL private insert allowed';
exception when insufficient_privilege then raise notice 'ok: blocked';
end $$;

-- Guest searches, finds nearby, RSVPs
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
select title, host_name, going_count from search_events('neo soul');
select (event).title, round(distance_miles::numeric, 2) as miles from nearby_events(43.65, -79.43, 50);
select count(*) as hamilton_radius_hits from nearby_events(43.2557, -79.8711, 10);
select id, code, status from rsvp('11111111-1111-1111-1111-111111111111') \gset t_
select (rsvp('11111111-1111-1111-1111-111111111111')).id = :'t_id' as rsvp_idempotent;
select code ~ '^[0-9A-HJKMNP-TV-Z]{10}$' as code_ok from tickets where id = :'t_id';
\echo 'guest cannot edit the event (0 rows updated):'
update events set title = 'hijacked' where id = '11111111-1111-1111-1111-111111111111';
\echo 'guest cannot check anyone in:'
do $$ begin
  perform check_in_ticket('11111111-1111-1111-1111-111111111111', 'AAAAAAAAAA');
  raise exception 'FAIL';
exception when insufficient_privilege then raise notice 'ok: blocked';
end $$;
\echo 'guest cannot insert a ticket directly:'
do $$ begin
  insert into tickets (event_id, holder_id, code) values ('11111111-1111-1111-1111-111111111111', auth.uid(), 'BBBBBBBBBB');
  raise exception 'FAIL';
exception when insufficient_privilege then raise notice 'ok: blocked';
end $$;

-- A third user cannot see the guest's ticket
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
select count(*) as other_sees_tickets from tickets;

-- Host checks in the guest and sees the list
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
select count(*) as host_sees_tickets from tickets;
select status, checked_in_at is not null as stamped from check_in_ticket('11111111-1111-1111-1111-111111111111', lower(:'t_code'));
do $$ begin
  perform check_in_ticket('11111111-1111-1111-1111-111111111111', (select code from tickets limit 1));
  raise exception 'FAIL';
exception when raise_exception then raise notice 'ok: double check-in refused: %', sqlerrm;
end $$;
select title, going_count from events_view;

-- Cancel → no new passes and gone from discovery
update events set status = 'canceled' where id = '11111111-1111-1111-1111-111111111111';
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
select count(*) as search_after_cancel from search_events('oishi');
do $$ begin
  perform rsvp('11111111-1111-1111-1111-111111111111');
  raise exception 'FAIL';
exception when raise_exception then raise notice 'ok: %', sqlerrm;
end $$;

-- Analytics: can only write own rows
insert into analytics_events (name, user_id) values ('search', auth.uid());
do $$ begin
  insert into analytics_events (name, user_id) values ('search', '00000000-0000-0000-0000-00000000000a');
  raise exception 'FAIL';
exception when insufficient_privilege then raise notice 'ok: cannot write analytics as someone else';
end $$;

-- Delete account cascades
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
reset role;
set role authenticated;
select delete_my_account();
reset role;
select (select count(*) from profiles where handle='guest1') as guest_profile, (select count(*) from tickets) as tickets_left;
