import { describe, it, expect } from 'vitest';
import {
  FEED_FILTERS, KIND_LABEL, DESK_LABEL, deskOf, kindLabel, wiretapFeed,
  leanClass, leanName, leanOf, figuresDiffer,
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

  it('knows the four desks it names locally, and prefers the label the floor sends', () => {
    expect(Object.keys(DESK_LABEL).sort()).toEqual(['aljazeera', 'nytimes', 'reuters', 'tribune']);
    expect(deskOf({ deskLabel: 'The Tribune, Chandigarh', source: 'tribune-a1' })).toBe('The Tribune, Chandigarh');
    expect(deskOf({ source: 'guardian-9f2', deskLabel: '' })).toBe('LSGP Wire');
  });
});

describe('a desk is rated, and says so in words as well as colour', () => {
  it('maps a lean to a class and a name', () => {
    expect(leanClass(-3)).toBe('lean-l3');
    expect(leanClass(-1)).toBe('lean-l1');
    expect(leanClass(0)).toBe('lean-c');
    expect(leanClass(2)).toBe('lean-r2');
    expect(leanName(-3)).toBe('Left');
    expect(leanName(-1)).toBe('Centre-left');
    expect(leanName(0)).toBe('Centre');
    expect(leanName(1)).toBe('Centre-right');
    expect(leanName(3)).toBe('Right');
  });

  it('clamps a rating that wandered off the scale and treats a missing one as centre', () => {
    expect(leanClass(-9)).toBe('lean-l3');
    expect(leanClass(11)).toBe('lean-r3');
    expect(leanOf({})).toBe(0);
    expect(leanOf(undefined)).toBe(0);
    expect(leanOf({ lean: -2 })).toBe(-2);
  });

  it('says when two desks disagree about a number', () => {
    expect(figuresDiffer('IndiGo chaos: 281 flights cancelled', 'Over 160 IndiGo flights cancelled'))
      .toEqual({ ours: ['281'], theirs: ['160'] });
    expect(figuresDiffer('Earthquake kills at least 39', 'Earthquake kills 39, trapping dozens')).toBeNull();
    expect(figuresDiffer('no numbers here', '160 flights')).toBeNull();
  });

  it('does not mistake a clock time or a year for a disputed figure', () => {
    // the first version of this flagged "ours 39, theirs 5/13" because the summary said 5:13am
    expect(figuresDiffer('Quake kills 39 in Gansu', 'Quake kills 39 at 5:13am local time, 2026 report')).toBeNull();
    expect(figuresDiffer('Senate vote 51-49', 'Senate vote 51-49 in 2024')).toBeNull();
  });
});
