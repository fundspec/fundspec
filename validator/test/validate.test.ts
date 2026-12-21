import { describe, expect, it } from 'vitest';
import schema from '../../spec/v0.1/schema.json';
import { BUSINESS_MODELS, DEAL_TYPES,
  INBOUND_POLICIES,
  INVESTOR_TYPES,
  REGION_CODES,
  SCHEMA_URL,
  STAGES,
  STATUSES,
  SUPPORTED_VERSION,
  formatProfile,
  pointerToPath,
  validateProfile,
  validateText,
  type Issue,
} from '../src/index.ts';
import { INVALID_EXAMPLES, TODAY, VALID_EXAMPLES, minimal, read } from './helpers.ts';

const options = { today: TODAY };
const check = (value: unknown) => validateProfile(value, options);
const codes = (issues: Issue[]) => issues.map((entry) => `${entry.severity}:${entry.code}@${entry.pointer}`);
const errors = (value: unknown) => codes(check(value).issues.filter((entry) => entry.severity === 'error'));
const warnings = (value: unknown) => codes(check(value).issues.filter((entry) => entry.severity === 'warning'));

describe('valid example profiles', () => {
  it('finds the examples', () => {
    expect(VALID_EXAMPLES).toEqual(['angel.json', 'closed-fund.json', 'family-office.json', 'multi-stage.json', 'private-equity.json', 'single-country.json', 'vc.json']);
  });

  it.each(VALID_EXAMPLES)('%s is valid with no warnings', (name) => {
    const result = validateText(read(`examples/${name}`), options);
    expect(result.issues).toEqual([]);
    expect(result.valid).toBe(true);
    expect(result.version).toBe('0.1');
    expect(result.profile).toBeDefined();
  });

  it.each(VALID_EXAMPLES)('%s is written in canonical form', (name) => {
    const text = read(`examples/${name}`);
    expect(formatProfile(JSON.parse(text))).toBe(text);
  });

  it.each(VALID_EXAMPLES)('%s uses a reserved example domain', (name) => {
    const profile = JSON.parse(read(`examples/${name}`));
    expect(new URL(profile.website).hostname).toMatch(/\.example$/);
    if (profile.inbound?.apply_url) expect(new URL(profile.inbound.apply_url).hostname).toMatch(/\.example$/);
  });

  it('accepts the smallest possible profile', () => {
    expect(check(minimal()).issues).toEqual([]);
  });
});

describe('invalid fixtures', () => {
  const expected: Record<string, string[]> = {
    'bad-date.json': ['error:date-format@/last_reviewed'],
    'bad-model-and-ebitda.json': ['error:criterion-string@/business_models', 'error:ebitda-min-greater-than-max@/ebitda/min'],
    'bad-deal-and-revenue.json': ['error:empty-list@/deal_types', 'error:revenue-min-greater-than-max@/revenue/min'],
    'empty-and-unrestricted.json': [
      'error:empty-list@/stages',
      'error:criterion-string@/sectors',
      'error:geography-format@/geography/0',
      'error:geography-format@/geography/1',
    ],
    'malformed.json': ['error:invalid-json@'],
    'min-greater-than-max.json': ['error:check-min-greater-than-max@/check/min'],
    'missing-required.json': ['error:required@/name', 'error:required@/last_reviewed'],
    'restriction-contradiction.json': [
      'error:restriction-only-and-never@/restrictions/geography/only/0',
      'error:unknown-field@/restrictions/sectors/exclude',
      'warning:focus-outside-restriction@/geography/0',
    ],
    'unsupported-version.json': ['error:version-unsupported@/fundspec'],
    'version-as-number.json': ['error:version-not-string@/fundspec'],
    'wrong-vocabulary.json': [
      'error:unknown-field@/stage_focus',
      'error:url-not-https@/website',
      'error:not-in-vocabulary@/stages/0',
      'error:not-in-vocabulary@/stages/1',
      'error:currency-format@/check/currency',
      'error:amount-type@/check/min',
    ],
  };

  it('has an expectation for every fixture', () => {
    expect(Object.keys(expected).sort()).toEqual(INVALID_EXAMPLES);
  });

  it.each(INVALID_EXAMPLES)('%s is rejected for the documented reasons', (name) => {
    const result = validateText(read(`examples/invalid/${name}`), options);
    expect(result.valid).toBe(false);
    expect(result.profile).toBeUndefined();
    expect(codes(result.issues).sort()).toEqual([...expected[name]!].sort());
    for (const entry of result.issues) {
      expect(entry.message.length).toBeGreaterThan(10);
      expect(entry.fix.length).toBeGreaterThan(10);
    }
  });

  it('suggests concrete fixes', () => {
    const result = validateText(read('examples/invalid/wrong-vocabulary.json'), options);
    const fix = (pointer: string) => result.issues.find((entry) => entry.pointer === pointer)?.fix;
    expect(fix('/stages/0')).toContain('Did you mean "seed"?');
    expect(fix('/website')).toContain('"https://halcyon.example"');
    expect(fix('/check/currency')).toContain('"USD"');
    expect(fix('/stage_focus')).toContain('"extensions"');
    expect(fix('/check/min')).toContain('250000');
  });
});

