import '../styles/wiretap.css';
import { useEffect, useMemo, useState } from 'react';
import PageIntro from '../components/common/PageIntro';
import SearchField from '../components/common/SearchField';
import CommentThread from '../components/common/CommentThread';
import { relTime } from '../store/local';
import { useApi } from '../store/useApi';
import {
  FEED_FILTERS, wiretapFeed, wiretapTicker, wiretapStreams, sittings, FLOORS, DEFAULT_FLOOR,
  KIND_LABEL, deskOf, kindLabel,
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

export function Dispatch({ d, open, onToggle }) {
  return (
    <article className="wd card reveal" data-open={open ? 'true' : 'false'}>
      <div className="wd-head">
        {d.code
          ? <span className="wd-code serif" title={d.country}>{d.code}</span>
          : <span className="wd-code wd-code-wire" aria-hidden="true"></span>}
        <div className="wd-titles">
          <div className="wd-meta">
            <em>{deskOf(d)}</em>
            <span className={'wd-kind k-' + d.kind}>{kindLabel(d)}</span>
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
        <span className="wd-mark" aria-hidden="true"></span>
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

function Floor({ stream, onPick, tz }) {
  const [playing, setPlaying] = useState(true);
  const clock = useClock('Asia/Kolkata');
  const matched = FLOORS[tz];
  const floor = matched || DEFAULT_FLOOR;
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
        <p>{matched
          ? <>Your clock reads <b>{tz}</b>, so this page carries <b>{floor.floor}</b> live by default.</>
          : <>Your clock reads <b>{tz || 'unknown'}</b> and we hold no feed for it yet &mdash; so the demo runs on <b>{floor.floor}</b>, {floor.place}.</>}</p>
        <p className="wf-own-c"><a href={floor.channelUrl} target="_blank" rel="noopener noreferrer" data-cursor="Channel">{floor.channel} &mdash; standing channel</a></p>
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
  // dispatches brought in by scripts/scrape_wiretap.py sit above the eight written for this page
  const { data: wire } = useApi('/wiretap?origin=scraped', { every: 300000 });
  const live = (wire && Array.isArray(wire.items)) ? wire.items : [];
  const feed = useMemo(() => (live.length ? live.concat(wiretapFeed) : wiretapFeed), [live]);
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
  return (
    <div className="wrap wiretap">
      <PageIntro kicker="The Wiretap &middot; what the world is deciding today"
        lede={<>{feed.length} dispatches from {new Set(feed.map((d) => String(d.source || 'written').split('-')[0])).size} desks, one page, taken in turn. Votes counted, streets moving and houses sitting &mdash; each dispatch with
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

          <div className="list-meta reveal">
            <span>Filed 27 &ndash; 28 October 2026</span>
            <b>{shown.length}</b>
            <span className="lm-note">{shown.length === 1 ? 'dispatch' : 'dispatches'}{filtering ? ' match your filter' : ' open on the wiretap'}</span>
          </div>

          {shown.length === 0
            ? <div className="wempty reveal">Nothing filed under that. Clear the filter, or <a href="/ledger/new" data-cursor="File">send us the dispatch</a>.</div>
            : shown.map((d) => (
              <Dispatch key={d.id} d={d} open={openId === d.id}
                onToggle={() => setOpenId(openId === d.id ? '' : d.id)} />
            ))}

          <CommentThread refKey="wiretap:27-10-2026" title="The common room"
            note="One thread for the day’s filing. Bring the source, keep the temper." />
        </div>

        <Floor stream={stream} onPick={setStream} tz={tz} />
      </div>
    </div>
  );
}
