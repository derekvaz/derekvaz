import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../../data/client';
import { useNearby, useSearch, useUpcoming } from '../../data/queries';
import { formatDistance, getCoarsePosition, NEARBY_RADIUS_MILES } from '../../lib/geo';
import { EventRow } from '../../components/cards';
import { Button, EmptyState, ErrorState, Loading, Section } from '../../components/ui';
import { Icon } from '../../components/Icon';
import h from './home.module.css';

function useDebounced<T>(value: T, ms = 250) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** Search with results + no-results state, and Nearby (50-mile radius) entry (PRD: Event discovery). */
export function Search() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  const query = useDebounced(q.trim());
  const results = useSearch(query);
  const upcoming = useUpcoming();

  const [pos, setPos] = useState<{ lat: number; lng: number } | null>(null);
  const [locError, setLocError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const nearby = useNearby(pos, NEARBY_RADIUS_MILES);
  const showNearby = params.get('nearby') === '1';

  useEffect(() => {
    if (query.length > 1) {
      setParams((p) => {
        p.set('q', query);
        return p;
      }, { replace: true });
      void api.track('search', { length: query.length });
    }
  }, [query, setParams]);

  async function locate() {
    setLocError(null);
    setLocating(true);
    try {
      setPos(await getCoarsePosition());
      void api.track('nearby_opened');
    } catch (e) {
      setLocError(e instanceof Error ? e.message : 'Location unavailable.');
    } finally {
      setLocating(false);
    }
  }

  useEffect(() => {
    if (showNearby && !pos && !locating && !locError) void locate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showNearby]);

  const searching = query.length > 1;

  return (
    <main className="page">
      <h1 className="h1" style={{ margin: 'var(--space-2) 0 var(--space-4)' }}>
        Search
      </h1>
      <form role="search" className={h.searchBox} onSubmit={(e) => e.preventDefault()}>
        <span className={h.searchIcon}>
          <Icon name="search" size={20} />
        </span>
        <label htmlFor="q" className="visually-hidden">
          Search events, places and hosts
        </label>
        <input
          id="q"
          className={h.searchInput}
          type="search"
          placeholder="Events, places, hosts…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          autoComplete="off"
          enterKeyHint="search"
        />
      </form>

      <div className="stack" style={{ marginTop: 'var(--space-5)', gap: 'var(--space-6)' }}>
        {searching ? (
          results.isPending ? (
            <Loading label="Searching" />
          ) : results.isError ? (
            <ErrorState error={results.error} onRetry={() => results.refetch()} />
          ) : results.data.length === 0 ? (
            <EmptyState
              icon="search"
              title={`No results for “${query}”`}
              body="Check the spelling, try a broader word like “music” or “market”, or look at what is happening nearby."
            />
          ) : (
            <Section title={`${results.data.length} result${results.data.length === 1 ? '' : 's'}`}>
              <ul className={h.list}>
                {results.data.map((e) => (
                  <li key={e.id}>
                    <EventRow event={e} />
                  </li>
                ))}
              </ul>
            </Section>
          )
        ) : (
          <>
            {!pos && (
              <button type="button" className={h.nearbyCard} onClick={locate} disabled={locating}>
                <Icon name="near" size={32} />
                <div>
                  <strong>{locating ? 'Finding events near you…' : 'Nearby'}</strong>
                  <span>Events within {NEARBY_RADIUS_MILES} miles. Your location is rounded and never saved.</span>
                </div>
              </button>
            )}
            {locError && (
              <EmptyState icon="pin" title="Location is off" body={locError} action={<Button variant="secondary" onClick={locate}>Try again</Button>} />
            )}
            {pos &&
              (nearby.isPending ? (
                <Loading label="Finding events nearby" />
              ) : nearby.isError ? (
                <ErrorState error={nearby.error} onRetry={() => nearby.refetch()} />
              ) : nearby.data.length === 0 ? (
                <EmptyState icon="near" title={`Nothing within ${NEARBY_RADIUS_MILES} miles yet`} body="Be the first to host something around here." />
              ) : (
                <Section title={`Nearby · within ${NEARBY_RADIUS_MILES} miles`}>
                  <ul className={h.list}>
                    {nearby.data.map((e) => (
                      <li key={e.id}>
                        <EventRow event={e} color="green" aside={formatDistance(e.distanceMiles)} />
                      </li>
                    ))}
                  </ul>
                </Section>
              ))}
            {!pos && upcoming.data && upcoming.data.length > 0 && (
              <Section title="Coming up">
                <ul className={h.list}>
                  {upcoming.data.slice(0, 6).map((e) => (
                    <li key={e.id}>
                      <EventRow event={e} />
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