describe('malformed JSON', () => {
  it('reports the line and column of a trailing comma', () => {
    const result = validateText(read('examples/invalid/malformed.json'), options);
    const [issue] = result.issues;
    expect(issue).toMatchObject({ stage: 'parse', code: 'invalid-json', line: 11, column: 3 });
    expect(issue!.fix).toContain('trailing comma');
    expect(result.version).toBeNull();
  });

  it.each([
    ['', 'empty'],
    ['   \n', 'empty'],
    ['[]', 'not-an-object'],
    ['"fund"', 'not-an-object'],
    ['null', 'not-an-object'],
    ['42', 'not-an-object'],
    ['{', 'invalid-json'],
    ["{'fundspec': '0.1'}", 'invalid-json'],
    ['{"fundspec": "0.1", // comment\n}', 'invalid-json'],
    ['{fundspec: "0.1"}', 'invalid-json'],
    ['{“fundspec”: “0.1”}', 'invalid-json'],
  ])('rejects %j as %s', (text, code) => {
    const result = validateText(text, options);
    expect(result.valid).toBe(false);
    expect(result.issues).toHaveLength(1);
    expect(result.issues[0]).toMatchObject({ stage: 'parse', code, severity: 'error' });
  });

  it('gives a specific fix for common mistakes', () => {
    const fix = (text: string) => validateText(text, options).issues[0]!.fix;
    expect(fix("{'fundspec': '0.1'}")).toContain('double quotes');
    expect(fix('{"fundspec": "0.1", // comment\n}')).toContain('comment');
    expect(fix('{“fundspec”: “0.1”}')).toContain('curly quotes');
    expect(fix('{"fundspec": "0.1"')).toContain('ends early');
    expect(validateText('{\n  "a": 1\n  "b": 2\n}', options).issues[0]).toMatchObject({ line: 3, column: 3 });
    expect(validateText('{"a": 01}', options).issues[0]).toMatchObject({ line: 1, column: 8 });
    expect(validateText('{"a": "x"} extra', options).issues[0]).toMatchObject({ line: 1, column: 12 });
    expect(fix('{fundspec: "0.1"}')).toContain('double quotes around property names');
  });

  it('accepts a leading byte order mark', () => {
    expect(validateText(`﻿${JSON.stringify(minimal())}`, options).valid).toBe(true);
  });

  it('rejects documents over 64 KiB', () => {
    const big = minimal({ extensions: { 'test.example': { padding: 'x'.repeat(70_000) } } });
    const result = validateText(JSON.stringify(big), options);
    expect(result.valid).toBe(false);
    expect(codes(result.issues)).toEqual(['error:too-large@']);
  });
});

describe('duplicate JSON members', () => {
  it.each([
    ['"status":"closed","status":"active"', '/status'],
    ['"status":"active","status":"closed"', '/status'],
    ['"fundspec":"0.1","fundspec":"0.1"', '/fundspec'],
    ['"check":{"currency":"USD","min":1,"min":2}', '/check/min'],
    ['"portfolio":[{"name":"First"},{"name":"Second","name":"Third"}]', '/portfolio/1/name'],
    ['"extensions":{"test.example":{"a/b~":1,"a/b~":2}}', '/extensions/test.example/a~1b~0'],
  ])('rejects %s at %s before interpreting the profile', (members, pointer) => {
    const result = validateText(`{${members}}`, options);
    expect(result.valid).toBe(false);
    expect(result.profile).toBeUndefined();
    expect(result.issues).toMatchObject([{ stage: 'parse', code: 'duplicate-member', severity: 'error', pointer }]);
  });

  it('compares decoded names and points to the second occurrence', () => {
    const source = JSON.stringify(minimal(), null, 2).replace('"status":', '"status": "closed",\n  "statu\\u0073":');
    const result = validateText(source, options);
    expect(result.profile).toBeUndefined();
    expect(result.issues[0]).toMatchObject({ path: 'status', line: 7, column: 3, code: 'duplicate-member' });
    expect(result.issues[0]?.message).toContain('"status"');
  });

  it('allows repeated names in separate objects and key-like text inside values', () => {
    const source = JSON.stringify(minimal({
      check: { currency: 'USD', min: 100000 },
      revenue: { currency: 'USD', min: 1000000 },
      thesis: 'A quoted "status": "active" and brackets [{},] are just text.',
      extensions: { 'test.example': { name: 'one', Name: 'two', list: [{ id: 1 }, { id: 2 }] } },
    }));
    expect(validateText(source, options).valid).toBe(true);
  });
});

