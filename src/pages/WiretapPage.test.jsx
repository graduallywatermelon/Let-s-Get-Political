import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { Dispatch } from './WiretapPage';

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
});
