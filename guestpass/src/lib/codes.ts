// Ticket codes: 10 characters of Crockford base32 (50 bits of randomness), no look-alike characters.
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export function randomCode(length = 10): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (const b of bytes) out += ALPHABET[b % 32];
  return out;
}

export function randomId(): string {
  return crypto.randomUUID();
}

/** Payload encoded in the ticket QR. Host check-in parses it back. */
export function ticketQrPayload(ticketId: string, code: string): string {
  return `GP1:${ticketId}:${code}`;
}

/** Accepts a scanned QR payload or a code typed by hand. Returns the normalized code. */
export function parseTicketInput(input: string): string | null {
  const trimmed = input.trim();
  const m = /^GP1:[^:]+:([0-9A-Z]{10})$/i.exec(trimmed);
  const raw = (m ? m[1] : trimmed).toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  return /^[0-9A-HJKMNP-TV-Z]{10}$/.test(raw) ? raw : null;
}

export function formatCode(code: string): string {
  return `${code.slice(0, 5)}-${code.slice(5)}`;
}
