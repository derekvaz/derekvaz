import { beforeEach, describe, expect, it } from 'vitest';
import { createLocalAdapter, type StorageLike } from './localAdapter';
import { parseTicketInput } from '../lib/codes';
import type { GuestpassApi } from './api';
import type { EventInput } from './types';

class Mem implements StorageLike {
  m = new Map<string, string>();
  getItem(k: string) {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, v);
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
}

const NOW = new Date(2026, 11, 16, 12, 0); // Wed noon

function input(over: Partial<EventInput> = {}): EventInput {
  return {
    title: 'Rooftop Hang',
    venue: '12 King',
    address: '12 King St W, Toronto',
    lat: 43.6487,
    lng: -79.3788,
    startsAt: new Date(2026, 11, 16, 19).toISOString(),
    endsAt: new Date(2026, 11, 16, 23).toISOString(),
    imageUrl: null,
    tags: ['Sunset', 'DJ'],
    description: 'Bring a jacket.',
    category: 'music',
    visibility: 'public',
    badge: null,
    ...over,
  };
}

let api: GuestpassApi;
beforeEach(() => {
  api = createLocalAdapter({ storage: new Mem(), now: () => NOW });
});

async function signUp(handle: string) {
  return api.signUp({ email: `${handle}@example.com`, password: 'password123', displayName: handle, handle });
}

describe('auth', () => {
  it('signs up, signs out and signs back in', async () => {
    const s = await signUp('ada');
    expect(s.email).toBe('ada@example.com');
    await api.signOut();
    expect(await api.getSession()).toBeNull();
    await expect(api.signIn('ada@example.com', 'wrong-password')).rejects.toThrow(/do not match/);
    const again = await api.signIn('ADA@example.com', 'password123');
    expect(again.userId).toBe(s.userId);
  });

  it('rejects duplicate emails and handles and weak passwords', async () => {
    await signUp('ada');
    await api.signOut();
    await expect(signUp('ada')).rejects.toThrow(/already exists/);
    await expect(api.signUp({ email: 'x@example.com', password: 'short', displayName: 'X', handle: 'xxx' })).rejects.toThrow(/8 characters/);
    await expect(api.signUp({ email: 'y@example.com', password: 'password123', displayName: 'Y', handle: 'oishi' })).rejects.toThrow(/taken/);
  });
});

describe('discovery', () => {
  it('lists seeded events for today and finds them by search', async () => {
    const today = await api.listEvents({ start: new Date(2026, 11, 16), end: new Date(2026, 11, 17) });
    expect(today.map((e) => e.title)).toContain('Oishi');
    const found = await api.searchEvents('neo-soul dupont');
    expect(found[0]?.venue).toBe('915 Dupont');
    expect(await api.searchEvents('nothing-matches-this')).toEqual([]);
  });

  it('nearby keeps only events within the radius, nearest first', async () => {
    const near = await api.nearbyEvents(43.65, -79.43, 50);
    expect(near.length).toBeGreaterThan(3);
    expect(near.every((e) => e.distanceMiles <= 50)).toBe(true);
    expect(near.map((e) => e.distanceMiles)).toEqual([...near.map((e) => e.distanceMiles)].sort((a, b) => a - b));
    const tight = await api.nearbyEvents(43.65, -79.43, 10);
    expect(tight.find((e) => e.title === 'Hamilton Night Market')).toBeUndefined();
  });
});

describe('events and permissions', () => {
  it('lets a host create, edit and cancel; canceled events leave discovery', async () => {
    await signUp('host1');
    const e = await api.createEvent(input());
    expect(e.hostName).toBe('host1');
    const edited = await api.updateEvent(e.id, { title: 'Rooftop Hang II' });
    expect(edited.title).toBe('Rooftop Hang II');
    await api.cancelEvent(e.id);
    expect((await api.getEvent(e.id)).status).toBe('canceled');
    expect((await api.searchEvents('rooftop')).length).toBe(0);
  });

  it('blocks editing by anyone but the host', async () => {
    await signUp('host1');
    const e = await api.createEvent(input());
    await api.signOut();
    await signUp('guest1');
    await expect(api.updateEvent(e.id, { title: 'Hijacked' })).rejects.toThrow(/Only the host/);
    await expect(api.cancelEvent(e.id)).rejects.toThrow(/Only the host/);
    await expect(api.listAttendees(e.id)).rejects.toThrow(/Only the host/);
  });

  it('validates input and refuses private events until Guestcode ships', async () => {
    await signUp('host1');
    await expect(api.createEvent(input({ title: '  ' }))).rejects.toThrow(/name/);
    await expect(api.createEvent(input({ endsAt: new Date(2026, 11, 16, 18).toISOString() }))).rejects.toThrow(/end time/);
    await expect(api.createEvent(input({ visibility: 'private' }))).rejects.toThrow(/coming soon/);
  });

  it('requires sign-in to create', async () => {
    await expect(api.createEvent(input())).rejects.toThrow(/sign in/i);
  });
});