describe('version handling', () => {
  it('requires a version', () => {
    const { fundspec: _removed, ...rest } = minimal();
    expect(errors(rest)).toEqual(['error:version-missing@/fundspec']);
  });

  it.each([0.1, 1, null, true, ['0.1'], { major: 0 }])('rejects the non-string version %j', (version) => {
    const result = check(minimal({ fundspec: version }));
    expect(codes(result.issues)).toEqual(['error:version-not-string@/fundspec']);
    expect(result.version).toBeNull();
  });

  it.each(['0.2', '1.0', '0.1.0', '0.10', 'v0.1', '0.1 ', ''])('refuses the unsupported version %j', (version) => {
    const result = check(minimal({ fundspec: version }));
    expect(codes(result.issues)).toEqual(['error:version-unsupported@/fundspec']);
    expect(result.version).toBe(version);
    expect(result.profile).toBeUndefined();
  });

  it('does not report schema problems for a version it cannot read', () => {
    const result = check({ fundspec: '9.0', anything: [1, 2, 3] });
    expect(result.issues).toHaveLength(1);
    expect(result.issues[0]!.stage).toBe('version');
    expect(result.issues[0]!.message).toContain('Nothing else in the profile was checked');
  });

  it('accepts only the published schema reference', () => {
    expect(check(minimal({ $schema: SCHEMA_URL })).valid).toBe(true);
    expect(errors(minimal({ $schema: 'https://fundspec.org/schema/v0.2.json' }))).toEqual(['error:schema-reference@/$schema']);
  });

  it('declares the supported version', () => {
    expect(SUPPORTED_VERSION).toBe('0.1');
    expect(schema.properties.fundspec.const).toBe(SUPPORTED_VERSION);
    expect(schema.$id).toBe(SCHEMA_URL);
  });
});

describe('check range', () => {
  const withCheck = (value: unknown) => minimal({ check: value });

  it.each([
    [{ currency: 'USD', min: 100, max: 100 }],
    [{ currency: 'USD', min: 0, max: 1 }],
    [{ currency: 'USD', min: 250000 }],
    [{ currency: 'EUR', max: 50000 }],
    [{ currency: 'JPY', min: 10000000, max: 500000000 }],
  ])('accepts %j', (value) => {
    expect(check(withCheck(value)).issues).toEqual([]);
  });

  it('rejects a minimum greater than the maximum', () => {
    expect(errors(withCheck({ currency: 'USD', min: 101, max: 100 }))).toEqual(['error:check-min-greater-than-max@/check/min']);
  });

  it('rejects a currency with no amount', () => {
    expect(errors(withCheck({ currency: 'USD' }))).toEqual(['error:check-empty@/check']);
  });

  it('rejects an amount with no currency', () => {
    expect(errors(withCheck({ min: 1, max: 2 }))).toEqual(['error:required@/check/currency']);
  });

  it.each([
    [{ currency: 'USD', min: -1 }, 'error:amount-range@/check/min'],
    [{ currency: 'USD', max: 0 }, 'error:amount-range@/check/max'],
    [{ currency: 'USD', min: 0.5 }, 'error:amount-type@/check/min'],
    [{ currency: 'USD', max: '1500000' }, 'error:amount-type@/check/max'],
    [{ currency: 'USD', min: 1, typical: 5 }, 'error:unknown-field@/check/typical'],
    [{ currency: '$', min: 1 }, 'error:currency-format@/check/currency'],
    [{ currency: 'usd', min: 1 }, 'error:currency-format@/check/currency'],
  ])('rejects %j', (value, expected) => {
    expect(errors(withCheck(value))).toEqual([expected]);
  });

  it('warns about a currency code that is not in ISO 4217', () => {
    const result = check(withCheck({ currency: 'ZZZ', min: 1 }));
    expect(result.valid).toBe(true);
    expect(codes(result.issues)).toEqual(['warning:currency-unknown@/check/currency']);
  });
});

