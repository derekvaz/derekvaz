import { createClient, type SupabaseClient, type PostgrestError, type AuthError } from '@supabase/supabase-js';
import type { GuestpassApi } from './api';
import {
  ApiError,
  type Category,
  type EventInput,
  type GPEvent,
  type NearbyEvent,
  type Profile,
  type Session,
  type Ticket,
  type TicketWithEvent,
} from './types';

/* Row shapes as stored in Postgres (snake_case). */
interface EventRow {
  id: string;
  host_id: string;
  host_name?: string;
  going_count?: number;
  title: string;
  venue: string;
  address: string;
  lat: number | null;
  lng: number | null;
  starts_at: string;
  ends_at: string | null;
  image_url: string | null;
  tags: string[];
  description: string;
  category: Category;
  visibility: 'public' | 'private';
  badge: 'limited' | 'invite' | null;
  status: 'active' | 'canceled';
  price_cents: number;
  created_at: string;
}

interface TicketRow {
  id: string;
  event_id: string;
  holder_id: string;
  code: string;
  status: Ticket['status'];
  created_at: string;
  checked_in_at: string | null;
  profiles?: { display_name: string } | null;
  events_view?: EventRow | null;
}

interface ProfileRow {
  id: string;
  handle: string;
  display_name: string;
  bio: string;
  avatar_url: string | null;
  created_at: string;
}

const toEvent = (r: EventRow): GPEvent => ({
  id: r.id,
  hostId: r.host_id,
  hostName: r.host_name,
  goingCount: r.going_count,
  title: r.title,
  venue: r.venue,
  address: r.address,
  lat: r.lat,
  lng: r.lng,
  startsAt: r.starts_at,
  endsAt: r.ends_at,
  imageUrl: r.image_url,
  tags: r.tags ?? [],
  description: r.description,
  category: r.category,
  visibility: r.visibility,
  badge: r.badge,
  status: r.status,
  priceCents: r.price_cents,
  createdAt: r.created_at,
});

const toTicket = (r: TicketRow): Ticket => ({
  id: r.id,
  eventId: r.event_id,
  holderId: r.holder_id,
  holderName: r.profiles?.display_name,
  code: r.code,
  status: r.status,
  createdAt: r.created_at,
  checkedInAt: r.checked_in_at,
});

const toProfile = (r: ProfileRow): Profile => ({
  id: r.id,
  handle: r.handle,
  displayName: r.display_name,
  bio: r.bio,
  avatarUrl: r.avatar_url,
  createdAt: r.created_at,
});

function fromEventInput(i: Partial<EventInput>): Partial<EventRow> {
  const r: Partial<EventRow> = {};
  if (i.title !== undefined) r.title = i.title.trim();
  if (i.venue !== undefined) r.venue = i.venue.trim();
  if (i.address !== undefined) r.address = i.address;
  if (i.lat !== undefined) r.lat = i.lat;
  if (i.lng !== undefined) r.lng = i.lng;
  if (i.startsAt !== undefined) r.starts_at = i.startsAt;
  if (i.endsAt !== undefined) r.ends_at = i.endsAt;
  if (i.imageUrl !== undefined) r.image_url = i.imageUrl;
  if (i.tags !== undefined) r.tags = i.tags;
  if (i.description !== undefined) r.description = i.description;
  if (i.category !== undefined) r.category = i.category;
  if (i.visibility !== undefined) r.visibility = i.visibility;
  if (i.badge !== undefined) r.badge = i.badge;
  return r;
}

function fail(err: PostgrestError | AuthError | null, fallback = 'Something went wrong. Please try again.'): never {
  const message = err?.message || fallback;
  const code = (err as PostgrestError | null)?.code;
  if (code === '42501') throw new ApiError('forbidden', message === 'forbidden' ? 'Only the host can do that.' : message);
  if (code === 'P0002' || code === 'PGRST116') throw new ApiError('not_found', message === 'not_found' ? 'This could not be found.' : message);
  if (code === '23505') throw new ApiError('conflict', 'That is already taken.');
  if (code === '28000') throw new ApiError('unauthorized', 'Please sign in to continue.');
  if (code === 'P0001') throw new ApiError('conflict', message);
  if (code?.startsWith('23')) throw new ApiError('invalid', message);
  if (/fetch|network/i.test(message)) throw new ApiError('network', 'You appear to be offline.');
  if ((err as AuthError | null)?.status === 400) throw new ApiError('unauthorized', message);
  throw new ApiError('invalid', message);
}

const NOT_OVER = () => new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString();

