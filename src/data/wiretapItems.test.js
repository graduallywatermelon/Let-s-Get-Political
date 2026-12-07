import { describe, it, expect } from 'vitest';
import {
  FEED_FILTERS, KIND_LABEL, DESK_LABEL, deskOf, kindLabel, wiretapFeed,
} from './wiretapItems';

describe('the wiretap files dispatches under real headings', () => {
  it('puts the paper on the row, not the city the desk sits in', () => {
    expect(deskOf({ source: 'aljazeera-9ee3bac18334' })).toBe('Al Jazeera');
    expect(deskOf({ source: 'reuters-778fca1d25bd' })).toBe('Reuters');
    expect(deskOf({ source: 'nytimes-2a1b3c4d5e6f' })).toBe('The New York Times');
    expect(deskOf({ source: 'tribune-a7855fa94c4c' })).toBe('Chandigarh Tribune');
  });

  it('calls anything without a desk its own wire', () => {
    expect(deskOf({ source: 'written' })).toBe('LSGP Wire');
    expect(deskOf({})).toBe('LSGP Wire');
    expect(deskOf(undefined)).toBe('LSGP Wire');
    expect(deskOf({ source: 'somefuturedesk-1' })).toBe('LSGP Wire');
  });

  it('has a heading for every kind the shipped dispatches use', () => {
    const used = new Set(wiretapFeed.map((d) => d.kind));
    used.forEach((k) => expect(KIND_LABEL[k], 'no label for kind ' + k).toBeTruthy());
  });

  it('falls back instead of printing undefined when a feed invents a kind', () => {
    expect(kindLabel({ kind: 'story' })).toBe('From the wire');
    expect(kindLabel({})).toBe('From the wire');
    expect(kindLabel(undefined)).toBe('From the wire');
  });

  it('filters by exactly the headings it can label', () => {
    const chips = FEED_FILTERS.map(([k]) => k);
    Object.keys(KIND_LABEL).forEach((k) => expect(chips).toContain(k));
    FEED_FILTERS.forEach(([k, label]) => {
      if (k === 'all' || k === 'home') return;
      expect(KIND_LABEL[k], 'the ' + k + ' chip has no label').toBeTruthy();
      expect(label).toBe(KIND_LABEL[k]);
    });
  });

  it('knows the four desks the scraper fills', () => {
    expect(Object.keys(DESK_LABEL).sort()).toEqual(['aljazeera', 'nytimes', 'reuters', 'tribune']);
  });
});
