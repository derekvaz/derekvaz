import {
  Children,
  forwardRef,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Icon } from './Icon';
import type { IconName } from './icons.generated';
import u from './ui.module.css';

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

export function Button({
  variant = 'primary',
  block,
  tall,
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; block?: boolean; tall?: boolean }) {
  return <button className={cx(u.btn, u[variant], block && u.block, tall && u.tall, className)} {...rest} />;
}

export function ButtonLink({
  to,
  variant = 'primary',
  block,
  tall,
  children,
}: {
  to: string;
  variant?: Variant;
  block?: boolean;
  tall?: boolean;
  children: ReactNode;
}) {
  return (
    <Link to={to} className={cx(u.btn, u[variant], block && u.block, tall && u.tall)}>
      {children}
    </Link>
  );
}

export function IconButton({
  icon,
  label,
  filled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon: IconName; label: string; filled?: boolean }) {
  return (
    <button type="button" className={cx(u.iconBtn, filled && u.iconBtnFilled)} aria-label={label} {...rest}>
      <Icon name={icon} />
    </button>
  );
}

interface FieldShell {
  label: string;
  hint?: string;
  error?: string | null;
}

export const Field = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & FieldShell>(
  function Field({ label, hint, error, id, ...rest }, ref) {
    const auto = useId();
    const fid = id ?? auto;
    return (
      <div className={u.field}>
        <label className={u.label} htmlFor={fid}>
          {label}
        </label>
        <input
          ref={ref}
          id={fid}
          className={u.input}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${fid}-err` : hint ? `${fid}-hint` : undefined}
          {...rest}
        />
        {hint && !error && (
          <span id={`${fid}-hint`} className={u.hint}>
            {hint}
          </span>
        )}
        {error && (
          <p id={`${fid}-err`} className={u.error}>
            {error}
          </p>
        )}
      </div>
    );
  },
);

export function TextArea({ label, hint, error, id, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & FieldShell) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <div className={u.field}>
      <label className={u.label} htmlFor={fid}>
        {label}
      </label>
      <textarea id={fid} className={u.input} aria-invalid={error ? true : undefined} {...rest} />
      {hint && <span className={u.hint}>{hint}</span>}
      {error && <p className={u.error}>{error}</p>}
    </div>
  );
}

export function Select({
  label,
  hint,
  id,
  children,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement> & FieldShell & { children: ReactNode }) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <div className={u.field}>
      <label className={u.label} htmlFor={fid}>
        {label}
      </label>
      <select id={fid} className={u.input} {...rest}>
        {children}
      </select>
      {hint && <span className={u.hint}>{hint}</span>}
    </div>
  );
}

export function Alert({ children, tone = 'error' }: { children: ReactNode; tone?: 'error' | 'success' }) {
  return (
    <p role={tone === 'error' ? 'alert' : 'status'} className={tone === 'error' ? u.alert : u.notice}>
      {children}
    </p>
  );
}

export function EmptyState({
  icon = 'events',
  title,
  body,
  action,
}: {
  icon?: IconName;
  title: string;
  body?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className={u.state}>
      <div className={u.stateIcon}>
        <Icon name={icon} size={28} />
      </div>
      <p className={u.stateTitle}>{title}</p>
      {body && <p className={u.stateBody}>{body}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message = error instanceof Error ? error.message : 'Something went wrong.';
  return (
    <div className={u.state} role="alert">
      <div className={u.stateIcon}>
        <Icon name="close" size={28} />
      </div>
      <p className={u.stateTitle}>We hit a snag</p>
      <p className={u.stateBody}>{message}</p>
      {onRetry && (
        <Button variant="secondary" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function Skeleton({ width, height, style }: { width: number | string; height: number | string; style?: React.CSSProperties }) {
  return <div className={u.skeleton} style={{ width, height, flexShrink: 0, ...style }} aria-hidden />;
}

export function Loading({ label = 'Loading' }: { label?: string }) {
  return (
    <div role="status" aria-live="polite" style={{ display: 'grid', gap: 12 }}>
      <span className="visually-hidden">{label}…</span>
      <Skeleton width="100%" height={180} />
      <Skeleton width="60%" height={20} />
      <Skeleton width="40%" height={16} />
    </div>
  );
}

/** Horizontal scroll-snap rail. With `dots`, shows the Figma pager under the rail. */
export function Rail({ children, large, dots, label }: { children: ReactNode; large?: boolean; dots?: boolean; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const count = Children.count(children);

  useEffect(() => {
    const el = ref.current;
    if (!el || !dots) return;
    const onScroll = () => {
      const first = el.firstElementChild as HTMLElement | null;
      const w = first ? first.offsetWidth + 16 : el.clientWidth;
      setActive(Math.min(count - 1, Math.round(el.scrollLeft / w)));
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, [dots, count]);

  return (
    <div>
      <div ref={ref} className={cx(u.rail, large && u.railLarge)} role="list" aria-label={label}>
        {Children.map(children, (c) => (
          <div role="listitem" style={{ display: 'contents' }}>
            {c}
          </div>
        ))}
      </div>
      {dots && count > 1 && (
        <div className={u.dots} aria-hidden>
          {Array.from({ length: Math.min(count, 8) }, (_, i) => (
            <span key={i} className={cx(u.dot, i === active && u.dotActive)} />
          ))}
        </div>
      )}
    </div>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section className={u.section} aria-labelledby={id}>
      <h2 id={id} className={u.sectionTitle}>
        {title}
      </h2>
      {children}
    </section>
  );
}

export function Chips<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: string }[];
  value: T | null;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className={u.chips} role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" className={u.chip} aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Avatar({ name, src, size = 32 }: { name: string; src?: string | null; size?: number }) {
  const initials = name
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join('');
  return (
    <span
      className={u.avatar}
      style={{ width: size, height: size, fontSize: size * 0.4 }}
      data-initials={src ? undefined : initials}
      aria-hidden
    >
      {src && <img src={src} alt="" />}
    </span>
  );
}

export function TabBar() {
  return (
    <nav className={u.tabbar} aria-label="Primary">
      <div className={u.tabs}>
        <NavLink to="/home" className={({ isActive }) => cx(u.tab, isActive && u.tabActive)}>
          <Icon name="home" />
          Browse
        </NavLink>
        <NavLink to="/passes" className={({ isActive }) => cx(u.tab, isActive && u.tabActive)}>
          <Icon name="events" />
          Passes
        </NavLink>
      </div>
      <NavLink to="/search" className={({ isActive }) => cx(u.searchTab, isActive && u.searchTabActive)} aria-label="Search">
        <Icon name="search" />
      </NavLink>
    </nav>
  );
}

/** `overMedia`: the bar floats over a photo, so it gets a dark scrim in place of the page-coloured fade. */
export function BackBar({ title, right, overMedia }: { title?: string; right?: ReactNode; overMedia?: boolean }) {
  const nav = useNavigate();
  return (
    <header className={cx(u.backBar, overMedia && u.backBarMedia)}>
      <button
        type="button"
        className={cx(u.iconBtn, u.iconBtnFilled)}
        aria-label="Back"
        onClick={() => (window.history.length > 1 ? nav(-1) : nav('/home'))}
      >
        <Icon name="back" size={20} />
      </button>
      {title ? <span className={u.backTitle}>{title}</span> : <span />}
      <div style={{ minWidth: 44, display: 'flex', justifyContent: 'flex-end', gap: 8 }}>{right}</div>
    </header>
  );
}

export function Sheet({ open, onClose, label, children }: { open: boolean; onClose: () => void; label: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      prev?.focus();
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <>
      <button className={u.backdrop} aria-label="Close" onClick={onClose} tabIndex={-1} />
      <div ref={ref} className={u.sheet} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1}>
        <div className={u.grabber} aria-hidden />
        {children}
      </div>
    </>
  );
}

export function MenuItem({ icon, children, to, onClick }: { icon: IconName; children: ReactNode; to?: string; onClick?: () => void }) {
  if (to)
    return (
      <Link to={to} className={u.menuItem} onClick={onClick}>
        <Icon name={icon} />
        {children}
      </Link>
    );
  return (
    <button type="button" className={u.menuItem} onClick={onClick}>
      <Icon name={icon} />
      {children}
    </button>
  );
}

export const ui = u;
