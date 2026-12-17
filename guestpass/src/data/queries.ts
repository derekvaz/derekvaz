import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import type { EventInput } from './types';

export const qk = {
  events: (key: string) => ['events', key] as const,
  event: (id: string) => ['event', id] as const,
  search: (q: string) => ['search', q] as const,
  nearby: (lat: number, lng: number) => ['nearby', lat, lng] as const,
  hosted: (userId: string) => ['hosted', userId] as const,
  myTickets: ['myTickets'] as const,
  myTicketFor: (eventId: string) => ['myTicketFor', eventId] as const,
  ticket: (id: string) => ['ticket', id] as const,
  attendees: (eventId: string) => ['attendees', eventId] as const,
  profile: (id: string) => ['profile', id] as const,
};

export function useEventsInRange(key: string, range: { start: Date; end: Date }) {
  return useQuery({ queryKey: qk.events(key), queryFn: () => api.listEvents(range) });
}

export function useUpcoming() {
  return useQuery({ queryKey: qk.events('upcoming'), queryFn: () => api.listUpcoming(60) });
}

export function useEvent(id: string) {
  return useQuery({ queryKey: qk.event(id), queryFn: () => api.getEvent(id) });
}

export function useSearch(q: string) {
  return useQuery({ queryKey: qk.search(q), queryFn: () => api.searchEvents(q), enabled: q.trim().length > 1 });
}

export function useNearby(pos: { lat: number; lng: number } | null, miles: number) {
  return useQuery({
    queryKey: qk.nearby(pos?.lat ?? 0, pos?.lng ?? 0),
    queryFn: () => api.nearbyEvents(pos!.lat, pos!.lng, miles),
    enabled: !!pos,
  });
}

export function useHosted(userId: string | undefined) {
  return useQuery({ queryKey: qk.hosted(userId ?? ''), queryFn: () => api.listHostedBy(userId!), enabled: !!userId });
}

export function useMyTickets(enabled = true) {
  return useQuery({ queryKey: qk.myTickets, queryFn: () => api.myTickets(), enabled });
}

export function useMyTicketFor(eventId: string, enabled: boolean) {
  return useQuery({ queryKey: qk.myTicketFor(eventId), queryFn: () => api.myTicketFor(eventId), enabled });
}

export function useTicket(id: string) {
  return useQuery({ queryKey: qk.ticket(id), queryFn: () => api.getTicket(id) });
}

export function useAttendees(eventId: string) {
  return useQuery({ queryKey: qk.attendees(eventId), queryFn: () => api.listAttendees(eventId) });
}

export function useProfile(id: string | undefined) {
  return useQuery({ queryKey: qk.profile(id ?? ''), queryFn: () => api.getProfile(id!), enabled: !!id });
}

/** Invalidate everything event-shaped after a write; the app is small enough that this stays cheap. */
function useInvalidateAll() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries();
}

export function useCreateEvent() {
  const done = useInvalidateAll();
  return useMutation({
    mutationFn: (input: EventInput) => api.createEvent(input),
    onSuccess: (e) => {
      void api.track('event_created', { visibility: e.visibility, category: e.category });
      done();
    },
  });
}

export function useUpdateEvent(id: string) {
  const done = useInvalidateAll();
  return useMutation({ mutationFn: (patch: Partial<EventInput>) => api.updateEvent(id, patch), onSuccess: done });
}

export function useCancelEvent(id: string) {
  const done = useInvalidateAll();
  return useMutation({ mutationFn: () => api.cancelEvent(id), onSuccess: done });
}

export function useRsvp(eventId: string) {
  const done = useInvalidateAll();
  return useMutation({
    mutationFn: () => api.rsvp(eventId),
    onSuccess: () => {
      void api.track('rsvp');
      done();
    },
  });
}

export function useCancelRsvp() {
  const done = useInvalidateAll();
  return useMutation({ mutationFn: (ticketId: string) => api.cancelRsvp(ticketId), onSuccess: done });
}

export function useCheckIn(eventId: string) {
  const done = useInvalidateAll();
  return useMutation({
    mutationFn: (code: string) => api.checkIn(eventId, code),
    onSuccess: () => {
      void api.track('check_in');
      done();
    },
  });
}

export function useRemoveAttendee() {
  const done = useInvalidateAll();
  return useMutation({ mutationFn: (ticketId: string) => api.removeAttendee(ticketId), onSuccess: done });
}
