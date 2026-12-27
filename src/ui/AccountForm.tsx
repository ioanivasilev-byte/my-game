import { useState } from 'react';
import { audio } from '../audio/AudioEngine';
import { AccountError, errorText, login, register, resetPassword, sendResetLink } from '../net/Account';
import { closeReset, resetLink } from '../net/ResetLink';
import { useStore } from './hooks';

/** Sign in with name or email, or make an account. The browser stays signed in afterwards. */
export function AccountForm({ start, onDone }: { start: 'login' | 'register'; onDone?: (isNew: boolean) => void }) {
  const [mode, setMode] = useState(start);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [forgot, setForgot] = useState(false);
  const isNew = mode === 'register';
  if (forgot) return <ForgotForm email={name.includes('@') ? name : ''} onBack={() => setForgot(false)} />;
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
      {!isNew && (
        <button type="button" className="lb-link" onClick={() => (audio.ui('click'), setForgot(true))}>
          FORGOT YOUR PASSWORD?
        </button>
      )}
      <div className="lb-hint">{isNew ? 'You stay signed in on this device. Other players see only your name, never your email. Use a real address: a forgotten password is reset through it.' : 'You stay signed in on this device.'}</div>
    </form>
  );
}

/** Asks for the email address and sends the link. */
function ForgotForm({ email: known, onBack }: { email: string; onBack: () => void }) {
  const [email, setEmail] = useState(known);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState('');
  return (
    <form
      className="lb-card"
      onSubmit={async (e) => {
        e.preventDefault();
        setErr('');
        setBusy(true);
        audio.ui('click');
        try {
          await sendResetLink(email);
          setSent(true);
        } catch (x) {
          setErr(errorText(x instanceof AccountError ? x.message : 'NETWORK'));
        }
        setBusy(false);
      }}
    >
      <h3 className="lb-form-title">{sent ? 'CHECK YOUR EMAIL' : 'NEW PASSWORD'}</h3>
      {sent ? (
        <div className="lb-hint">If {email} belongs to a player, a link is on its way. Open it within an hour and choose a new password. Look in the spam folder too.</div>
      ) : (
        <>
          <label className="field">
            <span>EMAIL OF YOUR ACCOUNT</span>
            <input name="email" type="email" value={email} maxLength={254} autoComplete="email" autoCapitalize="none" placeholder="you@example.com" style={{ textTransform: 'none' }} onChange={(e) => setEmail(e.target.value)} />
          </label>
          {err && <div className="lb-err">{err}</div>}
          <button className="btn primary" type="submit" disabled={busy || !email.includes('@')}>
            {busy ? '…' : 'SEND ME A LINK'}
          </button>
        </>
      )}
      <button type="button" className="lb-link" onClick={() => (audio.ui('click'), onBack())}>
        BACK TO LOG IN
      </button>
    </form>
  );
}

/** Shown over everything after the link from the email was opened. */
export function ResetOverlay() {
  const link = useStore(resetLink);
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState('');
  if (!link.token && !link.error) return null;
  return (
    <div className="reset-over" onKeyDown={(e) => e.stopPropagation()}>
      <form
        className="lb-card"
        onSubmit={async (e) => {
          e.preventDefault();
          if (done || link.error) return closeReset();
          setErr('');
          setBusy(true);
          try {
            await resetPassword(link.token, pass);
            setDone(true);
          } catch (x) {
            setErr(errorText(x instanceof AccountError ? x.message : 'NETWORK'));
          }
          setBusy(false);
        }}
      >
        <h3 className="lb-form-title">{link.error ? 'LINK EXPIRED' : done ? 'PASSWORD CHANGED' : 'CHOOSE A NEW PASSWORD'}</h3>
        {link.error ? (
          <div className="lb-hint">{errorText('BAD_LINK')} under LEADERBOARD, LOG IN.</div>
        ) : done ? (
          <div className="lb-hint">You are signed in here. If the game is on your home screen, open it there and log in with the new password.</div>
        ) : (
          <label className="field">
            <span>NEW PASSWORD</span>
            <input name="password" type="password" value={pass} maxLength={72} autoComplete="new-password" placeholder="AT LEAST 6 CHARACTERS" style={{ textTransform: 'none' }} onChange={(e) => setPass(e.target.value)} />
          </label>
        )}
        {err && <div className="lb-err">{err}</div>}
        <button className="btn primary" type="submit" disabled={busy || (!done && !link.error && pass.length < 6)}>
          {done || link.error ? 'CONTINUE' : busy ? '…' : 'SAVE PASSWORD'}
        </button>
        {err && (
          <button type="button" className="lb-link" onClick={closeReset}>
            CLOSE
          </button>
        )}
      </form>
    </div>
  );
}