describe('deal types and revenue range', () => {
  const withRevenue = (revenue: unknown) => minimal({ revenue });

  it('rejects a deal type outside the vocabulary', () => {
    expect(errors(minimal({ deal_types: ['equity'] }))).toEqual(['error:not-in-vocabulary@/deal_types/0']);
  });

  it('accepts a revenue range with one bound or both, including zero', () => {
    expect(check(withRevenue({ currency: 'USD', min: 0 })).issues).toEqual([]);
    expect(check(withRevenue({ currency: 'USD', max: 0 })).issues).toEqual([]);
    expect(check(withRevenue({ currency: 'EUR', min: 1000000, max: 1000000 })).issues).toEqual([]);
  });

  it('rejects a minimum above the maximum', () => {
    expect(errors(withRevenue({ currency: 'USD', min: 2, max: 1 }))).toEqual(['error:revenue-min-greater-than-max@/revenue/min']);
  });

  it('rejects a currency with no amount, a missing currency and amounts as text', () => {
    expect(errors(withRevenue({ currency: 'USD' }))).toEqual(['error:revenue-empty@/revenue']);
    expect(errors(withRevenue({ min: 1, max: 2 }))).toEqual(['error:required@/revenue/currency']);
    expect(errors(withRevenue({ currency: 'usd', min: '5m' }))).toEqual(['error:currency-format@/revenue/currency', 'error:amount-type@/revenue/min']);
  });

  it('warns about an unassigned currency code', () => {
    expect(codes(check(withRevenue({ currency: 'ZZZ', min: 1 })).issues)).toEqual(['warning:currency-unknown@/revenue/currency']);
  });

  it('accepts a negative EBITDA and rejects a negative check or revenue', () => {
    expect(check(minimal({ ebitda: { currency: 'USD', min: -2000000, max: 0 } })).issues).toEqual([]);
    expect(check(minimal({ ebitda: { currency: 'USD', min: 0 } })).issues).toEqual([]);
    expect(errors(minimal({ revenue: { currency: 'USD', min: -1 } }))).toEqual(['error:amount-range@/revenue/min']);
    expect(errors(minimal({ check: { currency: 'USD', min: -1 } }))).toEqual(['error:amount-range@/check/min']);
  });

  it('checks the EBITDA range like the others', () => {
    expect(errors(minimal({ ebitda: { currency: 'USD', min: 1, max: -1 } }))).toEqual(['error:ebitda-min-greater-than-max@/ebitda/min']);
    expect(errors(minimal({ ebitda: { currency: 'USD' } }))).toEqual(['error:ebitda-empty@/ebitda']);
    expect(errors(minimal({ ebitda: { currency: 'eur', max: '2m' } }))).toEqual(['error:currency-format@/ebitda/currency', 'error:amount-type@/ebitda/max']);
    expect(errors(minimal({ ebitda: { min: 1, max: 2 } }))).toEqual(['error:required@/ebitda/currency']);
  });

  it('rejects a business model outside the vocabulary', () => {
    expect(errors(minimal({ business_models: ['saas'] }))).toEqual(['error:not-in-vocabulary@/business_models/0']);
  });

  it('is independent of the check range', () => {
    const profile = minimal({ check: { currency: 'USD', min: 5, max: 1 }, revenue: { currency: 'USD', min: 5, max: 1 } });
    expect(errors(profile)).toEqual(['error:check-min-greater-than-max@/check/min', 'error:revenue-min-greater-than-max@/revenue/min']);
  });
});

describe('missing and unrestricted criteria', () => {
  it.each(['stages', 'sectors', 'geography', 'business_models', 'deal_types'])('%s may be absent, "any" or a list', (field) => {
    const list = { stages: ['seed'], sectors: ['fintech'], geography: ['US'], business_models: ['b2b', 'marketplace'], deal_types: ['minority', 'debt'] }[field];
    expect(check(minimal()).valid).toBe(true);
    expect(check(minimal({ [field]: 'any' })).issues).toEqual([]);
    expect(check(minimal({ [field]: list })).issues).toEqual([]);
  });

  it.each(['stages', 'sectors', 'geography', 'business_models', 'deal_types'])('%s rejects an empty list', (field) => {
    expect(errors(minimal({ [field]: [] }))).toEqual([`error:empty-list@/${field}`]);
  });

  it.each(['stages', 'sectors', 'geography', 'business_models', 'deal_types'])('%s rejects other strings, null and numbers', (field) => {
    expect(errors(minimal({ [field]: 'all' }))).toEqual([`error:criterion-string@/${field}`]);
    expect(errors(minimal({ [field]: 'Any' }))).toEqual([`error:criterion-string@/${field}`]);
    expect(errors(minimal({ [field]: null }))).toEqual([`error:criterion-type@/${field}`]);
    expect(errors(minimal({ [field]: 3 }))).toEqual([`error:criterion-type@/${field}`]);
  });

  it('rejects duplicates', () => {
    expect(errors(minimal({ stages: ['seed', 'seed'] }))).toEqual(['error:duplicate-item@/stages/1']);
  });

  it('treats an empty exclusions list as a statement, not an error', () => {
    expect(check(minimal({ exclusions: [] })).issues).toEqual([]);
    expect(errors(minimal({ exclusions: [''] }))).toEqual(['error:empty-text@/exclusions/0']);
  });

  it('accepts sector slugs outside the recommended list', () => {
    expect(check(minimal({ sectors: ['quantum-computing', 'b2b'] })).issues).toEqual([]);
    expect(errors(minimal({ sectors: ['Developer Tools'] }))).toEqual(['error:sector-format@/sectors/0']);
  });

  it('accepts every region code and rejects others', () => {
    expect(check(minimal({ geography: [...REGION_CODES] })).issues).toEqual([]);
    expect(errors(minimal({ geography: ['001'] }))).toEqual(['error:geography-format@/geography/0']);
    expect(errors(minimal({ geography: ['us'] }))).toEqual(['error:geography-format@/geography/0']);
  });

  it('warns about unknown and redundant country codes', () => {
    expect(warnings(minimal({ geography: ['UK'] }))).toEqual(['warning:country-unknown@/geography/0']);
    expect(warnings(minimal({ geography: ['150', 'FR'] }))).toEqual(['warning:country-covered-by-region@/geography/1']);
    expect(check(minimal({ geography: ['UK'] })).valid).toBe(true);
  });
});

