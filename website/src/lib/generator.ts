/**
 * The generator's form model: pure functions between what a person types
 * (FormState) and a FundSpec profile object. Kept free of DOM access so the
 * round trip can be tested.
 */

import {
  BUSINESS_MODELS,
  DEAL_TYPES,
  INBOUND_POLICIES,
  INVESTOR_TYPES,
  PORTFOLIO_STATUSES,
  RECOMMENDED_SECTORS,
  REGION_CODES,
  SCHEMA_URL,
  STAGES,
  STATUSES,
  SUPPORTED_VERSION,
} from '@fundspec/validator';

export type CriterionMode = 'unstated' | 'any' | 'list';
export type ExclusionsMode = 'unstated' | 'none' | 'list';
/** A hard limit: not stated, stated as none, or given in the `only` and `never` fields. */
export type LimitMode = 'unstated' | 'none' | 'list';

/** One investment as typed. Every value is text until the profile is built. */
export interface PortfolioRow {
  name: string;
  website: string;
  status: string;
  /** Sector slugs or names as typed, separated by commas. */
  sectors: string;
  stage: string;
  country: string;
  year: string;
}

export function emptyRow(): PortfolioRow {
  return { name: '', website: '', status: 'active', sectors: '', stage: '', country: '', year: '' };
}

/** True when nothing has been typed in the row. Blank rows are not written to the profile. */
export function isBlankRow(row: PortfolioRow): boolean {
  return [row.name, row.website, row.sectors, row.stage, row.country, row.year].every((value) => value.trim() === '');
}

export interface FormState {
  includeSchema: boolean;
  name: string;
  website: string;
  investorType: string;
  status: string;
  stagesMode: CriterionMode;
  stages: string[];
  sectorsMode: CriterionMode;
  sectors: string[];
  /** Sector slugs outside the recommended list, as typed, separated by commas. */
  sectorsOther: string;
  geographyMode: CriterionMode;
  regions: string[];
  /** Country codes as typed, separated by commas or spaces. */
  countries: string;
  businessModelsMode: CriterionMode;
  businessModels: string[];
  dealTypesMode: CriterionMode;
  dealTypes: string[];
  checkCurrency: string;
  checkMin: string;
  checkMax: string;
  revenueCurrency: string;
  revenueMin: string;
  revenueMax: string;
  ebitdaCurrency: string;
  ebitdaMin: string;
  ebitdaMax: string;
  restrictGeographyMode: LimitMode;
  /** Country and region codes as typed, separated by commas or spaces. */
  restrictGeographyOnly: string;
  restrictGeographyNever: string;
  restrictSectorsMode: LimitMode;
  /** Sector slugs or names as typed, separated by commas. */
  restrictSectorsOnly: string;
  restrictSectorsNever: string;
  restrictionNotes: string;
  thesis: string;
  exclusionsMode: ExclusionsMode;
  /** One exclusion per line. */
  exclusions: string;
  inboundPolicy: string;
  applyUrl: string;
  inboundNotes: string;
  /** Investments, one row each. Blank rows are ignored. */
  portfolio: PortfolioRow[];
  lastReviewed: string;
  /** Extension data carried through an import untouched. The form does not edit it. */
  extensions: Record<string, unknown> | null;
}

export function emptyState(today: string): FormState {
  return {
    includeSchema: true,
    name: '',
    website: '',
    investorType: '',
    status: 'active',
    stagesMode: 'unstated',
    stages: [],
    sectorsMode: 'unstated',
    sectors: [],
    sectorsOther: '',
    geographyMode: 'unstated',
    regions: [],
    countries: '',
    businessModelsMode: 'unstated',
    businessModels: [],
    dealTypesMode: 'unstated',
    dealTypes: [],
    checkCurrency: 'USD',
    checkMin: '',
    checkMax: '',
    revenueCurrency: 'USD',
    revenueMin: '',
    revenueMax: '',
    ebitdaCurrency: 'USD',
    ebitdaMin: '',
    ebitdaMax: '',
    restrictGeographyMode: 'unstated',
    restrictGeographyOnly: '',
    restrictGeographyNever: '',
    restrictSectorsMode: 'unstated',
    restrictSectorsOnly: '',
    restrictSectorsNever: '',
    restrictionNotes: '',
    thesis: '',
    exclusionsMode: 'unstated',
    exclusions: '',
    inboundPolicy: '',
    applyUrl: '',
    inboundNotes: '',
    portfolio: [],
    lastReviewed: today,
    extensions: null,
  };
}

