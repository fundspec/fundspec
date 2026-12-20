/**
 * The single place the site reads its source material from. Everything shown
 * or served (spec text, schema, examples) comes from the files at the
 * repository root, so the site cannot drift from them.
 */

import schemaText from '../../../spec/v0.1/schema.json?raw';
import specMarkdown from '../../../spec/v0.1/fundspec.md?raw';

const validFiles = import.meta.glob<string>('../../../examples/*.json', { query: '?raw', import: 'default', eager: true });
const invalidFiles = import.meta.glob<string>('../../../examples/invalid/*.json', { query: '?raw', import: 'default', eager: true });

function byName(files: Record<string, string>): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [path, text] of Object.entries(files)) {
    const name = path.split('/').pop()!.replace(/\.json$/, '');
    result[name] = text;
  }
  return result;
}

export const SCHEMA_TEXT = schemaText;
export const SPEC_MARKDOWN = specMarkdown;
export const EXAMPLES = byName(validFiles);
export const INVALID_EXAMPLES = byName(invalidFiles);

export interface ExampleInfo {
  slug: string;
  /** Heading, with an article: "A seed-stage venture firm". */
  title: string;
  /** Short label for buttons: "Seed-stage venture firm". */
  short: string;
  summary: string;
}

/** Display order and descriptions for the valid examples. */
export const EXAMPLE_INFO: ExampleInfo[] = [
  {
    slug: 'vc',
    title: 'A seed-stage venture firm',
    short: 'Seed-stage venture firm',
    summary: 'Listed stages, sectors and countries, a check range in US dollars, two exclusions, restrictions saying that its countries are a focus and gambling is a hard limit, an open inbound policy with an application URL, and a portfolio of four investments, one of them past.',
  },
  {
    slug: 'angel',
    title: 'An angel investor',
    short: 'Angel investor',
    summary: 'An individual writing small checks in euros across Europe, using a region code, who asks for a warm introduction. Exclusions are not stated.',
  },
  {
    slug: 'multi-stage',
    title: 'A multi-stage firm',
    short: 'Multi-stage firm',
    summary: 'Sectors and geography are explicitly unrestricted, exclusions are explicitly empty, and the firm describes its two vehicles in prose and in an extension.',
  },
  {
    slug: 'private-equity',
    title: 'A private equity firm',
    short: 'Private equity firm',
    summary: 'A buyer of established, profitable businesses: the stage is "established", it backs companies that sell to businesses, through majority stakes and buyouts, with revenue and EBITDA ranges saying how large and how profitable, and the check is the equity for one transaction. Its portfolio lists two businesses it owns and one it has sold.',
  },
  {
    slug: 'family-office',
    title: 'A family office',
    short: 'Family office',
    summary: "One family's capital, invested through minority stakes and secondary purchases in any sector across two regions, at growth stage and in established businesses, by introduction only.",
  },
  {
    slug: 'single-country',
    title: 'A fund with a single-country mandate',
    short: 'Single-country fund',
    summary: 'A fund its investors limit to companies headquartered in one country, with four sectors it can never back. The restrictions let a founder elsewhere rule it out, and its listed sectors stay a focus.',
  },
  {
    slug: 'closed-fund',
    title: 'A closed fund',
    short: 'Closed fund',
    summary: 'A fully deployed fund that keeps its profile online with a closed status, so that agents stop suggesting it.',
  },
];

export interface InvalidInfo {
  slug: string;
  title: string;
  problem: string;
}

/** Display order and descriptions for the broken examples. */
export const INVALID_INFO: InvalidInfo[] = [
  { slug: 'malformed', title: 'Trailing comma', problem: 'Not valid JSON: a comma after the last item of a list.' },
  { slug: 'missing-required', title: 'Missing required fields', problem: '"name" and "last_reviewed" are absent.' },
  { slug: 'version-as-number', title: 'Version written as a number', problem: '"fundspec" is 0.1 without quotes.' },
  { slug: 'unsupported-version', title: 'Unsupported version', problem: 'Declares version "2.0", which this validator refuses to read.' },
  { slug: 'wrong-vocabulary', title: 'Wrong vocabulary and types', problem: 'Capitalised stage, an http URL, a lowercase currency, an amount as text and a misspelled field.' },
  { slug: 'empty-and-unrestricted', title: 'Empty list and "all"', problem: 'An empty list, "all" where "any" is meant, and country names where codes are needed.' },
  { slug: 'min-greater-than-max', title: 'Minimum above maximum', problem: 'Passes the schema but breaks semantic rule S1.' },
  { slug: 'bad-model-and-ebitda', title: 'Wrong business model, EBITDA reversed', problem: '"business_models" is the text "B2B" where a list is needed, and the EBITDA minimum is above the maximum.' },
  { slug: 'bad-deal-and-revenue', title: 'Empty deal types, revenue reversed', problem: 'An empty "deal_types" list, and a revenue minimum above the maximum.' },
  { slug: 'restriction-contradiction', title: 'Restriction that contradicts itself', problem: 'The only country allowed lies in a region that is never allowed, which breaks semantic rule S6, and a restriction uses "exclude" where "never" is meant.' },
  { slug: 'bad-date', title: 'Impossible date', problem: '"last_reviewed" is 30 February.' },
];
