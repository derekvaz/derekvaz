import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api, isDemoBackend } from '../../data/client';
import { DEMO_LOGINS, DEMO_PASSWORD } from '../../data/seed';
import { Alert, BackBar, Button, Field } from '../../components/ui';
import s from '../onboarding/onboarding.module.css';

function errMsg(e: unknown) {
  return e instanceof Error ? e.message : 'Something went wrong. Please try again.';
}

export function SignIn() {
  const nav = useNavigate();
  const loc = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const next = (loc.state as { from?: string } | null)?.from ?? '/home';

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api.signIn(email, password);
      void api.track('sign_in');
      nav(next, { replace: true });
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className={s.auth}>
      <BackBar />
      <div className={s.authHead}>
        <h1 className="h1">Welcome back</h1>
        <p className="muted" style={{ margin: 0 }}>
          Sign in to see your passes and host events.
        </p>
      </div>
      <form className="stack" onSubmit={submit} noValidate>
        {error && <Alert>{error}</Alert>}
        <Field label="Email" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <Field label="Password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        <Button type="submit" block tall disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </Button>
        <Link to="/forgot" style={{ textAlign: 'center', fontWeight: 600 }}>
          Forgot password?
        </Link>
      </form>
      {isDemoBackend && (
        <section className={s.demoLogins} aria-labelledby="demo-logins">
          <h2 id="demo-logins" className={s.demoTitle}>
            Test accounts
          </h2>
          <p className={s.demoNote}>
            Demo data only. Password for both: <span className="mono">{DEMO_PASSWORD}</span>
          </p>
          {DEMO_LOGINS.map((d) => (
            <Button
              key={d.email}
              type="button"
              variant="secondary"
              block
              onClick={() => {
                setEmail(d.email);
                setPassword(DEMO_PASSWORD);
                setError(null);
              }}
            >
              {d.label}: {d.email}
            </Button>
          ))}
        </section>
      )}
      <p className={s.authFoot}>
        New here? <Link to="/signup">Create an account</Link>
      </p>
    </main>
  );
}

export function SignUp() {
  const nav = useNavigate();
  const [form, setForm] = useState({ displayName: '', handle: '', email: '', password: '' });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api.signUp(form);
      void api.track('sign_up');
      nav('/home', { replace: true });
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className={s.auth}>
      <BackBar />
      <div className={s.authHead}>
        <h1 className="h1">Get your guestpass</h1>
        <p className="muted" style={{ margin: 0 }}>
          A name, a handle and you are in.
        </p>
      </div>
      <form className="stack" onSubmit={submit} noValidate>
        {error && <Alert>{error}</Alert>}
        <Field label="Your name" autoComplete="name" value={form.displayName} onChange={set('displayName')} required />
        <Field
          label="Handle"
          autoComplete="username"
          autoCapitalize="none"
          hint="3–24 letters, numbers, dots or underscores. Shown on events you host."
          value={form.handle}
          onChange={set('handle')}
          required
        />
        <Field label="Email" type="email" autoComplete="email" inputMode="email" value={form.email} onChange={set('email')} required />
        <Field
          label="Password"
          type="password"
          autoComplete="new-password"
          hint="At least 8 characters."
          value={form.password}
          onChange={set('password')}
          required
        />
        <p className={s.privacy}>
          We never sell your data or show you ads. Your email is only used to sign you in and send the passes you ask for.
        </p>
        <Button type="submit" block tall disabled={busy}>
          {busy ? 'Creating account…' : 'Create account'}
        </Button>
      </form>
      <p className={s.authFoot}>
        Already have one? <Link to="/signin">Sign in</Link>
      </p>
    </main>
  );
}

export function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api.sendPasswordReset(email);
      setSent(true);
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className={s.auth}>
      <BackBar />
      <div className={s.authHead}>
        <h1 className="h1">Reset your password</h1>
        <p className="muted" style={{ margin: 0 }}>
          We will email you a link to choose a new one.
        </p>
      </div>
      {sent ? (
        <div className="stack">
          <Alert tone="success">If an account exists for {email}, a reset link is on its way.</Alert>
          {api.kind === 'local' && (
            <p className="muted">Demo mode keeps everything on this device, so no email is actually sent.</p>
          )}
          <Link to="/signin" style={{ fontWeight: 600 }}>
            Back to sign in
          </Link>
        </div>
      ) : (
        <form className="stack" onSubmit={submit} noValidate>
          {error && <Alert>{error}</Alert>}
          <Field label="Email" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <Button type="submit" block tall disabled={busy}>
            {busy ? 'Sending…' : 'Send reset link'}
          </Button>
        </form>
      )}
    </main>
  );
}