/** Turn free text into a sector slug: "Developer Tools" becomes "developer-tools". */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Accept grouped whole units or an abbreviation such as "250k", "1.5m"
 * or "1,5m". Leave ambiguous input intact so validation can point at it.
 */
export function parseAmount(text: string): number | string | undefined {
  const trimmed = text.trim();
  if (trimmed === '') return undefined;
  if (/^-?\d+$/.test(trimmed) || /^-?\d{1,3}([,_\s])\d{3}(?:\1\d{3})*$/.test(trimmed)) {
    const value = Number(trimmed.replace(/[,_\s]/g, '')) + 0; // normalise negative zero
    return Number.isSafeInteger(value) ? value : trimmed;
  }

  const suffixed = /^(-?\d+)(?:[.,](\d+))?\s*([km])$/i.exec(trimmed);
  if (!suffixed) return trimmed;
  const [, whole, fraction = '', suffix] = suffixed;
  // "1,500m" could mean 1.5 million or 1,500 million. Ask for a clearer amount.
  if (trimmed.includes(',') && fraction.length > 2) return trimmed;

  // Shift the decimal point in the digits, without rounding fractional units.
  const places = suffix!.toLowerCase() === 'k' ? 3 : 6;
  if (/[1-9]/.test(fraction.slice(places))) return trimmed;
  const value = Number(whole + fraction.slice(0, places).padEnd(places, '0')) + 0;
  return Number.isSafeInteger(value) ? value : trimmed;
}

function unique<T>(values: T[]): T[] {
  return [...new Set(values)];
}

function splitList(text: string, separator: RegExp): string[] {
  return text
    .split(separator)
    .map((item) => item.trim())
    .filter((item) => item !== '');
}

function inOrder(selected: string[], order: readonly string[]): string[] {
  return order.filter((value) => selected.includes(value));
}

/** A currency and one or two amounts as typed, or undefined when no amount is given. */
function amountRange(currency: string, minText: string, maxText: string): Record<string, unknown> | undefined {
  const min = parseAmount(minText);
  const max = parseAmount(maxText);
  if (min === undefined && max === undefined) return undefined;
  const range: Record<string, unknown> = { currency: currency.trim().toUpperCase() };
  if (min !== undefined) range.min = min;
  if (max !== undefined) range.max = max;
  return range;
}

/** One side of `restrictions` as typed: "none", or an object holding the lists that were filled in. */
function limit(mode: LimitMode, onlyText: string, neverText: string, parse: (text: string) => string[]): unknown {
  if (mode === 'none') return 'none';
  if (mode !== 'list') return undefined;
  const result: Record<string, unknown> = {};
  const only = unique(parse(onlyText));
  const never = unique(parse(neverText));
  if (only.length > 0) result.only = only;
  if (never.length > 0) result.never = never;
  return result;
}

const parseCodes = (text: string) => splitList(text, /[\s,;]+/).map((code) => code.toUpperCase());
const parseSlugs = (text: string) => splitList(text, /[,\n]+/).map(slugify).filter(Boolean);

