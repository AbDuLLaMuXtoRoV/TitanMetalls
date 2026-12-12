import { useState, type FormEvent } from 'react';
import { PERMISSIONS, ROLE_LABELS, type Permission } from '../../../shared/types';
import { ApiError, errorMessage, post } from '../api';
import { useAuth } from '../auth';
import { useT } from '../i18n';
import { Icon } from '../icons';
import { Button, PageHeader, Panel, TextField, useFeedback } from '../ui';

export default function Account() {
  const { user } = useAuth();
  const { toast } = useFeedback();
  const { t } = useT();
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  if (!user) return null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!current) next.current = t('Enter your current password.');
    if (password.length < 8) next.password = t('Use at least 8 characters, with a letter and a digit.');
    if (password !== repeat) next.repeat = t('The two new passwords do not match.');
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      await post('/admin/account/password', { current, password });
      setCurrent('');
      setPassword('');
      setRepeat('');
      toast('success', t('Password changed.'));
    } catch (error) {
      if (error instanceof ApiError && error.field) setErrors({ [error.field]: error.message });
      else toast('error', errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="a-page">
      <PageHeader title={t('Your account')} description={t('Your profile and sign-in password.')} />
      <div className="a-overview">
        <Panel title={t('Profile')} description={t('Only a Super Admin can change names and roles.')}>
          <dl className="a-kv">
            <dt>{t('Name')}</dt>
            <dd>{user.name}</dd>
            <dt>{t('Email')}</dt>
            <dd>{user.email}</dd>
            <dt>{t('Role')}</dt>
            <dd>{t(ROLE_LABELS[user.role])}</dd>
          </dl>
          <hr className="a-divider" style={{ margin: '1rem 0' }} />
          <p className="a-field__label" style={{ marginBottom: '0.5rem' }}>
            {t('What your role can do')}
          </p>
          <ul className="a-perm__role" style={{ border: 0, padding: 0 }}>
            {(Object.keys(PERMISSIONS) as Permission[]).map((p) => {
              const yes = user.permissions.includes(p);
              return (
                <li key={p} className={yes ? 'is-yes' : 'is-no'}>
                  <Icon name={yes ? 'check' : 'close'} size={14} />
                  {t(PERMISSIONS[p])}
                </li>
              );
            })}
          </ul>
        </Panel>

        <Panel title={t('Change password')} description={t('At least 8 characters, including a letter and a digit.')}>
          <form className="a-stack" onSubmit={submit} noValidate>
            <TextField label={t('Current password')} type="password" autoComplete="current-password" value={current} error={errors.current} onChange={(e) => setCurrent(e.target.value)} />
            <TextField label={t('New password')} type="password" autoComplete="new-password" value={password} error={errors.password} onChange={(e) => setPassword(e.target.value)} />
            <TextField label={t('Repeat new password')} type="password" autoComplete="new-password" value={repeat} error={errors.repeat} onChange={(e) => setRepeat(e.target.value)} />
            <div>
              <Button type="submit" variant="primary" loading={busy}>
                {t('Change password')}
              </Button>
            </div>
          </form>
        </Panel>
      </div>
    </div>
  );
}