describe('dates', () => {
  it('rejects a review date in the future, allowing one day for time zones', () => {
    expect(errors(minimal({ last_reviewed: '2026-12-18' }))).toEqual(['error:last-reviewed-in-future@/last_reviewed']);
    expect(check(minimal({ last_reviewed: '2026-12-17' })).issues).toEqual([]);
    expect(check(minimal({ last_reviewed: TODAY })).issues).toEqual([]);
  });

  it('warns when the review date is more than 365 days old', () => {
    expect(check(minimal({ last_reviewed: '2025-12-16' })).issues).toEqual([]);
    const stale = check(minimal({ last_reviewed: '2025-12-15' }));
    expect(stale.valid).toBe(true);
    expect(codes(stale.issues)).toEqual(['warning:last-reviewed-stale@/last_reviewed']);
  });

  it.each(['2026-02-30', '2026-13-01', '12/01/2026', '2026-12-01T00:00:00Z', '2026-1-5', 20261201])('rejects %j', (value) => {
    const result = check(minimal({ last_reviewed: value }));
    expect(result.valid).toBe(false);
    expect(result.issues[0]!.pointer).toBe('/last_reviewed');
  });
});

describe('URLs, inbound and other fields', () => {
  it.each([
    ['http://test.example', 'error:url-not-https@/website'],
    ['test.example', 'error:url-not-https@/website'],
    ['https://test.example/?utm=1', 'error:website-not-canonical@/website'],
    ['https://test.example/#team', 'error:website-not-canonical@/website'],
    ['https://user:pass@test.example', 'error:url-credentials@/website'],
    ['https://', 'error:url-format@/website'],
  ])('rejects the website %j', (website, expected) => {
    expect(errors(minimal({ website }))).toEqual([expected]);
  });

  it('accepts a website with a path', () => {
    expect(check(minimal({ website: 'https://bigco.example/ventures' })).issues).toEqual([]);
  });

  it('requires a policy when inbound is present', () => {
    expect(errors(minimal({ inbound: {} }))).toEqual(['error:required@/inbound/policy']);
    expect(errors(minimal({ inbound: { policy: 'cold' } }))).toEqual(['error:not-in-vocabulary@/inbound/policy']);
    expect(errors(minimal({ inbound: { policy: 'open', apply_url: 'mailto:hi@test.example' } }))).toEqual([
      'error:url-not-https@/inbound/apply_url',
    ]);
  });

  it('warns about contradictory inbound settings', () => {
    expect(warnings(minimal({ inbound: { policy: 'closed', apply_url: 'https://test.example/apply' } }))).toEqual([
      'warning:inbound-closed-with-url@/inbound/apply_url',
    ]);
    expect(warnings(minimal({ status: 'closed', inbound: { policy: 'open' } }))).toEqual([
      'warning:inbound-open-while-not-investing@/inbound/policy',
    ]);
  });

  it('rejects unknown fields and suggests the nearest known one', () => {
    const result = check(minimal({ investor_typ: 'vc', notes: 'hello' }));
    expect(codes(result.issues)).toEqual(['error:unknown-field@/investor_typ', 'error:unknown-field@/notes']);
    expect(result.issues[0]!.fix).toContain('"investor_type"');
    expect(result.issues[1]!.fix).toContain('"extensions"');
  });

  it('accepts extensions keyed by a domain name', () => {
    expect(check(minimal({ extensions: { 'test.example': { anything: [1, { nested: true }] } } })).issues).toEqual([]);
    expect(errors(minimal({ extensions: { myExtension: {} } }))).toEqual(['error:extension-key@/extensions/myExtension']);
    expect(errors(minimal({ extensions: { 'test.example': 'text' } }))).toEqual(['error:extension-not-object@/extensions/test.example']);
  });

  it('enforces length limits', () => {
    expect(errors(minimal({ thesis: 'x'.repeat(2001) }))).toEqual(['error:text-too-long@/thesis']);
    expect(errors(minimal({ name: '' }))).toEqual(['error:empty-text@/name']);
    expect(check(minimal({ thesis: 'x'.repeat(2000) })).valid).toBe(true);
  });

  it('reports schema and semantic problems together', () => {
    const result = check(minimal({ stages: [], check: { currency: 'USD', min: 5, max: 1 } }));
    expect(codes(result.issues)).toEqual(['error:empty-list@/stages', 'error:check-min-greater-than-max@/check/min']);
  });
});

