import type {
  AnalyticsEventName,
  EventInput,
  GPEvent,
  NearbyEvent,
  Profile,
  Session,
  Ticket,
  TicketWithEvent,
} from './types';

export interface SignUpInput {
  email: string;
  password: string;
  displayName: string;
  handle: string;
}

/**
 * The one contract every backend implements. Screens only talk to this interface,
 * so the Supabase adapter and the local demo adapter are interchangeable.
 */
export interface GuestpassApi {
  readonly kind: 'supabase' | 'local';

  // Auth
  getSession(): Promise<Session | null>;
  onAuthChange(cb: (s: Session | null) => void): () => void;
  signUp(input: SignUpInput): Promise<Session>;
  signIn(email: string, password: string): Promise<Session>;
  sendPasswordReset(email: string): Promise<void>;
  signOut(): Promise<void>;

  // Profiles
  getProfile(id: string): Promise<Profile>;
  updateProfile(patch: Partial<Pick<Profile, 'displayName' | 'handle' | 'bio' | 'avatarUrl'>>): Promise<Profile>;
  exportMyData(): Promise<Record<string, unknown>>;
  deleteAccount(): Promise<void>;

  // Events
  listEvents(range: { start: Date; end: Date }): Promise<GPEvent[]>;
  listUpcoming(limit?: number): Promise<GPEvent[]>;
  getEvent(id: string): Promise<GPEvent>;
  searchEvents(query: string): Promise<GPEvent[]>;
  nearbyEvents(lat: number, lng: number, miles: number): Promise<NearbyEvent[]>;
  listHostedBy(userId: string): Promise<GPEvent[]>;
  createEvent(input: EventInput): Promise<GPEvent>;
  updateEvent(id: string, patch: Partial<EventInput>): Promise<GPEvent>;
  cancelEvent(id: string): Promise<GPEvent>;
  uploadImage(file: Blob): Promise<string>;

  // Tickets
  rsvp(eventId: string): Promise<Ticket>;
  cancelRsvp(ticketId: string): Promise<void>;
  myTickets(): Promise<TicketWithEvent[]>;
  myTicketFor(eventId: string): Promise<Ticket | null>;
  getTicket(id: string): Promise<TicketWithEvent>;
  listAttendees(eventId: string): Promise<Ticket[]>;
  removeAttendee(ticketId: string): Promise<void>;
  checkIn(eventId: string, code: string): Promise<Ticket>;

  // First-party analytics: event name + a few counters, no device fingerprinting.
  track(name: AnalyticsEventName, props?: Record<string, string | number | boolean>): Promise<void>;
}
