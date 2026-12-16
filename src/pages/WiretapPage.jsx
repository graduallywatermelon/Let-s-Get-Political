import '../styles/wiretap.css';
import { useEffect, useMemo, useState } from 'react';
import PageIntro from '../components/common/PageIntro';
import SearchField from '../components/common/SearchField';
import CommentThread from '../components/common/CommentThread';
import { relTime } from '../store/local';
import { useApi } from '../store/useApi';
import { get as apiGet } from '../store/api';
import {
  FEED_FILTERS, wiretapFeed, wiretapTicker, wiretapStreams, sittings, FLOORS, DEFAULT_FLOOR,
  KIND_LABEL, deskOf, kindLabel, leanClass, leanName, leanOf, figuresDiffer,
} from '../data/wiretapItems';

function useClock(tz) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(now);
}

function Ticker() {
  const run = wiretapTicker.concat(wiretapTicker);
  return (
    <div className="wticker reveal" aria-label="Wire headlines">
      <span className="wt-tag">Tapping now</span>
      <div className="wt-track">
        {run.map((t, i) => (
          <span className="wt-item" key={i} aria-hidden={i >= wiretapTicker.length}>
            <i aria-hidden="true">◆</i>{t}
          </span>
        ))}
      </div>
    </div>
  );
}

