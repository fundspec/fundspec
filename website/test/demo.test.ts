import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { validateText, type Profile } from '@fundspec/validator';
import { renderReport, roundNote, type DemoInput } from '../src/lib/demo.ts';
import { highlightJson } from '../src/lib/highlight.ts';

const TODAY = '2026-12-16';
const load = (name: string): Profile => {
  const result = validateText(readFileSync(new URL(`../../examples/${name}.json`, import.meta.url), 'utf8'), { today: TODAY });
  if (!result.profile) throw new Error(`${name} is not valid`);
  return result.profile;
};
const query = (overrides: Partial<DemoInput> = {}): DemoInput => ({
  stage: 'seed',
  country: 'GB',
  sectors: ['fintech'],
  check: { amount: 500000, currency: 'USD' },
  today: TODAY,
  ...overrides,
});

describe('the matching demo', () => {
  it('shows the published field behind every finding', () => {
    const html = renderReport(load('vc'), query());
    for (const path of ['status', 'stages', 'sectors', 'geography', 'check.min', 'check.max', 'exclusions', 'last_reviewed', 'inbound.policy']) {
      expect(html, path).toContain(`<span class="path">${path}</span>`);
    }
  });

  it('reports counts and never a score', () => {
    const html = renderReport(load('vc'), query());
    expect(html).toContain('8 match');
    expect(html).toContain('0 conflict');
    expect(html).toContain('1 to confirm');
    expect(html).not.toMatch(/\d+\s*%\s*(match|fit)|confidence|score:/i);
    expect(html).toContain('not a score');
  });

  it('marks a conflict when the check is outside the range', () => {
    const html = renderReport(load('vc'), query({ check: { amount: 5000000, currency: 'USD' } }));
    expect(html).toContain('above the published maximum');
    expect(html).toContain('outcome conflict');
  });

  it('asks for confirmation across currencies instead of converting', () => {
    const html = renderReport(load('angel'), query({ stage: 'pre-seed', country: 'DE', check: { amount: 25000, currency: 'USD' } }));
    expect(html).toContain('does not define a conversion');
    expect(html).toContain('Germany is in Europe');
  });

  it('shows absent fields as not published', () => {
    expect(renderReport(load('angel'), query())).toContain('not published');
  });

  it('does not present a closed fund as a fit', () => {
    const html = renderReport(load('closed-fund'), query({ sectors: ['healthcare'], check: { amount: 200000, currency: 'GBP' } }));
    expect(html).toContain('no longer making new investments');
    expect(html).toContain('Do not pitch');
  });

  it('compares an established business with a private equity profile', () => {
    const owner = query({ stage: 'established', country: 'US', sectors: ['logistics'], check: { amount: 30000000, currency: 'USD' } });
    const html = renderReport(load('private-equity'), owner);
    expect(html).toContain('Established business (not raising venture rounds) is one of the published stages.');
    expect(html).toContain('United States is in Northern America');
    expect(html).toContain('0 conflict');
    const startup = renderReport(load('private-equity'), query({ stage: 'seed', country: 'US', sectors: ['logistics'], check: { amount: 30000000, currency: 'USD' } }));
    expect(startup).toContain('Seed is not one of the published stages.');
  });

  it('matches any sector for the family office and asks about its exclusions', () => {
    const html = renderReport(load('family-office'), query({ stage: 'established', country: 'DE', sectors: ['retail'], check: { amount: 5000000, currency: 'EUR' } }));
    expect(html).toContain('invests in any sector');
    expect(html).toContain('Exclusions are free text');
    expect(html).toContain('approached through an introduction');
  });

  it('keeps the check and the round size apart', () => {
    expect(roundNote(query())).toContain('not part of a FundSpec v0.1 profile');
    expect(roundNote(query({ round: 2000000 }))).toContain('about 25%');
    expect(roundNote(query({ round: 2000000 }))).toContain('round size itself is not compared');
    expect(roundNote(query({ round: 100000 }))).toContain('more than the whole round');
    const withRound = renderReport(load('vc'), query({ round: 50000000 }));
    const without = renderReport(load('vc'), query());
    expect(withRound.split('report-note')[0]).toBe(without.split('report-note')[0]);
  });

  it('escapes profile text', () => {
    const profile = { ...load('vc'), name: '<img src=x onerror=alert(1)>' };
    expect(renderReport(profile, query())).not.toContain('<img');
  });
});

describe('highlightJson', () => {
  it('keeps the text intact and escapes markup', () => {
    const source = '{\n  "a": "<b>",\n  "n": -1.5e3,\n  "t": true\n}';
    const html = highlightJson(source);
    expect(html).not.toContain('<b>');
    const plain = html.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
    expect(plain).toBe(source);
  });
});

describe('restrictions in the demo', () => {
  it('says when a stated restriction rules the round out, as the investor\'s statement', () => {
    const html = renderReport(load('single-country'), query({ country: 'PK', check: { amount: 5000000, currency: 'SAR' } }));
    expect(html).toContain('Ruled out by a stated restriction');
    expect(html).toContain('not a verified fact');
    expect(html).toContain('<span class="path">restrictions.geography.only</span>');
  });

  it('does not say so for a miss on focus alone', () => {
    const html = renderReport(load('vc'), query({ country: 'DE' }));
    expect(html).not.toContain('Ruled out by a stated restriction');
    expect(html).toContain('no hard limit');
  });
});
