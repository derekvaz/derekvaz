export type Visibility = 'public' | 'private';
export type EventStatus = 'active' | 'canceled';
export type BadgeVariant = 'limited' | 'invite';
export type Category = 'music' | 'food' | 'family' | 'arts' | 'community' | 'sports' | 'other';

export const CATEGORY_LABELS: Record<Category, string> = {
  music: 'Music & nightlife',
  food: 'Food Fests',
  family: 'Family things to do',
  arts: 'Arts & culture',
  community: 'Community',
  sports: 'Sports & wellness',
  other: 'Something different',
};

export interface Profile {
  id: string;
  handle: string;
  displayName: string;
  bio: string;
  avatarUrl: string | null;
  createdAt: string;
}

export interface GPEvent {
  id: string;
  hostId: string;
  hostName?: string;
  title: string;
  venue: string;
  address: string;
  lat: number | null;
  lng: number | null;
  startsAt: string;
  endsAt: string | null;
  imageUrl: string | null;
  tags: string[];
  description: string;
  category: Category;
  visibility: Visibility;
  badge: BadgeVariant | null;
  status: EventStatus;
  /** Price in minor units. 0 = free. Paid tickets are a later phase. */
  priceCents: number;
  goingCount?: number;
  createdAt: string;
}

export type TicketStatus = 'valid' | 'checked_in' | 'removed';

export interface Ticket {
  id: string;
  eventId: string;
  holderId: string;
  holderName?: string;
  code: string;
  status: TicketStatus;
  createdAt: string;
  checkedInAt: string | null;
}

export interface TicketWithEvent extends Ticket {
  event: GPEvent;
}

export interface Session {
  userId: string;
  email: string;
}

export interface EventInput {
  title: string;
  venue: string;
  address: string;
  lat: number | null;
  lng: number | null;
  startsAt: string;
  endsAt: string | null;
  imageUrl: string | null;
  tags: string[];
  description: string;
  category: Category;
  visibility: Visibility;
  badge: BadgeVariant | null;
}

export interface NearbyEvent extends GPEvent {
  distanceMiles: number;
}

export type AnalyticsEventName =
  | 'sign_up'
  | 'sign_in'
  | 'event_created'
  | 'event_viewed'
  | 'search'
  | 'nearby_opened'
  | 'rsvp'
  | 'check_in'
  | 'app_open';

export class ApiError extends Error {
  constructor(
    public code: 'unauthorized' | 'forbidden' | 'not_found' | 'invalid' | 'conflict' | 'network',
    message: string,
  ) {
    super(message);
  }
}
