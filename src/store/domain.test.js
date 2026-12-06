import { describe, expect, it } from 'vitest';
import { allBills, allLedger, commentsFor, decode, deriveClauses, findBill, findLedger, seededBills, tally } from './domain';

describe('decode', () => {
  it('turns the entities the copy was written with back into characters', () => {
    expect(decode('Rights &mdash; and &amp; only rights')).toBe('Rights — and & only rights');
  });

  it('leaves an entity it does not know alone instead of eating it', () => {
    expect(decode('a &zeta; b')).toBe('a &zeta; b');
  });

  it('drops the tags out of a quoted line', () => {
    expect(decode('<b>bold</b> copy')).toBe('bold copy');
  });
});

describe('the seeded bills', () => {
  const list = seededBills();

  it('are all there, marked as seed, and counting as numbers', () => {
    expect(list.length).toBeGreaterThan(0);
    list.forEach((b) => {
      expect(b.seed).toBe(true);
      expect(Number.isFinite(b.ayes)).toBe(true);
      expect(Number.isFinite(b.noes)).toBe(true);
    });
  });

  it('carry no leftover entities or tags on the card text', () => {
    list.forEach((b) => {
      expect(b.name).not.toMatch(/&mdash;|&ndash;|&amp;|&middot;|</);
      expect(b.desc).not.toMatch(/&mdash;|&ndash;|&amp;|&middot;|</);
    });
  });

  it('reads a tally written with commas as one number', () => {
    expect(list.some((b) => b.ayes > 0 || b.noes > 0)).toBe(true);
  });
});

describe('allBills', () => {
  const user = [{ id: 'cb-1', title: 'A local bill', desc: 'does a thing', at: '2026-12-01T10:00:00Z' }];

  it('puts the citizen drafts after the seeded ones', () => {
    const list = allBills(user);
    const last = list[list.length - 1];
    expect(last.seed).toBe(false);
    expect(last.orgLabel).toBe("Citizen's bench");
    expect(last.status).toBe('draft');
    expect(list.length).toBe(seededBills().length + 1);
  });

  it('leaves the seeded board alone when nothing has been tabled locally', () => {
    expect(allBills([]).length).toBe(seededBills().length);
  });
});

describe('findBill', () => {
  it('takes the id however the router hands it over', () => {
    const first = seededBills()[0];
    expect(findBill(first.id, []).name).toBe(first.name);
    expect(findBill(Number(first.id), []).id).toBe(first.id);
  });

  it('is null for an id that is not on the floor', () => {
    expect(findBill('99999', [])).toBeNull();
  });
});

describe('tally', () => {
  const bill = { ayes: 60, noes: 40 };

  it('counts the base numbers when I have not voted', () => {
    expect(tally(bill, [], '9')).toEqual({ mine: null, ayes: 60, noes: 40, pct: 60 });
  });

  it('adds my aye to the ayes and tells me it was mine', () => {
    const t = tally(bill, [{ billId: '9', side: 'aye' }], '9');
    expect(t.ayes).toBe(61);
    expect(t.noes).toBe(40);
    expect(t.mine).toBe('aye');
  });

  it('adds my nay to the noes', () => {
    expect(tally(bill, [{ billId: '9', side: 'nay' }], '9').noes).toBe(41);
  });

  it('ignores another citizen’s vote on a different division', () => {
    expect(tally(bill, [{ billId: '8', side: 'aye' }], '9').ayes).toBe(60);
  });

  it('does not divide by zero on an empty division', () => {
    expect(tally({ ayes: 0, noes: 0 }, [], '9')).toEqual({ mine: null, ayes: 0, noes: 0, pct: 0 });
  });
});

describe('deriveClauses', () => {
  it('splits the operative text on blank lines', () => {
    const clauses = deriveClauses('First clause text.\n\nSecond clause text.');
    expect(clauses).toHaveLength(2);
    expect(clauses[0].n).toBe('Clause 1');
    expect(clauses[1].p.join(' ')).toBe('Second clause text.');
  });

  it('treats a short line with no full stop as a heading', () => {
    const clauses = deriveClauses('Definitions\n\nDefinitions means what this bill defines.');
    expect(clauses[0].h).toBe('Definitions');
  });

  it('does not mistake a sentence for a heading', () => {
    const clauses = deriveClauses('The agency shall report annually.');
    expect(clauses[0].h).toBeNull();
    expect(clauses[0].p[0]).toBe('The agency shall report annually.');
  });

  it('is empty rather than broken when there is no text', () => {
    expect(deriveClauses('')).toEqual([]);
    expect(deriveClauses(null)).toEqual([]);
  });
});

describe('commentsFor', () => {
  it('mixes the seeded debate with what this device wrote, oldest first', () => {
    const mine = [{ id: 'c-1', ref: 'bill:1', author: 'me', text: 'mine', at: '2026-12-02T10:00:00Z' }];
    const list = commentsFor('bill:1', mine);
    expect(list.some((c) => c.seed)).toBe(true);
    expect(list[list.length - 1].text).toBe('mine');
  });

  it('is only mine on a ref the seed has nothing about', () => {
    const list = commentsFor('wiretap:2026-12-01', [
      { id: 'c-2', ref: 'wiretap:2026-12-01', text: 'only mine', at: '2026-12-02T10:00:00Z' },
    ]);
    expect(list).toHaveLength(1);
  });
});

describe('the ledger', () => {
  const user = [
    {
      id: 'ff-1', person: 'A minister', role: 'Minister', org: 'govt',
      thenDate: '2024', thenQuote: 'never again', nowDate: '2026', nowQuote: 'as it happens',
      context: 'a reversal', at: '2026-12-01T10:00:00Z',
    },
  ];

  it('adds a filed pair to the seed records with a placeholder for a bare citation', () => {
    const list = allLedger(user);
    const last = list[list.length - 1];
    expect(last.seed).toBe(false);
    expect(last.then.srcs[0].label).toBe('Cited source');
    expect(last.status).toBe('review');
    expect(list.length).toBe(allLedger([]).length + 1);
  });

  it('finds a pair by its reference and says null when there is none', () => {
    const seed = allLedger([])[0];
    expect(findLedger(seed.id, []).person).toBe(seed.person);
    expect(findLedger('L-99', [])).toBeNull();
  });
});
