import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../../data/client';
import { useCreateEvent, useEvent, useUpdateEvent } from '../../data/queries';
import { CATEGORY_LABELS, type Category, type EventInput, type GPEvent } from '../../data/types';
import { toLocalInput } from '../../lib/dates';
import { getCoarsePosition } from '../../lib/geo';
import { prepareImage } from '../../lib/image';
import { Alert, BackBar, Button, ErrorState, Field, Loading, Select, TextArea } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { useAuth } from '../../app/AuthProvider';
import s from './events.module.css';

interface FormState {
  title: string;
  venue: string;
  address: string;
  startsAt: string;
  endsAt: string;
  category: Category;
  tags: string;
  description: string;
  imageUrl: string | null;
  limited: boolean;
  lat: number | null;
  lng: number | null;
}

function defaults(): FormState {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(19, 0, 0, 0);
  const end = new Date(d.getTime() + 3 * 3600_000);
  return {
    title: '',
    venue: '',
    address: '',
    startsAt: toLocalInput(d.toISOString()),
    endsAt: toLocalInput(end.toISOString()),
    category: 'community',
    tags: '',
    description: '',
    imageUrl: null,
    limited: false,
    lat: null,
    lng: null,
  };
}

function fromEvent(e: GPEvent): FormState {
  return {
    title: e.title,
    venue: e.venue,
    address: e.address,
    startsAt: toLocalInput(e.startsAt),
    endsAt: e.endsAt ? toLocalInput(e.endsAt) : '',
    category: e.category,
    tags: e.tags.join(', '),
    description: e.description,
    imageUrl: e.imageUrl,
    limited: e.badge === 'limited',
    lat: e.lat,
    lng: e.lng,
  };
}

function toInput(f: FormState): EventInput {
  return {
    title: f.title,
    venue: f.venue,
    address: f.address.trim(),
    lat: f.lat,
    lng: f.lng,
    startsAt: new Date(f.startsAt).toISOString(),
    endsAt: f.endsAt ? new Date(f.endsAt).toISOString() : null,
    imageUrl: f.imageUrl,
    tags: f.tags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 8),
    description: f.description.trim(),
    category: f.category,
    visibility: 'public',
    badge: f.limited ? 'limited' : null,
  };
}

/** Create (public first) and host-only edit (PRD: Event management). */
export function EventForm() {
  const { id } = useParams();
  const editing = !!id;
  const existing = useEvent(id ?? '');
  const { session } = useAuth();
  if (editing) {
    if (existing.isPending)
      return (
        <main>
          <BackBar title="Edit event" />
          <div style={{ padding: 20 }}>
            <Loading />
          </div>
        </main>
      );
    if (existing.isError) return <ErrorState error={existing.error} />;
    if (existing.data.hostId !== session?.userId)
      return (
        <main>
          <BackBar title="Edit event" />
          <ErrorState error={new Error('Only the host can edit this event.')} />
        </main>
      );
    return <Form initial={fromEvent(existing.data)} eventId={existing.data.id} />;
  }
  return <Form initial={defaults()} />;
}

