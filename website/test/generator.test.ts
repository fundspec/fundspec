import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { formatProfile, validateProfile, validateText } from '@fundspec/validator';
import { emptyRow, emptyState, fieldForPointer, formToProfile, parseAmount, profileToForm, publishHost, slugify, type PortfolioRow } from '../src/lib/generator.ts';

const TODAY = '2026-12-16';
const examplesDir = new URL('../../examples/', import.meta.url);
const valid = readdirSync(examplesDir).filter((name) => name.endsWith('.json'));
const example = (name: string) => readFileSync(new URL(name, examplesDir), 'utf8');

describe('generator round trips', () => {
  // Stages, sectors and geography are sets: the form writes them in vocabulary
  // order, so they are compared without regard to order. Everything else,
  // including the order of members, must come back exactly.
  const asSets = (text: string): string =>
    JSON.stringify(JSON.parse(text), (key, value: unknown) =>
      ['stages', 'sectors', 'geography', 'business_models', 'deal_types'].includes(key) && Array.isArray(value) ? [...(value as string[])].sort() : value,
    );

  it.each(valid)('%s survives import and export', (name) => {
    const source = example(name);
    const { state, ignored } = profileToForm(JSON.parse(source), TODAY);
    expect(ignored).toEqual([]);
    const written = formatProfile(formToProfile(state));
    expect(asSets(written)).toBe(asSets(source));
    expect(validateText(written, { today: TODAY }).valid).toBe(true);
  });

  it('carries extension data through untouched', () => {
    const source = JSON.parse(example('multi-stage.json')) as Record<string, unknown>;
    const { state } = profileToForm(source, TODAY);
    expect(formToProfile(state).extensions).toEqual(source.extensions);
  });

  it('is stable when run twice', () => {
    const once = formToProfile(profileToForm(JSON.parse(example('vc.json')), TODAY).state);
    const twice = formToProfile(profileToForm(once, TODAY).state);
    expect(twice).toEqual(once);
  });
});

