import { useState } from 'react';
import { PERMISSIONS, ROLE_LABELS, type Permission, type Role } from '../../../shared/types';
import { ApiError, del, errorMessage, patch, post } from '../api';
import { useAuth } from '../auth';
import { useLoad } from '../hooks';
import { Icon } from '../icons';
import { Button, cx, Empty, formatDateTime, LoadError, Modal, PageHeader, Panel, SelectField, Skeleton, TextField, timeAgo, Toggle, useFeedback } from '../ui';

interface UserRow {
  id: number;
  email: string;
  name: string;
  role: Role;
  active: number;
  created_at: string;
  last_login_at: string | null;
}
interface RoleInfo {
  key: Role;
  label: string;
  permissions: Permission[];
}

const ROLE_HINT: Record<Role, string> = {
  super_admin: 'Everything, including users and general settings.',
  editor: 'Content, media and inquiries. No users or settings.',
  viewer: 'Read-only access to content and inquiries.',
};

/** 14 characters from an unambiguous alphabet, always with a letter and a digit. */
function generatePassword(): string {
  const letters = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
  const digits = '23456789';
  const all = letters + digits;
  const bytes = crypto.getRandomValues(new Uint32Array(14));
  const chars = Array.from(bytes, (n) => all[n % all.length]);
  chars[bytes[0] % 14] = digits[bytes[1] % digits.length];
  chars[(bytes[0] + 7) % 14] = letters[bytes[2] % letters.length];
  return chars.join('');
}

type Draft = { id: number | null; name: string; email: string; role: Role; active: boolean; password: string };

