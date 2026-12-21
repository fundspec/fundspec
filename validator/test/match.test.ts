import { describe, expect, it } from 'vitest';
import { matchProfile, validateProfile, type FounderQuery, type MatchReport, type Profile } from '../src/index.ts';
import { TODAY, minimal, readJson } from './helpers.ts';

const load = (name: string): Profile => {
  const result = validateProfile(readJson(`examples/${name}.json`), { today: TODAY });
  if (!result.profile) throw new Error(`${name} is not valid`);
  return result.profile;
};

const profile = (overrides: Record<string, unknown>): Profile => {
  const result = validateProfile(minimal(overrides), { today: TODAY });
  if (!result.profile) throw new Error(JSON.stringify(result.issues));
  return result.profile;
};

const query = (overrides: Partial<FounderQuery> = {}): FounderQuery => ({
  stage: 'seed',
  country: 'US',
  sectors: ['fintech'],
  check: { amount: 500000, currency: 'USD' },
  today: TODAY,
  ...overrides,
});

const outcome = (report: MatchReport, criterion: string) => report.findings.find((finding) => finding.criterion === criterion)?.outcome;
const finding = (report: MatchReport, criterion: string) => report.findings.find((entry) => entry.criterion === criterion)!;

describe('matching the seed VC example', () => {
  const vc = load('vc');

  it('matches a US seed fintech round asking for 500k', () => {
    const report = matchProfile(vc, query());
    expect(report.findings.map((entry) => [entry.criterion, entry.outcome])).toEqual([
      ['status', 'match'],
      ['stage', 'match'],
      ['sector', 'match'],
      ['sector-restriction', 'match'],
      ['geography', 'match'],
      ['geography-restriction', 'match'],
      ['check', 'match'],
      ['exclusions', 'confirm'],
      ['freshness', 'match'],
    ]);
    expect(report.counts).toEqual({ match: 8, conflict: 0, confirm: 1 });
    expect(report.ruledOut).toBe(false);
  });

  it('requires confirmation of every match after day 365 and keeps the evidence', () => {
    const fresh = matchProfile(vc, query({ country: 'CA', today: '2027-12-01' }));
    const stale = matchProfile(vc, query({ country: 'CA', today: '2027-12-02' }));
    expect(fresh.counts).toEqual({ match: 6, conflict: 0, confirm: 1 });
    expect(stale.counts).toEqual({ match: 0, conflict: 0, confirm: 7 });
    for (const entry of fresh.findings) {
      expect(finding(stale, entry.criterion)).toMatchObject({ outcome: 'confirm', evidence: entry.evidence });
    }
    expect(finding(stale, 'freshness').summary).toContain(vc.last_reviewed);
  });

  it('preserves conflicts when the rest of a stale profile needs confirmation', () => {
    const report = matchProfile(vc, query({ country: 'CA', stage: 'series-c', today: '2027-12-02' }));
    expect(report.counts).toEqual({ match: 0, conflict: 1, confirm: 6 });
    expect(finding(report, 'stage')).toMatchObject({
      outcome: 'conflict',
      evidence: [{ path: 'stages', value: vc.stages }],
    });
  });

  it('cites the published fields behind each finding', () => {
    const report = matchProfile(vc, query());
    expect(finding(report, 'stage').evidence).toEqual([{ path: 'stages', value: ['pre-seed', 'seed'] }]);
    expect(finding(report, 'check').evidence).toEqual([
      { path: 'check.currency', value: 'USD' },
      { path: 'check.min', value: 250000 },
      { path: 'check.max', value: 1500000 },
    ]);
    expect(finding(report, 'exclusions').evidence[0]!.value).toEqual(['Gambling', 'Consumer hardware']);
    for (const entry of report.findings) expect(entry.evidence.length).toBeGreaterThan(0);
  });

  it('never produces a score', () => {
    const report = matchProfile(vc, query());
    expect(JSON.stringify(report)).not.toMatch(/score|confidence|percent/i);
  });

  it('conflicts on stage, geography and sector when they are not published', () => {
    const report = matchProfile(vc, query({ stage: 'series-b', country: 'DE', sectors: ['healthcare'] }));
    expect(outcome(report, 'stage')).toBe('conflict');
    expect(outcome(report, 'geography')).toBe('conflict');
    expect(outcome(report, 'sector')).toBe('conflict');
  });

  it('treats check bounds as inclusive', () => {
    const at = (amount: number) => outcome(matchProfile(vc, query({ check: { amount, currency: 'USD' } })), 'check');
    expect(at(249999)).toBe('conflict');
    expect(at(250000)).toBe('match');
    expect(at(1500000)).toBe('match');
    expect(at(1500001)).toBe('conflict');
  });

  it('does not convert currencies', () => {
    const report = matchProfile(vc, query({ check: { amount: 500000, currency: 'EUR' } }));
    expect(outcome(report, 'check')).toBe('confirm');
    expect(finding(report, 'check').summary).toContain('does not define a conversion');
  });

  it('describes an open inbound policy', () => {
    const { approach } = matchProfile(vc, query());
    expect(approach.url).toBe('https://halcyon.example/pitch');
    expect(approach.evidence[0]).toEqual({ path: 'inbound.policy', value: 'open' });
  });
});

