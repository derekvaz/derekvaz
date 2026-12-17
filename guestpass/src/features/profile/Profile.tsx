import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../app/AuthProvider';
import { api } from '../../data/client';
import { qk, useHosted, useMyTickets, useProfile } from '../../data/queries';
import { Alert, Avatar, BackBar, Button, ButtonLink, ErrorState, Field, Loading, MenuItem, Section, Sheet, TextArea } from '../../components/ui';

export function Profile() {
  const { session } = useAuth();
  const nav = useNavigate();
  const profile = useProfile(session?.userId);
  const hosted = useHosted(session?.userId);
  const tickets = useMyTickets(!!session);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (profile.isPending) return <main className="page"><Loading /></main>;
  if (profile.isError) return <main className="page"><ErrorState error={profile.error} /></main>;
  const p = profile.data;

  async function download() {
    const data = await api.exportMyData();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `guestpass-${p.handle}-data.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function deleteAccount() {
    setDeleting(true);
    setError(null);
    try {
      await api.deleteAccount();
      nav('/', { replace: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not delete your account.');
      setDeleting(false);
    }
  }

  return (
    <main className="page page-padded">
      <div className="stack" style={{ alignItems: 'center', textAlign: 'center', marginTop: 'var(--space-6)' }}>
        <Avatar name={p.displayName} src={p.avatarUrl} size={88} />
        <div>
          <h1 className="h1">{p.displayName}</h1>
          <p className="muted mono" style={{ margin: '4px 0 0' }}>
            @{p.handle}
          </p>
        </div>
        {p.bio && <p style={{ margin: 0, maxWidth: '36ch' }}>{p.bio}</p>}
        <div style={{ display: 'flex', gap: 'var(--space-6)' }}>
          <div>
            <strong style={{ fontSize: '1.25rem' }}>{hosted.data?.length ?? '–'}</strong>
            <div className="muted" style={{ fontSize: '0.8125rem' }}>Hosting</div>
          </div>
          <div>
            <strong style={{ fontSize: '1.25rem' }}>{tickets.data?.length ?? '–'}</strong>
            <div className="muted" style={{ fontSize: '0.8125rem' }}>Passes</div>
          </div>
        </div>
        <ButtonLink to="/profile/edit" variant="secondary">
          Edit profile
        </ButtonLink>
      </div>

      <div className="stack" style={{ marginTop: 'var(--space-8)', gap: 'var(--space-6)' }}>
        <Section title="Your data">
          <p className="muted" style={{ margin: 0 }}>
            Guestpass never sells your data or shows ads. We keep your profile, the events you host, your passes and a few
            usage counts that help us improve the app. That is all.
          </p>
          <div>
            <MenuItem icon="download" onClick={download}>
              Download my data
            </MenuItem>
            <MenuItem icon="trash" onClick={() => setConfirmDelete(true)}>
              Delete my account
            </MenuItem>
            <MenuItem
              icon="close"
              onClick={async () => {
                await api.signOut();
                nav('/', { replace: true });
              }}
            >
              Sign out
            </MenuItem>
          </div>
        </Section>
        {api.kind === 'local' && (
          <p className="muted" style={{ fontSize: '0.8125rem', margin: 0 }}>
            Demo mode: everything is stored only in this browser.
          </p>
        )}
      </div>

      <Sheet open={confirmDelete} onClose={() => setConfirmDelete(false)} label="Delete account">
        <div className="stack">
          <h2 className="h2">Delete your account?</h2>
          <p className="muted" style={{ margin: 0 }}>
            This removes your profile, the events you host (and their guest lists) and all your passes. It cannot be undone.
          </p>
          {error && <Alert>{error}</Alert>}
          <Button variant="danger" block onClick={deleteAccount} disabled={deleting}>
            {deleting ? 'Deleting…' : 'Delete everything'}
          </Button>
          <Button variant="secondary" block onClick={() => setConfirmDelete(false)}>
            Cancel
          </Button>
        </div>
      </Sheet>
    </main>
  );
}

export function EditProfile() {
  const { session } = useAuth();
  const profile = useProfile(session?.userId);
  if (profile.isPending) return <main><BackBar title="Edit profile" /><div style={{ padding: 20 }}><Loading /></div></main>;
  if (profile.isError) return <main><BackBar title="Edit profile" /><ErrorState error={profile.error} /></main>;
  return <EditProfileForm initial={profile.data} />;
}

function EditProfileForm({ initial }: { initial: { id: string; displayName: string; handle: string; bio: string } }) {
  const nav = useNavigate();
  const qc = useQueryClient();
  const [f, setF] = useState({ displayName: initial.displayName, handle: initial.handle, bio: initial.bio });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.updateProfile(f);
      await qc.invalidateQueries({ queryKey: qk.profile(initial.id) });
      nav('/profile', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main>
      <BackBar title="Edit profile" />
      <form className="stack page-padded" style={{ paddingBottom: 40 }} onSubmit={submit} noValidate>
        {error && <Alert>{error}</Alert>}
        <Field label="Name" value={f.displayName} maxLength={60} onChange={(e) => setF({ ...f, displayName: e.target.value })} />
        <Field label="Handle" autoCapitalize="none" value={f.handle} onChange={(e) => setF({ ...f, handle: e.target.value })} />
        <TextArea label="Bio" maxLength={280} hint="Up to 280 characters." value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} />
        <Button type="submit" block tall disabled={busy}>
          {busy ? 'Saving…' : 'Save'}
        </Button>
      </form>
    </main>
  );
}
