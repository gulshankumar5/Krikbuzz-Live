import React, { useState } from 'react';
import { X } from 'lucide-react';
import { useAuth } from '../hooks/useAuth.jsx';
import { BrandLogo } from './BrandLogo.jsx';

export function AuthDialog({ open, onClose }) {
  const { login, signup } = useAuth();
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (mode === 'signup') await signup(form);
      else await login({ email: form.email, password: form.password });
      setForm({ name: '', email: '', password: '' });
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Sign in or sign up" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-box">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <BrandLogo size={32} />
            <h2 className="display" style={{ margin: 0, fontSize: '1.55rem' }}>
              {mode === 'login' ? 'Sign In to Krikbuzz Live' : 'Create Fan Account'}
            </h2>
          </div>
          <button className="btn btn-icon" onClick={onClose} aria-label="Close dialog"><X size={16} /></button>
        </div>

        {error && <div className="alert err" role="alert">{error}</div>}

        <form onSubmit={submit} className="stack" style={{ gap: 10 }}>
          {mode === 'signup' && (
            <input
              className="input"
              required
              maxLength={40}
              placeholder="Display Name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          )}
          <input
            className="input"
            type="email"
            required
            placeholder="Email address"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />
          <input
            className="input"
            type="password"
            required
            minLength={6}
            placeholder="Password (min 6 characters)"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
          />
          <button className="btn btn-primary" type="submit" disabled={busy}>
            {busy ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}
          </button>
        </form>

        <div style={{ marginTop: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <button className="btn btn-sm" onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setError(''); }}>
            {mode === 'login' ? 'Create a fan account' : 'Already have an account?'}
          </button>
        </div>
        <p style={{ margin: '12px 0 0', fontSize: '0.74rem', color: 'var(--muted)' }}>
          Admin login: <code>admin@krikbuzz.live</code> / <code>Admin@123</code>
        </p>
      </div>
    </div>
  );
}