export function createSupabaseAdapter(url: string, anonKey: string): GuestpassApi {
  const sb: SupabaseClient = createClient(url, anonKey, {
    auth: { persistSession: true, autoRefreshToken: true },
  });

  async function session(): Promise<Session | null> {
    const { data } = await sb.auth.getSession();
    const u = data.session?.user;
    return u ? { userId: u.id, email: u.email ?? '' } : null;
  }

  async function requireSession(): Promise<Session> {
    const s = await session();
    if (!s) throw new ApiError('unauthorized', 'Please sign in to continue.');
    return s;
  }

  const discover = () =>
    sb.from('events_view').select('*').eq('visibility', 'public').eq('status', 'active');

  const api: GuestpassApi = {
    kind: 'supabase',

    getSession: session,

    onAuthChange(cb) {
      const { data } = sb.auth.onAuthStateChange((_e, s) =>
        cb(s?.user ? { userId: s.user.id, email: s.user.email ?? '' } : null),
      );
      return () => data.subscription.unsubscribe();
    },

    async signUp({ email, password, displayName, handle }) {
      const { data, error } = await sb.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { display_name: displayName.trim(), handle: handle.trim().toLowerCase() } },
      });
      if (error) fail(error);
      if (!data.session) {
        throw new ApiError('invalid', 'Check your email to confirm your account, then sign in.');
      }
      return { userId: data.session.user.id, email: data.session.user.email ?? '' };
    },

    async signIn(email, password) {
      const { data, error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw new ApiError('unauthorized', 'That email and password do not match.');
      return { userId: data.user.id, email: data.user.email ?? '' };
    },

    async sendPasswordReset(email) {
      const { error } = await sb.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${location.origin}/signin`,
      });
      if (error) fail(error);
    },

    async signOut() {
      await sb.auth.signOut();
    },

    async getProfile(id) {
      const { data, error } = await sb.from('profiles').select('*').eq('id', id).single();
      if (error) fail(error);
      return toProfile(data as ProfileRow);
    },

    async updateProfile(patch) {
      const s = await requireSession();
      const row: Partial<ProfileRow> = {};
      if (patch.displayName !== undefined) row.display_name = patch.displayName.trim();
      if (patch.handle !== undefined) row.handle = patch.handle.trim().toLowerCase();
      if (patch.bio !== undefined) row.bio = patch.bio;
      if (patch.avatarUrl !== undefined) row.avatar_url = patch.avatarUrl;
      const { data, error } = await sb.from('profiles').update(row).eq('id', s.userId).select().single();
      if (error) fail(error);
      return toProfile(data as ProfileRow);
    },

    async exportMyData() {
      const s = await requireSession();
      const [profile, events, tickets, analytics] = await Promise.all([
        sb.from('profiles').select('*').eq('id', s.userId).single(),
        sb.from('events').select('*').eq('host_id', s.userId),
        sb.from('tickets').select('*').eq('holder_id', s.userId),
        sb.from('analytics_events').select('name, props, created_at').eq('user_id', s.userId),
      ]);
      return {
        exportedAt: new Date().toISOString(),
        account: { email: s.email },
        profile: profile.data,
        hostedEvents: events.data,
        tickets: tickets.data,
        analytics: analytics.data,
      };
    },

    async deleteAccount() {
      const { error } = await sb.rpc('delete_my_account');
      if (error) fail(error);
      await sb.auth.signOut();
    },

    async listEvents(range) {
      const { data, error } = await discover()
        .lt('starts_at', range.end.toISOString())
        .or(`ends_at.gte.${range.start.toISOString()},and(ends_at.is.null,starts_at.gte.${range.start.toISOString()})`)
        .order('starts_at');
      if (error) fail(error);
      return (data as EventRow[]).map(toEvent);
    },

    async listUpcoming(limit = 50) {
      const { data, error } = await discover()
        .or(`ends_at.gte.${new Date().toISOString()},and(ends_at.is.null,starts_at.gte.${NOT_OVER()})`)
        .order('starts_at')
        .limit(limit);
      if (error) fail(error);
      return (data as EventRow[]).map(toEvent);
    },

    async getEvent(id) {
      const { data, error } = await sb.from('events_view').select('*').eq('id', id).maybeSingle();
      if (error) fail(error);
      if (!data) throw new ApiError('not_found', 'This event could not be found.');
      return toEvent(data as EventRow);
    },

    async searchEvents(query) {
      if (!query.trim()) return [];
      const { data, error } = await sb.rpc('search_events', { q: query.trim() });
      if (error) fail(error);
      return (data as EventRow[]).map(toEvent);
    },

    async nearbyEvents(lat, lng, miles) {
      const { data, error } = await sb.rpc('nearby_events', { p_lat: lat, p_lng: lng, p_miles: miles });
      if (error) fail(error);
      return (data as { event: EventRow; distance_miles: number }[]).map(
        (r) => ({ ...toEvent(r.event), distanceMiles: r.distance_miles }) as NearbyEvent,
      );
    },

    async listHostedBy(userId) {
      const { data, error } = await sb.from('events_view').select('*').eq('host_id', userId).order('starts_at');
      if (error) fail(error);
      return (data as EventRow[]).map(toEvent);
    },

    async createEvent(input) {
      const s = await requireSession();
      const { data, error } = await sb
        .from('events')
        .insert({ ...fromEventInput(input), host_id: s.userId })
        .select('id')
        .single();
      if (error) fail(error);
      return api.getEvent((data as { id: string }).id);
    },

    async updateEvent(id, patch) {
      const { error } = await sb.from('events').update(fromEventInput(patch)).eq('id', id);
      if (error) fail(error);
      return api.getEvent(id);
    },

    async cancelEvent(id) {
      const { error } = await sb.from('events').update({ status: 'canceled' }).eq('id', id);
      if (error) fail(error);
      return api.getEvent(id);
    },

    async uploadImage(file) {
      const s = await requireSession();
      if (file.size > 10 * 1024 * 1024) throw new ApiError('invalid', 'Images can be up to 10MB.');
      const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
      const path = `${s.userId}/${crypto.randomUUID()}.${ext}`;
      const { error } = await sb.storage.from('event-images').upload(path, file, { contentType: file.type || 'image/jpeg' });
      if (error) throw new ApiError('invalid', error.message);
      return sb.storage.from('event-images').getPublicUrl(path).data.publicUrl;
    },

    async rsvp(eventId) {
      const { data, error } = await sb.rpc('rsvp', { p_event_id: eventId });
      if (error) fail(error);
      return toTicket(data as TicketRow);
    },

    async cancelRsvp(ticketId) {
      const { error } = await sb.from('tickets').delete().eq('id', ticketId);
      if (error) fail(error);
    },

    async myTickets() {
      const s = await requireSession();
      const { data, error } = await sb
        .from('tickets')
        .select('*, events_view!tickets_event_id_fkey(*)')
        .eq('holder_id', s.userId)
        .neq('status', 'removed');
      if (error) {
        // Fall back to two queries if the view embed is not available.
        const t = await sb.from('tickets').select('*').eq('holder_id', s.userId).neq('status', 'removed');
        if (t.error) fail(t.error);
        const rows = t.data as TicketRow[];
        const events = await Promise.all(rows.map((r) => api.getEvent(r.event_id).catch(() => null)));
        return rows
          .map((r, i) => ({ ...toTicket(r), event: events[i]! }))
          .filter((x) => x.event)
          .sort((a, b) => a.event.startsAt.localeCompare(b.event.startsAt));
      }
      return (data as TicketRow[])
        .filter((r) => r.events_view)
        .map((r) => ({ ...toTicket(r), event: toEvent(r.events_view!) }))
        .sort((a, b) => a.event.startsAt.localeCompare(b.event.startsAt));
    },

    async myTicketFor(eventId) {
      const s = await session();
      if (!s) return null;
      const { data, error } = await sb.from('tickets').select('*').eq('event_id', eventId).eq('holder_id', s.userId).maybeSingle();
      if (error) fail(error);
      return data ? toTicket(data as TicketRow) : null;
    },

    async getTicket(id) {
      const { data, error } = await sb.from('tickets').select('*').eq('id', id).maybeSingle();
      if (error) fail(error);
      if (!data) throw new ApiError('not_found', 'Pass not found.');
      const t = toTicket(data as TicketRow);
      return { ...t, event: await api.getEvent(t.eventId) } satisfies TicketWithEvent;
    },

    async listAttendees(eventId) {
      const { data, error } = await sb
        .from('tickets')
        .select('*, profiles!tickets_holder_id_fkey(display_name)')
        .eq('event_id', eventId)
        .order('created_at');
      if (error) fail(error);
      return (data as TicketRow[]).map(toTicket);
    },

    async removeAttendee(ticketId) {
      const { error } = await sb.rpc('remove_attendee', { p_ticket_id: ticketId });
      if (error) fail(error);
    },

    async checkIn(eventId, code) {
      const { data, error } = await sb.rpc('check_in_ticket', { p_event_id: eventId, p_code: code });
      if (error) fail(error);
      const t = toTicket(data as TicketRow);
      const p = await sb.from('profiles').select('display_name').eq('id', t.holderId).maybeSingle();
      return { ...t, holderName: (p.data as { display_name: string } | null)?.display_name };
    },

    async track(name, props = {}) {
      const s = await session();
      // Fire and forget: analytics never blocks or breaks the experience.
      await sb.from('analytics_events').insert({ name, props, user_id: s?.userId ?? null });
    },
  };

  return api;
}