/** Build a profile object from the form. Optional members left blank are omitted. */
export function formToProfile(state: FormState): Record<string, unknown> {
  const profile: Record<string, unknown> = {};
  if (state.includeSchema) profile.$schema = SCHEMA_URL;
  profile.fundspec = SUPPORTED_VERSION;

  const name = state.name.trim();
  if (name) profile.name = name;
  const website = state.website.trim();
  if (website) profile.website = website;
  if (state.investorType) profile.investor_type = state.investorType;
  if (state.status) profile.status = state.status;

  if (state.stagesMode === 'any') profile.stages = 'any';
  else if (state.stagesMode === 'list') profile.stages = inOrder(state.stages, STAGES);

  if (state.sectorsMode === 'any') profile.sectors = 'any';
  else if (state.sectorsMode === 'list') {
    const other = splitList(state.sectorsOther, /[,\n]+/).map(slugify).filter(Boolean);
    profile.sectors = unique([...inOrder(state.sectors, RECOMMENDED_SECTORS), ...other]);
  }

  if (state.geographyMode === 'any') profile.geography = 'any';
  else if (state.geographyMode === 'list') {
    const countries = splitList(state.countries, /[\s,;]+/).map((code) => code.toUpperCase());
    profile.geography = unique([...inOrder(state.regions, REGION_CODES), ...countries]);
  }

  if (state.businessModelsMode === 'any') profile.business_models = 'any';
  else if (state.businessModelsMode === 'list') profile.business_models = inOrder(state.businessModels, BUSINESS_MODELS);

  if (state.dealTypesMode === 'any') profile.deal_types = 'any';
  else if (state.dealTypesMode === 'list') profile.deal_types = inOrder(state.dealTypes, DEAL_TYPES);

  const check = amountRange(state.checkCurrency, state.checkMin, state.checkMax);
  if (check) profile.check = check;
  const revenue = amountRange(state.revenueCurrency, state.revenueMin, state.revenueMax);
  if (revenue) profile.revenue = revenue;
  const ebitda = amountRange(state.ebitdaCurrency, state.ebitdaMin, state.ebitdaMax);
  if (ebitda) profile.ebitda = ebitda;

  const restrictions: Record<string, unknown> = {};
  const place = limit(state.restrictGeographyMode, state.restrictGeographyOnly, state.restrictGeographyNever, parseCodes);
  if (place !== undefined) restrictions.geography = place;
  const field = limit(state.restrictSectorsMode, state.restrictSectorsOnly, state.restrictSectorsNever, parseSlugs);
  if (field !== undefined) restrictions.sectors = field;
  const restrictionNotes = state.restrictionNotes.trim();
  if (restrictionNotes) restrictions.notes = restrictionNotes;
  if (Object.keys(restrictions).length > 0) profile.restrictions = restrictions;

  const thesis = state.thesis.trim();
  if (thesis) profile.thesis = thesis;

  if (state.exclusionsMode === 'none') profile.exclusions = [];
  else if (state.exclusionsMode === 'list') profile.exclusions = unique(splitList(state.exclusions, /\n+/));

  if (state.inboundPolicy) {
    const inbound: Record<string, unknown> = { policy: state.inboundPolicy };
    const applyUrl = state.applyUrl.trim();
    if (applyUrl) inbound.apply_url = applyUrl;
    const notes = state.inboundNotes.trim();
    if (notes) inbound.notes = notes;
    profile.inbound = inbound;
  }

  const portfolio = state.portfolio.filter((row) => !isBlankRow(row)).map((row) => {
    const entry: Record<string, unknown> = {};
    const company = row.name.trim();
    if (company) entry.name = company;
    const site = row.website.trim();
    if (site) entry.website = site;
    if (row.status) entry.status = row.status;
    const rowSectors = unique(splitList(row.sectors, /[,\n]+/).map(slugify).filter(Boolean));
    if (rowSectors.length > 0) entry.sectors = rowSectors;
    if (row.stage) entry.stage = row.stage;
    const country = row.country.trim().toUpperCase();
    if (country) entry.country = country;
    const year = row.year.trim();
    if (year) entry.year = /^\d{1,6}$/.test(year) ? Number(year) : year;
    return entry;
  });
  if (portfolio.length > 0) profile.portfolio = portfolio;

  const reviewed = state.lastReviewed.trim();
  if (reviewed) profile.last_reviewed = reviewed;

  if (state.extensions && Object.keys(state.extensions).length > 0) profile.extensions = state.extensions;

  return profile;
}

const KNOWN_MEMBERS = new Set([
  '$schema',
  'fundspec',
  'name',
  'website',
  'investor_type',
  'status',
  'stages',
  'sectors',
  'geography',
  'business_models',
  'deal_types',
  'check',
  'revenue',
  'ebitda',
  'restrictions',
  'thesis',
  'exclusions',
  'inbound',
  'portfolio',
  'last_reviewed',
  'extensions',
]);

