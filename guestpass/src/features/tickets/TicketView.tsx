import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import QRCode from 'qrcode';
import { useCancelRsvp, useTicket } from '../../data/queries';
import { formatCode, ticketQrPayload } from '../../lib/codes';
import { formatWhen, isPast } from '../../lib/dates';
import { Alert, BackBar, Button, ErrorState, Loading } from '../../components/ui';
import { DateBadge } from '../../components/cards';
import t from './tickets.module.css';

/** A pass with its QR code for the door. */
export function TicketView() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const ticket = useTicket(id);
  const cancel = useCancelRsvp();
  const [qr, setQr] = useState<string | null>(null);

  useEffect(() => {
    if (!ticket.data) return;
    QRCode.toDataURL(ticketQrPayload(ticket.data.id, ticket.data.code), {
      margin: 1,
      width: 512,
      errorCorrectionLevel: 'M',
      color: { dark: '#140e10', light: '#ffffff' },
    }).then(setQr);
  }, [ticket.data]);

  if (ticket.isPending)
    return (
      <main>
        <BackBar title="Pass" />
        <div style={{ padding: 20 }}>
          <Loading label="Loading pass" />
        </div>
      </main>
    );
  if (ticket.isError)
    return (
      <main>
        <BackBar title="Pass" />
        <ErrorState error={ticket.error} />
      </main>
    );

  const tk = ticket.data;
  const e = tk.event;
  const canceled = e.status === 'canceled';
  const over = isPast(e.startsAt, e.endsAt);

  return (
    <main>
      <BackBar title="Your pass" />
      <div className={t.wrap}>
        <article className={`${t.pass} enter`} aria-label={`Pass for ${e.title}`}>
          <div className={t.passHead} style={e.imageUrl ? { backgroundImage: `url(${e.imageUrl})` } : undefined}>
            <div className={t.passHeadInner}>
              <DateBadge iso={e.startsAt} />
              <h1 className={t.passTitle}>{e.title}</h1>
              <p className={t.passVenue}>@ {e.venue}</p>
            </div>
          </div>
          <div className={t.perf} aria-hidden />
          <div className={t.passBody}>
            {canceled ? (
              <p className={t.void}>Event is canceled</p>
            ) : tk.status === 'checked_in' ? (
              <p className={t.checked} role="status">
                ✓ Checked in
              </p>
            ) : qr ? (
              <img className={t.qr} src={qr} alt={`QR code for pass ${formatCode(tk.code)}`} />
            ) : (
              <div className={t.qr} />
            )}
            <p className={t.code}>{formatCode(tk.code)}</p>
            <p className={t.meta}>{formatWhen(e.startsAt, e.endsAt)}</p>
            {e.address && <p className={t.meta}>{e.address}</p>}
            <p className={t.meta}>Free · Admit one</p>
          </div>
        </article>

        <p className="muted" style={{ textAlign: 'center', fontSize: '0.875rem', margin: 0 }}>
          Show this at the door. Turn your brightness up for scanning.
        </p>
        <Link to={`/e/${e.id}`} style={{ textAlign: 'center', fontWeight: 600 }}>
          Event details
        </Link>
        {cancel.isError && <Alert>{(cancel.error as Error).message}</Alert>}
        {!canceled && !over && tk.status === 'valid' && (
          <Button
            variant="ghost"
            onClick={() => cancel.mutate(tk.id, { onSuccess: () => nav('/passes', { replace: true }) })}
            disabled={cancel.isPending}
          >
            I can no longer go
          </Button>
        )}
      </div>
    </main>
  );
}