describe('tickets', () => {
  it('runs the full RSVP → pass → check-in loop', async () => {
    const host = await signUp('host1');
    const e = await api.createEvent(input());
    await api.signOut();

    await signUp('guest1');
    const t = await api.rsvp(e.id);
    expect(t.code).toMatch(/^[0-9A-HJKMNP-TV-Z]{10}$/);
    expect((await api.rsvp(e.id)).id).toBe(t.id); // idempotent
    const mine = await api.myTickets();
    expect(mine).toHaveLength(1);
    expect(mine[0].event.title).toBe('Rooftop Hang');
    expect((await api.getEvent(e.id)).goingCount).toBe(1);
    await expect(api.checkIn(e.id, t.code)).rejects.toThrow(/Only the host/);
    await api.signOut();

    await api.signIn('host1@example.com', 'password123');
    expect((await api.getSession())?.userId).toBe(host.userId);
    await expect(api.checkIn(e.id, 'ZZZZZZZZZZ')).rejects.toThrow(/No pass/);
    const checked = await api.checkIn(e.id, t.code);
    expect(checked.status).toBe('checked_in');
    expect(checked.holderName).toBe('guest1');
    await expect(api.checkIn(e.id, t.code)).rejects.toThrow(/already checked in/);
  });

  it('removed guests cannot check in or re-RSVP', async () => {
    await signUp('host1');
    const e = await api.createEvent(input());
    await api.signOut();
    await signUp('guest1');
    const t = await api.rsvp(e.id);
    await api.signOut();
    await api.signIn('host1@example.com', 'password123');
    await api.removeAttendee(t.id);
    await expect(api.checkIn(e.id, t.code)).rejects.toThrow(/removed/);
    await api.signOut();
    await api.signIn('guest1@example.com', 'password123');
    await expect(api.rsvp(e.id)).rejects.toThrow(/removed you/);
    expect(await api.myTickets()).toHaveLength(0);
  });

  it('does not issue passes for canceled events', async () => {
    await signUp('host1');
    const e = await api.createEvent(input());
    await api.cancelEvent(e.id);
    await expect(api.rsvp(e.id)).rejects.toThrow(/canceled/);
  });
});

describe('your data', () => {
  it('exports and then deletes everything that belongs to the user', async () => {
    await signUp('host1');
    const e = await api.createEvent(input());
    await api.track('event_created');
    const data = await api.exportMyData();
    expect((data.hostedEvents as unknown[]).length).toBe(1);
    expect((data.analytics as unknown[]).length).toBe(1);
    await api.deleteAccount();
    expect(await api.getSession()).toBeNull();
    await expect(api.getEvent(e.id)).rejects.toThrow(/could not be found/);
    await expect(api.signIn('host1@example.com', 'password123')).rejects.toThrow();
  });
});

describe('demo test accounts', () => {
  it('host and guest can sign in; the guest pass checks in at the host door', async () => {
    const storage = new Mem();
    const a = createLocalAdapter({ storage, now: () => NOW });
    await a.signIn('guest@guestpass.test', 'guestpass-demo');
    const passes = await a.myTickets();
    expect(passes).toHaveLength(1);
    expect(passes[0].code).toBe('DEMXPASS01');
    await a.signOut();

    await a.signIn('HOST@guestpass.test', 'guestpass-demo');
    const t = await a.checkIn(passes[0].eventId, parseTicketInput('demxp-ass01')!);
    expect(t.status).toBe('checked_in');
    await expect(a.signIn('host@guestpass.test', 'wrong-password')).rejects.toThrow(/do not match/);
  });

  it('are added once to data saved before they existed, and a deleted one stays deleted', async () => {
    const storage = new Mem();
    const old = createLocalAdapter({ storage, now: () => NOW });
    await old.listEvents({ start: NOW, end: NOW });
    const saved = JSON.parse(storage.getItem('guestpass.local.v1')!);
    saved.accounts = [];
    delete saved.demoSeeded;
    storage.setItem('guestpass.local.v1', JSON.stringify(saved));

    const a = createLocalAdapter({ storage, now: () => NOW });
    await a.signIn('guest@guestpass.test', 'guestpass-demo');
    await a.deleteAccount();
    await expect(a.signIn('guest@guestpass.test', 'guestpass-demo')).rejects.toThrow(/do not match/);
  });
});
