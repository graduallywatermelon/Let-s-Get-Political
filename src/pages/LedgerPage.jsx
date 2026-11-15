import { useMemo, useState } from 'react';
import { useCollection } from '../store/useCollection';
import { allLedger } from '../store/domain';
import { useApi } from '../store/useApi';
import SmartAnchor from '../components/common/SmartAnchor';
import PageIntro from '../components/common/PageIntro';
import SearchField from '../components/common/SearchField';

const FILTERS = [['all', 'The whole book'], ['verified', 'Verified'], ['review', 'Awaiting review']];

function LedgerCard({ r, debates, checks }) {
  const verified = r.status === 'verified';
  return (
    <SmartAnchor className="ffcard reveal" to={'/ledger/' + r.id} data-cursor="Weigh">
      <div className="ff-who">
        <div>
          <h3>{r.person}</h3>
          <span className="ff-role">{r.role} &middot; {r.org.toUpperCase()}</span>
        </div>
        <span className={'ff-state ' + (verified ? 'ok' : 'wait')}>
          <i aria-hidden="true" />{verified ? 'Verified pair' : 'Awaiting review'}
        </span>
      </div>
      <div className="ff-half then">
        <div className="ff-stamp"><b>Then</b> {r.then.date}</div>
        <p className="ff-quote">{r.then.quote}</p>
      </div>
      <div className="ff-mid"><span aria-hidden="true">&#8594;</span></div>
      <div className="ff-half now ff-now">
        <div className="ff-stamp"><b>Now</b> {r.now.date}<em>{r.now.tag}</em></div>
        <p className="ff-quote">{r.now.quote}</p>
      </div>
      <div className="ff-foot">
        <span>{debates ? debates + ' in the debate' : 'Nothing argued yet'}</span>
        <span className="ff-foot-spacer"></span>
        <span>&#10003; {checks.toLocaleString('en-GB')} cross-checks</span>
        <span className="ff-open">Open the pair &#8594;</span>
      </div>
    </SmartAnchor>
  );
}

export default function LedgerPage() {
  const { items: userEntries } = useCollection('flipflops');
  const { items: comments } = useCollection('comments');
  const { items: verifies } = useCollection('verifies');
  const [status, setStatus] = useState('all');
  const [q, setQ] = useState('');
  const { data, served } = useApi('/ledger', { every: 25000 });
  const records = Array.isArray(data) ? data : allLedger(userEntries);
  // a row from the server carries its own debate count and check count for this reader
  const onServer = (r) => typeof r.comments === 'number';
  const counts = useMemo(() => FILTERS.reduce((acc, [k]) => {
    acc[k] = k === 'all' ? records.length : records.filter((r) => r.status === k).length;
    return acc;
  }, {}), [records]);
  const shown = useMemo(() => records.filter((r) => {
    if (status !== 'all' && r.status !== status) return false;
    const needle = q.trim().toLowerCase();
    if (!needle) return true;
    return (r.person + ' ' + r.role + ' ' + r.then.quote + ' ' + r.now.quote).toLowerCase().includes(needle);
  }), [records, status, q]);
  const filtering = status !== 'all' || q.trim() !== '';
  return (
    <div className="wrap">
      <PageIntro kicker="The Flip-Flop Ledger &middot; power, audited"
        lede={<>Promises and votes, paired with dates and sources you can open yourself. Anyone can propose an
          addition &mdash; nothing enters the book without its citations, and every pair stays debatable in the open.</>}>
        What they said.<br />What they did. <em>The line between them.</em>
      </PageIntro>
      <div className="toolbar reveal">
        <div className="tb-filters" role="group" aria-label="Filter the ledger by review state">
          {FILTERS.map(([k, label]) => (
            <button key={k} className={'chip' + (status === k ? ' on' : '')} onClick={() => setStatus(k)}
              aria-pressed={status === k} data-cursor="Show">
              {label}<span className="chip-n">{counts[k]}</span>
            </button>
          ))}
        </div>
        <SearchField value={q} onChange={setQ} placeholder="Search a person, an office, a quote…" label="Search the ledger" />
      </div>
      <div className="list-meta">
        <span><b>{shown.length}</b> of {records.length} pairs &middot; {filtering
          ? <button className="lm-link" onClick={() => { setStatus('all'); setQ(''); }}>clear filters</button>
          : 'proposed entries stay “awaiting review” until the sources are re-read'}</span>
        <span className="lm-note"></span>
        <SmartAnchor className="lm-cta" to="/ledger/new" data-cursor="Add">Propose an addition &#8594;</SmartAnchor>
      </div>
      {shown.length === 0 ? (
        <div className="empty-state reveal in"><b>No pair matches that yet.</b>The record is wide but not infinite.
          Try another name &mdash; or file the pairing you noticed. <SmartAnchor to="/ledger/new">Add it &#8594;</SmartAnchor></div>
      ) : (
        <div>
          {shown.map((r) => (
            <LedgerCard key={r.id} r={r}
              debates={onServer(r) ? r.comments : comments.filter((c) => c.ref === 'ledger:' + r.id).length}
              checks={onServer(r) ? r.checks : (r.checks || 0) + verifies.filter((v) => v.entryId === r.id).length} />
          ))}
        </div>
      )}
    </div>
  );
}
