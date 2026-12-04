import { useState } from 'react';
import { useCollection } from '../../store/useCollection';
import { useApi } from '../../store/useApi';
import { post, del, serverId, explain } from '../../store/api';
import { useFloor } from '../../store/FloorContext';
import { amendmentsFor, clausesFor } from '../../store/domain';
import { relTime } from '../../store/local';
import Pill from './Pill';
import ReportDialog from './ReportDialog';

function AmendmentRow({ a, n, onSecond }) {
  const { items, add, remove } = useCollection('supports');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  // a row from the server already knows whether this citizen seconded it, and counts that second in
  // `supports`; a row that only exists in localStorage needs the local tally adding on
  const mine = a.ownIncluded ? !!a.secondedByMe : !!items.find((s) => s.amId === a.id);
  const total = (a.supports || 0) + (mine && !a.ownIncluded ? 1 : 0);

  const toggle = async () => {
    if (!onSecond) {
      if (mine) remove(mine.id);
      else add({ amId: a.id }, 'sp');
      return;
    }
    setBusy(true);
    await onSecond(a, !mine);
    setBusy(false);
  };

  return (
    <li className={'am' + (a.seed ? '' : ' am-mine')}>
      <div className="am-meta">
        <span className="am-no serif">A&#8209;{String(n).padStart(2, '0')}</span>
        <Pill tone={a.status === 'On the floor' ? 'live' : a.status === 'Seconded' ? 'gold' : 'mute'}>{a.status}</Pill>
        <span className="am-clause">{a.clause}</span>
      </div>
      <blockquote className="am-wording serif">{a.wording}</blockquote>
      {a.rationale && <p className="am-why">{a.rationale}</p>}
      <div className="am-foot">
        <span>{a.author} &middot; {relTime(a.at)}</span>
        <span className="am-actions">
          <button className={'support' + (mine ? ' on' : '')} disabled={busy} onClick={toggle} data-cursor="Second">
            &#8639; Second{busy ? '…' : ''} · {total}
          </button>
          <button className="report-link" onClick={() => setOpen(true)} data-cursor="Flag">Report</button>
        </span>
      </div>
      <ReportDialog open={open} kind="comment" refId={a.id} subject={'Amendment A-' + n + ': ' + a.wording.slice(0, 60)} onClose={() => setOpen(false)} />
    </li>
  );
}

export default function AmendmentBoard({ bill }) {
  const { ensureSeat } = useFloor();
  const { items: userAms, add } = useCollection('amendments');
  const id = serverId(bill.id);
  const { data, served, refresh } = useApi(id ? '/bills/' + id + '/amendments' : null);
  const list = id && Array.isArray(data) ? data : amendmentsFor(bill.id, userAms);

  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState(null);
  const clauses = ['Whole bill', ...clausesFor(bill).map((c) => c.n + (c.h ? ' — ' + c.h : ''))];
  const [clause, setClause] = useState(clauses[0]);
  const [wording, setWording] = useState('');
  const [rationale, setRationale] = useState('');
  const [alias, setAlias] = useState('');
  const ok = wording.trim().length >= 40;

  /** @param {{id:string}} a  @param {boolean} on */
  const onSecond = id
    ? async (a, on) => {
        if (!serverId(a.id)) return;
        setNote(null);
        try {
          await ensureSeat();
          await (on ? post : del)('/amendments/' + a.id + '/second');
          await refresh();
        } catch (e) {
          setNote(e.offline ? 'The floor is offline — seconding is kept on this device.' : explain(e));
        }
      }
    : null;

  const submit = async (e) => {
    e.preventDefault();
    if (!ok) return;
    const words = wording.trim();
    const why = rationale.trim();
    const who = alias.trim() || 'A citizen';
    const clear = () => {
      setWording('');
      setRationale('');
      setOpen(false);
    };
    if (!id) {
      add({ billId: bill.id, clause, wording: words, rationale: why, author: who, supports: 0 }, 'am');
      return clear();
    }
    // the dropdown holds a label ("Clause 2 — Heading", "Whole bill"); the server wants the number
    const found = /Clause (\d+)/.exec(clause);
    setBusy(true);
    setNote(null);
    try {
      await ensureSeat();
      await post('/bills/' + id + '/amendments', {
        clauseNo: found ? Number(found[1]) : 1,
        wording: words,
        rationale: why,
      });
      clear();
      await refresh();
    } catch (e2) {
      if (e2.offline) {
        add({ billId: bill.id, clause, wording: words, rationale: why, author: who, supports: 0 }, 'am');
        clear();
        setNote('The floor is offline — the amendment is kept on this device.');
      } else {
        setNote(explain(e2, 'The floor would not take that amendment.'));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="amboard reveal">
      <div className="thread-head">
        <h3>Amendments <sup>{list.length}</sup></h3>
        <p>Every amendment lands in the open and is ranked by argument, not by who filed it.</p>
        {!open && (
          <button className="btn-solid" onClick={() => setOpen(true)} data-cursor="Draft">Propose an amendment</button>
        )}
      </div>
      {open && (
        <form className="am-form reveal in" onSubmit={submit}>
          <div className="frow">
            <label htmlFor="am-alias">Standing (optional)</label>
            <input id="am-alias" type="text" maxLength="48" value={alias} placeholder="e.g. Delegate for Finland"
              onChange={(e) => setAlias(e.target.value)} />
          </div>
          <div className="frow">
            <label htmlFor="am-clause">Touches</label>
            <select id="am-clause" value={clause} onChange={(e) => setClause(e.target.value)}>
              {clauses.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <div className="frow">
            <label htmlFor="am-wording">The operative words <em>&mdash; 40 characters minimum, drafted the way it would be printed</em></label>
            <textarea id="am-wording" rows="4" maxLength="700" value={wording} onChange={(e) => setWording(e.target.value)}
              placeholder={'Delete “…” and substitute “…” / Insert after paragraph 2: “…”'} required />
          </div>
          <div className="frow">
            <label htmlFor="am-why">Why it matters (optional)</label>
            <textarea id="am-why" rows="2" maxLength="400" value={rationale} onChange={(e) => setRationale(e.target.value)} />
          </div>
          <div className="cform-foot">
            <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
            {note && <span className="cflag" role="status">{note}</span>}
            <button type="submit" className="btn-solid" disabled={!ok || busy} data-cursor="Table">
              {busy ? 'Tabling…' : 'Table the amendment'}
            </button>
          </div>
        </form>
      )}
      {!open && note && <p className="cflag" role="status" style={{ marginTop: 10 }}>{note}</p>}
      <ul className="amlist">
        {list.length === 0 && <li className="cempty">No amendment has touched this text yet. First word is yours.</li>}
        {list.map((a, i) => <AmendmentRow key={a.id} a={a} n={i + 1} onSecond={onSecond} />)}
      </ul>
    </section>
  );
}
