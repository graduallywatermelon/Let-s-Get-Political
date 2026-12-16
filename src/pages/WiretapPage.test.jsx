import { describe, it, expect, vi } from 'vitest';
import { render, fireEvent, waitFor } from '@testing-library/react';
import WiretapPage, { Dispatch } from './WiretapPage';
import { FloorProvider } from '../store/FloorContext';
import { wiretapFeed } from '../data/wiretapItems';

const TOTAL = 45 + wiretapFeed.length;

const { wire } = vi.hoisted(() => ({ wire: { items: [], streams: [], ticker: [], sittings: [] } }));
vi.mock('../store/useApi', () => ({
  useApi: (path) => ({
    data: String(path).indexOf('/comments') > -1 ? { items: [] } : wire,
    offline: false, loading: false, error: null, refresh: () => {},
  }),
}));

const filing = (n) => Array.from({ length: n }, (_, i) => ({
  id: 'x' + i, kind: 'wire', country: 'Nowhere', code: '', place: 'Ramapore',
  headline: 'Dispatch number ' + i, standfirst: '', body: [], figures: [], srcs: [],
  filed: '2026-12-13T0' + (i % 8) + ':10:00.000', filedAt: '2026-12-13T0' + (i % 8) + ':10:00.000',
  lean: 0, source: 'reuters-' + i, deskLabel: PAPERS[i % PAPERS.length], peers: 1, origin: 'scraped',
}));

const PAPERS = ['Reuters', 'Al Jazeera', 'The Hindu', 'OpIndia', 'The Guardian', 'Fox News', 'WSJ'];

const world = {
  id: 'aljazeera-9ee3bac18334', kind: 'crisis', country: 'World', code: '', place: 'Doha',
  filed: '2026-12-14T04:10:00.000', headline: 'Earthquake in northwest China kills at least 39',
  standfirst: 'State media say the quake struck Gansu province at 5:13am local time.',
  body: ['Several homes and buildings collapsed.'], figures: [],
  srcs: [{ label: 'Al Jazeera', url: 'https://example.org/quake' }], source: 'aljazeera-9ee3bac18334',
};

const local = {
  ...world, id: 'tribune-a7855fa94c4c', source: 'tribune-a7855fa94c4c', kind: 'court',
  code: 'IN', country: 'India · Punjab', place: 'Chandigarh',
  headline: 'Man arrested with pistol in Panchkula', standfirst: '',
};

const row = (d, open) => render(<Dispatch d={d} open={!!open} onToggle={() => {}} />);

describe('a dispatch row keeps its shape', () => {
  it('names the paper and the desk instead of the city the desk sits in', () => {
    const { container } = row(world);
    expect(container.querySelector('.wd-meta em').textContent).toBe('Al Jazeera');
    expect(container.querySelector('.wd-kind').textContent).toBe('Crisis desk');
    expect(container.querySelector('.wd-meta em').textContent).not.toBe('Doha');
  });

  it('keeps the country track occupied when a dispatch has no country', () => {
    const { container } = row(world);
    expect(container.querySelector('.wd-head > :first-child')).toHaveClass('wd-code');
  });

  it('still prints the country code when the desk filed one', () => {
    const { container } = row(local);
    expect(container.querySelector('.wd-code').textContent).toBe('IN');
    expect(container.querySelector('.wd-meta em').textContent).toBe('Chandigarh Tribune');
    expect(container.querySelector('.wd-kind').className).toContain('k-court');
  });

  it('prints no standfirst and no figures band when the feed had neither', () => {
    const { container } = row(local);
    expect(container.querySelector('.wd-lede')).toBeNull();
    expect(container.querySelector('.wd-figs')).toBeNull();
  });

  it('carries the standfirst it does have', () => {
    const { container } = row(world);
    expect(container.querySelector('.wd-lede').textContent).toContain('Gansu province');
  });

  it('files the city with the sources, not on the headline line', () => {
    const { container } = row(local, true);
    expect(container.querySelector('.wd-wire').textContent).toBe('filed from Chandigarh');
  });

  it('colours the open/close mark with the desk it belongs to', () => {
    const left = row({ ...world, lean: -2, deskLabel: 'The Guardian' });
    expect(left.container.querySelector('.wd-mark').className).toContain('lean-l2');
    const right = row({ ...world, lean: 3, deskLabel: 'OpIndia' });
    expect(right.container.querySelector('.wd-mark').className).toContain('lean-r3');
    expect(right.container.querySelector('.wd-mark').getAttribute('title')).toBe('OpIndia \u00b7 rated Right');
  });

  it('asks for the other desks only when the card is opened', async () => {
    const calls = [];
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      calls.push(String(url));
      return { status: 200, text: async () => JSON.stringify({ story: 'reuters-ea5d', items: [] }) };
    }));
    const shared = { ...world, story: 'reuters-ea5d', peers: 3, outlets: 3 };
    row(shared, false);
    expect(calls.length).toBe(0);
    row(shared, true);
    await waitFor(() => expect(calls.some((u) => u.indexOf('/wiretap/story/reuters-ea5d') > -1)).toBe(true));
    vi.unstubAllGlobals();
  });

  it('marks the story the desk chose to lead with', () => {
    const { container } = row({ ...world, lead: 1, leadNote: 'leaders confronted Putin over Ukraine' });
    const badge = container.querySelector('.wd-lead');
    expect(badge.textContent).toBe('today’s lead');
    expect(badge.getAttribute('title')).toBe('leaders confronted Putin over Ukraine');
    expect(row({ ...world, lead: 2 }).container.querySelector('.wd-lead').textContent).toBe('lead 2');
    expect(row(world).container.querySelector('.wd-lead')).toBeNull();
  });

  it('says how many other desks are standing on the same event', () => {
    const { container } = row({ ...world, story: 'reuters-ea5d', peers: 4 });
    expect(container.querySelector('.wd-also').textContent).toBe('3 other desks on this');
    expect(row(world).container.querySelector('.wd-also')).toBeNull();
    expect(row({ ...world, peers: 2 }).container.querySelector('.wd-also').textContent)
      .toBe('1 other desk on this');
  });
});