describe('formToProfile', () => {
  it('writes only the version, status and review date for an empty form', () => {
    const profile = formToProfile(emptyState(TODAY));
    expect(profile).toEqual({ $schema: 'https://fundspec.org/schema/v0.1.json', fundspec: '0.1', status: 'active', last_reviewed: TODAY });
    const result = validateProfile(profile, { today: TODAY });
    expect(result.issues.map((issue) => issue.pointer).sort()).toEqual(['/investor_type', '/name', '/website']);
  });

  it('produces a valid profile from the six required fields', () => {
    const state = { ...emptyState(TODAY), name: 'Test Example Capital', website: 'https://test.example', investorType: 'vc' };
    expect(validateProfile(formToProfile(state), { today: TODAY }).valid).toBe(true);
  });

  it('keeps not stated, unrestricted and listed apart', () => {
    const base = { ...emptyState(TODAY), stages: ['seed'] };
    expect('stages' in formToProfile({ ...base, stagesMode: 'unstated' })).toBe(false);
    expect(formToProfile({ ...base, stagesMode: 'any' }).stages).toBe('any');
    expect(formToProfile({ ...base, stagesMode: 'list' }).stages).toEqual(['seed']);
  });

  it('reports an empty list instead of hiding it', () => {
    const profile = formToProfile({ ...emptyState(TODAY), stagesMode: 'list' });
    expect(profile.stages).toEqual([]);
    const issue = validateProfile(profile, { today: TODAY }).issues.find((entry) => entry.pointer === '/stages');
    expect(issue?.code).toBe('empty-list');
  });

  it('keeps "no exclusions" apart from "not stated"', () => {
    expect('exclusions' in formToProfile(emptyState(TODAY))).toBe(false);
    expect(formToProfile({ ...emptyState(TODAY), exclusionsMode: 'none' }).exclusions).toEqual([]);
    expect(formToProfile({ ...emptyState(TODAY), exclusionsMode: 'list', exclusions: 'Gambling\n\n Tobacco \nGambling' }).exclusions).toEqual(['Gambling', 'Tobacco']);
  });

  it('normalises sectors, countries and currency', () => {
    const profile = formToProfile({
      ...emptyState(TODAY),
      sectorsMode: 'list',
      sectors: ['fintech', 'ai'],
      sectorsOther: 'Supply Chain, R&D tools',
      geographyMode: 'list',
      regions: ['150'],
      countries: 'us, ca;gb',
      checkCurrency: 'eur',
      checkMin: '250k',
      checkMax: '1.5m',
    });
    expect(profile.sectors).toEqual(['ai', 'fintech', 'supply-chain', 'r-and-d-tools']);
    expect(profile.geography).toEqual(['150', 'US', 'CA', 'GB']);
    expect(profile.check).toEqual({ currency: 'EUR', min: 250000, max: 1500000 });
  });

  it('keeps decimal commas in abbreviated check, revenue and EBITDA amounts', () => {
    const { state } = profileToForm(JSON.parse(example('vc.json')), TODAY);
    const profile = formToProfile({ ...state, checkMin: '1,5m', checkMax: '', revenueMin: '1,25m', ebitdaMin: '-1,5k' });
    expect(profile.check).toEqual({ currency: 'USD', min: 1500000 });
    expect(profile.revenue).toEqual({ currency: 'USD', min: 1250000 });
    expect(profile.ebitda).toEqual({ currency: 'USD', min: -1500 });
    expect(validateProfile(profile, { today: TODAY }).valid).toBe(true);
  });

  it('writes deal types and a revenue range', () => {
    const profile = formToProfile({
      ...emptyState(TODAY),
      dealTypesMode: 'list',
      dealTypes: ['buyout', 'majority'],
      revenueCurrency: 'gbp',
      revenueMin: '5m',
      revenueMax: '0',
    });
    expect(profile.deal_types).toEqual(['majority', 'buyout']);
    expect(profile.revenue).toEqual({ currency: 'GBP', min: 5000000, max: 0 });
    const issue = validateProfile(profile, { today: TODAY }).issues.find((entry) => entry.pointer.startsWith('/revenue'));
    expect(issue?.code).toBe('revenue-min-greater-than-max');
    expect(fieldForPointer(issue!.pointer)).toBe('revenueMin');
    expect(fieldForPointer('/deal_types/0')).toBe('dealTypes');
  });

  it('writes business models and an EBITDA range, which may be negative', () => {
    const profile = formToProfile({
      ...emptyState(TODAY),
      businessModelsMode: 'list',
      businessModels: ['marketplace', 'b2b'],
      ebitdaCurrency: 'eur',
      ebitdaMin: '-1m',
      ebitdaMax: '2.5m',
    });
    expect(profile.business_models).toEqual(['b2b', 'marketplace']);
    expect(profile.ebitda).toEqual({ currency: 'EUR', min: -1000000, max: 2500000 });
    expect(validateProfile(profile, { today: TODAY }).issues.filter((issue) => /ebitda|business/.test(issue.pointer))).toEqual([]);
    expect(fieldForPointer('/ebitda/max')).toBe('ebitdaMax');
    expect(fieldForPointer('/ebitda')).toBe('ebitdaMin');
    expect(fieldForPointer('/business_models')).toBe('businessModels');
    expect('ebitda' in formToProfile(emptyState(TODAY))).toBe(false);
    expect('business_models' in formToProfile(emptyState(TODAY))).toBe(false);
  });

  it('points a negative check at its field', () => {
    const profile = formToProfile({ ...emptyState(TODAY), checkMin: '-5' });
    const issue = validateProfile(profile, { today: TODAY }).issues.find((entry) => entry.pointer === '/check/min');
    expect(issue?.code).toBe('amount-range');
  });

  it('leaves deal types and revenue out when they are not stated', () => {
    const profile = formToProfile({ ...emptyState(TODAY), revenueCurrency: 'EUR', dealTypes: ['debt'] });
    expect('deal_types' in profile).toBe(false);
    expect('revenue' in profile).toBe(false);
    expect(formToProfile({ ...emptyState(TODAY), dealTypesMode: 'any' }).deal_types).toBe('any');
  });

  it('leaves the check out when no amount is given', () => {
    expect('check' in formToProfile({ ...emptyState(TODAY), checkCurrency: 'USD' })).toBe(false);
  });

  it('passes an unreadable amount through so validation can point at it', () => {
    const profile = formToProfile({ ...emptyState(TODAY), checkMin: 'lots' });
    const issue = validateProfile(profile, { today: TODAY }).issues.find((entry) => entry.pointer === '/check/min');
    expect(issue?.code).toBe('amount-type');
    expect(fieldForPointer(issue!.pointer)).toBe('checkMin');
  });

  it('lets validation catch a minimum above the maximum', () => {
    const state = { ...emptyState(TODAY), name: 'T', website: 'https://test.example', investorType: 'vc', checkMin: '2m', checkMax: '500k' };
    const result = validateProfile(formToProfile(state), { today: TODAY });
    expect(result.valid).toBe(false);
    expect(result.issues.some((issue) => issue.stage === 'semantic' && issue.pointer.startsWith('/check'))).toBe(true);
  });
});

