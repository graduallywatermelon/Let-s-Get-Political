import { useEffect, useRef, useState } from 'react';
import { explain } from '../../store/api';
import { useFloor } from '../../store/FloorContext';

/**
 * Sign in, or add a name to the register. Rendered once by App and driven by the floor context, so
 * anything that needs an account (`VotePanel`, the comment thread, a proposal form) can open it by
 * calling `askSignIn(reason)` instead of each carrying their own form.
 *
 * The password is sent once and never kept: the floor stores a pbkdf2 hash and hands back a bearer
 * token, which is what this device remembers afterwards.
 */
export default function AccountDialog() {
  const { signInOpen: open, signInWhy, closeSignIn, signIn, signUp } = useFloor();
  const [mode, setMode] = useState('in');
  const [username, setUsername] = useState('');
  const [pass, setPass] = useState('');
  const [shown, setShown] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const firstRef = useRef(null);

  useEffect(() => {
    if (!open) {
      setPass('');
      setErr(null);
      return undefined;
    }
    const onKey = (e) => {
      if (e.key === 'Escape') closeSignIn();
    };
    document.addEventListener('keydown', onKey);
    if (firstRef.current) firstRef.current.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, [open, closeSignIn]);

  if (!open) return null;

  const up = mode === 'up';
  const ready = username.trim().length >= 3 && pass.length >= (up ? 8 : 1);

  const go = async (e) => {
    e.preventDefault();
    if (busy || !ready) return;
    setBusy(true);
    setErr(null);
    try {
      const who = up
        ? await signUp({ username: username.trim(), pass, name: shown.trim() })
        : await signIn({ username: username.trim(), pass });
      if (!who) setErr('The floor answered, but not with an account.');
    } catch (e2) {
      setErr(explain(e2, 'The floor would not take that.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ac-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) closeSignIn(); }}>
      <div className="ac-card" role="dialog" aria-modal="true" aria-label={up ? 'Create an account' : 'Sign in'}>
        <div className="ac-kick">The floor &middot; who is speaking</div>
        <h4>{up ? 'Add your name to the register' : 'Sign in'}</h4>
        <p className="ac-why">{signInWhy}</p>
        <div className="ac-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={!up} className={up ? '' : 'on'} onClick={() => setMode('in')}>
            Sign in
          </button>
          <button type="button" role="tab" aria-selected={up} className={up ? 'on' : ''} onClick={() => setMode('up')}>
            Create account
          </button>
        </div>
        <form onSubmit={go}>
          <label className="ac-field">
            <span>Name</span>
            <input
              ref={firstRef}
              value={username}
              maxLength="32"
              autoComplete="username"
              placeholder="rhea.m"
              onChange={(e) => setUsername(e.target.value)}
            />
          </label>
          <label className="ac-field">
            <span>Password</span>
            <input
              type="password"
              value={pass}
              maxLength="200"
              autoComplete={up ? 'new-password' : 'current-password'}
              onChange={(e) => setPass(e.target.value)}
            />
          </label>
          {up && (
            <label className="ac-field">
              <span>Show as <em>(optional)</em></span>
              <input
                value={shown}
                maxLength="60"
                placeholder="How the debate should see you"
                onChange={(e) => setShown(e.target.value)}
              />
            </label>
          )}
          {err && <p className="ac-err" role="alert">{err}</p>}
          <p className="ac-hint">
            {up
              ? 'Letters, numbers, dot, underscore and dash. Eight characters or more, with a letter and a number.'
              : 'One account, one vote per division. The floor keeps a hash, not your password.'}
          </p>
          <div className="ac-actions">
            <button type="button" className="btn-ghost" onClick={closeSignIn}>Not now</button>
            <button type="submit" className="btn-solid" disabled={!ready || busy} data-cursor={up ? 'Join' : 'Enter'}>
              {busy ? 'One moment…' : up ? 'Create account' : 'Sign in'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
