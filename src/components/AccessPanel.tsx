import { useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';

export default function AccessPanel({ onClose, onAuthenticated, onGuest }: {
  onClose: () => void;
  onAuthenticated: () => void;
  onGuest: () => void;
}) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      if (mode === 'login') {
        const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
        if (signInError) throw signInError;
        onAuthenticated();
        return;
      }

      const { data, error: signUpError } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: window.location.origin },
      });
      if (signUpError) throw signUpError;
      if (data.session) {
        onAuthenticated();
        return;
      }
      setMessage('Cuenta creada. Confirma tu correo y luego inicia sesión para reportar.');
      setMode('login');
      setPassword('');
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'No se pudo completar el acceso.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="access-overlay" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className="access-panel" role="dialog" aria-modal="true" aria-labelledby="access-title">
        <button className="access-close" type="button" onClick={onClose} aria-label="Cerrar">×</button>
        <span className="access-kicker">Huecos BGA</span>
        <h1 id="access-title">{mode === 'login' ? 'Ingresa para reportar' : 'Crea tu cuenta'}</h1>
        <p>Con tu cuenta puedes reportar sin el límite diario. También puedes continuar sin registrarte y enviar hasta 3 reportes al día desde este dispositivo.</p>
        <form className="access-form" onSubmit={submit}>
          <label htmlFor="citizen-email">Correo electrónico</label>
          <input id="citizen-email" type="email" autoComplete="email" required value={email}
            onChange={(event) => setEmail(event.target.value)} />
          <label htmlFor="citizen-password">Contraseña</label>
          <input id="citizen-password" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} />
          {error && <p className="access-error" role="alert">{error}</p>}
          {message && <p className="access-message" role="status">{message}</p>}
          <button className="primary" type="submit" disabled={busy}>
            {busy ? 'Un momento…' : mode === 'login' ? 'Ingresar' : 'Crear cuenta'}
          </button>
        </form>
        <button className="access-switch" type="button" onClick={() => {
          setMode((current) => current === 'login' ? 'register' : 'login');
          setError('');
          setMessage('');
        }}>
          {mode === 'login' ? '¿Primera vez? Crear cuenta' : 'Ya tengo cuenta'}
        </button>
        <button className="access-switch access-guest" type="button" onClick={onGuest}>
          Continuar sin cuenta · 3 reportes al día
        </button>
      </section>
    </div>
  );
}