describe('matching the other examples', () => {
  it('uses region membership for the angel example', () => {
    const angel = load('angel');
    const inEurope = matchProfile(angel, query({ country: 'DE', stage: 'pre-seed', sectors: ['climate'], check: { amount: 25000, currency: 'EUR' } }));
    expect(inEurope.counts.conflict).toBe(0);
    expect(finding(inEurope, 'geography').summary).toContain('Europe');
    expect(outcome(inEurope, 'exclusions')).toBe('confirm');
    expect(inEurope.approach.summary).toContain('introduction');
    expect(inEurope.approach.url).toBeUndefined();

    expect(outcome(matchProfile(angel, query({ country: 'US' })), 'geography')).toBe('conflict');
  });

  it('treats "any" as a match and an empty exclusions list as a statement', () => {
    const report = matchProfile(load('multi-stage'), query({ country: 'NG', stage: 'growth', sectors: ['space'], check: { amount: 20000000, currency: 'USD' } }));
    expect(report.counts).toEqual({ match: 7, conflict: 0, confirm: 0 });
  });

  it('never presents a closed fund as a fit', () => {
    const report = matchProfile(load('closed-fund'), query({ country: 'GB', sectors: ['healthcare'], check: { amount: 200000, currency: 'GBP' } }));
    expect(outcome(report, 'status')).toBe('conflict');
    expect(report.approach.summary).toContain('Do not pitch');
  });
});

describe('missing criteria need confirmation', () => {
  it('reports absent fields as unconfirmed, never as matches', () => {
    const report = matchProfile(profile({}), query());
    expect(outcome(report, 'stage')).toBe('confirm');
    expect(outcome(report, 'sector')).toBe('confirm');
    expect(outcome(report, 'geography')).toBe('confirm');
    expect(outcome(report, 'check')).toBe('confirm');
    expect(outcome(report, 'exclusions')).toBe('confirm');
    expect(report.approach.summary).toContain('does not say');
  });

  it('handles one-sided check ranges', () => {
    const minOnly = profile({ check: { currency: 'USD', min: 100000 } });
    expect(outcome(matchProfile(minOnly, query()), 'check')).toBe('match');
    expect(finding(matchProfile(minOnly, query()), 'check').summary).toContain('No maximum is published');
    expect(outcome(matchProfile(minOnly, query({ check: { amount: 50000, currency: 'USD' } })), 'check')).toBe('conflict');

    const maxOnly = profile({ check: { currency: 'USD', max: 100000 } });
    expect(outcome(matchProfile(maxOnly, query()), 'check')).toBe('conflict');
    expect(outcome(matchProfile(maxOnly, query({ check: { amount: 50000, currency: 'USD' } })), 'check')).toBe('match');
  });

  it('asks for confirmation when sectors are outside the recommended vocabulary', () => {
    const custom = profile({ sectors: ['payments-infrastructure'] });
    expect(outcome(matchProfile(custom, query()), 'sector')).toBe('confirm');
  });

  it('skips the sector comparison when the founder gives no sector', () => {
    const { sectors: _removed, ...rest } = query();
    expect(matchProfile(load('vc'), rest).findings.map((entry) => entry.criterion)).not.toContain('sector');
  });

  it('flags stale profiles and paused investors', () => {
    const stale = profile({ last_reviewed: '2025-06-01' });
    expect(outcome(matchProfile(stale, query()), 'freshness')).toBe('confirm');
    expect(outcome(matchProfile(profile({ status: 'paused' }), query()), 'status')).toBe('conflict');
  });

  it('asks for confirmation on unrecognised country codes', () => {
    expect(outcome(matchProfile(profile({ geography: ['US'] }), query({ country: 'ZZ' })), 'geography')).toBe('confirm');
    expect(outcome(matchProfile(profile({ geography: ['UK'] }), query({ country: 'GB' })), 'geography')).toBe('confirm');
  });
});

