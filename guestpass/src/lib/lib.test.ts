import { describe, expect, it } from 'vitest';
import { overlaps, rangeFor, isPast } from './dates';
import { coarsen, distanceMiles, NEARBY_RADIUS_MILES } from './geo';
import { formatCode, parseTicketInput, randomCode, ticketQrPayload } from './codes';

describe('rangeFor', () => {
  const wed = new Date(2026, 11, 16, 15, 0); // Wed Dec 16 2026, 3pm local

  it('today is midnight to midnight', () => {
    const r = rangeFor('today', wed);
    expect(r.start).toEqual(new Date(2026, 11, 16));
    expect(r.end).toEqual(new Date(2026, 11, 17));
  });

  it('tomorrow is the next day', () => {
    const r = rangeFor('tomorrow', wed);
    expect(r.start).toEqual(new Date(2026, 11, 17));
    expect(r.end).toEqual(new Date(2026, 11, 18));
  });

  it('weekend on a weekday is the coming Saturday and Sunday', () => {
    const r = rangeFor('weekend', wed);
    expect(r.start).toEqual(new Date(2026, 11, 19));
    expect(r.end).toEqual(new Date(2026, 11, 21));
  });

  it('weekend on Saturday starts today; on Sunday covers only Sunday', () => {
    expect(rangeFor('weekend', new Date(2026, 11, 19, 10)).start).toEqual(new Date(2026, 11, 19));
    const sun = rangeFor('weekend', new Date(2026, 11, 20, 10));
    expect(sun.start).toEqual(new Date(2026, 11, 20));
    expect(sun.end).toEqual(new Date(2026, 11, 21));
  });
});

describe('overlaps / isPast', () => {
  const day = { start: new Date(2026, 11, 16), end: new Date(2026, 11, 17) };
  it('includes an event that started yesterday and runs into today', () => {
    expect(overlaps(new Date(2026, 11, 15, 22).toISOString(), new Date(2026, 11, 16, 2).toISOString(), day)).toBe(true);
  });
  it('excludes an event that starts tomorrow', () => {
    expect(overlaps(new Date(2026, 11, 17, 1).toISOString(), null, day)).toBe(false);
  });
  it('treats events without an end as lasting 3 hours', () => {
    const now = new Date(2026, 11, 16, 12);
    expect(isPast(new Date(2026, 11, 16, 10).toISOString(), null, now)).toBe(false);
    expect(isPast(new Date(2026, 11, 16, 8).toISOString(), null, now)).toBe(true);
  });
});

describe('geo', () => {
  it('measures Toronto to Hamilton at about 36 miles', () => {
    const d = distanceMiles(43.6532, -79.3832, 43.2557, -79.8711);
    expect(d).toBeGreaterThan(33);
    expect(d).toBeLessThan(39);
  });
  it('puts Toronto to Montreal outside the 50-mile radius', () => {
    expect(distanceMiles(43.6532, -79.3832, 45.5019, -73.5674)).toBeGreaterThan(NEARBY_RADIUS_MILES);
  });
  it('coarsens a position to ~1km', () => {
    expect(coarsen(43.671349, -79.434211)).toEqual({ lat: 43.67, lng: -79.43 });
  });
});

describe('ticket codes', () => {
  it('generates 10 characters from the unambiguous alphabet', () => {
    for (let i = 0; i < 50; i++) expect(randomCode()).toMatch(/^[0-9A-HJKMNP-TV-Z]{10}$/);
  });
  it('round-trips through the QR payload and typed variants', () => {
    const code = randomCode();
    expect(parseTicketInput(ticketQrPayload('abc', code))).toBe(code);
    expect(parseTicketInput(formatCode(code).toLowerCase())).toBe(code);
    expect(parseTicketInput(` ${code.slice(0, 5)} ${code.slice(5)} `)).toBe(code);
  });
  it('maps look-alike letters and rejects junk', () => {
    expect(parseTicketInput('ABCDE-FGHIO')).toBe('ABCDEFGH10');
    expect(parseTicketInput('hello')).toBeNull();
    expect(parseTicketInput('GP1:x:SHORT')).toBeNull();
  });
});