describe('vocabularies match the schema', () => {
  it('uses the same enums as spec/v0.1/schema.json', () => {
    expect([...INVESTOR_TYPES]).toEqual(schema.properties.investor_type.enum);
    expect([...STATUSES]).toEqual(schema.properties.status.enum);
    expect([...STAGES]).toEqual(schema.properties.stages.else.items.enum);
    expect([...DEAL_TYPES]).toEqual(schema.properties.deal_types.else.items.enum);
    expect([...BUSINESS_MODELS]).toEqual(schema.properties.business_models.else.items.enum);
    expect([...INBOUND_POLICIES]).toEqual(schema.properties.inbound.properties.policy.enum);
  });

  it('uses the same region codes as the schema pattern', () => {
    const pattern = schema.properties.geography.else.items.pattern;
    const inPattern = pattern.match(/\d{3}/g)!.sort();
    expect([...REGION_CODES].sort()).toEqual(inPattern);
  });
});

describe('paths', () => {
  it('formats JSON Pointers for display', () => {
    expect(pointerToPath('')).toBe('(document)');
    expect(pointerToPath('/check/min')).toBe('check.min');
    expect(pointerToPath('/stages/1')).toBe('stages[1]');
    expect(pointerToPath('/extensions/test.example')).toBe('extensions["test.example"]');
    expect(pointerToPath('/$schema')).toBe('$schema');
  });
});

