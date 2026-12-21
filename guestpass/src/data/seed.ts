import { addDays, startOfDay } from '../lib/dates';
import type { Category, GPEvent, Profile } from './types';

// Demo content echoes the Figma concept (Oishi @ 915 Dupont, Toronto's Brockton Village area).
// Dates are relative to "now" so Today / Tomorrow / Weekend always have something to show.

const ASSETS = `${import.meta.env.BASE_URL}assets/`;

export const SEED_HOSTS: Profile[] = [
  { id: 'host-oishi', handle: 'oishi', displayName: 'Oishi', bio: 'Listening bar on Dupont.', avatarUrl: null, createdAt: '2026-01-01T00:00:00Z' },
  { id: 'host-brockton', handle: 'brocktoncollective', displayName: 'Brockton Collective', bio: 'Neighbourhood arts and gatherings.', avatarUrl: null, createdAt: '2026-01-01T00:00:00Z' },
  { id: 'host-market', handle: 'dundaswestmarket', displayName: 'Dundas West Market', bio: 'Food, makers and music.', avatarUrl: null, createdAt: '2026-01-01T00:00:00Z' },
];

interface SeedSpec {
  title: string;
  venue: string;
  address: string;
  lat: number;
  lng: number;
  dayOffset: number | 'sat' | 'sun';
  hour: number;
  hours: number;
  tags: string[];
  category: Category;
  hostId: string;
  image?: string;
  badge?: 'limited' | 'invite';
  description: string;
}

const SPECS: SeedSpec[] = [
  { title: 'Oishi', venue: '915 Dupont', address: '915 Dupont St, Toronto', lat: 43.6713, lng: -79.4342, dayOffset: 0, hour: 20, hours: 4, tags: ['Live DJ', 'Jazz', 'Neo-soul', 'Disco'], category: 'music', hostId: 'host-oishi', image: ASSETS + 'oishi.png', description: 'Vinyl all night in the listening room. Small plates from the kitchen until midnight.' },
  { title: 'Late Night Records', venue: '915 Dupont', address: '915 Dupont St, Toronto', lat: 43.6713, lng: -79.4342, dayOffset: 0, hour: 22, hours: 3, tags: ['Jazz', 'Neo-soul', 'Disco'], category: 'music', hostId: 'host-oishi', image: ASSETS + 'oishi.png', badge: 'limited', description: 'Bring a record, play a record. Limited room, first come first served.' },
  { title: 'Block Party', venue: 'Brockton Village', address: 'Dundas St W & Brock Ave, Toronto', lat: 43.6497, lng: -79.4333, dayOffset: 1, hour: 14, hours: 6, tags: ['Outdoor', 'DJ', 'All ages'], category: 'community', hostId: 'host-brockton', image: ASSETS + 'splash.png', badge: 'limited', description: 'Street closed, speakers out. Local vendors and neighbours all afternoon.' },
  { title: 'Sunday Market', venue: 'Dundas West', address: '1700 Dundas St W, Toronto', lat: 43.6505, lng: -79.4405, dayOffset: 'sun', hour: 11, hours: 5, tags: ['Food', 'Makers'], category: 'food', hostId: 'host-market', badge: 'limited', description: 'Thirty vendors, coffee, pastries and a little live music.' },
  { title: 'Dumpling Fest', venue: 'Sorauren Park', address: '50 Wabash Ave, Toronto', lat: 43.6495, lng: -79.4448, dayOffset: 'sat', hour: 12, hours: 6, tags: ['Food', 'Family'], category: 'food', hostId: 'host-market', description: 'Every fold you can think of, from a dozen kitchens.' },
  { title: 'Kids Paint Morning', venue: 'Brockton Studio', address: '1150 Dundas St W, Toronto', lat: 43.6497, lng: -79.4236, dayOffset: 'sat', hour: 10, hours: 2, tags: ['Kids', 'Art'], category: 'family', hostId: 'host-brockton', badge: 'limited', description: 'Aprons on. Paint, paper and snacks provided.' },
  { title: 'Story Time in the Park', venue: 'Dufferin Grove', address: '875 Dufferin St, Toronto', lat: 43.6555, lng: -79.4339, dayOffset: 1, hour: 10, hours: 1, tags: ['Kids', 'Outdoor'], category: 'family', hostId: 'host-brockton', description: 'Picture books under the big tree. Blankets welcome.' },
  { title: 'Neighbourhood Supper', venue: 'Brockton Collective', address: '1300 Dundas St W, Toronto', lat: 43.6492, lng: -79.4296, dayOffset: 2, hour: 18, hours: 3, tags: ['Potluck', 'Community'], category: 'community', hostId: 'host-brockton', description: 'One long table, bring a dish to share.' },
  { title: 'Open Studio Night', venue: 'Brockton Studio', address: '1150 Dundas St W, Toronto', lat: 43.6497, lng: -79.4236, dayOffset: 'sun', hour: 19, hours: 3, tags: ['Art', 'Open studio'], category: 'arts', hostId: 'host-brockton', description: 'Twelve artists open their doors. Wander, chat, maybe buy a print.' },
  { title: 'Lakeside Run Club', venue: 'Sunnyside Pavilion', address: '1755 Lake Shore Blvd W, Toronto', lat: 43.6377, lng: -79.4564, dayOffset: 3, hour: 7, hours: 1, tags: ['Run', '5K'], category: 'sports', hostId: 'host-market', description: 'Easy 5K along the water, coffee after.' },
  { title: 'Hamilton Night Market', venue: 'James St N', address: 'James St N, Hamilton', lat: 43.2617, lng: -79.8682, dayOffset: 4, hour: 17, hours: 5, tags: ['Food', 'Night market'], category: 'food', hostId: 'host-market', description: 'A short drive west: forty stalls and a brass band.' },
];

