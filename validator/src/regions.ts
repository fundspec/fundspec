/**
 * Geography codes used by FundSpec v0.1.
 *
 * Countries are ISO 3166-1 alpha-2 codes. Regions are the UN M49 codes listed
 * in the specification. Membership follows UN M49; two codes that M49 does not
 * place are assigned as Unicode CLDR does (TW in Asia, XK in Europe).
 * Antarctica (AQ) belongs to no region.
 */

const AFRICA =
  'DZ EG EH LY MA SD TN IO BI KM DJ ER ET TF KE MG MW MU YT MZ RE RW SC SO SS UG TZ ZM ZW ' +
  'AO CM CF TD CG CD GQ GA ST BW SZ LS NA ZA ' +
  'BJ BF CV CI GM GH GN GW LR ML MR NE NG SH SN SL TG';

const NORTHERN_AMERICA = 'BM CA GL PM US';

const LATIN_AMERICA_CARIBBEAN =
  'AI AG AW BS BB BQ VG KY CU CW DM DO GD GP HT JM MQ MS PR BL KN LC MF VC SX TT TC VI ' +
  'BZ CR SV GT HN MX NI PA ' +
  'AR BO BV BR CL CO EC FK GF GY PY PE GS SR UY VE';

const ASIA =
  'KZ KG TJ TM UZ CN HK MO KP JP MN KR TW ' +
  'BN KH ID LA MY MM PH SG TH TL VN AF BD BT IN IR MV NP PK LK ' +
  'AM AZ BH CY GE IQ IL JO KW LB OM QA SA PS SY TR AE YE';

const EUROPE =
  'BY BG CZ HU PL MD RO RU SK UA AX DK EE FO FI GG IS IE IM JE LV LT NO SJ SE GB ' +
  'AL AD BA HR GI GR VA IT MT ME MK PT SM RS SI ES XK AT BE FR DE LI LU MC NL CH';

const OCEANIA = 'AU CX CC HM NZ NF FJ NC PG SB VU GU KI MH FM NR MP PW UM AS CK PF NU PN WS TK TO TV WF';

const NO_REGION = 'AQ';

const list = (codes: string): string[] => codes.split(' ');

export const REGION_CODES = ['002', '019', '021', '419', '142', '150', '009'] as const;
export type RegionCode = (typeof REGION_CODES)[number];

export const REGION_NAMES: Record<RegionCode, string> = {
  '002': 'Africa',
  '019': 'Americas',
  '021': 'Northern America',
  '419': 'Latin America and the Caribbean',
  '142': 'Asia',
  '150': 'Europe',
  '009': 'Oceania',
};

export const REGION_MEMBERS: Record<RegionCode, ReadonlySet<string>> = {
  '002': new Set(list(AFRICA)),
  '019': new Set([...list(NORTHERN_AMERICA), ...list(LATIN_AMERICA_CARIBBEAN)]),
  '021': new Set(list(NORTHERN_AMERICA)),
  '419': new Set(list(LATIN_AMERICA_CARIBBEAN)),
  '142': new Set(list(ASIA)),
  '150': new Set(list(EUROPE)),
  '009': new Set(list(OCEANIA)),
};

/** Every country code this implementation recognises: ISO 3166-1 alpha-2 plus XK. */
export const COUNTRY_CODES: ReadonlySet<string> = new Set([
  ...list(AFRICA),
  ...list(NORTHERN_AMERICA),
  ...list(LATIN_AMERICA_CARIBBEAN),
  ...list(ASIA),
  ...list(EUROPE),
  ...list(OCEANIA),
  ...list(NO_REGION),
]);

export function isRegionCode(code: string): code is RegionCode {
  return (REGION_CODES as readonly string[]).includes(code);
}

export function isKnownCountry(code: string): boolean {
  return COUNTRY_CODES.has(code);
}

/** True when `country` is a member of the M49 region `region`. */
export function regionContains(region: RegionCode, country: string): boolean {
  return REGION_MEMBERS[region].has(country);
}

/**
 * True when `outer` is `inner`, or a region that contains the country or the
 * whole region `inner`.
 */
export function placeCovers(outer: string, inner: string): boolean {
  if (outer === inner) return true;
  if (!isRegionCode(outer)) return false;
  if (!isRegionCode(inner)) return regionContains(outer, inner);
  return [...REGION_MEMBERS[inner]].every((country) => REGION_MEMBERS[outer].has(country));
}

/** An English display name for a country or region code, or the code itself. */
export function geographyName(code: string): string {
  if (isRegionCode(code)) return REGION_NAMES[code];
  try {
    const name = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' }).of(code);
    return name ?? code;
  } catch {
    return code;
  }
}
