import { useState } from 'react';
import { audio } from '../audio/AudioEngine';
import { AccountError, errorText, login, register } from '../net/Account';

/** Sign in with name or email, or make an account. The browser stays signed in afterwards. */
export function AccountForm({ start, onDone }: { start: 'login' | 'register'; onDone?: (isNew: boolean) => void }) {
  const [mode, setMode] = useState(start);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const isNew = mode === 'register';
  const go = (m: 'login' | 'register') => (audio.ui('click'), setMode(m), setErr(''));
  return (
    <form
      className="lb-card"
      onSubmit={async (e) => {
        e.preventDefault();
        setErr('');
        setBusy(true);
        audio.ui('click');
        try {
          await (isNew ? register(name, email, pass) : login(name, pass));
          onDone?.(isNew);
        } catch (x) {
          setErr(errorText(x instanceof AccountError ? x.message : 'NETWORK'));
        }
        setBusy(false);
      }}
    >
      <div className="seg">
        <button type="button" className={isNew ? 'on' : ''} onClick={() => go('register')}>
          CREATE ACCOUNT
        </button>
        <button type="button" className={isNew ? '' : 'on'} onClick={() => go('login')}>
          LOG IN
        </button>
      </div>
      <label className="field">
        <span>{isNew ? 'PLAYER NAME' : 'PLAYER NAME OR EMAIL'}</span>
        <input name="username" value={name} maxLength={isNew ? 16 : 254} autoComplete="username" autoCapitalize="none" placeholder={isNew ? '3–16 LETTERS OR DIGITS' : ''} style={isNew ? undefined : { textTransform: 'none' }} onChange={(e) => setName(isNew ? e.target.value.toUpperCase() : e.target.value)} />
      </label>
      {isNew && (
        <label className="field">
          <span>EMAIL</span>
          <input name="email" type="email" value={email} maxLength={254} autoComplete="email" autoCapitalize="none" placeholder="you@example.com" style={{ textTransform: 'none' }} onChange={(e) => setEmail(e.target.value)} />
        </label>
      )}
      <label className="field">
        <span>PASSWORD</span>
        <input name="password" type="password" value={pass} maxLength={72} autoComplete={isNew ? 'new-password' : 'current-password'} placeholder={isNew ? 'AT LEAST 6 CHARACTERS' : ''} style={{ textTransform: 'none' }} onChange={(e) => setPass(e.target.value)} />
      </label>
      {err && <div className="lb-err">{err}</div>}
      <button className="btn primary" type="submit" disabled={busy || name.trim().length < 3 || !pass || (isNew && !email.includes('@'))}>
        {busy ? '…' : isNew ? 'CREATE ACCOUNT' : 'LOG IN'}
      </button>
      <div className="lb-hint">{isNew ? 'You stay signed in on this device. Other players see only your name, never your email. Remember the password: it cannot be reset yet.' : 'You stay signed in on this device.'}</div>
    </form>
  );
}
