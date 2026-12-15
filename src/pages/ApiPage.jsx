import { useCallback, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { API_BASE } from '../store/api';
import '../styles/apipage.css';

async function grab(url) {
  try {
    const r = await fetch(url);
    const text = await r.text();
    let body = text;
    try {
      body = JSON.parse(text);
    } catch {
      // it answered, just not in json
    }
    return { status: r.status, body };
  } catch (e) {
    return { status: 0, body: { error: 'nothing answered at ' + url } };
  }
}

const SIMPLE = /^GET (\/api[a-z0-9/_-]*)$/;
const COUNTS = ['bills', 'clauses', 'votes', 'comments', 'ledger', 'wiretap', 'seats'];

export default function ApiPage() {
  const here = useLocation().pathname;
  const [index, setIndex] = useState(null);
  const [health, setHealth] = useState(null);
  const [picked, setPicked] = useState(null);
  const [seen, setSeen] = useState('');

  const load = useCallback(async () => {
    const both = await Promise.all([grab(API_BASE), grab(API_BASE + '/health')]);
    setIndex(both[0]);
    setHealth(both[1].status === 200 ? both[1] : null);
    // opening /api/health goes straight to that answer
    setPicked(here.indexOf('health') >= 0 ? { path: '/api/health', ...both[1] } : null);
    setSeen(new Date().toLocaleTimeString());
  }, [here]);

  useEffect(() => {
    load();
  }, [load]);

  // the api lists its own paths in full, and API_BASE already ends in /api
  async function open(path) {
    const rel = path.indexOf('/api') === 0 ? path.slice(4) : path;
    setPicked({ path, ...(await grab(API_BASE + rel)) });
  }

  const live = health !== null;
  const body = index ? index.body : null;
  const reads = (body && body.read) || [];
  const writes = (body && body.write) || [];

  return (
    <div className="api-page" data-testid="api-page">
      <div className="api-head">
        <div>
          <h1>the floor api</h1>
          <p className="api-where" data-testid="api-address">
            <span className={'api-dot ' + (live ? 'on' : 'off')} />
            {API_BASE}
            <span className="api-when">{seen && 'checked ' + seen}</span>
          </p>
        </div>
        <button type="button" className="api-check" onClick={load}>
          check again
        </button>
      </div>

      {live ? (
        <div className="api-counts">
          {COUNTS.filter((c) => health.body[c] !== undefined).map((c) => (
            <span key={c}>
              <b>{health.body[c]}</b> {c}
            </span>
          ))}
          <span>
            <b>{health.body.mysql}</b> mysql
          </span>
          <span>
            <b>{health.body.db}</b> database
          </span>
        </div>
      ) : (
        <p className="api-warn">
          nothing is answering at that address. start the floor with <code>run.bat</code>, or open this
          page through the tunnel address. the rest of the site keeps running off its saved copy meanwhile.
        </p>
      )}

      <div className="api-grid">
        <div className="api-list">
          <h2>read</h2>
          <ul>
            {reads.map((line) => {
              const hit = line.match(SIMPLE);
              return (
                <li key={line}>
                  {hit ? (
                    <button type="button" onClick={() => open(hit[1])}>
                      {line}
                    </button>
                  ) : (
                    <span>{line}</span>
                  )}
                </li>
              );
            })}
          </ul>
          <h2>write</h2>
          <ul className="api-noget">
            {writes.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>

        <div className="api-out">
          <p className="api-path">
            {picked ? picked.path : 'GET /api'}
            <span className="api-status">{picked ? String(picked.status) : ''}</span>
          </p>
          <pre data-testid="api-output">
            {typeof (picked ? picked.body : body) === 'string'
              ? picked.body
              : JSON.stringify((picked ? picked.body : body) || { waiting: true }, null, 2)}
          </pre>
        </div>
      </div>
    </div>
  );
}
