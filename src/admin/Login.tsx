import { useState, type FormEvent } from 'react';
import { errorMessage } from './api';
import { useAuth } from './auth';
import { LangSwitch, useT } from './i18n';
import { Icon } from './icons';
import { Button } from './ui';

/** Sign-in for administrators. There is no public registration: accounts are created by a Super Admin or the server CLI. */
export default function Login() {
  const { login, expired } = useAuth();
  const { t } = useT();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(false);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError(t('Enter your email and password.'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await login(email.trim(), password, remember);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <div className="a-login">
      <form className="a-login__card" onSubmit={submit} noValidate>
        <div className="a-login__top">
          <div className="a-login__brand">
            <svg viewBox="0 0 40 40" width="34" height="34" aria-hidden="true">
              <path fill="currentColor" d="M2 3h36v7H23.5v6L20 20l-3.5-4v-6H2z M2 14h7l11 12.5L31 14h7v23h-7V24.6L20 37 9 24.6V37H2z" />
            </svg>
            <span>
              <b>TITAN</b> METALLS
            </span>
          </div>
          <LangSwitch />
        </div>
        <h1>{t('Sign in to the admin panel')}</h1>
        <p className="a-muted">{t('Manage the website content, catalogue and customer inquiries.')}</p>

        {expired && !error && (
          <p className="a-login__note" role="status">
            {t('Your session ended. Sign in again to continue.')}
          </p>
        )}
        {error && (
          <p className="a-login__error" role="alert">
            <Icon name="alert" size={16} /> {error}
          </p>
        )}

        <div className="a-field">
          <label htmlFor="login-email">{t('Email')}</label>
          <input id="login-email" className="a-input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
        </div>
        <div className="a-field">
          <label htmlFor="login-password">{t('Password')}</label>
          <div className="a-password">
            <input
              id="login-password"
              className="a-input"
              type={show ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button type="button" className="a-password__toggle" onClick={() => setShow((s) => !s)} aria-label={show ? t('Hide password') : t('Show password')}>
              <Icon name="eye" size={17} />
            </button>
          </div>
        </div>
        <label className="a-check">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          <span>{t('Keep me signed in for 30 days')}</span>
        </label>
        <Button type="submit" variant="primary" loading={busy} className="a-login__submit">
          {t('Sign in')}
        </Button>
        <p className="a-login__help">{t('Forgot your password? Ask a Super Admin to set a new one.')}</p>
      </form>
    </div>
  );
}