describe('deal types and revenue', () => {
  const pe = readJson<Profile>('examples/private-equity.json');
  const owner: FounderQuery = { stage: 'established', country: 'US', check: { amount: 30000000, currency: 'USD' }, today: TODAY };
  const find = (query: FounderQuery, criterion: string, profile: Profile = pe) =>
    matchProfile(profile, query).findings.find((finding) => finding.criterion === criterion);

  it('leaves both out when the founder has not stated them', () => {
    expect(find(owner, 'deal')).toBeUndefined();
    expect(find(owner, 'revenue')).toBeUndefined();
  });

  it('matches and conflicts on the kind of deal', () => {
    expect(find({ ...owner, dealType: 'buyout' }, 'deal')).toMatchObject({ outcome: 'match', evidence: [{ path: 'deal_types', value: ['majority', 'buyout'] }] });
    expect(find({ ...owner, dealType: 'minority' }, 'deal')?.outcome).toBe('conflict');
  });

  it('needs confirmation when deal types are not stated, and matches "any"', () => {
    const { deal_types: _omitted, ...unstated } = pe;
    expect(find({ ...owner, dealType: 'debt' }, 'deal', unstated)?.outcome).toBe('confirm');
    expect(find({ ...owner, dealType: 'debt' }, 'deal', { ...pe, deal_types: 'any' })?.outcome).toBe('match');
  });

  it('treats the revenue bounds as inclusive', () => {
    const at = (amount: number) => find({ ...owner, revenue: { amount, currency: 'USD' } }, 'revenue')?.outcome;
    expect(at(10000000)).toBe('match');
    expect(at(150000000)).toBe('match');
    expect(at(9999999)).toBe('conflict');
    expect(at(150000001)).toBe('conflict');
  });

  it('names the published revenue fields', () => {
    const finding = find({ ...owner, revenue: { amount: 20000000, currency: 'USD' } }, 'revenue');
    expect(finding?.evidence.map((item) => item.path)).toEqual(['revenue.currency', 'revenue.min', 'revenue.max']);
  });

  it('does not convert revenue between currencies', () => {
    expect(find({ ...owner, revenue: { amount: 20000000, currency: 'EUR' } }, 'revenue')?.outcome).toBe('confirm');
  });

  it('needs confirmation when no revenue range is published', () => {
    const office = readJson<Profile>('examples/family-office.json');
    expect(find({ ...owner, revenue: { amount: 20000000, currency: 'EUR' } }, 'revenue', office)).toMatchObject({ outcome: 'confirm', evidence: [{ path: 'revenue', value: undefined }] });
  });

  it('never compares revenue with the check', () => {
    const report = matchProfile(pe, { ...owner, check: { amount: 200000000, currency: 'USD' }, revenue: { amount: 20000000, currency: 'USD' } });
    expect(report.findings.find((finding) => finding.criterion === 'check')?.outcome).toBe('conflict');
    expect(report.findings.find((finding) => finding.criterion === 'revenue')?.outcome).toBe('match');
  });

  it('compares EBITDA, including a loss, with inclusive bounds', () => {
    const at = (amount: number) => find({ ...owner, ebitda: { amount, currency: 'USD' } }, 'ebitda');
    expect(at(2000000)?.outcome).toBe('match');
    expect(at(25000000)?.outcome).toBe('match');
    expect(at(1999999)?.outcome).toBe('conflict');
    expect(at(-500000)).toMatchObject({ outcome: 'conflict', summary: 'EBITDA of USD -500,000 is below the published minimum of USD 2,000,000.' });
    expect(at(5000000)?.evidence.map((item) => item.path)).toEqual(['ebitda.currency', 'ebitda.min', 'ebitda.max']);
    expect(find(owner, 'ebitda')).toBeUndefined();
  });

  it('needs confirmation when no EBITDA range is published', () => {
    const office = readJson<Profile>('examples/family-office.json');
    expect(find({ ...owner, ebitda: { amount: 1, currency: 'EUR' } }, 'ebitda', office)).toMatchObject({ outcome: 'confirm', summary: 'The profile does not state an EBITDA range.' });
  });

  it('matches and conflicts on the business model', () => {
    expect(find({ ...owner, businessModel: 'b2b' }, 'model')).toMatchObject({ outcome: 'match', evidence: [{ path: 'business_models', value: ['b2b'] }] });
    expect(find({ ...owner, businessModel: 'b2c' }, 'model')?.outcome).toBe('conflict');
    expect(find(owner, 'model')).toBeUndefined();
    const { business_models: _omitted, ...unstated } = pe;
    expect(find({ ...owner, businessModel: 'b2c' }, 'model', unstated)?.outcome).toBe('confirm');
    expect(find({ ...owner, businessModel: 'b2c' }, 'model', { ...pe, business_models: 'any' })?.outcome).toBe('match');
  });
});

