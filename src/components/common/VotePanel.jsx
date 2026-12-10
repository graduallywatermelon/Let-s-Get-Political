import { useEffect, useState } from 'react';
import { useCollection } from '../../store/useCollection';
import { useApi } from '../../store/useApi';
import { post, del, serverId, explain } from '../../store/api';
import { useFloor } from '../../store/FloorContext';
import { tally } from '../../store/domain';
import { fmtCount } from '../../store/local';

export default function VotePanel({ bill }) {
  const { requireSeat, seated } = useFloor();
  const { items, add, update } = useCollection('votes');
  const { data: fromServer, served, refresh } = useApi('/bills/' + bill.id + '/tally', {
    enabled: !!serverId(bill.id),
  });
  const [answer, setAnswer] = useState(null);
  const [pending, setPending] = useState(false);
  const [note, setNote] = useState(null);

  useEffect(() => {
    setAnswer(null);
    setNote(null);
  }, [seated]);

  const id = serverId(bill.id);
  const remote = id ? answer || (served ? fromServer : null) : null;
  const t = remote || tally(bill, items, bill.id);
  const localMine = items.find((v) => v.billId === bill.id);
  const mine = remote ? remote.mine : localMine ? localMine.side : null;

  const localCast = (side) => {
    if (localMine) update(localMine.id, { side });
    else add({ billId: bill.id, side }, 'v');
  };

  const cast = async (side) => {
    if (!id) return localCast(side);
    if (!requireSeat('Sign in to vote on this division.')) {
      setNote('Sign in to vote on this division.');
      return;
    }
    setPending(true);
    setNote(null);
    try {
      const out = side === null ? await del('/bills/' + id + '/vote') : await post('/bills/' + id + '/vote', { side });
      setAnswer(out);
      setPending(false);
      refresh();
    } catch (e) {
      setPending(false);
      if (e.offline) {
        localCast(side);
        setNote('The floor is offline — your vote is kept on this device and can be re-cast when it returns.');
        return;
      }
      setNote(explain(e));
    }
  };

  return (
    <div className={'votebox' + (mine ? ' voted' : '')}>
      <div className="vb-kick">{mine ? 'Your division bell has rung' : 'How do you call it?'}</div>
      {!mine ? (
        <div className="vb-buttons">
          <button className="vb-aye" disabled={pending} onClick={() => cast('aye')} data-cursor="Aye">
            Aye<em>{pending ? 'calling…' : 'for the bill'}</em>
          </button>
          <button className="vb-no" disabled={pending} onClick={() => cast('nay')} data-cursor="Nay">
            Nay<em>{pending ? 'calling…' : 'against it'}</em>
          </button>
        </div>
      ) : (
        <>
          <div className="vb-result">
            <span><b>{t.pct}%</b> aye &middot; {fmtCount(t.ayes)} &mdash; {fmtCount(t.noes)} nay <b>{100 - t.pct}%</b></span>
            <div className="vb-bar" role="img" aria-label={t.pct + ' percent aye'}>
              <i className="aye" style={{ width: t.pct + '%' }}></i>
              <i className="nay" style={{ width: (100 - t.pct) + '%' }}></i>
            </div>
          </div>
          <p className="vb-called">You voted <b>{mine === 'aye' ? 'Aye' : 'Nay'}</b>. Your name goes to the division list with the timestamp.</p>
          <button className="vb-change" disabled={pending}
            onClick={() => cast(mine === 'aye' ? 'nay' : 'aye')} data-cursor="Flip">Change my vote</button>
        </>
      )}
      {note && <p className="vb-called" role="status">{note}</p>}
    </div>
  );
}
