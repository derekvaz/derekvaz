import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../../data/client';
import { useEventsInRange, useProfile, useUpcoming } from '../../data/queries';
import { CATEGORY_LABELS, type Category, type GPEvent } from '../../data/types';
import { rangeFor, rangeForDay, type DateFilter } from '../../lib/dates';
import { LargeCard, MicroCard, SmallCard, type CardColor } from '../../components/cards';
import { Avatar, Chips, EmptyState, ErrorState, MenuItem, Rail, Section, Sheet, Skeleton, ButtonLink, ui } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { LogoMark } from '../../components/Logo';
import { useAuth } from '../../app/AuthProvider';
import h from './home.module.css';

const FILTERS: { value: DateFilter; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'tomorrow', label: 'Tomorrow' },
  { value: 'weekend', label: 'Weekend' },
];

const RAIL_COLORS: CardColor[] = ['auburn', 'blue', 'green'];

/** Figma "Home v3" (301:868). */
export function Home() {
  const { session } = useAuth();
  const profile = useProfile(session?.userId);
  const [filter, setFilter] = useState<DateFilter | null>('today');
  const [day, setDay] = useState<string>('');
  const [menu, setMenu] = useState(false);
  const dateInput = useRef<HTMLInputElement>(null);
  const nav = useNavigate();

  const range = useMemo(() => (day ? rangeForDay(new Date(`${day}T00:00`)) : rangeFor(filter ?? 'today')), [filter, day]);
  const key = day || filter || 'today';
  const featured = useEventsInRange(key, range);
  const upcoming = useUpcoming();

  useEffect(() => {
    void api.track('app_open');
  }, []);

  const featuredIds = new Set((featured.data ?? []).map((e) => e.id));
  const more = (upcoming.data ?? []).filter((e) => !featuredIds.has(e.id) && e.imageUrl).slice(0, 8);
  const moreFallback = more.length ? more : (upcoming.data ?? []).filter((e) => !featuredIds.has(e.id)).slice(0, 8);

  const byCategory = useMemo(() => {
    const m = new Map<Category, GPEvent[]>();
    for (const e of upcoming.data ?? []) m.set(e.category, [...(m.get(e.category) ?? []), e]);
    return [...m.entries()].filter(([, list]) => list.length > 0);
  }, [upcoming.data]);

  const dayLabel = day ? new Date(`${day}T00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) : null;

  return (
    <main className="page">
      <header className={ui.topbar}>
        <button type="button" className={ui.iconBtn} aria-label="Menu" onClick={() => setMenu(true)}>
          <Icon name="menu" />
        </button>
        <Link to="/home" className={ui.topbarCenter} aria-label="Guestpass home">
          <LogoMark height={40} tone="dark" />
        </Link>
        <Link to="/profile" className={ui.topbarRight} aria-label="Your profile">
          <Avatar name={profile.data?.displayName ?? '?'} src={profile.data?.avatarUrl} size={32} />
        </Link>
      </header>

      <div className={h.filters}>
        <Chips
          label="When"
          options={FILTERS}
          value={day ? null : filter}
          onChange={(v) => {
            setDay('');
            setFilter(v);
          }}
        />
        <div className={h.calendar}>
          <button
            type="button"
            className={`${ui.iconBtn} ${ui.iconBtnFilled}`}
            aria-label={dayLabel ? `Showing ${dayLabel}. Pick another date` : 'Pick a date'}
            aria-pressed={!!day}
            onClick={() => {
              const el = dateInput.current;
              if (!el) return;
              if ('showPicker' in el) {
                try {
                  el.showPicker();
                  return;
                } catch {
                  /* fall back to focus */
                }
              }
              el.focus();
            }}
          >
            <Icon name="calendar" />
          </button>
          <input
            ref={dateInput}
            type="date"
            className={h.dateInput}
            aria-label="Pick a date"
            value={day}
            min={new Date().toISOString().slice(0, 10)}
            onChange={(e) => setDay(e.target.value)}
          />
        </div>
      </div>
      {dayLabel && (
        <p className={h.dayNote}>
          Showing {dayLabel}.{' '}
          <button type="button" className={h.linkBtn} onClick={() => setDay('')}>
            Clear
          </button>
        </p>
      )}

      <div className={h.featured}>
        {featured.isPending ? (
          <Skeleton width="min(348px, calc(100vw - 45px))" height={427} style={{ borderRadius: 20 }} />
        ) : featured.isError ? (
          <ErrorState error={featured.error} onRetry={() => featured.refetch()} />
        ) : featured.data.length === 0 ? (
          <EmptyState
            icon="calendar"
            title={`Nothing listed for ${dayLabel ?? FILTERS.find((f) => f.value === filter)?.label.toLowerCase()} yet`}
            body="Try another day, or be the one who gets people out."
            action={
              <ButtonLink to="/create" variant="secondary">
                Host an event
              </ButtonLink>
            }
          />
        ) : (
          <Rail large dots label="Featured events">
            {featured.data.map((e, i) => (
              <LargeCard key={e.id} event={e} className="enter" style={{ animationDelay: `${i * 60}ms` }} />
            ))}
          </Rail>
        )}
      </div>

      <div className={h.rails}>
        {moreFallback.length > 0 && (
          <Section title="More like this">
            <Rail label="More like this">
              {moreFallback.map((e) => (
                <SmallCard key={e.id} event={e} />
              ))}
            </Rail>
          </Section>
        )}
        {upcoming.isPending && <Skeleton width="100%" height={158} />}
        {byCategory.map(([cat, list], i) => (
          <Section key={cat} title={CATEGORY_LABELS[cat]}>
            <Rail label={CATEGORY_LABELS[cat]}>
              {list.map((e) => (
                <MicroCard key={e.id} event={e} color={RAIL_COLORS[i % RAIL_COLORS.length]} />
              ))}
            </Rail>
          </Section>
        ))}
      </div>

      <Sheet open={menu} onClose={() => setMenu(false)} label="Menu">
        <MenuItem icon="add" to="/create" onClick={() => setMenu(false)}>
          Host an event
        </MenuItem>
        <MenuItem icon="ticket" to="/passes" onClick={() => setMenu(false)}>
          My passes
        </MenuItem>
        <MenuItem icon="near" to="/search?nearby=1" onClick={() => setMenu(false)}>
          Nearby
        </MenuItem>
        <MenuItem icon="person" to="/profile" onClick={() => setMenu(false)}>
          Profile & privacy
        </MenuItem>
        <MenuItem
          icon="close"
          onClick={async () => {
            setMenu(false);
            await api.signOut();
            nav('/', { replace: true });
          }}
        >
          Sign out
        </MenuItem>
      </Sheet>
    </main>
  );
}