function DeskCompare({ d, open }) {
  const [peers, setPeers] = useState(null);
  const [gone, setGone] = useState(false);
  useEffect(() => {
    // twenty cards asking for their story at once is a lot through a thin tunnel, and the ones
    // that lose the race used to sit there claiming the floor was dead. ask only when somebody looks
    if (!open) return undefined;
    let live = true;
    setGone(false);
    apiGet('/wiretap/story/' + encodeURIComponent(d.story))
      .then((res) => { if (live) setPeers(((res && res.items) || []).filter((p) => p.id !== d.id)); })
      .catch(() => { if (live) setGone(true); });
    return () => { live = false; };
  }, [d.story, d.id, open]);

  if (!open) return null;

  if (gone) {
    return <p className="wd-others-off">The other desks on this event did not come back. Close this one and open
      it again to ask once more.</p>;
  }
  if (!peers) return <p className="wd-others-off">Fetching the other desks on this event&hellip;</p>;
  if (!peers.length) return null;
  const mine = d.headline;
  return (
    <div className="wd-others">
      <span className="wd-others-k">Other desks on this event, left to right</span>
      <ul>
        {peers.map((p) => {
          const diff = figuresDiffer(mine, p.headline);
          const link = (p.srcs && p.srcs[0] && p.srcs[0].url) || null;
          return (
            <li key={p.id}>
              <span className={'lean-dot ' + leanClass(p.lean)} aria-hidden="true"></span>
              <em>{deskOf(p)}</em>
              <span className="wd-others-lean">{leanName(p.lean)}</span>
              {diff
                ? <span className="wd-others-diff">figures differ &middot; ours {diff.ours.join('/')} &middot; theirs {diff.theirs.join('/')}</span>
                : null}
              <p>
                {link
                  ? <a href={link} target="_blank" rel="noopener noreferrer" data-cursor="Open">{p.headline}</a>
                  : p.headline}
              </p>
              {p.standfirst ? <p className="wd-others-sum">{p.standfirst}</p> : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function Dispatch({ d, open, onToggle }) {
  const lean = leanOf(d);
  const others = Number(d.outlets || d.peers || 1) - 1;
  return (
    <article id={'wd-' + d.id} className="wd card reveal" data-open={open ? 'true' : 'false'}>
      <div className="wd-head">
        {d.code
          ? <span className="wd-code serif" title={d.country}>{d.code}</span>
          : <span className="wd-code wd-code-wire" aria-hidden="true"></span>}
        <div className="wd-titles">
          <div className="wd-meta">
            {Number(d.lead) > 0
              ? <span className="wd-lead" title={d.leadNote || ''}>{d.lead === 1 ? 'today’s lead' : 'lead ' + d.lead}</span>
              : null}
            <em>{deskOf(d)}</em>
            <span className={'wd-kind k-' + d.kind}>{kindLabel(d)}</span>
            {others > 0
              ? <span className="wd-also" title="other desks filing the same event">
                {others} other {others === 1 ? 'desk' : 'desks'} on this
              </span>
              : null}
            <time dateTime={d.filed}>{relTime(d.filed)}</time>
          </div>
          <h3 className="serif">
            <button className="wd-toggle" onClick={onToggle} aria-expanded={open}
              aria-controls={'wd-body-' + d.id} data-cursor={open ? 'Close' : 'Read'}>
              {d.headline}
              <span className="wd-sr">{open ? ' — close this dispatch' : ' — read this dispatch'}</span>
            </button>
          </h3>
          {d.standfirst ? <p className="wd-lede">{d.standfirst}</p> : null}
        </div>
        <span className={'wd-mark ' + leanClass(lean)} aria-hidden="true"
          title={deskOf(d) + ' \u00b7 rated ' + leanName(lean)}></span>
      </div>
      <div className="wd-body" id={'wd-body-' + d.id} inert={open ? undefined : ''}>
        <div className="wd-body-in">
        {d.figures && d.figures.length ? (
          <div className="wd-figs">
            {d.figures.map(([n, l]) => (
              <div className="wd-fig" key={l}><b className="serif">{n}</b><span>{l}</span></div>
            ))}
          </div>
        ) : null}
        {d.body.map((p, i) => <p className="wd-p" key={i}>{p}</p>)}
        {d.story && others > 0 ? <DeskCompare d={d} open={open} /> : null}
        <div className="wd-src">
          <span className="wd-src-k">Where this comes from</span>
          {d.place ? <span className="wd-wire">filed from {d.place}</span> : null}
          <ul>
            {d.srcs.map((s) => (
              <li key={s.url}>
                <a href={s.url} target="_blank" rel="noopener noreferrer" data-cursor="Open">{s.label}
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
                    <path d="M7 17L17 7M17 7h-8M17 7v8" />
                  </svg>
                </a>
              </li>
            ))}
          </ul>
        </div>
        </div>
      </div>
    </article>
  );
}

const PAGE = 20;

function Floor({ stream, onPick, tz, latest = [], onOpen = () => {} }) {
  const [playing, setPlaying] = useState(true);
  const clock = useClock('Asia/Kolkata');
  const floor = FLOORS[tz] || DEFAULT_FLOOR;
  useEffect(() => setPlaying(false), [stream.id]);
  return (
    <aside className="wfloor reveal">
      <div className="wf-flag">
        <span className="wf-live"><i aria-hidden="true" />{stream.standing === 'live' ? 'On the floor' : 'This sitting, on tape'}</span>
        <span className="wf-feed">{stream.feed}</span>
      </div>
      <div className="wf-screen">
        {playing
          ? <iframe className="wf-vid" src={'https://www.youtube-nocookie.com/embed/' + stream.videoId + '?autoplay=1&rel=0'}
              title={stream.title} allow="accelerometer; autoplay; clipboard-write; encrypted-media; picture-in-picture"
              allowFullScreen data-cursor="Live" />
          : <button className="wf-poster" onClick={() => setPlaying(true)} data-cursor="Play">
              <img src={'https://i.ytimg.com/vi/' + stream.videoId + '/hqdefault.jpg'} alt="" loading="lazy" />
              <span className="wf-play" aria-hidden="true"></span>
              <span className="wf-poster-t">Play the sitting</span>
            </button>}
      </div>
      <h3 className="wf-title serif">{stream.title}</h3>
      <p className="wf-note">{stream.note}</p>
      <div className="wf-links">
        <a href={stream.url} target="_blank" rel="noopener noreferrer" data-cursor="YouTube">Watch on YouTube</a>
        <a href={floor.portalUrl} target="_blank" rel="noopener noreferrer" data-cursor="NeVA">{floor.portal}</a>
      </div>
      <div className="wf-own">
        <div className="wf-own-h">Your own floor</div>
        <p className="wf-own-c"><a href={floor.channelUrl} target="_blank" rel="noopener noreferrer" data-cursor="Channel">{floor.channel} &mdash; standing channel</a></p>
      </div>
      <div className="wf-now">
        <div className="wf-switch-h">On the wire, freshest first</div>
        <ul>
          {latest.map((d) => (
            <li key={d.id}>
              <button onClick={() => onOpen(d.id)} data-cursor="Open">
                <span className="wf-now-top">
                  <i className={'lean-dot ' + leanClass(leanOf(d))} aria-hidden="true"></i>
                  <b>{deskOf(d)}</b>
                  <span className="wf-now-t">{relTime(d.filedAt || d.filed)}</span>
                </span>
                <span className="wf-now-h">{d.headline}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="wf-switch">
        <div className="wf-switch-h">Other sittings of this session</div>
        <ul>
          {wiretapStreams.map((s) => (
            <li key={s.id}>
              <button className={'wf-sw' + (s.id === stream.id ? ' on' : '')} onClick={() => onPick(s)}
                aria-pressed={s.id === stream.id} data-cursor="Feed">
                <span className="wf-sw-feed">{s.feed}</span>
                <span className="wf-sw-title">{s.title.replace(/^\[Live\]\s*/, '')}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="wf-diary">
        <div className="wf-switch-h">The sitting, day by day</div>
        <ol>
          {sittings.map(([day, note]) => (
            <li key={day}><b className="serif">{day}</b><span>{note}</span></li>
          ))}
        </ol>
      </div>
      <p className="wf-clock">Chandigarh reads <b>{clock}</b> while you read this.</p>
    </aside>
  );
}

export default function WiretapPage() {
  const [kind, setKind] = useState('all');
  const [q, setQ] = useState('');
  const [openId, setOpenId] = useState(wiretapFeed[0].id);
  const [stream, setStream] = useState(wiretapStreams[0]);
  const tz = useMemo(() => {
    try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return ''; }
  }, []);

  const { data: wire } = useApi('/wiretap?origin=scraped', { every: 300000 });
  const live = (wire && Array.isArray(wire.items)) ? wire.items : [];
  // one event, one card. the floor files a story once however many desks covered it, and the
  // other versions stay behind that card (DeskCompare fetches them when it opens); this pass
  // keeps that true for a fallback feed or an older floor that still sends both copies
  const feed = useMemo(() => {
    const filed = live.length ? live.concat(wiretapFeed) : wiretapFeed;
    const seen = new Set();
    return filed.filter((d) => {
      const key = d.story || d.id;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [live]);
  const counts = useMemo(() => FEED_FILTERS.reduce((acc, [k]) => {
    acc[k] = k === 'all' ? feed.length
      : k === 'home' ? feed.filter((d) => d.code === 'IN').length
      : feed.filter((d) => d.kind === k).length;
    return acc;
  }, {}), [feed]);
  const shown = useMemo(() => feed.filter((d) => {
    if (kind === 'home' && d.code !== 'IN') return false;
    if (kind !== 'all' && kind !== 'home' && d.kind !== kind) return false;
    const needle = q.trim().toLowerCase();
    if (!needle) return true;
    const hay = [d.headline, d.standfirst, d.country, d.place, deskOf(d), d.body.join(' ')].join(' ');
    return hay.toLowerCase().includes(needle);
  }), [kind, q, feed]);
  const filtering = kind !== 'all' || q.trim() !== '';

  const [limit, setLimit] = useState(PAGE);
  useEffect(() => { setLimit(PAGE); }, [kind, q]);
  const visible = useMemo(() => shown.slice(0, limit), [shown, limit]);

  const latest = useMemo(() => {
    const seen = new Set();
    return feed.slice()
      .sort((a, b) => String(b.filedAt || '').localeCompare(String(a.filedAt || '')))
      .filter((d) => { const k = deskOf(d); if (seen.has(k)) return false; seen.add(k); return true; })
      .slice(0, 6);
  }, [feed]);
  const reveal = (id) => {
    const at = shown.findIndex((d) => d.id === id);
    if (at >= limit) setLimit(at + PAGE);
    setOpenId(id);
    const node = document.getElementById('wd-' + id);
    if (node) node.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
  return (
    <div className="wrap wiretap">
      <PageIntro kicker="The Wiretap &middot; what the world is deciding today"
        lede={<>{feed.length} stories from {new Set(feed.map((d) => String(d.source || 'written').split('-')[0])).size} desks, one page, taken in turn &mdash; one card per event, with every desk that filed it folded into it. Votes counted, streets moving and houses sitting &mdash; each dispatch with
          its numbers and the reports behind them, and the floor of <em>your own</em> legislature running beside it.</>}>
        The Wiretap.<br /><em>Where the world is arguing,</em><br />today.
      </PageIntro>

      <Ticker />

      <div className="wiretap-grid">
        <div className="wcol">
          <div className="toolbar reveal">
            <div className="tb-filters" role="group" aria-label="Filter the wiretap by what is happening">
              {FEED_FILTERS.filter(([k]) => k === 'all' || counts[k] > 0).map(([k, label]) => (
                <button key={k} className={'chip' + (kind === k ? ' on' : '')} onClick={() => setKind(k)}
                  aria-pressed={kind === k} data-cursor="Filter">
                  {label}<span className="chip-n">{counts[k]}</span>
                </button>
              ))}
            </div>
            <SearchField value={q} onChange={setQ} placeholder="Brazil, Serbia, DA, Kartarpur…" label="Search the wiretap" />
          </div>

          <div className="wd-legend reveal">
            <span className="wd-legend-k">The mark on a dispatch is how we rate the desk that filed it:</span>
            <span className="wd-legend-i"><i className="lean-dot lean-l3" aria-hidden="true"></i>left</span>
            <span className="wd-legend-i"><i className="lean-dot lean-l1" aria-hidden="true"></i>centre-left</span>
            <span className="wd-legend-i"><i className="lean-dot lean-c" aria-hidden="true"></i>centre</span>
            <span className="wd-legend-i"><i className="lean-dot lean-r1" aria-hidden="true"></i>centre-right</span>
            <span className="wd-legend-i"><i className="lean-dot lean-r3" aria-hidden="true"></i>right</span>
          </div>

          <div className="list-meta reveal">
            <span>Filed 27 &ndash; 28 October 2026</span>
            <b>{shown.length}</b>
            <span className="lm-note">{shown.length === 1 ? 'story' : 'stories'}{filtering ? ' match your filter' : ' open on the wiretap'}</span>
          </div>

          {shown.length === 0
            ? <div className="wempty reveal">Nothing filed under that. Clear the filter, or <a href="/ledger/new" data-cursor="File">send us the dispatch</a>.</div>
            : visible.map((d) => (
              <Dispatch key={d.id} d={d} open={openId === d.id}
                onToggle={() => setOpenId(openId === d.id ? '' : d.id)} />
            ))}

          {shown.length === 0 ? null : (visible.length < shown.length
            ? <button className="wmore reveal" onClick={() => setLimit((n) => n + PAGE)} data-cursor="Load more">
              Load {Math.min(PAGE, shown.length - visible.length)} more
              <span>{visible.length} of {shown.length} shown</span>
            </button>
            : <p className="wend reveal">The whole wire is open &mdash; {shown.length} stories.</p>)
          }

          <CommentThread refKey="wiretap:27-10-2026" title="The common room"
            note="One thread for the day’s filing. Bring the source, keep the temper." />
        </div>

        <Floor stream={stream} onPick={setStream} tz={tz} latest={latest} onOpen={reveal} />
      </div>
    </div>
  );
}