function text(value: unknown): string {
  return typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '';
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function oneOf(value: unknown, allowed: readonly string[]): string {
  return typeof value === 'string' && allowed.includes(value) ? value : '';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function criterionMode(value: unknown): CriterionMode {
  if (value === 'any') return 'any';
  return Array.isArray(value) ? 'list' : 'unstated';
}

export interface ImportResult {
  state: FormState;
  /** Members of the imported document that the form could not represent. */
  ignored: string[];
}

/**
 * Fill the form from an existing profile. Tolerates invalid documents: values
 * the form cannot represent are dropped and reported in `ignored`.
 */
export function profileToForm(profile: unknown, today: string): ImportResult {
  const state = emptyState(today);
  const ignored: string[] = [];
  if (!isRecord(profile)) return { state, ignored: ['(the whole document: it is not a JSON object)'] };

  for (const key of Object.keys(profile)) if (!KNOWN_MEMBERS.has(key)) ignored.push(key);

  state.includeSchema = '$schema' in profile;
  state.name = text(profile.name);
  state.website = text(profile.website);
  state.investorType = oneOf(profile.investor_type, INVESTOR_TYPES);
  if ('investor_type' in profile && !state.investorType) ignored.push('investor_type');
  state.status = oneOf(profile.status, STATUSES);
  if ('status' in profile && !state.status) ignored.push('status');

  state.stagesMode = criterionMode(profile.stages);
  const stages = strings(profile.stages);
  state.stages = inOrder(stages, STAGES);
  if (stages.length !== state.stages.length || ('stages' in profile && state.stagesMode === 'unstated')) ignored.push('stages (some values)');

  state.sectorsMode = criterionMode(profile.sectors);
  const sectors = strings(profile.sectors);
  state.sectors = inOrder(sectors, RECOMMENDED_SECTORS);
  state.sectorsOther = sectors.filter((slug) => !(RECOMMENDED_SECTORS as readonly string[]).includes(slug)).join(', ');
  if ('sectors' in profile && state.sectorsMode === 'unstated') ignored.push('sectors');

  state.geographyMode = criterionMode(profile.geography);
  const geography = strings(profile.geography);
  state.regions = inOrder(geography, REGION_CODES);
  state.countries = geography.filter((code) => !(REGION_CODES as readonly string[]).includes(code)).join(', ');
  if ('geography' in profile && state.geographyMode === 'unstated') ignored.push('geography');

  state.businessModelsMode = criterionMode(profile.business_models);
  const businessModels = strings(profile.business_models);
  state.businessModels = inOrder(businessModels, BUSINESS_MODELS);
  if (businessModels.length !== state.businessModels.length || ('business_models' in profile && state.businessModelsMode === 'unstated')) ignored.push('business_models (some values)');

  if (isRecord(profile.ebitda)) {
    state.ebitdaCurrency = text(profile.ebitda.currency) || state.ebitdaCurrency;
    state.ebitdaMin = text(profile.ebitda.min);
    state.ebitdaMax = text(profile.ebitda.max);
  } else if ('ebitda' in profile) ignored.push('ebitda');

  state.dealTypesMode = criterionMode(profile.deal_types);
  const dealTypes = strings(profile.deal_types);
  state.dealTypes = inOrder(dealTypes, DEAL_TYPES);
  if (dealTypes.length !== state.dealTypes.length || ('deal_types' in profile && state.dealTypesMode === 'unstated')) ignored.push('deal_types (some values)');

  if (isRecord(profile.revenue)) {
    state.revenueCurrency = text(profile.revenue.currency) || state.revenueCurrency;
    state.revenueMin = text(profile.revenue.min);
    state.revenueMax = text(profile.revenue.max);
  } else if ('revenue' in profile) ignored.push('revenue');

  if (isRecord(profile.check)) {
    state.checkCurrency = text(profile.check.currency) || state.checkCurrency;
    state.checkMin = text(profile.check.min);
    state.checkMax = text(profile.check.max);
  } else if ('check' in profile) ignored.push('check');

  if (isRecord(profile.restrictions)) {
    const source = profile.restrictions;
    let dropped = Object.keys(source).some((key) => !['geography', 'sectors', 'notes'].includes(key));
    const read = (value: unknown, separator: string): { mode: LimitMode; only: string; never: string } => {
      if (value === 'none') return { mode: 'none', only: '', never: '' };
      if (isRecord(value)) {
        if (Object.keys(value).some((key) => key !== 'only' && key !== 'never')) dropped = true;
        return { mode: 'list', only: strings(value.only).join(separator), never: strings(value.never).join(separator) };
      }
      if (value !== undefined) dropped = true;
      return { mode: 'unstated', only: '', never: '' };
    };
    const place = read(source.geography, ', ');
    state.restrictGeographyMode = place.mode;
    state.restrictGeographyOnly = place.only;
    state.restrictGeographyNever = place.never;
    const field = read(source.sectors, ', ');
    state.restrictSectorsMode = field.mode;
    state.restrictSectorsOnly = field.only;
    state.restrictSectorsNever = field.never;
    state.restrictionNotes = text(source.notes);
    if (dropped) ignored.push('restrictions (some values)');
  } else if ('restrictions' in profile) ignored.push('restrictions');

  state.thesis = text(profile.thesis);

  if (Array.isArray(profile.exclusions)) {
    const exclusions = strings(profile.exclusions);
    state.exclusionsMode = exclusions.length === 0 ? 'none' : 'list';
    state.exclusions = exclusions.join('\n');
  } else if ('exclusions' in profile) ignored.push('exclusions');

  if (isRecord(profile.inbound)) {
    state.inboundPolicy = oneOf(profile.inbound.policy, INBOUND_POLICIES);
    state.applyUrl = text(profile.inbound.apply_url);
    state.inboundNotes = text(profile.inbound.notes);
    if (!state.inboundPolicy) ignored.push('inbound (no recognised policy)');
  } else if ('inbound' in profile) ignored.push('inbound');

  if (Array.isArray(profile.portfolio)) {
    const known = ['name', 'website', 'status', 'sectors', 'stage', 'country', 'year'];
    let dropped = false;
    for (const entry of profile.portfolio) {
      if (!isRecord(entry)) {
        dropped = true;
        continue;
      }
      const row = emptyRow();
      row.name = text(entry.name);
      row.website = text(entry.website);
      row.status = oneOf(entry.status, PORTFOLIO_STATUSES);
      row.sectors = strings(entry.sectors).join(', ');
      row.stage = oneOf(entry.stage, STAGES);
      row.country = text(entry.country);
      row.year = text(entry.year);
      if (
        Object.keys(entry).some((key) => !known.includes(key)) ||
        ('status' in entry && !row.status) ||
        ('stage' in entry && !row.stage) ||
        ('sectors' in entry && !Array.isArray(entry.sectors))
      ) {
        dropped = true;
      }
      state.portfolio.push(row);
    }
    if (dropped) ignored.push('portfolio (some values)');
  } else if ('portfolio' in profile) ignored.push('portfolio');

  state.lastReviewed = 'last_reviewed' in profile ? text(profile.last_reviewed) : today;
  state.extensions = isRecord(profile.extensions) ? profile.extensions : null;

  return { state, ignored };
}

/** Which form field a validation issue belongs to, by JSON Pointer. */
export function fieldForPointer(pointer: string): string | undefined {
  const table: [RegExp, string][] = [
    [/^\/name$/, 'name'],
    [/^\/website$/, 'website'],
    [/^\/investor_type$/, 'investorType'],
    [/^\/status$/, 'status'],
    [/^\/stages(\/|$)/, 'stages'],
    [/^\/sectors(\/|$)/, 'sectors'],
    [/^\/geography(\/|$)/, 'geography'],
    [/^\/business_models(\/|$)/, 'businessModels'],
    [/^\/ebitda\/currency$/, 'ebitdaCurrency'],
    [/^\/ebitda\/max$/, 'ebitdaMax'],
    [/^\/ebitda(\/min)?$/, 'ebitdaMin'],
    [/^\/deal_types(\/|$)/, 'dealTypes'],
    [/^\/revenue\/currency$/, 'revenueCurrency'],
    [/^\/revenue\/max$/, 'revenueMax'],
    [/^\/revenue(\/min)?$/, 'revenueMin'],
    [/^\/check\/currency$/, 'checkCurrency'],
    [/^\/check\/max$/, 'checkMax'],
    [/^\/check(\/min)?$/, 'checkMin'],
    [/^\/restrictions\/geography(\/|$)/, 'restrictGeography'],
    [/^\/restrictions\/sectors(\/|$)/, 'restrictSectors'],
    [/^\/restrictions(\/notes)?$/, 'restrictionNotes'],
    [/^\/thesis$/, 'thesis'],
    [/^\/exclusions(\/|$)/, 'exclusions'],
    [/^\/inbound\/apply_url$/, 'applyUrl'],
    [/^\/inbound\/notes$/, 'inboundNotes'],
    [/^\/inbound(\/policy)?$/, 'inboundPolicy'],
    [/^\/portfolio(\/|$)/, 'portfolio'],
    [/^\/last_reviewed$/, 'lastReviewed'],
  ];
  return table.find(([pattern]) => pattern.test(pointer))?.[1];
}

/** The host a profile with this website would be published on, if it can be read. */
export function publishHost(website: string): string | undefined {
  try {
    const url = new URL(website.trim());
    return url.protocol === 'https:' && url.hostname ? url.host : undefined;
  } catch {
    return undefined;
  }
}
