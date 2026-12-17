import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import { useAttendees, useCheckIn, useEvent, useRemoveAttendee } from '../../data/queries';
import { formatCode, parseTicketInput } from '../../lib/codes';
import { Alert, Avatar, BackBar, Button, EmptyState, ErrorState, Field, Loading, Section, Sheet } from '../../components/ui';
import { Icon } from '../../components/Icon';
import type { Ticket } from '../../data/types';
import s from '../events/events.module.css';

interface BarcodeDetectorLike {
  detect(source: CanvasImageSource): Promise<{ rawValue: string }[]>;
}
declare global {
  interface Window {
    BarcodeDetector?: new (opts: { formats: string[] }) => BarcodeDetectorLike;
  }
}

/** Host tools: attendee list (with removal) and door check-in by QR or code. */
export function CheckIn() {
  const { id = '' } = useParams();
  const event = useEvent(id);
  const attendees = useAttendees(id);
  const checkIn = useCheckIn(id);
  const remove = useRemoveAttendee();
  const [code, setCode] = useState('');
  const [result, setResult] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [scanning, setScanning] = useState(false);
  const [toRemove, setToRemove] = useState<Ticket | null>(null);
  const canScan = typeof window !== 'undefined' && !!window.BarcodeDetector && !!navigator.mediaDevices?.getUserMedia;

  async function submitCode(raw: string) {
    const parsed = parseTicketInput(raw);
    if (!parsed) {
      setResult({ tone: 'error', text: 'That does not look like a Guestpass code.' });
      return;
    }
    try {
      const t = await checkIn.mutateAsync(parsed);
      setResult({ tone: 'success', text: `${t.holderName ?? 'Guest'} is checked in.` });
      setCode('');
    } catch (err) {
      setResult({ tone: 'error', text: err instanceof Error ? err.message : 'Check-in failed.' });
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void submitCode(code);
  }

  if (event.isPending || attendees.isPending)
    return (
      <main>
        <BackBar title="Guests" />
        <div style={{ padding: 20 }}>
          <Loading />
        </div>
      </main>
    );
  if (event.isError || attendees.isError)
    return (
      <main>
        <BackBar title="Guests" />
        <ErrorState error={event.error ?? attendees.error} />
      </main>
    );

  const list = attendees.data;
  const going = list.filter((t) => t.status !== 'removed').length;
  const inCount = list.filter((t) => t.status === 'checked_in').length;

  return (
    <main>
      <BackBar title={event.data.title} />
      <div className={s.form}>
        <div className={s.stats}>
          <div className={s.stat}>
            <strong>{going}</strong>
            <span>Going</span>
          </div>
          <div className={s.stat}>
            <strong>{inCount}</strong>
            <span>Checked in</span>
          </div>
          <div className={s.stat}>
            <strong>{going - inCount}</strong>
            <span>Still to come</span>
          </div>
        </div>

        <Section title="Check in">
          {result && <Alert tone={result.tone}>{result.text}</Alert>}
          {scanning && <Scanner onCode={(v) => { setScanning(false); void submitCode(v); }} onClose={() => setScanning(false)} />}
          {canScan && !scanning && (
            <Button variant="primary" block onClick={() => { setResult(null); setScanning(true); }}>
              <Icon name="scan" size={20} /> Scan a pass
            </Button>
          )}
          <form onSubmit={onSubmit} className="stack" noValidate>
            <Field
              label="Or enter the code on the pass"
              placeholder="XXXXX-XXXXX"
              autoCapitalize="characters"
              autoComplete="off"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
            <Button type="submit" variant="secondary" disabled={checkIn.isPending || !code.trim()}>
              {checkIn.isPending ? 'Checking…' : 'Check in'}
            </Button>
          </form>
        </Section>

        <Section title={`Guest list (${list.length})`}>
          {list.length === 0 ? (
            <EmptyState icon="group" title="No guests yet" body="Share your event link. Passes show up here as people get them." />
          ) : (
            <ul className="stack" style={{ listStyle: 'none', padding: 0, margin: 0, gap: 8 }}>
              {list.map((t) => (
                <li key={t.id} className={s.attendee}>
                  <Avatar name={t.holderName ?? 'Guest'} size={36} />
                  <div className={s.attendeeName}>
                    <div style={{ fontWeight: 600 }}>{t.holderName ?? 'Guest'}</div>
                    <div className="muted mono" style={{ fontSize: '0.75rem' }}>
                      {formatCode(t.code)}
                    </div>
                  </div>
                  <span className={`${s.status} ${t.status === 'checked_in' ? s.statusIn : t.status === 'removed' ? s.statusRemoved : ''}`}>
                    {t.status === 'checked_in' ? 'In' : t.status === 'removed' ? 'Removed' : 'Going'}
                  </span>
                  {t.status === 'valid' && (
                    <button
                      type="button"
                      aria-label={`Remove ${t.holderName ?? 'guest'}`}
                      onClick={() => setToRemove(t)}
                      style={{ background: 'none', border: 0, color: 'var(--text-secondary)', width: 44, height: 44, cursor: 'pointer' }}
                    >
                      <Icon name="close" size={20} />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>

      <Sheet open={!!toRemove} onClose={() => setToRemove(null)} label="Remove guest">
        <div className="stack">
          <h2 className="h2">Remove {toRemove?.holderName ?? 'this guest'}?</h2>
          <p className="muted" style={{ margin: 0 }}>
            Their pass stops working and they cannot get a new one for this event.
          </p>
          <Button
            variant="danger"
            block
            disabled={remove.isPending}
            onClick={() => toRemove && remove.mutate(toRemove.id, { onSuccess: () => setToRemove(null) })}
          >
            Remove guest
          </Button>
          <Button variant="secondary" block onClick={() => setToRemove(null)}>
            Keep
          </Button>
        </div>
      </Sheet>
    </main>
  );
}

function Scanner({ onCode, onClose }: { onCode: (value: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const cb = useRef(onCode);
  cb.current = onCode;

  useEffect(() => {
    let stream: MediaStream | null = null;
    let raf = 0;
    let stopped = false;
    const detector = new window.BarcodeDetector!({ formats: ['qr_code'] });
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
        if (!video.current) return;
        video.current.srcObject = stream;
        await video.current.play();
        const tick = async () => {
          if (stopped || !video.current) return;
          try {
            const codes = await detector.detect(video.current);
            if (codes[0]?.rawValue) {
              cb.current(codes[0].rawValue);
              return;
            }
          } catch {
            /* frame not ready */
          }
          raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      } catch {
        setError('Camera access was declined. You can type the code instead.');
      }
    })();
    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return (
    <div className="stack">
      {error ? (
        <Alert>{error}</Alert>
      ) : (
        <div className={s.scanner}>
          <video ref={video} muted playsInline aria-label="Camera preview for scanning passes" />
        </div>
      )}
      <Button variant="secondary" onClick={onClose}>
        Stop scanning
      </Button>
    </div>
  );
}