describe('portfolio', () => {
  const NOW = '2026-12-17';
  const base = {
    fundspec: '0.1',
    name: 'Acme Example Capital',
    website: 'https://acme.example',
    investor_type: 'vc',
    status: 'active',
    last_reviewed: '2026-12-01',
  };
  const check = (portfolio: unknown) => validateProfile({ ...base, portfolio }, { today: NOW });
  const codes = (portfolio: unknown) => check(portfolio).issues.map((entry) => `${entry.severity}:${entry.code}:${entry.pointer}`);

  it('accepts an entry with only a name and a status', () => {
    expect(check([{ name: 'Quillbase Example', status: 'active' }]).issues).toEqual([]);
  });

  it('accepts a full entry', () => {
    const entry = { name: 'Quillbase Example', website: 'https://quillbase.example', status: 'past', sectors: ['fintech'], stage: 'seed', country: 'US', year: 2020 };
    expect(check([entry]).issues).toEqual([]);
  });

  it('rejects an empty list and says what it would mean', () => {
    const [found] = check([]).issues;
    expect(found?.code).toBe('empty-list');
    expect(found?.message).toContain('portfolio');
    expect(found?.fix).not.toContain('"any"');
  });

  it('requires a name and a status', () => {
    expect(codes([{ name: 'Quillbase Example' }])).toEqual(['error:required:/portfolio/0/status']);
    expect(codes([{ status: 'active' }])).toEqual(['error:required:/portfolio/0/name']);
  });

  it('keeps the portfolio status vocabulary apart from the investor status', () => {
    expect(codes([{ name: 'A', status: 'closed' }])).toEqual(['error:not-in-vocabulary:/portfolio/0/status']);
    expect(codes([{ name: 'A', status: 'exited' }])).toEqual(['error:not-in-vocabulary:/portfolio/0/status']);
  });

  it('rejects members the specification does not define, with a suggestion', () => {
    const [found] = check([{ name: 'A', status: 'active', amount: 500000 }]).issues;
    expect(found?.code).toBe('unknown-field');
    expect(found?.pointer).toBe('/portfolio/0/amount');
    const [typo] = check([{ name: 'A', status: 'active', sector: ['ai'] }]).issues;
    expect(typo?.fix).toContain('"sectors"');
  });

  it('checks the shape of each optional member', () => {
    expect(codes([{ name: 'A', status: 'active', website: 'http://a.example' }])).toEqual(['error:url-not-https:/portfolio/0/website']);
    expect(codes([{ name: 'A', status: 'active', website: 'https://user:pw@a.example' }])).toEqual(['error:url-credentials:/portfolio/0/website']);
    expect(codes([{ name: 'A', status: 'active', sectors: ['Fin Tech'] }])).toEqual(['error:sector-format:/portfolio/0/sectors/0']);
    expect(codes([{ name: 'A', status: 'active', sectors: [] }])).toEqual(['error:empty-list:/portfolio/0/sectors']);
    expect(codes([{ name: 'A', status: 'active', stage: 'series-z' }])).toEqual(['error:not-in-vocabulary:/portfolio/0/stage']);
    expect(codes([{ name: 'A', status: 'active', country: 'usa' }])).toEqual(['error:country-format:/portfolio/0/country']);
    expect(codes([{ name: 'A', status: 'active', country: '150' }])).toEqual(['error:country-format:/portfolio/0/country']);
    expect(codes([{ name: 'A', status: 'active', year: '2024' }])).toEqual(['error:year-type:/portfolio/0/year']);
    expect(codes([{ name: 'A', status: 'active', year: 24 }])).toEqual(['error:year-range:/portfolio/0/year']);
  });

  it('applies rule S5: a year must not be in the future', () => {
    expect(codes([{ name: 'A', status: 'active', year: 2026 }])).toEqual([]);
    expect(codes([{ name: 'A', status: 'active', year: 2027 }])).toEqual(['error:portfolio-year-in-future:/portfolio/0/year']);
    const newYearsEve = validateProfile({ ...base, last_reviewed: '2026-12-31', portfolio: [{ name: 'A', status: 'active', year: 2027 }] }, { today: '2026-12-31' });
    expect(newYearsEve.issues).toEqual([]);
  });

  it('warns about an unknown country and a repeated name without rejecting', () => {
    const result = check([
      { name: 'Quillbase Example', status: 'active', country: 'ZZ' },
      { name: ' quillbase example ', status: 'past' },
    ]);
    expect(result.valid).toBe(true);
    expect(result.issues.map((entry) => `${entry.code}:${entry.pointer}`)).toEqual(['country-unknown:/portfolio/0/country', 'portfolio-duplicate-name:/portfolio/1/name']);
  });

  it('allows at most 200 entries', () => {
    const many = Array.from({ length: 201 }, (_, index) => ({ name: `Company ${index}`, status: 'active' }));
    expect(codes(many)).toEqual(['error:too-many-items:/portfolio']);
    expect(check(many.slice(0, 200)).valid).toBe(true);
  });

  it('writes the members of an entry in a stable order', () => {
    const text = formatProfile({ ...base, portfolio: [{ year: 2024, status: 'past', name: 'A' }] });
    expect(text.indexOf('"name": "A"')).toBeLessThan(text.indexOf('"status": "past"'));
    expect(text.indexOf('"status": "past"')).toBeLessThan(text.indexOf('"year": 2024'));
    expect(text.indexOf('"portfolio"')).toBeLessThan(text.indexOf('"last_reviewed"'));
  });
});

