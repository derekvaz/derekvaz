import { useState } from 'react';
import { useAuth } from '../../app/AuthProvider';
import { useHosted, useMyTickets } from '../../data/queries';
import { isPast } from '../../lib/dates';
import { EventRow } from '../../components/cards';
import { ButtonLink, Chips, EmptyState, ErrorState, Loading, Section } from '../../components/ui';
import h from '../explore/home.module.css';

type Tab = 'going' | 'hosting';
const DISMISSED_KEY = 'guestpass.dismissedCanceled';

function useDismissed() {
  const [ids, setIds] = useState<string[]>(() => JSON.parse(localStorage.getItem(DISMISSED_KEY) ?? '[]'));
  const dismiss = (id: string) => {
    const next = [...ids, id];
    setIds(next);
    localStorage.setItem(DISMISSED_KEY, JSON.stringify(next));
  };
  return { ids, dismiss };
}

/** "My events" feed: Going and Hosting, soonest first (Notion MVP step 6). */
export function Passes() {
  const { session } = useAuth();
  const [tab, setTab] = useState<Tab>('going');
  const tickets = useMyTickets();
  const hosted = useHosted(session?.userId);
  const { ids: dismissed, dismiss } = useDismissed();

  const going = (tickets.data ?? []).filter((t) => !dismissed.includes(t.eventId));
  const upcomingGoing = going.filter((t) => !isPast(t.event.startsAt, t.event.endsAt));
  const pastGoing = going.filter((t) => isPast(t.event.startsAt, t.event.endsAt));
  const hostedUpcoming = (hosted.data ?? []).filter((e) => !isPast(e.startsAt, e.endsAt));
  const hostedPast = (hosted.data ?? []).filter((e) => isPast(e.startsAt, e.endsAt));

  return (
    <main className="page">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: 'var(--space-2) 0 var(--space-4)' }}>
        <h1 className="h1">Passes</h1>
        <ButtonLink to="/create" variant="secondary">
          + Host
        </ButtonLink>
      </div>
      <Chips<Tab>
        label="Show"
        options={[
          { value: 'going', label: 'Going' },
          { value: 'hosting', label: 'Hosting' },
        ]}
        value={tab}
        onChange={setTab}
      />
      <div className="stack" style={{ marginTop: 'var(--space-5)', gap: 'var(--space-6)' }}>
        {tab === 'going' ? (
          tickets.isPending ? (
            <Loading label="Loading your passes" />
          ) : tickets.isError ? (
            <ErrorState error={tickets.error} onRetry={() => tickets.refetch()} />
          ) : going.length === 0 ? (
            <EmptyState
              icon="ticket"
              title="No passes yet"
              body="When you get a pass for an event it shows up here, with the QR code for the door."
              action={<ButtonLink to="/home">Browse events</ButtonLink>}
            />
          ) : (
            <>
              {upcomingGoing.length > 0 && (
                <Section title="Coming up">
                  <ul className={h.list}>
                    {upcomingGoing.map((t) => (
                      <li key={t.id} style={{ position: 'relative' }}>
                        <EventRow
                          event={t.event}
                          to={t.event.status === 'canceled' ? `/e/${t.event.id}` : `/t/${t.id}`}
                          aside={t.status === 'checked_in' ? 'Checked in' : 'Pass'}
                        />
                        {t.event.status === 'canceled' && (
                          <button type="button" onClick={() => dismiss(t.eventId)} style={dismissStyle}>
                            Remove
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                </Section>
              )}
              {pastGoing.length > 0 && (
                <Section title="Past">
                  <ul className={h.list}>
                    {pastGoing.map((t) => (
                      <li key={t.id}>
                        <EventRow event={t.event} to={`/t/${t.id}`} color="blue" />
                      </li>
                    ))}
                  </ul>
                </Section>
              )}
            </>
          )
        ) : hosted.isPending ? (
          <Loading label="Loading your events" />
        ) : hosted.isError ? (
          <ErrorState error={hosted.error} onRetry={() => hosted.refetch()} />
        ) : (hosted.data ?? []).length === 0 ? (
          <EmptyState
            icon="add"
            title="You are not hosting anything yet"
            body="Make an event card in a minute. Share the link anywhere."
            action={<ButtonLink to="/create">Host an event</ButtonLink>}
          />
        ) : (
          <>
            {hostedUpcoming.length > 0 && (
              <Section title="Upcoming">
                <ul className={h.list}>
                  {hostedUpcoming.map((e) => (
                    <li key={e.id}>
                      <EventRow event={e} color="green" aside={`${e.goingCount ?? 0} going`} />
                    </li>
                  ))}
                </ul>
              </Section>
            )}
            {hostedPast.length > 0 && (
              <Section title="Past">
                <ul className={h.list}>
                  {hostedPast.map((e) => (
                    <li key={e.id}>
                      <EventRow event={e} color="blue" aside={`${e.goingCount ?? 0} went`} />
                    </li>
                  ))}
                </ul>
              </Section>
            )}
          </>
        )}
      </div>
    </main>
  );
}

const dismissStyle: React.CSSProperties = {
  position: 'absolute',
  right: 12,
  bottom: 10,
  background: 'none',
  border: 0,
  color: '#fff',
  fontWeight: 600,
  textDecoration: 'underline',
  minHeight: 32,
  cursor: 'pointer',
};
