import { overlaps, isPast } from '../lib/dates';
import { distanceMiles } from '../lib/geo';
import { randomCode, randomId } from '../lib/codes';
import type { GuestpassApi, SignUpInput } from './api';
import { DEMO_ACCOUNTS, DEMO_GUEST_PROFILE, DEMO_GUEST_TICKET_CODE, SEED_HOSTS, seedEvents } from './seed';
import {
  ApiError,
  type EventInput,
  type GPEvent,
  type NearbyEvent,
  type Profile,
  type Session,
  type Ticket,
  type TicketWithEvent,
} from './types';

/**
 * Local demo backend. Everything stays in this browser's storage: nothing is sent anywhere.
 * It enforces the same rules as the Supabase row-level security policies so the UI behaves identically.
 */

interface Account {
  id: string;
  email: string;
  passwordHash: string;
}

interface Db {
  version: 1;
  accounts: Account[];
  profiles: Profile[];
  events: GPEvent[];
  tickets: Ticket[];
  analytics: { name: string; at: string; userId: string | null; props: Record<string, unknown> }[];
  session: Session | null;
  /** Set once the demo logins have been added, so a deleted demo account stays deleted. */
  demoSeeded?: boolean;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const KEY = 'guestpass.local.v1';

class MemoryStorage implements StorageLike {
  private m = new Map<string, string>();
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

async function hash(password: string): Promise<string> {
  const data = new TextEncoder().encode(`guestpass-local:${password}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

const HANDLE_RE = /^[a-z0-9_.]{3,24}$/;

export function createLocalAdapter(opts: { storage?: StorageLike; now?: () => Date } = {}): GuestpassApi {
  const storage: StorageLike =
    opts.storage ?? (typeof localStorage !== 'undefined' ? localStorage : new MemoryStorage());
  const now = opts.now ?? (() => new Date());
  const listeners = new Set<(s: Session | null) => void>();

  /** Adds the demo host and guest logins once, also to data saved before they existed. */
  function seedDemo(db: Db): boolean {
    if (db.demoSeeded) return false;
    for (const a of DEMO_ACCOUNTS) {
      if (!db.accounts.some((x) => x.id === a.id || x.email === a.email)) db.accounts.push({ ...a });
    }
    if (!db.profiles.some((p) => p.id === DEMO_GUEST_PROFILE.id)) db.profiles.push({ ...DEMO_GUEST_PROFILE });
    const first = db.events.find((e) => e.id === 'seed-1' && e.status === 'active');
    if (first && !db.tickets.some((t) => t.eventId === first.id && t.holderId === DEMO_GUEST_PROFILE.id)) {
      db.tickets.push({
        id: 'demo-guest-pass',
        eventId: first.id,
        holderId: DEMO_GUEST_PROFILE.id,
        code: DEMO_GUEST_TICKET_CODE,
        status: 'valid',
        createdAt: now().toISOString(),
        checkedInAt: null,
      });
    }
    db.demoSeeded = true;
    return true;
  }

  function load(): Db {
    const raw = storage.getItem(KEY);
    if (raw) {
      try {
        const db = JSON.parse(raw) as Db;
        if (seedDemo(db)) storage.setItem(KEY, JSON.stringify(db));
        return db;
      } catch {
        /* fall through to reseed */
      }
    }
    const db: Db = {
      version: 1,
      accounts: [],
      profiles: [...SEED_HOSTS],
      events: seedEvents(now()),
      tickets: [],
      analytics: [],
      session: null,
    };
    seedDemo(db);
    storage.setItem(KEY, JSON.stringify(db));
    return db;
  }

  function save(db: Db) {
    storage.setItem(KEY, JSON.stringify(db));
  }

  function emit(s: Session | null) {
    listeners.forEach((l) => l(s));
  }

  function requireSession(db: Db): Session {
    if (!db.session) throw new ApiError('unauthorized', 'Please sign in to continue.');
    return db.session;
  }

  function withHost(db: Db, e: GPEvent): GPEvent {
    const host = db.profiles.find((p) => p.id === e.hostId);
    const goingCount = db.tickets.filter((t) => t.eventId === e.id && t.status !== 'removed').length;
    return { ...e, hostName: host?.displayName ?? 'Guestpass host', goingCount };
  }

  /** Public + active + not past; private events stay hidden until Guestcode ships. */
  function discoverable(db: Db): GPEvent[] {
    const n = now();
    return db.events
      .filter((e) => e.visibility === 'public' && e.status === 'active' && !isPast(e.startsAt, e.endsAt, n))
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  }

  function getEventOr404(db: Db, id: string): GPEvent {
    const e = db.events.find((x) => x.id === id);
    if (!e) throw new ApiError('not_found', 'This event could not be found.');
    const viewer = db.session?.userId;
    if (e.visibility === 'private' && e.hostId !== viewer && !db.tickets.some((t) => t.eventId === id && t.holderId === viewer)) {
      throw new ApiError('not_found', 'This event could not be found.');
    }
    return e;
  }

  function requireHost(db: Db, eventId: string): GPEvent {
    const s = requireSession(db);
    const e = getEventOr404(db, eventId);
    if (e.hostId !== s.userId) throw new ApiError('forbidden', 'Only the host can do that.');
    return e;
  }

  function validateEvent(input: Partial<EventInput>) {
    if (input.title !== undefined && !input.title.trim()) throw new ApiError('invalid', 'Give your event a name.');
    if (input.venue !== undefined && !input.venue.trim()) throw new ApiError('invalid', 'Add where it is happening.');
    if (input.startsAt !== undefined && Number.isNaN(Date.parse(input.startsAt))) throw new ApiError('invalid', 'Pick a start date and time.');
    if (input.endsAt && input.startsAt && Date.parse(input.endsAt) < Date.parse(input.startsAt)) {
      throw new ApiError('invalid', 'The end time is before the start time.');
    }
  }

  const api: GuestpassApi = {
    kind: 'local',

    async getSession() {
      return load().session;
    },

    onAuthChange(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },

    async signUp({ email, password, displayName, handle }: SignUpInput) {
      const db = load();
      const e = email.trim().toLowerCase();
      const h = handle.trim().toLowerCase();
      if (!/^\S+@\S+\.\S+$/.test(e)) throw new ApiError('invalid', 'Enter a valid email address.');
      if (password.length < 8) throw new ApiError('invalid', 'Use at least 8 characters for your password.');
      if (!displayName.trim()) throw new ApiError('invalid', 'Tell us what to call you.');
      if (!HANDLE_RE.test(h)) throw new ApiError('invalid', 'Handles are 3–24 letters, numbers, dots or underscores.');
      if (db.accounts.some((a) => a.email === e)) throw new ApiError('conflict', 'An account with this email already exists. Try signing in.');
      if (db.profiles.some((p) => p.handle === h)) throw new ApiError('conflict', 'That handle is taken. Try another.');
      const id = randomId();
      db.accounts.push({ id, email: e, passwordHash: await hash(password) });
      db.profiles.push({ id, handle: h, displayName: displayName.trim(), bio: '', avatarUrl: null, createdAt: now().toISOString() });
      db.session = { userId: id, email: e };
      save(db);
      emit(db.session);
      return db.session;
    },

    async signIn(email, password) {
      const db = load();
      const acct = db.accounts.find((a) => a.email === email.trim().toLowerCase());
      if (!acct || acct.passwordHash !== (await hash(password))) {
        throw new ApiError('unauthorized', 'That email and password do not match.');
      }
      db.session = { userId: acct.id, email: acct.email };
      save(db);
      emit(db.session);
      return db.session;
    },

    async sendPasswordReset(email) {
      if (!/^\S+@\S+\.\S+$/.test(email.trim())) throw new ApiError('invalid', 'Enter a valid email address.');
      // Local demo has no mail server. Same response whether or not the account exists (no account enumeration).
    },

    async signOut() {
      const db = load();
      db.session = null;
      save(db);
      emit(null);
    },

    async getProfile(id) {
      const p = load().profiles.find((x) => x.id === id);
      if (!p) throw new ApiError('not_found', 'Profile not found.');
      return p;
    },

    async updateProfile(patch) {
      const db = load();
      const s = requireSession(db);
      const p = db.profiles.find((x) => x.id === s.userId);
      if (!p) throw new ApiError('not_found', 'Profile not found.');
      if (patch.handle !== undefined) {
        const h = patch.handle.trim().toLowerCase();
        if (!HANDLE_RE.test(h)) throw new ApiError('invalid', 'Handles are 3–24 letters, numbers, dots or underscores.');
        if (db.profiles.some((x) => x.handle === h && x.id !== p.id)) throw new ApiError('conflict', 'That handle is taken.');
        patch.handle = h;
      }
      if (patch.displayName !== undefined && !patch.displayName.trim()) throw new ApiError('invalid', 'Name cannot be empty.');
      Object.assign(p, patch);
      save(db);
      return p;
    },

    async exportMyData() {
      const db = load();
      const s = requireSession(db);
      return {
        exportedAt: now().toISOString(),
        account: { email: s.email },
        profile: db.profiles.find((p) => p.id === s.userId),
        hostedEvents: db.events.filter((e) => e.hostId === s.userId),
        tickets: db.tickets.filter((t) => t.holderId === s.userId),
        analytics: db.analytics.filter((a) => a.userId === s.userId),
      };
    },

    async deleteAccount() {
      const db = load();
      const s = requireSession(db);
      const hosted = new Set(db.events.filter((e) => e.hostId === s.userId).map((e) => e.id));
      db.events = db.events.filter((e) => !hosted.has(e.id));
      db.tickets = db.tickets.filter((t) => t.holderId !== s.userId && !hosted.has(t.eventId));
      db.analytics = db.analytics.filter((a) => a.userId !== s.userId);
      db.profiles = db.profiles.filter((p) => p.id !== s.userId);
      db.accounts = db.accounts.filter((a) => a.id !== s.userId);
      db.session = null;
      save(db);
      emit(null);
    },

    async listEvents(range) {
      const db = load();
      return discoverable(db)
        .filter((e) => overlaps(e.startsAt, e.endsAt, range))
        .map((e) => withHost(db, e));
    },

    async listUpcoming(limit = 50) {
      const db = load();
      return discoverable(db).slice(0, limit).map((e) => withHost(db, e));
    },

    async getEvent(id) {
      const db = load();
      return withHost(db, getEventOr404(db, id));
    },

    async searchEvents(query) {
      const db = load();
      const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
      if (!terms.length) return [];
      return discoverable(db)
        .map((e) => withHost(db, e))
        .filter((e) => {
          const hay = [e.title, e.venue, e.address, e.description, e.category, e.hostName, ...e.tags].join(' ').toLowerCase();
          return terms.every((t) => hay.includes(t));
        });
    },

    async nearbyEvents(lat, lng, miles) {
      const db = load();
      return discoverable(db)
        .filter((e) => e.lat !== null && e.lng !== null)
        .map((e) => ({ ...withHost(db, e), distanceMiles: distanceMiles(lat, lng, e.lat!, e.lng!) }) as NearbyEvent)
        .filter((e) => e.distanceMiles <= miles)
        .sort((a, b) => a.distanceMiles - b.distanceMiles || a.startsAt.localeCompare(b.startsAt));
    },

    async listHostedBy(userId) {
      const db = load();
      return db.events
        .filter((e) => e.hostId === userId && (e.visibility === 'public' || db.session?.userId === userId))
        .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
        .map((e) => withHost(db, e));
    },

    async createEvent(input) {
      const db = load();
      const s = requireSession(db);
      validateEvent(input);
      if (input.visibility === 'private') throw new ApiError('invalid', 'Private events with a Guestcode are coming soon.');
      const e: GPEvent = {
        ...input,
        title: input.title.trim(),
        venue: input.venue.trim(),
        id: randomId(),
        hostId: s.userId,
        status: 'active',
        priceCents: 0,
        createdAt: now().toISOString(),
      };
      db.events.push(e);
      save(db);
      return withHost(db, e);
    },

    async updateEvent(id, patch) {
      const db = load();
      const e = requireHost(db, id);
      validateEvent({ ...e, ...patch });
      if (patch.visibility === 'private') throw new ApiError('invalid', 'Private events with a Guestcode are coming soon.');
      Object.assign(e, patch);
      save(db);
      return withHost(db, e);
    },

    async cancelEvent(id) {
      const db = load();
      const e = requireHost(db, id);
      e.status = 'canceled';
      save(db);
      return withHost(db, e);
    },

    async uploadImage(file) {
      if (file.size > 10 * 1024 * 1024) throw new ApiError('invalid', 'Images can be up to 10MB.');
      return await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result));
        r.onerror = () => reject(new ApiError('invalid', 'That image could not be read.'));
        r.readAsDataURL(file);
      });
    },

    async rsvp(eventId) {
      const db = load();
      const s = requireSession(db);
      const e = getEventOr404(db, eventId);
      if (e.status === 'canceled') throw new ApiError('conflict', 'This event was canceled.');
      if (isPast(e.startsAt, e.endsAt, now())) throw new ApiError('conflict', 'This event has already ended.');
      const existing = db.tickets.find((t) => t.eventId === eventId && t.holderId === s.userId);
      if (existing) {
        if (existing.status === 'removed') throw new ApiError('forbidden', 'The host removed you from this event.');
        return existing;
      }
      const t: Ticket = {
        id: randomId(),
        eventId,
        holderId: s.userId,
        code: randomCode(),
        status: 'valid',
        createdAt: now().toISOString(),
        checkedInAt: null,
      };
      db.tickets.push(t);
      save(db);
      return t;
    },

    async cancelRsvp(ticketId) {
      const db = load();
      const s = requireSession(db);
      const t = db.tickets.find((x) => x.id === ticketId);
      if (!t || t.holderId !== s.userId) throw new ApiError('not_found', 'Pass not found.');
      if (t.status === 'checked_in') throw new ApiError('conflict', 'You are already checked in.');
      db.tickets = db.tickets.filter((x) => x.id !== ticketId);
      save(db);
    },

    async myTickets() {
      const db = load();
      const s = requireSession(db);
      return db.tickets
        .filter((t) => t.holderId === s.userId && t.status !== 'removed')
        .map((t) => ({ ...t, event: withHost(db, db.events.find((e) => e.id === t.eventId)!) }))
        .filter((t) => t.event)
        .sort((a, b) => a.event.startsAt.localeCompare(b.event.startsAt));
    },

    async myTicketFor(eventId) {
      const db = load();
      if (!db.session) return null;
      return db.tickets.find((t) => t.eventId === eventId && t.holderId === db.session!.userId) ?? null;
    },

    async getTicket(id) {
      const db = load();
      const s = requireSession(db);
      const t = db.tickets.find((x) => x.id === id);
      if (!t) throw new ApiError('not_found', 'Pass not found.');
      const e = db.events.find((x) => x.id === t.eventId)!;
      if (t.holderId !== s.userId && e.hostId !== s.userId) throw new ApiError('not_found', 'Pass not found.');
      return { ...t, event: withHost(db, e) } satisfies TicketWithEvent;
    },

    async listAttendees(eventId) {
      const db = load();
      requireHost(db, eventId);
      return db.tickets
        .filter((t) => t.eventId === eventId)
        .map((t) => ({ ...t, holderName: db.profiles.find((p) => p.id === t.holderId)?.displayName ?? 'Guest' }))
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    },

    async removeAttendee(ticketId) {
      const db = load();
      const t = db.tickets.find((x) => x.id === ticketId);
      if (!t) throw new ApiError('not_found', 'Pass not found.');
      requireHost(db, t.eventId);
      t.status = 'removed';
      save(db);
    },

    async checkIn(eventId, code) {
      const db = load();
      requireHost(db, eventId);
      const t = db.tickets.find((x) => x.eventId === eventId && x.code === code);
      if (!t) throw new ApiError('not_found', 'No pass with that code for this event.');
      if (t.status === 'removed') throw new ApiError('forbidden', 'This guest was removed from the event.');
      if (t.status === 'checked_in') throw new ApiError('conflict', 'This pass was already checked in.');
      t.status = 'checked_in';
      t.checkedInAt = now().toISOString();
      save(db);
      return { ...t, holderName: db.profiles.find((p) => p.id === t.holderId)?.displayName ?? 'Guest' };
    },

    async track(name, props = {}) {
      const db = load();
      db.analytics.push({ name, at: now().toISOString(), userId: db.session?.userId ?? null, props });
      if (db.analytics.length > 500) db.analytics = db.analytics.slice(-500);
      save(db);
    },
  };

  return api;
}