describe('profileToForm', () => {
  it('reports what it cannot represent', () => {
    const broken = JSON.parse(example('invalid/wrong-vocabulary.json'));
    const { state, ignored } = profileToForm(broken, TODAY);
    expect(ignored).toContain('stage_focus');
    expect(ignored).toContain('stages (some values)');
    expect(state.checkMin).toBe('250k');
    expect(state.website).toBe('http://halcyon.example');
  });

  it('tolerates documents that are not objects', () => {
    expect(profileToForm([], TODAY).ignored).toHaveLength(1);
    expect(profileToForm(null, TODAY).state).toEqual(emptyState(TODAY));
  });
});

describe('helpers', () => {
  it('parses amounts', () => {
    expect(parseAmount('')).toBeUndefined();
    expect(parseAmount('250000')).toBe(250000);
    expect(parseAmount('250,000')).toBe(250000);
    expect(parseAmount('1,250,000')).toBe(1250000);
    expect(parseAmount('1 250 000')).toBe(1250000);
    expect(parseAmount('250_000')).toBe(250000);
    expect(parseAmount('250k')).toBe(250000);
    expect(parseAmount('1.5M')).toBe(1500000);
    expect(parseAmount('1,5m')).toBe(1500000);
    expect(parseAmount('1,25M')).toBe(1250000);
    expect(parseAmount('-1m')).toBe(-1000000);
    expect(parseAmount('-500k')).toBe(-500000);
    expect(parseAmount('-0')).toBe(0);
    expect(parseAmount('1.2345k')).toBe('1.2345k');
    expect(parseAmount('$5')).toBe('$5');
  });

  it('expands abbreviations only to exact, safe whole units', () => {
    expect(parseAmount('0.000001m')).toBe(1);
    expect(parseAmount('0.0000001m')).toBe('0.0000001m');
    expect(parseAmount('9007199254.740991m')).toBe(Number.MAX_SAFE_INTEGER);
    expect(parseAmount('9007199254.740992m')).toBe('9007199254.740992m');
  });

  it.each(['1,5', '25,00,000', '1,,5m', '1,500m', '1,2.5m', '1.2,5m', '1,', '1_5k'])(
    'keeps ambiguous or malformed input %s for validation',
    (input) => expect(parseAmount(input)).toBe(input),
  );

  it('slugifies sector names', () => {
    expect(slugify('Developer Tools')).toBe('developer-tools');
    expect(slugify('  Food & Agriculture ')).toBe('food-and-agriculture');
  });

  it('derives the publishing host from the website', () => {
    expect(publishHost('https://halcyon.example/about')).toBe('halcyon.example');
    expect(publishHost('http://halcyon.example')).toBeUndefined();
    expect(publishHost('not a url')).toBeUndefined();
  });

  it('maps every schema error on an example to a form field', () => {
    const result = validateText(example('invalid/empty-and-unrestricted.json'), { today: TODAY });
    for (const issue of result.issues) expect(fieldForPointer(issue.pointer), issue.pointer).toBeDefined();
  });
});