describe('the wiretap opens a page at a time', () => {
  it('shows twenty dispatches and offers the rest', () => {
    wire.items = filing(45);
    const { container } = render(<FloorProvider><WiretapPage /></FloorProvider>);
    expect(container.querySelectorAll('.wd').length).toBe(20);
    expect(container.querySelector('.list-meta b').textContent).toBe(String(TOTAL));
    expect(container.querySelector('.wmore').textContent).toContain('Load 20 more');
    expect(container.querySelector('.wmore span').textContent).toBe('20 of ' + TOTAL + ' shown');
    expect(container.querySelector('.wend')).toBeNull();
  });

  it('loads the next twenty, then the last five, then says the wire is whole', () => {
    wire.items = filing(45);
    const { container } = render(<FloorProvider><WiretapPage /></FloorProvider>);
    const more = container.querySelector('.wmore');
    fireEvent.click(more);
    expect(container.querySelectorAll('.wd').length).toBe(40);
    expect(container.querySelector('.wmore span').textContent).toBe('40 of ' + TOTAL + ' shown');
    fireEvent.click(container.querySelector('.wmore'));
    expect(container.querySelectorAll('.wd').length).toBe(TOTAL);
    expect(container.querySelector('.wmore')).toBeNull();
    expect(container.querySelector('.wend').textContent).toContain(TOTAL + ' stories');
  });

  it('files one event once even when the floor sends both desks\u2019 copies', () => {
    const copies = filing(4).map((d) => ({ ...d, story: '' }));
    copies[1] = { ...copies[1], story: 'reuters-ea5d', peers: 2, outlets: 2 };
    copies[2] = { ...copies[2], story: 'reuters-ea5d', peers: 2, outlets: 2 };
    wire.items = copies;
    const { container } = render(<FloorProvider><WiretapPage /></FloorProvider>);
    expect(container.querySelectorAll('.wd').length).toBe(3 + wiretapFeed.length);
    expect(container.textContent).toContain('Dispatch number 1');
    expect(container.textContent).not.toContain('Dispatch number 2');
    expect(container.querySelector('.list-meta b').textContent).toBe(String(3 + wiretapFeed.length));
  });

  it('starts the page over when the filter or the search changes', () => {
    wire.items = filing(45);
    const { container } = render(<FloorProvider><WiretapPage /></FloorProvider>);
    fireEvent.click(container.querySelector('.wmore'));
    expect(container.querySelectorAll('.wd').length).toBe(40);
    fireEvent.change(container.querySelector('.searchbox'), { target: { value: 'Dispatch number 7' } });
    expect(container.querySelectorAll('.wd').length).toBeLessThanOrEqual(20);
    fireEvent.change(container.querySelector('.searchbox'), { target: { value: '' } });
    expect(container.querySelectorAll('.wd').length).toBe(20);
  });

  it('puts the freshest six dispatches in the rail, with the paper that filed them', () => {
    wire.items = filing(45);
    const { container } = render(<FloorProvider><WiretapPage /></FloorProvider>);
    const now = [...container.querySelectorAll('.wf-now li button')];
    expect(now.length).toBe(6);
    expect(now[0].textContent).toContain('Dispatch number');
    expect(now[0].querySelector('.lean-dot').className).toContain('lean-c');

    const papers = now.map((b) => b.querySelector('b').textContent);
    expect(new Set(papers).size).toBe(6);
  });

  it('does not tell anybody what their clock says', () => {
    wire.items = filing(3);
    const { container } = render(<FloorProvider><WiretapPage /></FloorProvider>);
    expect(container.textContent).not.toContain('Your clock reads');
    expect(container.querySelector('.wf-own-c a').textContent).toContain('standing channel');
  });
});
