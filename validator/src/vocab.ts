/**
 * Vocabularies defined by FundSpec v0.1.
 *
 * The values here mirror the enums in spec/v0.1/schema.json; a test fails if
 * they drift apart. Labels are for human-facing tools only and are not part
 * of the specification.
 */

export const SUPPORTED_VERSION = '0.1';
export const SCHEMA_URL = 'https://fundspec.org/schema/v0.1.json';
export const WELL_KNOWN_PATH = '/.well-known/fundspec.json';
/** Link relation type that declares a profile from the investor's website. */
export const LINK_RELATION = 'fundspec';
export const MAX_PROFILE_BYTES = 65536;
export const STALE_AFTER_DAYS = 365;

export const INVESTOR_TYPES = [
  'vc',
  'angel',
  'cvc',
  'family-office',
  'accelerator',
  'syndicate',
  'private-equity',
  'growth-equity',
  'private-credit',
  'search-fund',
  'holding-company',
  'venture-studio',
  'sovereign-fund',
  'other',
] as const;
export type InvestorType = (typeof INVESTOR_TYPES)[number];

export const INVESTOR_TYPE_LABELS: Record<InvestorType, string> = {
  vc: 'Venture capital firm',
  angel: 'Angel investor',
  cvc: 'Corporate venture capital',
  'family-office': 'Family office',
  accelerator: 'Accelerator or incubator',
  syndicate: 'Syndicate or angel group',
  'private-equity': 'Private equity firm',
  'growth-equity': 'Growth equity firm',
  'private-credit': 'Private credit or venture debt',
  'search-fund': 'Search fund',
  'holding-company': 'Holding company',
  'venture-studio': 'Venture studio',
  'sovereign-fund': 'Sovereign or public fund',
  other: 'Other',
};

export const STATUSES = ['active', 'paused', 'closed'] as const;
export type Status = (typeof STATUSES)[number];

export const STATUS_LABELS: Record<Status, string> = {
  active: 'Active: making new investments',
  paused: 'Paused: temporarily not making new investments',
  closed: 'Closed: no longer making new investments',
};

export const STAGES = ['pre-seed', 'seed', 'series-a', 'series-b', 'series-c', 'growth', 'established'] as const;
export type Stage = (typeof STAGES)[number];

export const STAGE_LABELS: Record<Stage, string> = {
  'pre-seed': 'Pre-seed',
  seed: 'Seed',
  'series-a': 'Series A',
  'series-b': 'Series B',
  'series-c': 'Series C',
  growth: 'Growth (Series D and later)',
  established: 'Established business (not raising venture rounds)',
};

export const BUSINESS_MODELS = ['b2b', 'b2c', 'b2b2c', 'b2g', 'marketplace'] as const;
export type BusinessModel = (typeof BUSINESS_MODELS)[number];

export const BUSINESS_MODEL_LABELS: Record<BusinessModel, string> = {
  b2b: 'Sells to businesses (B2B)',
  b2c: 'Sells to consumers (B2C)',
  b2b2c: 'Reaches consumers through businesses (B2B2C)',
  b2g: 'Sells to governments (B2G)',
  marketplace: 'Marketplace',
};

export const DEAL_TYPES = ['minority', 'majority', 'buyout', 'debt', 'secondary'] as const;
export type DealType = (typeof DEAL_TYPES)[number];

export const DEAL_TYPE_LABELS: Record<DealType, string> = {
  minority: 'Minority stake',
  majority: 'Majority stake',
  buyout: 'Buyout',
  debt: 'Debt',
  secondary: 'Secondary purchase',
};

export const INBOUND_POLICIES = ['open', 'warm-intro', 'closed'] as const;
export type InboundPolicy = (typeof INBOUND_POLICIES)[number];

export const INBOUND_POLICY_LABELS: Record<InboundPolicy, string> = {
  open: 'Open: unsolicited approaches are welcome',
  'warm-intro': 'Warm intro: approach through an introduction',
  closed: 'Closed: not accepting inbound approaches',
};

export const PORTFOLIO_STATUSES = ['active', 'past'] as const;
export type PortfolioStatus = (typeof PORTFOLIO_STATUSES)[number];

export const PORTFOLIO_STATUS_LABELS: Record<PortfolioStatus, string> = {
  active: 'Active: stake held today',
  past: 'Past: stake no longer held',
};

/** The most entries a profile may list in `portfolio`. */
export const MAX_PORTFOLIO_ENTRIES = 200;

/**
 * Recommended sector slugs. Profiles may use other slugs; consumers cannot
 * assume they know what an unlisted slug means.
 */
export const RECOMMENDED_SECTORS = [
  'ai',
  'adult-content',
  'advertising-marketing',
  'alcohol',
  'biotech',
  'business-services',
  'cannabis',
  'climate',
  'consumer',
  'consumer-goods',
  'crypto',
  'cybersecurity',
  'data-infrastructure',
  'defense',
  'developer-tools',
  'e-commerce',
  'education',
  'energy',
  'enterprise-software',
  'financial-services',
  'fintech',
  'food-agriculture',
  'future-of-work',
  'gambling',
  'gaming',
  'govtech',
  'hardware',
  'healthcare',
  'hospitality',
  'industrial',
  'insurance',
  'legal',
  'logistics',
  'marketplaces',
  'media',
  'medical-devices',
  'mobility',
  'pharma',
  'quantum',
  'real-estate',
  'retail',
  'robotics',
  'semiconductors',
  'social-impact',
  'space',
  'sports',
  'telecom',
  'tobacco',
  'travel',
  'weapons',
  'wellness',
] as const;