describe('portfolio context', () => {
  const profile = {
    fundspec: '0.1',
    name: 'Acme Example Capital',
    website: 'https://acme.example',
    investor_type: 'vc',
    status: 'active',
    last_reviewed: '2026-12-01',
    portfolio: [
      { name: 'Quillbase Example', status: 'active', sectors: ['developer-tools'], stage: 'seed', country: 'US' },
      { name: 'Ledgerline Example', status: 'past', sectors: ['fintech'], stage: 'series-a', country: 'GB' },
      { name: 'Unlabelled Example', status: 'active' },
    ],
  } as Profile;
  const query = { stage: 'seed', country: 'US', check: { amount: 500000, currency: 'USD' }, today: '2026-12-17' } as const;

  it('is absent when the profile publishes no portfolio', () => {
    const { portfolio: _omitted, ...bare } = profile;
    expect('portfolio' in matchProfile(bare as Profile, query)).toBe(false);
  });

  it('counts active and past investments', () => {
    const context = matchProfile(profile, query).portfolio!;
    expect([context.total, context.active, context.past]).toEqual([3, 2, 1]);
  });

  it('names the investments that share a sector, with the entry as evidence', () => {
    const context = matchProfile(profile, { ...query, sectors: ['fintech'] }).portfolio!;
    expect(context.related).toEqual([{ index: 1, name: 'Ledgerline Example', status: 'past', sharedSectors: ['fintech'], sameStage: false, sameCountry: false }]);
    expect(context.evidence).toEqual([{ path: 'portfolio[1]', value: profile.portfolio![1] }]);
    expect(context.summary).toContain('Ledgerline Example (past)');
    expect(context.summary).toContain('not a match');
  });

  it('never turns the portfolio into a finding or changes the counts', () => {
    const without = matchProfile({ ...profile, portfolio: undefined } as unknown as Profile, { ...query, sectors: ['fintech'] });
    const withIt = matchProfile(profile, { ...query, sectors: ['fintech'] });
    expect(withIt.findings).toEqual(without.findings);
    expect(withIt.counts).toEqual(without.counts);
    // sectors is not stated, so the sector result stays "confirm" whatever the portfolio holds
    expect(withIt.findings.find((finding) => finding.criterion === 'sector')?.outcome).toBe('confirm');
  });

  it('does not call the absence of a similar investment a conflict', () => {
    const context = matchProfile(profile, { ...query, sectors: ['space'] }).portfolio!;
    expect(context.related).toEqual([]);
    expect(context.summary).toContain('not a conflict');
  });

  it('singles nothing out when no sector was given', () => {
    const context = matchProfile(profile, query).portfolio!;
    expect(context.related).toEqual([]);
    expect(context.summary).toContain('3 investments: 2 active and 1 past');
  });
});