describe('restrictions', () => {
  const withLimits = (restrictions: unknown, extra: Record<string, unknown> = {}) => minimal({ restrictions, ...extra });

  it('accepts "none", only, never and both', () => {
    for (const restrictions of [
      { geography: 'none' },
      { sectors: 'none', notes: 'We have no mandate.' },
      { geography: { only: ['SA'] } },
      { geography: { never: ['PK'] } },
      { geography: { only: ['150'], never: ['GB'] } },
      { sectors: { never: ['gambling', 'tobacco'] } },
      { sectors: { only: ['fintech'], never: ['crypto'] } },
      { notes: 'Ask us.' },
    ]) {
      expect(check(withLimits(restrictions)).issues, JSON.stringify(restrictions)).toEqual([]);
    }
  });

  it('rejects shapes that do not say what the limit is', () => {
    expect(errors(withLimits({}))).toEqual(['error:restrictions-empty@/restrictions']);
    expect(errors(withLimits({ geography: {} }))).toEqual(['error:restriction-empty@/restrictions/geography']);
    expect(errors(withLimits({ geography: 'any' }))).toEqual(['error:restriction-string@/restrictions/geography']);
    expect(errors(withLimits({ sectors: ['gambling'] }))).toEqual(['error:restriction-type@/restrictions/sectors']);
    expect(errors(withLimits({ sectors: { never: [] } }))).toEqual(['error:empty-list@/restrictions/sectors/never']);
    expect(errors(withLimits({ stages: { never: ['seed'] } }))).toEqual(['error:unknown-field@/restrictions/stages']);
  });

  it('explains values in the wrong format', () => {
    expect(errors(withLimits({ geography: { only: ['Saudi Arabia'] } }))).toEqual(['error:geography-format@/restrictions/geography/only/0']);
    expect(errors(withLimits({ sectors: { never: ['Adult Content'] } }))).toEqual(['error:sector-format@/restrictions/sectors/never/0']);
    const [issue] = check(withLimits({ sectors: { never: ['Adult Content'] } })).issues;
    expect(issue!.fix).toContain('"adult-content"');
  });

  it('suggests "never" for "exclude"', () => {
    const [issue] = check(withLimits({ geography: { exclude: ['PK'] } })).issues;
    expect(issue!.code).toBe('unknown-field');
    expect(issue!.fix).toContain('"never"');
  });

  it('applies rule S6: a value cannot be both the only one allowed and never allowed', () => {
    expect(errors(withLimits({ geography: { only: ['SA'], never: ['SA'] } }))).toEqual(['error:restriction-only-and-never@/restrictions/geography/only/0']);
    expect(errors(withLimits({ geography: { only: ['SA', 'AE'], never: ['142'] } }))).toEqual([
      'error:restriction-only-and-never@/restrictions/geography/only/0',
      'error:restriction-only-and-never@/restrictions/geography/only/1',
    ]);
    expect(errors(withLimits({ geography: { only: ['021'], never: ['019'] } }))).toEqual(['error:restriction-only-and-never@/restrictions/geography/only/0']);
    expect(errors(withLimits({ sectors: { only: ['fintech'], never: ['fintech'] } }))).toEqual(['error:restriction-only-and-never@/restrictions/sectors/only/0']);
  });

  it('warns when "never" repeats what "only" already rules out', () => {
    expect(warnings(withLimits({ geography: { only: ['SA'], never: ['PK'] } }))).toEqual(['warning:restriction-never-redundant@/restrictions/geography/never/0']);
    expect(warnings(withLimits({ geography: { only: ['019'], never: ['021', 'MX'] } }))).toEqual([]);
  });

  it('warns about an unknown country code', () => {
    expect(warnings(withLimits({ geography: { never: ['ZZ'] } }))).toEqual(['warning:country-unknown@/restrictions/geography/never/0']);
  });

  it('warns when the focus lists what a restriction excludes', () => {
    expect(warnings(withLimits({ geography: { only: ['SA'] } }, { geography: ['SA', 'AE'] }))).toEqual(['warning:focus-outside-restriction@/geography/1']);
    expect(warnings(withLimits({ geography: { never: ['PK'] } }, { geography: ['PK', 'DE'] }))).toEqual(['warning:focus-outside-restriction@/geography/0']);
    expect(warnings(withLimits({ sectors: { never: ['gambling'] } }, { sectors: ['gaming', 'gambling'] }))).toEqual(['warning:focus-outside-restriction@/sectors/1']);
    expect(warnings(withLimits({ sectors: { only: ['fintech'] } }, { sectors: ['fintech', 'ai'] }))).toEqual(['warning:focus-outside-restriction@/sectors/1']);
  });

  it('reads "any" with a never list as "any except", without a warning', () => {
    expect(check(withLimits({ geography: { never: ['PK'] } }, { geography: 'any' })).issues).toEqual([]);
    expect(warnings(withLimits({ geography: { only: ['SA'] } }, { geography: 'any' }))).toEqual(['warning:focus-wider-than-restriction@/geography']);
    expect(warnings(withLimits({ sectors: { only: ['fintech'] } }, { sectors: 'any' }))).toEqual(['warning:focus-wider-than-restriction@/sectors']);
  });

  it('writes restrictions in a stable order', () => {
    const text = formatProfile(withLimits({ notes: 'n', sectors: { never: ['gambling'], only: ['fintech'] }, geography: 'none' }) as Record<string, unknown>);
    expect(text.indexOf('"geography": "none"')).toBeLessThan(text.indexOf('"only"'));
    expect(text.indexOf('"only"')).toBeLessThan(text.indexOf('"never"'));
    expect(text.indexOf('"never"')).toBeLessThan(text.indexOf('"notes"'));
    expect(text.indexOf('"restrictions"')).toBeLessThan(text.indexOf('"last_reviewed"'));
  });
});