function dateFor(spec: SeedSpec, now: Date): Date {
  const today = startOfDay(now);
  let day: Date;
  if (typeof spec.dayOffset === 'number') day = addDays(today, spec.dayOffset);
  else {
    const target = spec.dayOffset === 'sat' ? 6 : 0;
    const diff = (target - today.getDay() + 7) % 7;
    day = addDays(today, diff);
  }
  day.setHours(spec.hour, 0, 0, 0);
  return day;
}

export function seedEvents(now = new Date()): GPEvent[] {
  return SPECS.map((s, i) => {
    const start = dateFor(s, now);
    // Keep "today" events in the future-or-ongoing window for the demo.
    if (start.getTime() + s.hours * 3600_000 < now.getTime()) start.setDate(start.getDate() + 7);
    const end = new Date(start.getTime() + s.hours * 3600_000);
    return {
      id: `seed-${i + 1}`,
      hostId: s.hostId,
      title: s.title,
      venue: s.venue,
      address: s.address,
      lat: s.lat,
      lng: s.lng,
      startsAt: start.toISOString(),
      endsAt: end.toISOString(),
      imageUrl: s.image ?? null,
      tags: s.tags,
      description: s.description,
      category: s.category,
      visibility: 'public',
      badge: s.badge ?? null,
      status: 'active',
      priceCents: 0,
      createdAt: now.toISOString(),
    };
  });
}

/**
 * Test logins for the local demo backend only (never used with Supabase). Shared password: guestpass-demo.
 * The host signs in as Oishi and owns its events; the guest already holds a pass to Oishi's first event.
 */
export const DEMO_PASSWORD = 'guestpass-demo';
const DEMO_PASSWORD_HASH = 'c9d39f0ce04d7d8470421bd4db2ae49af9457c811e7efb4aa21ffc3c3a0aa617'; // SHA-256 of 'guestpass-local:guestpass-demo'

export const DEMO_LOGINS = [
  { role: 'host', label: 'Host (Oishi)', email: 'host@guestpass.test', id: 'host-oishi' },
  { role: 'guest', label: 'Guest', email: 'guest@guestpass.test', id: 'demo-guest' },
] as const;

export const DEMO_ACCOUNTS = DEMO_LOGINS.map((l) => ({ id: l.id, email: l.email, passwordHash: DEMO_PASSWORD_HASH }));

export const DEMO_GUEST_PROFILE: Profile = {
  id: 'demo-guest',
  handle: 'demoguest',
  displayName: 'Dana Demo',
  bio: '',
  avatarUrl: null,
  createdAt: '2026-01-01T00:00:00Z',
};

/** Pass code DEMXP-ASS01: type it on the host's check-in screen. */
export const DEMO_GUEST_TICKET_CODE = 'DEMXPASS01';
