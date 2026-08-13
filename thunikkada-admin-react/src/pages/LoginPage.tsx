import { useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

export function LoginPage() {
  const { user, loading, error, signInWithEmail, clearError } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!loading && user) {
    return <Navigate to="/" replace />;
  }

  const onEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    setSubmitting(true);
    try {
      await signInWithEmail(email, password);
    } finally {
      setSubmitting(false);
    }
  };

  const busy = loading || submitting;

  return (
    <div className="login-page">
      <div className="login-card">
        <img
          src="/logo.png"
          alt="Thunikada"
          className="login-card__logo"
        />
        <h1 className="login-card__title">Thunikada Admin</h1>
        <p className="login-card__subtitle">
          Sign in with your email and password to manage the store.
        </p>

        {error && (
          <div className="login-card__error" role="alert">
            {error}
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              style={{ marginLeft: 8 }}
              onClick={clearError}
            >
              Dismiss
            </button>
          </div>
        )}

        <form onSubmit={(e) => void onEmailSubmit(e)} style={{ textAlign: 'left' }}>
          <div className="form-field">
            <label className="form-field__label" htmlFor="admin-email">
              Email
            </label>
            <input
              id="admin-email"
              type="email"
              className="form-input"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@thunikada.com"
              required
              disabled={busy}
            />
          </div>
          <div className="form-field">
            <label className="form-field__label" htmlFor="admin-password">
              Password
            </label>
            <input
              id="admin-password"
              type="password"
              className="form-input"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
              minLength={6}
              disabled={busy}
            />
          </div>
          <button type="submit" className="btn btn--primary" style={{ width: '100%' }} disabled={busy}>
            {submitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </div>
    </div>
  );
}