export default function Users() {
  const { user: me } = useAuth();
  const { toast, confirm } = useFeedback();
  const { data, error, loading, reload } = useLoad<{ items: UserRow[]; roles: RoleInfo[] }>('/admin/users');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [resetFor, setResetFor] = useState<UserRow | null>(null);

  const remove = async (u: UserRow) => {
    const ok = await confirm({
      title: `Delete ${u.name}?`,
      message: 'They lose access immediately. Their past activity stays in the activity log. To keep the account but block sign-in, disable it instead.',
      confirmLabel: 'Delete user',
      danger: true,
    });
    if (!ok) return;
    try {
      await del(`/admin/users/${u.id}`);
      toast('success', `${u.name} deleted.`);
      reload();
    } catch (e) {
      toast('error', errorMessage(e));
    }
  };

  return (
    <div className="a-page">
      <PageHeader
        title="Users & roles"
        description="Who can sign in to the admin panel and what each role may do. Permissions are checked by the server on every request."
        actions={
          <Button variant="primary" icon="plus" onClick={() => setDraft({ id: null, name: '', email: '', role: 'editor', active: true, password: '' })}>
            Add user
          </Button>
        }
      />

      {error && !data ? (
        <LoadError message={error} onRetry={reload} />
      ) : loading && !data ? (
        <div className="a-panel">
          <div className="a-panel__body">
            <Skeleton rows={5} />
          </div>
        </div>
      ) : (
        data && (
          <>
            {data.items.length === 0 ? (
              <div className="a-panel">
                <Empty icon="users" title="No users" />
              </div>
            ) : (
              <div className="a-tablewrap">
                <table className="a-table a-table--stack">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Role</th>
                      <th>Status</th>
                      <th>Last sign-in</th>
                      <th>Created</th>
                      <th className="a-col-actions">
                        <span className="a-sr">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((u) => (
                      <tr key={u.id}>
                        <td>
                          <div className="a-cell-main">
                            <span className="a-user__avatar" aria-hidden="true">
                              {u.name
                                .split(/\s+/)
                                .map((p) => p[0])
                                .join('')
                                .slice(0, 2)
                                .toUpperCase()}
                            </span>
                            <div>
                              <b>
                                {u.name}
                                {u.id === me?.id && <span className="a-muted"> (you)</span>}
                              </b>
                              <small>{u.email}</small>
                            </div>
                          </div>
                        </td>
                        <td data-label="Role">{ROLE_LABELS[u.role]}</td>
                        <td>
                          <span className={cx('a-badge', u.active ? 'a-badge--published' : 'a-badge--archived')}>{u.active ? 'Active' : 'Disabled'}</span>
                        </td>
                        <td data-label="Last sign-in" className="a-muted">
                          {u.last_login_at ? timeAgo(u.last_login_at) : 'Never'}
                        </td>
                        <td data-label="Created" className="a-muted">
                          {formatDateTime(u.created_at)}
                        </td>
                        <td className="a-col-actions">
                          <span className="a-row" style={{ justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
                            <Button size="sm" variant="ghost" onClick={() => setDraft({ id: u.id, name: u.name, email: u.email, role: u.role, active: !!u.active, password: '' })}>
                              Edit
                            </Button>
                            <Button size="sm" variant="ghost" icon="lock" title="Set a new password" aria-label={`Set a new password for ${u.name}`} onClick={() => setResetFor(u)} />
                            {u.id !== me?.id && <Button size="sm" variant="ghost" icon="trash" title="Delete" aria-label={`Delete ${u.name}`} onClick={() => void remove(u)} />}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div style={{ marginTop: '1rem' }}>
            <Panel title="What each role can do">
              <div className="a-perm">
                {data.roles.map((role) => (
                  <div key={role.key} className="a-perm__role">
                    <h3>{role.label}</h3>
                    <p className="a-muted" style={{ fontSize: '0.8125rem', marginBottom: '0.5rem' }}>
                      {ROLE_HINT[role.key]}
                    </p>
                    <ul>
                      {(Object.keys(PERMISSIONS) as Permission[]).map((p) => {
                        const yes = role.permissions.includes(p);
                        return (
                          <li key={p} className={yes ? 'is-yes' : 'is-no'}>
                            <Icon name={yes ? 'check' : 'close'} size={14} />
                            {PERMISSIONS[p]}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            </Panel>
            </div>
          </>
        )
      )}

      <UserModal draft={draft} onClose={() => setDraft(null)} onSaved={reload} isSelf={draft?.id === me?.id} />
      <PasswordModal user={resetFor} onClose={() => setResetFor(null)} />
    </div>
  );
}

function UserModal({ draft, onClose, onSaved, isSelf }: { draft: Draft | null; onClose: () => void; onSaved: () => void; isSelf: boolean }) {
  const { toast } = useFeedback();
  const [form, setForm] = useState<Draft | null>(draft);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState(false);

  // Reset the form whenever another user is opened.
  const [openedFor, setOpenedFor] = useState<Draft | null>(null);
  if (draft !== openedFor) {
    setOpenedFor(draft);
    setForm(draft);
    setErrors({});
    setShown(false);
  }
  if (!form) return null;
  const isNew = form.id === null;
  const set = (patchValue: Partial<Draft>) => setForm((f) => f && { ...f, ...patchValue });

  const save = async () => {
    setBusy(true);
    setErrors({});
    try {
      if (isNew) {
        await post('/admin/users', { name: form.name, email: form.email, role: form.role, password: form.password });
        toast('success', `${form.name} can now sign in.`);
      } else {
        await patch(`/admin/users/${form.id}`, isSelf ? { name: form.name } : { name: form.name, role: form.role, active: form.active });
        toast('success', 'User updated.');
      }
      onSaved();
      onClose();
    } catch (e) {
      if (e instanceof ApiError && e.field) setErrors({ [e.field]: e.message });
      else toast('error', errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={!!draft}
      title={isNew ? 'Add user' : `Edit ${draft?.name}`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={busy} onClick={() => void save()}>
            {isNew ? 'Create user' : 'Save changes'}
          </Button>
        </>
      }
    >
      <div className="a-stack">
        <TextField label="Full name" value={form.name} maxLength={100} error={errors.name} onChange={(e) => set({ name: e.target.value })} />
        <TextField label="Email" type="email" value={form.email} readOnly={!isNew} hint={isNew ? 'Used to sign in.' : 'The sign-in email cannot be changed.'} error={errors.email} onChange={(e) => set({ email: e.target.value })} />
        <SelectField label="Role" value={form.role} disabled={isSelf} hint={isSelf ? 'You cannot change your own role.' : ROLE_HINT[form.role]} error={errors.role} onChange={(e) => set({ role: e.target.value as Role })}>
          {(Object.keys(ROLE_LABELS) as Role[]).map((r) => (
            <option key={r} value={r}>
              {ROLE_LABELS[r]}
            </option>
          ))}
        </SelectField>
        {!isNew && !isSelf && (
          <Toggle label="Account active" hint="Disabled users are signed out and cannot sign in." checked={form.active} onChange={(v) => set({ active: v })} />
        )}
        {isNew && (
          <div className="a-stack">
            <TextField
              label="Temporary password"
              type={shown ? 'text' : 'password'}
              autoComplete="new-password"
              value={form.password}
              hint="At least 8 characters with a letter and a digit. Share it privately; they can change it under Your account."
              error={errors.password}
              onChange={(e) => set({ password: e.target.value })}
            />
            <div className="a-row">
              <Button
                size="sm"
                icon="refresh"
                onClick={() => {
                  set({ password: generatePassword() });
                  setShown(true);
                }}
              >
                Generate password
              </Button>
              <Button size="sm" variant="ghost" icon="eye" onClick={() => setShown((s) => !s)}>
                {shown ? 'Hide' : 'Show'}
              </Button>
            </div>
          </div>
        )}
        {errors[''] && <p className="a-error-text">{errors['']}</p>}
      </div>
    </Modal>
  );
}

function PasswordModal({ user, onClose }: { user: UserRow | null; onClose: () => void }) {
  const { toast } = useFeedback();
  const { user: me } = useAuth();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [openedFor, setOpenedFor] = useState<UserRow | null>(null);
  if (user !== openedFor) {
    setOpenedFor(user);
    setPassword('');
    setError(undefined);
  }

  const save = async () => {
    if (!user) return;
    setBusy(true);
    setError(undefined);
    try {
      await patch(`/admin/users/${user.id}`, { password });
      toast('success', user.id === me?.id ? 'Your password was changed.' : `New password set. ${user.name} has been signed out everywhere.`);
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={!!user}
      size="sm"
      title={`New password for ${user?.name ?? ''}`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={busy} disabled={!password} onClick={() => void save()}>
            Set password
          </Button>
        </>
      }
    >
      <div className="a-stack">
        <TextField label="New password" type="text" autoComplete="new-password" value={password} error={error} hint="At least 8 characters with a letter and a digit." onChange={(e) => setPassword(e.target.value)} />
        <div>
          <Button size="sm" icon="refresh" onClick={() => setPassword(generatePassword())}>
            Generate password
          </Button>
        </div>
      </div>
    </Modal>
  );
}
