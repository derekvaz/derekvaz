import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { api } from '../../data/client';
import { useCancelEvent, useEvent, useMyTicketFor, useRsvp } from '../../data/queries';
import { CATEGORY_LABELS } from '../../data/types';
import { formatWhen, isPast } from '../../lib/dates';
import { Badge, DateBadge } from '../../components/cards';
import { Alert, Avatar, BackBar, Button, ButtonLink, ErrorState, IconButton, Loading, Sheet } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { useAuth } from '../../app/AuthProvider';
import s from './events.module.css';

export function EventDetail() {
  const { id = '' } = useParams();
  const { session } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const event = useEvent(id);
  const ticket = useMyTicketFor(id, !!session);
  const rsvp = useRsvp(id);
  const cancel = useCancelEvent(id);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [shared, setShared] = useState<string | null>(null);

  useEffect(() => {
    if (event.data) void api.track('event_viewed', { category: event.data.category });
  }, [event.data?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (event.isPending)
    return (
      <main>
        <BackBar />
        <div style={{ padding: 20 }}>
          <Loading label="Loading event" />
        </div>
      </main>
    );
  if (event.isError)
    return (
      <main>
        <BackBar />
        <ErrorState error={event.error} onRetry={() => event.refetch()} />
      </main>
    );

  const e = event.data;
  const isHost = session?.userId === e.hostId;
  const over = isPast(e.startsAt, e.endsAt);
  const canceled = e.status === 'canceled';
  const t = ticket.data;

  async function share() {
    const url = `${location.origin}/e/${e.id}`;
    const data = { title: e.title, text: `${e.title} @ ${e.venue}, ${formatWhen(e.startsAt, e.endsAt)}`, url };
    try {
      if (navigator.share) await navigator.share(data);
      else {
        await navigator.clipboard.writeText(url);
        setShared('Link copied');
      }
    } catch {
      /* user dismissed the share sheet */
    }
  }

  function getPass() {
    if (!session) {
      nav('/signin', { state: { from: loc.pathname } });
      return;
    }
    rsvp.mutate(undefined, { onSuccess: (tk) => nav(`/t/${tk.id}`) });
  }

  return (
    <main>
      <BackBar overMedia right={<IconButton icon="share" label="Share event" filled onClick={share} />} />
      <div className={s.hero}>
        {e.imageUrl ? <img src={e.imageUrl} alt="" /> : <div className={s.heroFallback} />}
        <div className={s.heroInfo}>
          {canceled ? <Badge variant="canceled" /> : e.badge && <Badge variant={e.badge} />}
          <DateBadge iso={e.startsAt} />
          <h1 className={s.title}>{e.title}</h1>
          <p className={s.venue}>@ {e.venue}</p>
        </div>
      </div>

      <div className={s.body}>
        {shared && <Alert tone="success">{shared}</Alert>}
        {canceled && (
          <div className={s.canceledBanner} role="status">
            <strong>Event is canceled</strong>
            <p className="muted" style={{ margin: '4px 0 0' }}>
              The host canceled this event. Passes for it no longer work.
            </p>
          </div>
        )}
        <dl className={s.facts}>
          <div className={s.fact}>
            <dt>
              <Icon name="calendar" size={20} label="When" />
            </dt>
            <dd>{formatWhen(e.startsAt, e.endsAt)}</dd>
          </div>
          <div className={s.fact}>
            <dt>
              <Icon name="pin" size={20} label="Where" />
            </dt>
            <dd>
              {e.venue}
              {e.address && (
                <>
                  <br />
                  <span className="muted">{e.address}</span>
                </>
              )}
            </dd>
          </div>
          <div className={s.fact}>
            <dt>
              <Icon name="group" size={20} label="Going" />
            </dt>
            <dd>
              {e.goingCount ?? 0} going · {e.priceCents === 0 ? 'Free' : `$${(e.priceCents / 100).toFixed(2)}`} ·{' '}
              {CATEGORY_LABELS[e.category]}
            </dd>
          </div>
        </dl>

        {e.tags.length > 0 && (
          <ul className={s.tags} aria-label="Tags">
            {e.tags.map((tag) => (
              <li key={tag} className={s.tag}>
                {tag}
              </li>
            ))}
          </ul>
        )}

        {e.description && <p className={s.desc}>{e.description}</p>}

        <div className={s.host}>
          <Avatar name={e.hostName ?? 'Host'} size={40} />
          <div>
            <div className="muted" style={{ fontSize: '0.8125rem' }}>
              Hosted by
            </div>
            <strong>{isHost ? 'You' : e.hostName}</strong>
          </div>
        </div>
      </div>

      <div className={s.cta}>
        {rsvp.isError && <Alert>{(rsvp.error as Error).message}</Alert>}
        {cancel.isError && <Alert>{(cancel.error as Error).message}</Alert>}
        {isHost ? (
          <>
            <div className={s.ctaRow}>
              <ButtonLink to={`/e/${e.id}/checkin`} variant="primary">
                <Icon name="scan" size={20} /> Guests
              </ButtonLink>
              {!canceled && (
                <ButtonLink to={`/e/${e.id}/edit`} variant="secondary">
                  <Icon name="edit" size={20} /> Edit
                </ButtonLink>
              )}
            </div>
            {!canceled && !over && (
              <Button variant="ghost" onClick={() => setConfirmCancel(true)}>
                Cancel event
              </Button>
            )}
          </>
        ) : canceled ? (
          <Button block tall disabled>
            Event is canceled
          </Button>
        ) : over ? (
          <Button block tall disabled>
            This event has ended
          </Button>
        ) : t && t.status !== 'removed' ? (
          <ButtonLink to={`/t/${t.id}`} block tall>
            <Icon name="ticket" size={20} /> View my pass
          </ButtonLink>
        ) : t?.status === 'removed' ? (
          <Button block tall disabled>
            The host removed you from this event
          </Button>
        ) : (
          <Button block tall onClick={getPass} disabled={rsvp.isPending}>
            {rsvp.isPending ? 'Getting your pass…' : e.priceCents === 0 ? 'Get a free pass' : 'Get a pass'}
          </Button>
        )}
      </div>

      <Sheet open={confirmCancel} onClose={() => setConfirmCancel(false)} label="Cancel event">
        <div className="stack">
          <h2 className="h2">Cancel {e.title}?</h2>
          <p className="muted" style={{ margin: 0 }}>
            Guests will see “Event is canceled” on their pass. No email is sent. This cannot be undone.
          </p>
          <Button
            variant="danger"
            block
            disabled={cancel.isPending}
            onClick={() => cancel.mutate(undefined, { onSuccess: () => setConfirmCancel(false) })}
          >
            {cancel.isPending ? 'Canceling…' : 'Yes, cancel event'}
          </Button>
          <Button variant="secondary" block onClick={() => setConfirmCancel(false)}>
            Keep event
          </Button>
        </div>
      </Sheet>
    </main>
  );
}