describe('restrictions', () => {
  const fund = load('single-country');

  it('rules out a company headquartered outside the only country allowed', () => {
    const report = matchProfile(fund, query({ country: 'PK', check: { amount: 5000000, currency: 'SAR' } }));
    const result = finding(report, 'geography-restriction');
    expect(result.outcome).toBe('conflict');
    expect(result.binding).toBe(true);
    expect(result.summary).toContain('states that it can invest only in');
    expect(result.evidence).toEqual([
      { path: 'restrictions.geography.only', value: ['SA'] },
      { path: 'restrictions.notes', value: "Set by the fund's limited partners in its mandate. The fund cannot make an exception." },
    ]);
    expect(report.ruledOut).toBe(true);
  });

  it('does not rule out a company inside the limits', () => {
    const report = matchProfile(fund, query({ country: 'SA', check: { amount: 5000000, currency: 'SAR' } }));
    expect(outcome(report, 'geography-restriction')).toBe('match');
    expect(outcome(report, 'sector-restriction')).toBe('match');
    expect(report.ruledOut).toBe(false);
  });

  it('rules out a company in a sector that is never allowed, whatever else it does', () => {
    const report = matchProfile(fund, query({ country: 'SA', sectors: ['fintech', 'gambling'] }));
    expect(outcome(report, 'sector')).toBe('match');
    expect(outcome(report, 'sector-restriction')).toBe('conflict');
    expect(report.ruledOut).toBe(true);
  });

  it('keeps a miss on focus apart from a hard limit', () => {
    const report = matchProfile(fund, query({ country: 'SA', sectors: ['healthcare'] }));
    expect(outcome(report, 'sector')).toBe('conflict');
    expect(finding(report, 'sector').binding).toBeUndefined();
    expect(outcome(report, 'sector-restriction')).toBe('match');
    expect(report.ruledOut).toBe(false);
  });

  it('says so when the investor states it has no hard limit', () => {
    const report = matchProfile(load('vc'), query({ country: 'DE' }));
    expect(outcome(report, 'geography')).toBe('conflict');
    expect(outcome(report, 'geography-restriction')).toBe('match');
    expect(finding(report, 'geography-restriction').summary).toContain('no hard limit');
    expect(report.ruledOut).toBe(false);
  });

  it('reports nothing about restrictions the profile does not state', () => {
    const report = matchProfile(profile({ geography: ['US'] }), query({ country: 'DE' }));
    expect(report.findings.some((entry) => entry.binding)).toBe(false);
    expect(report.ruledOut).toBe(false);
  });

  it('applies never to a region, and never within only', () => {
    const asia = profile({ restrictions: { geography: { never: ['142'] } } });
    expect(outcome(matchProfile(asia, query({ country: 'PK' })), 'geography-restriction')).toBe('conflict');
    expect(outcome(matchProfile(asia, query({ country: 'DE' })), 'geography-restriction')).toBe('match');
    const europe = profile({ restrictions: { geography: { only: ['150'], never: ['GB'] } } });
    expect(outcome(matchProfile(europe, query({ country: 'GB' })), 'geography-restriction')).toBe('conflict');
    expect(outcome(matchProfile(europe, query({ country: 'FR' })), 'geography-restriction')).toBe('match');
    expect(outcome(matchProfile(europe, query({ country: 'US' })), 'geography-restriction')).toBe('conflict');
  });

  it('asks for confirmation when sectors cannot be compared', () => {
    const limited = profile({ restrictions: { sectors: { only: ['fintech'] } } });
    expect(outcome(matchProfile(limited, query({ sectors: ['fintech', 'ai'] })), 'sector-restriction')).toBe('confirm');
    expect(outcome(matchProfile(limited, query({ sectors: ['ai'] })), 'sector-restriction')).toBe('conflict');
    expect(outcome(matchProfile(limited, query({ sectors: ['payments'] })), 'sector-restriction')).toBe('confirm');
    const { sectors: _unused, ...noSectors } = query();
    expect(outcome(matchProfile(limited, noSectors), 'sector-restriction')).toBe('confirm');
    const casino = profile({ restrictions: { sectors: { never: ['gambling'] } } });
    expect(outcome(matchProfile(casino, query({ sectors: ['casinos'] })), 'sector-restriction')).toBe('confirm');
  });

  it('counts restriction findings like any other', () => {
    const report = matchProfile(fund, query({ country: 'PK' }));
    const total = report.counts.match + report.counts.conflict + report.counts.confirm;
    expect(total).toBe(report.findings.length);
  });
});
