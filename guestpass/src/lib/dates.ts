export type DateFilter = 'today' | 'tomorrow' | 'weekend';

const DAY = 24 * 60 * 60 * 1000;

export function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function addDays(d: Date, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

/** Local-time [start, end) range for a home-screen date filter. */
export function rangeFor(filter: DateFilter, now = new Date()): { start: Date; end: Date } {
  const today = startOfDay(now);
  if (filter === 'today') return { start: today, end: addDays(today, 1) };
  if (filter === 'tomorrow') return { start: addDays(today, 1), end: addDays(today, 2) };
  // Weekend: the coming Saturday + Sunday. If it is already the weekend, start today.
  const dow = today.getDay(); // 0 Sun ... 6 Sat
  if (dow === 0) return { start: today, end: addDays(today, 1) };
  if (dow === 6) return { start: today, end: addDays(today, 2) };
  const sat = addDays(today, 6 - dow);
  return { start: sat, end: addDays(sat, 2) };
}

export function rangeForDay(day: Date): { start: Date; end: Date } {
  const s = startOfDay(day);
  return { start: s, end: addDays(s, 1) };
}

/** An event overlaps a range if it starts before the range ends and ends (or starts) after it begins. */
export function overlaps(startsAt: string, endsAt: string | null, range: { start: Date; end: Date }): boolean {
  const s = new Date(startsAt).getTime();
  const e = endsAt ? new Date(endsAt).getTime() : s;
  return s < range.end.getTime() && e >= range.start.getTime();
}

export function isPast(startsAt: string, endsAt: string | null, now = new Date()): boolean {
  const e = endsAt ? new Date(endsAt).getTime() : new Date(startsAt).getTime() + 3 * 60 * 60 * 1000;
  return e < now.getTime();
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function monthShort(iso: string): string {
  return MONTHS[new Date(iso).getMonth()];
}

export function dayOfMonth(iso: string): number {
  return new Date(iso).getDate();
}

export function formatWhen(startsAt: string, endsAt: string | null): string {
  const s = new Date(startsAt);
  const date = s.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  const t = (d: Date) => d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  if (!endsAt) return `${date} · ${t(s)}`;
  const e = new Date(endsAt);
  const sameDay = Math.abs(startOfDay(e).getTime() - startOfDay(s).getTime()) < DAY;
  return sameDay ? `${date} · ${t(s)} – ${t(e)}` : `${date} ${t(s)} – ${e.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} ${t(e)}`;
}

/** Value for <input type="datetime-local"> in local time. */
export function toLocalInput(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
