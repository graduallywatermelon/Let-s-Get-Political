/*
  Dumps the website's own demo content into server/seed/web.json, which the java side loads into
  mysql at boot (lgp.db.Seed). Run with:  node scripts/export-seed.mjs

  Only things a citizen can argue with go in the file: bills, their clause text, ledger pairs,
  the seed amendments and comments, and the wiretap dispatches. Menus, footer links, hero words,
  arena copy and roadmap cards stay in src/data where they belong to the page, not the floor.
*/
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { bills } from '../src/data/bills.js';
import { billDocs, ORG_LABELS } from '../src/data/billDocs.js';
import { ledgerRecords } from '../src/data/ledgerRecords.js';
import { SEED_COMMENTS, seedAmendments } from '../src/data/social.js';
import { wiretapFeed, wiretapStreams, wiretapTicker, sittings } from '../src/data/wiretapItems.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, '..', 'server', 'seed', 'web.json');

/* the seed copy is written with html entities because it used to go straight into innerHTML */
const ENTITIES = [
  ['&mdash;', '—'], ['&ndash;', '–'], ['&amp;', '&'], ['&lt;', '<'], ['&gt;', '>'],
  ['&rsquo;', '’'], ['&lsquo;', '‘'], ['&ldquo;', '“'], ['&rdquo;', '”'], ['&hellip;', '…'],
  ['&nbsp;', ' '], ['&apos;', "'"], ['&quot;', '"'],
];

function text(s) {
  let out = String(s == null ? '' : s).replace(/\r/g, '').trim();
  for (const [from, to] of ENTITIES) out = out.split(from).join(to);
  return out;
}

/* something that has to sit on one line, however the source wrapped it */
function flat(s) {
  return text(s).replace(/\s+/g, ' ');
}

/* "18,402" -> 18402 */
function num(s) {
  const n = parseInt(String(s == null ? '0' : s).replace(/[^0-9-]/g, ''), 10);
  return Number.isNaN(n) ? 0 : n;
}

/* "closes Fri 19 Sep, 22:00 GMT" is only a caption. the real deadline needs a date, and the seed
   dates are in the past, so each bill is given a fresh one a few days out and the caption is kept
   beside it for display. */
const OPEN_DAYS = [2, 4, 6, 9, 12, 15];

const seed = {
  madeOn: new Date().toISOString(),
  orgLabels: ORG_LABELS,

  bills: bills.map((b, i) => {
    const doc = billDocs[b.id] || {};
    return {
      id: b.id,
      org: b.org,
      orgLabel: flat(b.orgLabel),
      ref: flat(b.ref),
      name: flat(b.name),
      desc: text(b.desc),
      dueLabel: flat(b.due),
      openDays: OPEN_DAYS[i % OPEN_DAYS.length],
      baseAyes: num(b.ayes),
      baseNoes: num(b.noes),
      sponsor: flat(doc.sponsor),
      procedure: flat(doc.procedure),
      reading: flat(doc.reading),
      summaryLead: text(doc.summaryLead),
      bullets: (doc.bullets || []).map(text),
      clauses: (doc.clauses || []).map((c, n) => ({
        no: n + 1,
        label: text(c.n),
        heading: text(c.h),
        paragraphs: (c.p || []).map(text),
      })),
    };
  }),

  ledger: ledgerRecords.map((r) => ({
    id: r.id,
    person: text(r.person),
    role: text(r.role),
    org: r.org,
    thenDate: text(r.then && r.then.date),
    thenQuote: text(r.then && r.then.quote),
    thenSrcs: ((r.then && r.then.srcs) || []).map((s) => ({ label: text(s.label), url: text(s.url) })),
    nowDate: text(r.now && r.now.date),
    nowQuote: text(r.now && r.now.quote),
    nowTag: text((r.now && r.now.tag) || ''),
    nowSrcs: ((r.now && r.now.srcs) || []).map((s) => ({ label: text(s.label), url: text(s.url) })),
    context: text(r.context),
    status: text(r.status),
    checks: num(r.checks),
  })),

  amendments: seedAmendments.map((a) => ({
    billId: num(a.billId),
    clause: text(a.clause),
    author: text(a.author),
    at: a.at,
    wording: text(a.wording),
    rationale: text(a.rationale),
    supports: num(a.supports),
    status: text(a.status),
  })),

  comments: Object.entries(SEED_COMMENTS).flatMap(([ref, list]) =>
    list.map((c) => ({ ref, author: text(c.author), at: c.at, text: text(c.text) })),
  ),

  wiretap: {
    feed: wiretapFeed.map((w) => ({
      id: w.id,
      kind: w.kind,
      country: text(w.country),
      code: w.code,
      place: text(w.place),
      filed: w.filed,
      headline: text(w.headline),
      standfirst: text(w.standfirst),
      body: (w.body || []).map(text),
      figures: (w.figures || []).map((f) => (Array.isArray(f) ? f.map(text) : text(f))),
      srcs: (w.srcs || []).map((s) => (typeof s === 'string' ? { label: text(s), url: '' } : { label: text(s.label), url: text(s.url) })),
    })),
    streams: wiretapStreams.map((s) => ({ ...s, title: text(s.title), note: text(s.note) })),
    ticker: wiretapTicker.map(text),
    sittings: sittings.map((s) => s.map(text)),
  },
};

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(seed, null, 2) + '\n');

console.log('wrote', OUT);
console.log('  bills     ', seed.bills.length, 'with', seed.bills.reduce((n, b) => n + b.clauses.length, 0), 'clauses');
console.log('  ledger    ', seed.ledger.length);
console.log('  amendments', seed.amendments.length);
console.log('  comments  ', seed.comments.length);
console.log('  wiretap   ', seed.wiretap.feed.length, 'dispatches,', seed.wiretap.streams.length, 'streams');