export const SECTOR_LABELS: Record<(typeof RECOMMENDED_SECTORS)[number], string> = {
  ai: 'AI and machine learning',
  'adult-content': 'Adult content',
  'advertising-marketing': 'Advertising and marketing',
  alcohol: 'Alcohol',
  biotech: 'Biotech and life sciences',
  'business-services': 'Business services',
  cannabis: 'Cannabis',
  climate: 'Climate',
  consumer: 'Consumer',
  'consumer-goods': 'Consumer goods',
  crypto: 'Crypto and web3',
  cybersecurity: 'Cybersecurity',
  'data-infrastructure': 'Data and infrastructure',
  defense: 'Defense',
  'developer-tools': 'Developer tools',
  'e-commerce': 'E-commerce',
  education: 'Education',
  energy: 'Energy',
  'enterprise-software': 'Enterprise software',
  'financial-services': 'Financial services',
  fintech: 'Fintech',
  'food-agriculture': 'Food and agriculture',
  'future-of-work': 'Future of work and HR',
  gambling: 'Gambling and betting',
  gaming: 'Gaming (video games)',
  govtech: 'Government and public sector',
  hardware: 'Hardware',
  healthcare: 'Healthcare',
  hospitality: 'Hospitality and restaurants',
  industrial: 'Industrial and manufacturing',
  insurance: 'Insurance',
  legal: 'Legal',
  logistics: 'Logistics and supply chain',
  marketplaces: 'Marketplaces',
  media: 'Media',
  'medical-devices': 'Medical devices',
  mobility: 'Mobility and transport',
  pharma: 'Pharmaceuticals',
  quantum: 'Quantum',
  'real-estate': 'Real estate and construction',
  retail: 'Retail',
  robotics: 'Robotics',
  semiconductors: 'Semiconductors',
  'social-impact': 'Social impact',
  space: 'Space',
  sports: 'Sports',
  telecom: 'Telecommunications',
  tobacco: 'Tobacco and nicotine',
  travel: 'Travel',
  weapons: 'Weapons',
  wellness: 'Wellness and fitness',
};

/** An inclusive range of whole currency units. At least one bound is present. */
export interface AmountRange {
  currency: string;
  min?: number;
  max?: number;
}

export type Check = AmountRange;

export interface Inbound {
  policy: InboundPolicy;
  apply_url?: string;
  notes?: string;
}

/** A hard limit on one dimension: values the investor may only, or may never, invest in. */
export interface Limit {
  only?: string[];
  never?: string[];
}

/** Hard limits the investor states it cannot go outside. Separate from its focus. */
export interface Restrictions {
  /** Where a company may be headquartered. `"none"` states that there is no hard limit. */
  geography?: 'none' | Limit;
  /** Which sectors a company may be in. `"none"` states that there is no hard limit. */
  sectors?: 'none' | Limit;
  notes?: string;
}

/** The order members of `restrictions` and of each limit are written in by FundSpec tools. Not normative. */
export const RESTRICTIONS_KEY_ORDER = ['geography', 'sectors', 'notes'] as const;
export const LIMIT_KEY_ORDER = ['only', 'never'] as const;

/** One company the investor says it has invested in. A claim, not a criterion. */
export interface PortfolioEntry {
  name: string;
  website?: string;
  status: PortfolioStatus;
  sectors?: string[];
  /** The company's stage when the investor first invested. */
  stage?: Stage;
  /** ISO 3166-1 alpha-2 code of the country the company is headquartered in. */
  country?: string;
  /** The calendar year of the investor's first investment. */
  year?: number;
}

/** The order members of a portfolio entry are written in by FundSpec tools. Not normative. */
export const PORTFOLIO_KEY_ORDER = ['name', 'website', 'status', 'sectors', 'stage', 'country', 'year'] as const;

/** A profile that has passed validation against FundSpec v0.1. */
export interface Profile {
  $schema?: string;
  fundspec: '0.1';
  name: string;
  website: string;
  investor_type: InvestorType;
  status: Status;
  stages?: 'any' | Stage[];
  sectors?: 'any' | string[];
  geography?: 'any' | string[];
  business_models?: 'any' | BusinessModel[];
  deal_types?: 'any' | DealType[];
  check?: Check;
  revenue?: AmountRange;
  ebitda?: AmountRange;
  restrictions?: Restrictions;
  thesis?: string;
  exclusions?: string[];
  inbound?: Inbound;
  portfolio?: PortfolioEntry[];
  last_reviewed: string;
  extensions?: Record<string, Record<string, unknown>>;
}

/** The order members are written in by FundSpec tools. Not normative. */
export const CANONICAL_KEY_ORDER = [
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
] as const;