describe('portfolio rows', () => {
  const row = (values: Partial<PortfolioRow>): PortfolioRow => ({ ...emptyRow(), ...values });

  it('publishes no portfolio when there are no rows, or only blank ones', () => {
    expect('portfolio' in formToProfile(emptyState(TODAY))).toBe(false);
    expect('portfolio' in formToProfile({ ...emptyState(TODAY), portfolio: [emptyRow(), row({ status: 'past' })] })).toBe(false);
  });

  it('normalises what was typed', () => {
    const profile = formToProfile({
      ...emptyState(TODAY),
      portfolio: [emptyRow(), row({ name: ' Quillbase Example ', website: ' https://quillbase.example ', status: 'past', sectors: 'Fin Tech, ai, ai', stage: 'seed', country: 'us', year: ' 2024 ' })],
    });
    expect(profile.portfolio).toEqual([
      { name: 'Quillbase Example', website: 'https://quillbase.example', status: 'past', sectors: ['fin-tech', 'ai'], stage: 'seed', country: 'US', year: 2024 },
    ]);
  });

  it('leaves a bad year for validation to point at', () => {
    const profile = formToProfile({ ...emptyState(TODAY), name: 'A', portfolio: [row({ name: 'Quillbase Example', year: 'last year' })] });
    const found = validateProfile(profile, { today: TODAY }).issues.find((entry) => entry.pointer.startsWith('/portfolio'));
    expect(found?.code).toBe('year-type');
    expect(fieldForPointer(found!.pointer)).toBe('portfolio');
  });

  it('reports a row with details but no name', () => {
    const profile = formToProfile({ ...emptyState(TODAY), portfolio: [row({ website: 'https://quillbase.example' })] });
    const found = validateProfile(profile, { today: TODAY }).issues.find((entry) => entry.pointer.startsWith('/portfolio'));
    expect(found?.pointer).toBe('/portfolio/0/name');
  });

  it('says what an import could not keep', () => {
    const { state, ignored } = profileToForm({ fundspec: '0.1', portfolio: [{ name: 'A', status: 'exited', amount: 1 }, 'B'] }, TODAY);
    expect(state.portfolio).toHaveLength(1);
    expect(state.portfolio[0]!.name).toBe('A');
    expect(ignored).toContain('portfolio (some values)');
    expect(profileToForm({ fundspec: '0.1', portfolio: 'none' }, TODAY).ignored).toContain('portfolio');
  });
});

describe('restrictions in the generator', () => {
  const state = () => ({ ...emptyState(TODAY), name: 'A', website: 'https://a.example', investorType: 'vc' });

  it('leaves restrictions out until something is stated', () => {
    expect('restrictions' in formToProfile(state())).toBe(false);
  });

  it('writes "none", only and never from what was typed', () => {
    const profile = formToProfile({
      ...state(),
      restrictGeographyMode: 'list',
      restrictGeographyOnly: 'sa, 142',
      restrictGeographyNever: ' pk ',
      restrictSectorsMode: 'none',
      restrictionNotes: ' Set by our investors. ',
    });
    expect(profile.restrictions).toEqual({
      geography: { only: ['SA', '142'], never: ['PK'] },
      sectors: 'none',
      notes: 'Set by our investors.',
    });
  });

  it('turns sector names into slugs and omits an empty side', () => {
    const profile = formToProfile({ ...state(), restrictSectorsMode: 'list', restrictSectorsNever: 'Gambling, Adult Content' });
    expect(profile.restrictions).toEqual({ sectors: { never: ['gambling', 'adult-content'] } });
  });

  it('shows an empty limit as an error on its own field', () => {
    const profile = formToProfile({ ...state(), restrictGeographyMode: 'list' });
    const issue = validateProfile(profile, { today: TODAY }).issues.find((entry) => entry.severity === 'error');
    expect(issue?.code).toBe('restriction-empty');
    expect(fieldForPointer(issue!.pointer)).toBe('restrictGeography');
    expect(fieldForPointer('/restrictions/sectors/never/0')).toBe('restrictSectors');
    expect(fieldForPointer('/restrictions/notes')).toBe('restrictionNotes');
  });

  it('says what an import could not keep', () => {
    const { state: imported, ignored } = profileToForm({ fundspec: '0.1', restrictions: { geography: { only: ['SA'], except: ['PK'] }, stages: 'none' } }, TODAY);
    expect(imported.restrictGeographyMode).toBe('list');
    expect(imported.restrictGeographyOnly).toBe('SA');
    expect(ignored).toContain('restrictions (some values)');
    expect(profileToForm({ fundspec: '0.1', restrictions: 'none' }, TODAY).ignored).toContain('restrictions');
  });
});
