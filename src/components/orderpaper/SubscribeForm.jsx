import { useEffect, useRef, useState } from 'react';
import { post } from '../../store/api';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function SubscribeForm() {
  const [email, setEmail] = useState('');
  const [noteOn, setNoteOn] = useState(false);
  const [note, setNote] = useState('Added — the paper posts each Friday, 09:00 GMT.');
  const [busy, setBusy] = useState(false);
  const timer = useRef(0);

  useEffect(() => () => clearTimeout(timer.current), []);

  const show = (message) => {
    setNote(message);
    setNoteOn(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setNoteOn(false), 5000);
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    const value = email.trim();
    if (!EMAIL.test(value)) return;
    setBusy(true);
    try {
      await post('/subscriptions', { email: value });
      setEmail('');
      show('Added — the paper posts each Friday, 09:00 GMT.');
    } catch (err) {
      // 409 means the address is already on the paper, which is not a failure worth an error tone
      show(err.status === 409 ? 'That address is already on the paper.'
        : err.offline ? 'The floor is offline — the paper could not take the address.'
          : 'The paper would not take that address.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <form className="op-form" onSubmit={onSubmit}>
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.org"
          aria-label="Email address for the weekly order paper"
        />
        <button type="submit" disabled={busy} data-cursor="Send">{busy ? 'Adding…' : 'Weekly paper'}</button>
      </form>
      <div id="opNote" className={noteOn ? 'on' : ''} aria-live="polite">
        {note}
      </div>
    </>
  );
}
