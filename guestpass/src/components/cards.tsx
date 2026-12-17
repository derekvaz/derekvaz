import { Link } from 'react-router-dom';
import type { CSSProperties, ReactNode } from 'react';
import { dayOfMonth, monthShort, formatWhen } from '../lib/dates';
import type { BadgeVariant, GPEvent } from '../data/types';
import s from './cards.module.css';

export type CardColor = 'auburn' | 'blue' | 'green';
const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

export function Badge({ variant }: { variant: BadgeVariant | 'canceled' }) {
  const label = variant === 'limited' ? 'Limited offer' : variant === 'invite' ? 'Invite to unlock' : 'Canceled';
  return <span className={cx(s.badge, s[variant])}>{label}</span>;
}

export function DateBadge({ iso }: { iso: string }) {
  const d = new Date(iso);
  return (
    <time className={s.date} dateTime={iso}>
      <span className="visually-hidden">{d.toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}</span>
      <span className={s.dateMonth} aria-hidden>
        {monthShort(iso)}
      </span>
      <span className={s.dateDay} aria-hidden>
        {dayOfMonth(iso)}
      </span>
    </time>
  );
}

function Media({ src }: { src: string | null }) {
  return (
    <div className={s.media} aria-hidden>
      {src ? <img src={src} alt="" loading="lazy" decoding="async" /> : <div className={s.fallbackMedia} />}
    </div>
  );
}

function tagLine(e: GPEvent, max = 4) {
  return e.tags.slice(0, max).join(', ');
}

function topBadge(e: GPEvent) {
  if (e.status === 'canceled') return <Badge variant="canceled" />;
  return e.badge ? <Badge variant={e.badge} /> : <span />;
}

interface CardProps {
  event: GPEvent;
  to?: string;
  style?: CSSProperties;
  className?: string;
}

/** Extra context for screen readers; the visible text stays the start of the link's name. */
function SrWhen({ e }: { e: GPEvent }) {
  return <span className="visually-hidden">, {formatWhen(e.startsAt, e.endsAt)}{e.status === 'canceled' ? '. Event is canceled' : ''}</span>;
}

/** Large card (Figma 334:204): hero of the Home carousel. */
export function LargeCard({ event: e, to, style, className }: CardProps) {
  return (
    <Link to={to ?? `/e/${e.id}`} className={cx(s.card, s.large, s.auburn, e.status === 'canceled' && s.isCanceled, className)} style={style}>
      <Media src={e.imageUrl} />
      {topBadge(e)}
      <div className={s.info}>
        <DateBadge iso={e.startsAt} />
        <div className={s.details}>
          <p className={s.title}>{e.title}</p>
          <p className={s.venue}>@ {e.venue}</p>
          <SrWhen e={e} />
        </div>
        {e.tags.length > 0 && <p className={s.tags}>{e.tags[0]}{e.tags.length > 1 ? ` — ${e.tags.slice(1, 4).join(', ')}` : ''}</p>}
      </div>
    </Link>
  );
}

/** Small card (Figma 334:203): "More like this" rail. */
export function SmallCard({ event: e, to, style, className }: CardProps) {
  return (
    <Link to={to ?? `/e/${e.id}`} className={cx(s.card, s.small, s.blue, e.status === 'canceled' && s.isCanceled, className)} style={style}>
      <Media src={e.imageUrl} />
      {topBadge(e)}
      <div className={s.info}>
        <DateBadge iso={e.startsAt} />
        <div className={s.details}>
          <p className={s.title}>{e.title}</p>
          <p className={s.venue}>@ {e.venue}</p>
          <SrWhen e={e} />
        </div>
        {e.tags.length > 0 && <p className={s.tags}>{tagLine(e, 3)}</p>}
      </div>
    </Link>
  );
}

/** Micro card (Figma 334:202): solid color category rails. */
export function MicroCard({ event: e, to, color = 'auburn', style, className }: CardProps & { color?: CardColor }) {
  return (
    <Link to={to ?? `/e/${e.id}`} className={cx(s.card, s.micro, s[color], e.status === 'canceled' && s.isCanceled, className)} style={style}>
      <div className={s.left}>
        <DateBadge iso={e.startsAt} />
        <div className={s.details}>
          <p className={s.title}>{e.title}</p>
          <p className={s.venue}>@ {e.venue}</p>
          <SrWhen e={e} />
        </div>
      </div>
      <div className={s.right}>
        {topBadge(e)}
        {e.tags.length > 0 && <p className={s.tags}>{tagLine(e, 3)}</p>}
      </div>
    </Link>
  );
}

/** Compact list row for search results, Nearby and My Passes. */
export function EventRow({
  event: e,
  to,
  aside,
  color = 'auburn',
}: {
  event: GPEvent;
  to?: string;
  aside?: ReactNode;
  color?: CardColor;
}) {
  return (
    <Link to={to ?? `/e/${e.id}`} className={cx(s.row, s[color])}>
      <div className={s.rowThumb} aria-hidden>
        {e.imageUrl ? <img src={e.imageUrl} alt="" loading="lazy" /> : <DateBadge iso={e.startsAt} />}
      </div>
      <div className={s.rowBody}>
        <p className={s.rowTitle}>
          {e.title}
          {e.status === 'canceled' && <span className="visually-hidden">. Event is canceled</span>}
        </p>
        <p className={cx(s.rowMeta, 'mono')}>@ {e.venue}</p>
        <p className={s.rowMeta}>{formatWhen(e.startsAt, e.endsAt)}</p>
      </div>
      {(aside || e.status === 'canceled') && <div className={s.rowAside}>{e.status === 'canceled' ? <Badge variant="canceled" /> : aside}</div>}
    </Link>
  );
}
