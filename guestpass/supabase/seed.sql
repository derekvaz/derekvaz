-- Local development seed: a demo host and events relative to now() (echoes the Figma concept content).
-- For local Supabase only (`supabase db reset`). Do not run against production.
insert into auth.users (id, email, raw_user_meta_data)
values ('00000000-0000-0000-0000-0000000000d1', 'demo-host@guestpass.local', '{"display_name":"Oishi","handle":"oishi"}')
on conflict (id) do nothing;

insert into public.events (host_id, title, venue, address, lat, lng, starts_at, ends_at, tags, description, category, badge)
values
 ('00000000-0000-0000-0000-0000000000d1', 'Oishi', '915 Dupont', '915 Dupont St, Toronto', 43.6713, -79.4342,
  date_trunc('day', now()) + interval '20 hours', date_trunc('day', now()) + interval '24 hours',
  '{Live DJ,Jazz,Neo-soul,Disco}', 'Vinyl all night in the listening room.', 'music', null),
 ('00000000-0000-0000-0000-0000000000d1', 'Block Party', 'Brockton Village', 'Dundas St W & Brock Ave, Toronto', 43.6497, -79.4333,
  date_trunc('day', now()) + interval '1 day 14 hours', date_trunc('day', now()) + interval '1 day 20 hours',
  '{Outdoor,DJ,All ages}', 'Street closed, speakers out.', 'community', 'limited'),
 ('00000000-0000-0000-0000-0000000000d1', 'Sunday Market', 'Dundas West', '1700 Dundas St W, Toronto', 43.6505, -79.4405,
  date_trunc('week', now()) + interval '6 days 11 hours', date_trunc('week', now()) + interval '6 days 16 hours',
  '{Food,Makers}', 'Thirty vendors, coffee and pastries.', 'food', 'limited'),
 ('00000000-0000-0000-0000-0000000000d1', 'Kids Paint Morning', 'Brockton Studio', '1150 Dundas St W, Toronto', 43.6497, -79.4236,
  date_trunc('week', now()) + interval '5 days 10 hours', date_trunc('week', now()) + interval '5 days 12 hours',
  '{Kids,Art}', 'Aprons on. Paint and snacks provided.', 'family', null);
