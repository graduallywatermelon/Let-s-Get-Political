import { useMemo, useState } from 'react';
import { useCollection } from '../store/useCollection';
import { useApi } from '../store/useApi';
import { allBills } from '../store/domain';
import SmartAnchor from '../components/common/SmartAnchor';
import PageIntro from '../components/common/PageIntro';
import SearchField from '../components/common/SearchField';

const ORGS = [['all', 'All'], ['un', 'United Nations'], ['uk', 'United Kingdom'], ['eu', 'European Union'], ['de', 'Germany'], ['citizen', 'Citizen drafts']];

function BillCard({ b, comments, voted }) {
  const draft = !b.seed;
  return (
    <SmartAnchor className={'bcard reveal' + (draft ? ' bcard-draft' : '')} to={'/bill/' + b.id} data-cursor="Read">
      <div className="bc-top">
        <span className="bc-org">{b.orgLabel}</span>
        <span className={'ff-state ' + (draft ? 'gold' : 'ok')}><i aria-hidden="true" />{draft ? 'Citizen draft' : 'Division open'}</span>
      </div>
      <h3>{b.name}</h3>
      <p className="bc-desc">{b.desc}</p>
      {draft
        ? <div className="bc-note">Open for co-signature &middot; argued on its text alone</div>
        : <div className="bc-division">
            <span className="bc-division-label">Support</span>
            <span className="bc-meter"><i data-w={b.meter}></i></span>
            <span className="bc-division-num">{b.meter}%</span>
          </div>}
      <div className="bc-foot">
        <span className="bc-due">{b.due}</span>
        <span className="bc-foot-right">
          {voted
            ? <span className="bc-voted">&#10003; You voted</span>
            : <span>{comments ? comments + ' in the debate' : 'Debate is open'}</span>}
          <span className="bc-open">Read &#8594;</span>
        </span>
      </div>
    </SmartAnchor>
  );
}

export default function BillsPage() {
  const { items: userBills } = useCollection('bills');
  const { items: comments } = useCollection('comments');
  const { items: votes } = useCollection('votes');
  const [org, setOrg] = useState('all');
  const [q, setQ] = useState('');
  // the server list carries comment counts and "you voted" on each row; the local merge is the
  // offline path, not a second source of truth
  const { data, served } = useApi('/bills', { every: 20000 });
  const bills = Array.isArray(data) ? data : allBills(userBills);
  const counts = useMemo(() => ORGS.reduce((acc, [k]) => {
    acc[k] = k === 'all' ? bills.length : bills.filter((b) => b.org === k).length;
    return acc;
  }, {}), [bills]);
  const shown = useMemo(() => bills.filter((b) => {
    if (org !== 'all' && b.org !== org) return false;
    const needle = q.trim().toLowerCase();
    if (!needle) return true;
    return (b.name + ' ' + b.desc + ' ' + b.ref).toLowerCase().includes(needle);
  }), [bills, org, q]);
  const filtering = org !== 'all' || q.trim() !== '';
  return (
    <div className="wrap">
      <PageIntro kicker="The Bills &middot; read it, then take a side"
        lede={<>Every live text on the board, with its division open to you. Vote, argue in the open, or file an
          amendment against the exact words it touches. Citizen drafts sit alongside chamber bills &mdash; same record,
          same scrutiny.</>}>
        The Bills.<br /><em>Yours to amend.</em>
      </PageIntro>
      <div className="toolbar reveal">
        <div className="tb-filters" role="group" aria-label="Filter the bills by body">
          {ORGS.map(([k, label]) => (
            <button key={k} className={'chip' + (org === k ? ' on' : '')} onClick={() => setOrg(k)}
              aria-pressed={org === k} data-cursor="Show">
              {label}<span className="chip-n">{counts[k]}</span>
            </button>
          ))}
        </div>
        <SearchField value={q} onChange={setQ} placeholder="Search titles, references, summaries…" label="Search the bills" />
      </div>
      <div className="list-meta">
        <span><b>{shown.length}</b> of {bills.length} texts &middot; {filtering
          ? <button className="lm-link" onClick={() => { setOrg('all'); setQ(''); }}>clear filters</button>
          : 'drafts carry a petition number, not a chamber one'}</span>
        <span className="lm-note">{served ? '' : 'saved copy'}</span>
        <SmartAnchor className="lm-cta" to="/bills/new" data-cursor="Draft">Propose a bill &#8594;</SmartAnchor>
      </div>
      {shown.length === 0 ? (
        <div className="empty-state reveal in"><b>Nothing matches that yet.</b>Loosen the filter &mdash; or write the
          bill the board is missing. <SmartAnchor to="/bills/new" data-cursor="Draft">Take the Draft Bench &#8594;</SmartAnchor></div>
      ) : (
        <div className="bills-grid">
          {shown.map((b) => (
            <BillCard key={b.id} b={b}
              comments={b.comments ?? comments.filter((c) => c.ref === 'bill:' + b.id).length}
              voted={b.voted ?? votes.some((v) => v.billId === b.id)} />
          ))}
        </div>
      )}
    </div>
  );
}