function Form({ initial, eventId }: { initial: FormState; eventId?: string }) {
  const nav = useNavigate();
  const [f, setF] = useState<FormState>(initial);
  const [error, setError] = useState<string | null>(null);
  const [imgBusy, setImgBusy] = useState(false);
  const [locNote, setLocNote] = useState<string | null>(null);
  const create = useCreateEvent();
  const update = useUpdateEvent(eventId ?? '');
  const busy = create.isPending || update.isPending || imgBusy;

  const set =
    <K extends keyof FormState>(k: K) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setF((prev) => ({ ...prev, [k]: e.target.value }));

  async function pickImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setImgBusy(true);
    try {
      const blob = await prepareImage(file);
      const url = await api.uploadImage(blob);
      setF((prev) => ({ ...prev, imageUrl: url }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That image could not be used.');
    } finally {
      setImgBusy(false);
    }
  }

  async function pinLocation() {
    setLocNote(null);
    try {
      const p = await getCoarsePosition();
      setF((prev) => ({ ...prev, lat: p.lat, lng: p.lng }));
      setLocNote('Pinned near your current position so people nearby can find it.');
    } catch (err) {
      setLocNote(err instanceof Error ? err.message : 'Location unavailable.');
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!f.title.trim()) return setError('Give your event a name.');
    if (!f.venue.trim()) return setError('Add where it is happening.');
    if (!f.startsAt) return setError('Pick a start date and time.');
    try {
      const input = toInput(f);
      const saved = eventId ? await update.mutateAsync(input) : await create.mutateAsync(input);
      nav(`/e/${saved.id}`, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the event.');
    }
  }

  return (
    <main>
      <BackBar title={eventId ? 'Edit event' : 'Host an event'} />
      <form className={s.form} onSubmit={submit} noValidate>
        {error && <Alert>{error}</Alert>}

        <label className={s.imagePick}>
          {f.imageUrl && <img src={f.imageUrl} alt="Event cover preview" />}
          <span style={{ position: 'relative', display: 'grid', placeItems: 'center', gap: 6, textAlign: 'center', padding: 12, background: f.imageUrl ? 'rgba(0,0,0,.55)' : 'none', borderRadius: 8 }}>
            <Icon name="add" size={28} />
            {imgBusy ? 'Processing…' : f.imageUrl ? 'Change cover image' : 'Add a cover image (up to 10MB)'}
          </span>
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={pickImage} aria-label="Cover image" />
        </label>
        <p className="muted" style={{ margin: '-12px 0 0', fontSize: '0.8125rem' }}>
          Photo location data is removed before upload.
        </p>

        <Field label="Event name" value={f.title} onChange={set('title')} maxLength={120} required />
        <Field label="Venue" hint="Shown on the pass, e.g. 915 Dupont" value={f.venue} onChange={set('venue')} maxLength={120} required />
        <Field label="Address" autoComplete="street-address" value={f.address} onChange={set('address')} />
        <div>
          <Button type="button" variant="secondary" onClick={pinLocation}>
            <Icon name="pin" size={20} /> {f.lat !== null ? 'Update map pin' : 'Pin to my current location'}
          </Button>
          {locNote && (
            <p className="muted" style={{ margin: '8px 0 0', fontSize: '0.8125rem' }} role="status">
              {locNote}
            </p>
          )}
          {f.lat === null && !locNote && (
            <p className="muted" style={{ margin: '8px 0 0', fontSize: '0.8125rem' }}>
              Optional. Pinned events show up in Nearby.
            </p>
          )}
        </div>

        <div className={s.row2}>
          <Field label="Starts" type="datetime-local" value={f.startsAt} onChange={set('startsAt')} required />
          <Field label="Ends" type="datetime-local" value={f.endsAt} onChange={set('endsAt')} />
        </div>

        <Select label="Category" value={f.category} onChange={set('category')}>
          {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
        <Field label="Tags" hint="Comma separated, e.g. Jazz, Neo-soul, Disco" value={f.tags} onChange={set('tags')} />
        <TextArea label="Description" value={f.description} onChange={set('description')} maxLength={4000} />

        <fieldset className={s.fieldset}>
          <legend className={s.legend}>Who can see it</legend>
          <label className={s.radio}>
            <input type="radio" name="visibility" checked readOnly />
            <span>
              <strong>Public</strong>
              <br />
              <span className="muted">Anyone can find it and get a free pass.</span>
            </span>
          </label>
          <label className={`${s.radio} ${s.radioDisabled}`}>
            <input type="radio" name="visibility" disabled />
            <span>
              <strong>Private with Guestcode</strong>
              <br />
              <span className="muted">Coming soon.</span>
            </span>
          </label>
        </fieldset>

        <label className={s.check}>
          <input type="checkbox" checked={f.limited} onChange={(e) => setF({ ...f, limited: e.target.checked })} />
          <span>
            <strong>Show “Limited offer” badge</strong>
            <br />
            <span className="muted">For small rooms or first-come spots.</span>
          </span>
        </label>

        <Button type="submit" block tall disabled={busy}>
          {busy ? 'Saving…' : eventId ? 'Save changes' : 'Publish event'}
        </Button>
      </form>
    </main>
  );
}
