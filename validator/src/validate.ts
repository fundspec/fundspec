/**
 * Reference validation for FundSpec v0.1 profiles.
 *
 * Validation runs in four stages and reports where each problem was found:
 *
 *   parse     the text is not a JSON object with unique member names
 *   version   the profile does not declare a version this validator supports
 *   schema    the profile violates spec/v0.1/schema.json
 *   semantic  the profile violates a rule JSON Schema cannot express
 *
 * A profile with an unsupported version is never checked against the v0.1
 * schema: guessing at an incompatible version is worse than refusing it.
 *
 * Passing validation says the document is well formed. It says nothing about
 * who published it or whether its claims are true.
 */

import Ajv2020 from 'ajv/dist/2020.js';
import type { ErrorObject, ValidateFunction } from 'ajv';
import addFormats from 'ajv-formats';
import schema from '../../spec/v0.1/schema.json';
import { currentYear, daysBetween, parseDate, todayUTC } from './dates.ts';
import { REGION_CODES, REGION_NAMES, isKnownCountry, isRegionCode, placeCovers, regionContains } from './regions.ts';
import {
  CANONICAL_KEY_ORDER,
  LIMIT_KEY_ORDER,
  MAX_PROFILE_BYTES,
  PORTFOLIO_KEY_ORDER,
  RESTRICTIONS_KEY_ORDER,
  SCHEMA_URL,
  STALE_AFTER_DAYS,
  SUPPORTED_VERSION,
  type Profile,
} from './vocab.ts';

export type Severity = 'error' | 'warning';
export type ValidationStage = 'parse' | 'version' | 'schema' | 'semantic';

export interface Issue {
  severity: Severity;
  stage: ValidationStage;
  /** A stable identifier for the kind of problem. */
  code: string;
  /** JSON Pointer (RFC 6901) to the offending value; "" is the document. */
  pointer: string;
  /** The same location in a friendlier form, such as `check.min` or `stages[1]`. */
  path: string;
  message: string;
  /** What to change to resolve the problem. */
  fix: string;
  /** 1-based position in the source text, for parse errors when known. */
  line?: number;
  column?: number;
}

export interface ValidationResult {
  /** True when there are no errors. Warnings do not make a profile invalid. */
  valid: boolean;
  /** The declared `fundspec` version when it is a string, otherwise null. */
  version: string | null;
  issues: Issue[];
  /** The parsed profile, present only when `valid` is true. */
  profile?: Profile;
}

export interface ValidateOptions {
  /** Today's date as YYYY-MM-DD. Defaults to the current UTC date. */
  today?: string;
}

let compiled: ValidateFunction | undefined;

function schemaValidator(): ValidateFunction {
  if (!compiled) {
    const ajv = new Ajv2020({ allErrors: true, strict: true });
    addFormats(ajv, ['date', 'uri']);
    compiled = ajv.compile(schema);
  }
  return compiled;
}

/** Convert a JSON Pointer to a dotted path for display. */
export function pointerToPath(pointer: string): string {
  if (pointer === '') return '(document)';
  let out = '';
  for (const raw of pointer.slice(1).split('/')) {
    const token = raw.replace(/~1/g, '/').replace(/~0/g, '~');
    if (/^\d+$/.test(token)) out += `[${token}]`;
    else if (/^[A-Za-z_$][\w$]*$/.test(token)) out += out ? `.${token}` : token;
    else out += `[${JSON.stringify(token)}]`;
  }
  return out;
}

function escapeToken(token: string): string {
  return token.replace(/~/g, '~0').replace(/\//g, '~1');
}

function getAt(root: unknown, pointer: string): unknown {
  let current = root;
  if (pointer === '') return current;
  for (const raw of pointer.slice(1).split('/')) {
    const token = raw.replace(/~1/g, '/').replace(/~0/g, '~');
    if (current === null || typeof current !== 'object') return undefined;
    current = (current as Record<string, unknown>)[token];
  }
  return current;
}

function issue(
  severity: Severity,
  stage: ValidationStage,
  code: string,
  pointer: string,
  message: string,
  fix: string,
): Issue {
  return { severity, stage, code, pointer, path: pointerToPath(pointer), message, fix };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function quote(value: unknown): string {
  return JSON.stringify(value);
}

function editDistance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let previous = row[0]!;
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const current = row[j]!;
      row[j] = Math.min(row[j]! + 1, row[j - 1]! + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1));
      previous = current;
    }
  }
  return row[b.length]!;
}

function nearest(input: string, candidates: readonly string[]): string | undefined {
  const normalised = input.toLowerCase().replace(/[\s_]+/g, '-');
  let best: string | undefined;
  let bestDistance = 3;
  for (const candidate of candidates) {
    const distance = editDistance(normalised, candidate.toLowerCase());
    if (distance < bestDistance) {
      best = candidate;
      bestDistance = distance;
    }
  }
  return best;
}

/* ------------------------------------------------------------------------ */
/* Parse                                                                    */
/* ------------------------------------------------------------------------ */

class JsonSyntaxProblem {
  constructor(
    readonly offset: number,
    readonly message: string,
  ) {}
}

/**
 * Locate the first syntax error in `text`. JavaScript engines disagree about
 * how (and whether) they report the position of a JSON error, so the validator
 * finds it itself and reports the same line and column everywhere.
 */
export function findJsonError(text: string): { offset: number; message: string } | undefined {
  let i = 0;
  const fail = (message: string, at = i): never => {
    throw new JsonSyntaxProblem(at, message);
  };
  const show = (char: string) => (char === '\n' ? 'a line break' : `"${char}"`);
  const skipSpace = () => {
    while (i < text.length && ' \t\n\r'.includes(text[i]!)) i++;
  };

  const readString = () => {
    const start = i;
    i++;
    for (;;) {
      if (i >= text.length) fail('a string is never closed', start);
      const char = text[i]!;
      if (char === '"') {
        i++;
        return;
      }
      if (char === '\\') {
        const next = text[i + 1] ?? '';
        if (next === 'u') {
          if (!/^[0-9a-fA-F]{4}$/.test(text.slice(i + 2, i + 6))) fail('a \\u escape needs four hexadecimal digits');
          i += 6;
        } else if (next !== '' && '"\\/bfnrt'.includes(next)) {
          i += 2;
        } else {
          fail('a backslash is followed by a character that cannot be escaped');
        }
      } else if (char < ' ') {
        fail(`a string contains ${char === '\n' ? 'a line break' : 'a control character'}, so it is probably missing its closing quote`);
      } else {
        i++;
      }
    }
  };

  const readNumber = () => {
    const pattern = /-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/y;
    pattern.lastIndex = i;
    const match = pattern.exec(text);
    if (!match) fail('a number is not written correctly');
    i += match![0].length;
    if (i < text.length && /[\w.]/.test(text[i]!)) fail('a number is not written correctly');
  };

  const readValue = (): void => {
    skipSpace();
    if (i >= text.length) fail('the document ends where a value is expected');
    const char = text[i]!;
    if (char === '{') return readObject();
    if (char === '[') return readArray();
    if (char === '"') return readString();
    if (char === '-' || (char >= '0' && char <= '9')) return readNumber();
    for (const literal of ['true', 'false', 'null']) {
      if (text.startsWith(literal, i) && !/\w/.test(text[i + literal.length] ?? '')) {
        i += literal.length;
        return;
      }
    }
    fail(`found ${show(char)} where a value is expected`);
  };

  const readObject = () => {
    i++;
    skipSpace();
    if (text[i] === '}') {
      i++;
      return;
    }
    for (;;) {
      skipSpace();
      if (i >= text.length) fail('the document ends before an object is closed');
      if (text[i] !== '"') fail(`found ${show(text[i]!)} where a property name in double quotes is expected`);
      readString();
      skipSpace();
      if (text[i] !== ':') fail(i >= text.length ? 'the document ends after a property name' : `found ${show(text[i]!)} where ":" is expected after a property name`);
      i++;
      readValue();
      skipSpace();
      if (text[i] === ',') {
        i++;
        continue;
      }
      if (text[i] === '}') {
        i++;
        return;
      }
      fail(i >= text.length ? 'the document ends before an object is closed' : `found ${show(text[i]!)} where "," or "}" is expected`);
    }
  };

  const readArray = () => {
    i++;
    skipSpace();
    if (text[i] === ']') {
      i++;
      return;
    }
    for (;;) {
      readValue();
      skipSpace();
      if (text[i] === ',') {
        i++;
        continue;
      }
      if (text[i] === ']') {
        i++;
        return;
      }
      fail(i >= text.length ? 'the document ends before a list is closed' : `found ${show(text[i]!)} where "," or "]" is expected`);
    }
  };

  try {
    readValue();
    skipSpace();
    if (i < text.length) fail(`found ${show(text[i]!)} after the end of the document`);
  } catch (problem) {
    if (problem instanceof JsonSyntaxProblem) return { offset: problem.offset, message: problem.message };
    throw problem;
  }
  return undefined;
}

function position(text: string, offset: number): { line: number; column: number } {
  const before = text.slice(0, offset);
  return { line: before.split('\n').length, column: offset - before.lastIndexOf('\n') };
}

/**
 * JSON.parse has checked the syntax but only retains the last value for a
 * repeated name. Walk the original text before using that value. Consume
 * strings whole so punctuation inside values cannot affect the path.
 */
function duplicateMember(source: string): Issue | undefined {
  type Frame = { key: string; names: Set<string> } | { index: number };
  const stack: Frame[] = [];
  const tokens = /("(?:[^"\\]|\\.)*")(\s*:)?|[{}\[\],]/g;
  for (const token of source.matchAll(tokens)) {
    const [symbol, quoted, colon] = token;
    const parent = stack.at(-1);
    if (symbol === '{') stack.push({ key: '', names: new Set() });
    else if (symbol === '[') stack.push({ index: 0 });
    else if (symbol === '}' || symbol === ']') stack.pop();
    else if (symbol === ',' && parent && 'index' in parent) parent.index++;
    else if (colon && parent && 'names' in parent) {
      const name = JSON.parse(quoted!) as string;
      parent.key = name;
      if (parent.names.has(name)) {
        const pointer = stack.map((frame) => '/' + ('index' in frame ? frame.index : escapeToken(frame.key))).join('');
        const problem = issue(
          'error', 'parse', 'duplicate-member', pointer,
          `Duplicate member ${quote(name)} in the same object.`,
          'Keep one copy of this member with the intended value.',
        );
        return { ...problem, ...position(source, token.index) };
      }
      parent.names.add(name);
    }
  }
  return undefined;
}

function parseFix(text: string, offset: number | undefined): string {
  if (/[“”‘’]/.test(text)) {
    return 'Replace curly quotes with straight double quotes ("). Word processors often insert them.';
  }
  if (offset !== undefined) {
    const at = text[offset];
    const before = text.slice(0, offset).trimEnd();
    if ((at === '}' || at === ']') && before.endsWith(',')) {
      return `Remove the trailing comma before the closing ${at}. JSON does not allow a comma after the last item.`;
    }
    if (at === "'") return 'Use double quotes ("). JSON does not allow single-quoted strings.';
    if (text.startsWith('//', offset) || text.startsWith('/*', offset)) {
      return 'Remove the comment. JSON does not allow comments.';
    }
    if (offset >= text.trimEnd().length) {
      return 'The document ends early. Check for a missing closing } or ], or an unclosed string.';
    }
    if (at !== undefined && /[A-Za-z_]/.test(at) && !/^(true|false|null)\b/.test(text.slice(offset))) {
      return 'Put double quotes around property names and text values.';
    }
  }
  return 'Check for a missing comma, quote or bracket at or just before this position.';
}

/* ------------------------------------------------------------------------ */
/* Version                                                                  */
/* ------------------------------------------------------------------------ */

function versionIssue(value: Record<string, unknown>): Issue | undefined {
  if (!('fundspec' in value)) {
    return issue(
      'error',
      'version',
      'version-missing',
      '/fundspec',
      'The profile does not declare a FundSpec version.',
      `Add "fundspec": "${SUPPORTED_VERSION}" so consumers know how to read the profile.`,
    );
  }
  const declared = value.fundspec;
  if (typeof declared !== 'string') {
    const looksRight = typeof declared === 'number' && String(declared) === SUPPORTED_VERSION;
    return issue(
      'error',
      'version',
      'version-not-string',
      '/fundspec',
      `The version must be a string, but it is ${declared === null ? 'null' : Array.isArray(declared) ? 'a list' : `a ${typeof declared}`}.`,
      looksRight
        ? `Put the version in quotes: "fundspec": "${SUPPORTED_VERSION}".`
        : `Set "fundspec": "${SUPPORTED_VERSION}", in quotes.`,
    );
  }
  if (declared !== SUPPORTED_VERSION) {
    return issue(
      'error',
      'version',
      'version-unsupported',
      '/fundspec',
      `This validator supports FundSpec ${SUPPORTED_VERSION} and cannot check a profile that declares version ${quote(declared)}. Nothing else in the profile was checked.`,
      `If the profile is meant to follow version ${SUPPORTED_VERSION}, set "fundspec": "${SUPPORTED_VERSION}". Otherwise use a validator for version ${quote(declared)}.`,
    );
  }
  return undefined;
}

/* ------------------------------------------------------------------------ */
/* Schema                                                                   */
/* ------------------------------------------------------------------------ */

const REGION_LIST = REGION_CODES.map((code) => `${code} ${REGION_NAMES[code]}`).join(', ');

function criterionName(pointer: string): string {
  return pointer.split('/')[1] ?? 'value';
}

/** Matches `/restrictions/geography` and `/restrictions/sectors`. */
const LIMIT_POINTER = /^\/restrictions\/(geography|sectors)$/;
/** Matches the `only` and `never` lists of a limit. */
const LIMIT_LIST_POINTER = /^\/restrictions\/(geography|sectors)\/(only|never)$/;

function describeSchemaError(error: ErrorObject, root: unknown): Issue | undefined {
  const { keyword, instancePath: pointer, schemaPath } = error;
  const params = error.params as Record<string, unknown>;
  const value = getAt(root, pointer);
  const make = (code: string, at: string, message: string, fix: string) =>
    issue('error', 'schema', code, at, message, fix);

  // Bookkeeping errors that repeat a more specific one.
  if (keyword === 'if') return undefined;
  if (keyword === 'pattern' && schemaPath.includes('/propertyNames/')) return undefined;

  switch (keyword) {
    case 'required': {
      const missing = String(params.missingProperty);
      const at = `${pointer}/${escapeToken(missing)}`;
      const fixes: Record<string, string> = {
        '/name': 'Add "name" with the name the investor is known by.',
        '/website': 'Add "website" with the investor\'s HTTPS address, such as "https://example.com".',
        '/investor_type': 'Add "investor_type", for example "vc" or "angel".',
        '/status': 'Add "status": "active", "paused" or "closed".',
        '/last_reviewed': 'Add "last_reviewed" with the date you last confirmed the profile, as YYYY-MM-DD.',
        '/check/currency': 'Add "currency" with an ISO 4217 code such as "USD".',
        '/revenue/currency': 'Add "currency" with an ISO 4217 code such as "USD".',
        '/ebitda/currency': 'Add "currency" with an ISO 4217 code such as "USD".',
        '/inbound/policy': 'Add "policy": "open", "warm-intro" or "closed".',
      };
      if (/^\/portfolio\/\d+$/.test(pointer)) {
        return make(
          'required',
          at,
          `Required field "${missing}" is missing from this investment.`,
          missing === 'status'
            ? 'Add "status": "active" if you hold a stake in the company today, or "past" if you no longer do.'
            : 'Add "name" with the name the company is known by.',
        );
      }
      return make('required', at, `Required field "${missing}" is missing.`, fixes[at] ?? `Add "${missing}".`);
    }

    case 'additionalProperties': {
      if (schemaPath.startsWith('#/properties/extensions/')) {
        return make(
          'extension-not-object',
          pointer,
          'Each extension must be an object.',
          'Wrap the extension data in an object, such as { "key": "value" }.',
        );
      }
      const extra = String(params.additionalProperty);
      const at = `${pointer}/${escapeToken(extra)}`;
      if (LIMIT_POINTER.test(pointer)) {
        const aliases: Record<string, string> = { include: 'only', allow: 'only', allowed: 'only', exclude: 'never', excluded: 'never', except: 'never', not: 'never' };
        const meant = aliases[extra.toLowerCase()] ?? nearest(extra, LIMIT_KEY_ORDER);
        return make(
          'unknown-field',
          at,
          `"${extra}" is not a field in "${pointerToPath(pointer)}".`,
          meant ? `Did you mean "${meant}"? A restriction has "only", "never" or both.` : 'Remove the field. A restriction has "only", "never" or both.',
        );
      }
      const parent = getAt(
        schema,
        pointer === '' ? '/properties' : /^\/portfolio\/\d+$/.test(pointer) ? '/properties/portfolio/items/properties' : `/properties${pointer}/properties`,
      );
      const known = isPlainObject(parent) ? Object.keys(parent) : [...CANONICAL_KEY_ORDER];
      const suggestion = nearest(extra, known);
      const where = pointer === '' ? 'FundSpec 0.1' : /^\/portfolio\/\d+$/.test(pointer) ? 'a portfolio entry' : `"${pointerToPath(pointer)}"`;
      return make(
        'unknown-field',
        at,
        `"${extra}" is not a field in ${where}.`,
        suggestion
          ? `Did you mean "${suggestion}"? Rename the field, or remove it.`
          : 'Remove the field. Data outside the specification belongs under "extensions", keyed by a domain you control.',
      );
    }

    case 'propertyNames': {
      const name = String(params.propertyName);
      return make(
        'extension-key',
        `${pointer}/${escapeToken(name)}`,
        `Extension key "${name}" is not a domain name.`,
        'Key each extension by a lowercase domain name you control, such as "example.com".',
      );
    }

    case 'const': {
      if (pointer === '/$schema') {
        return make(
          'schema-reference',
          pointer,
          '"$schema" does not point at the FundSpec 0.1 schema.',
          `Set "$schema": "${SCHEMA_URL}", or remove the field.`,
        );
      }
      if (LIMIT_POINTER.test(pointer)) {
        return make(
          'restriction-string',
          pointer,
          `The only text value allowed for "${pointerToPath(pointer)}" is "none", but it is ${quote(value)}.`,
          'Write "none" to state that there is no hard limit, or use an object such as { "only": [...] } or { "never": [...] }.',
        );
      }
      const hint = typeof value === 'string' && /^(all|every|everything|agnostic|global|worldwide|\*)$/i.test(value);
      return make(
        'criterion-string',
        pointer,
        `The only text value allowed for "${criterionName(pointer)}" is "any", but it is ${quote(value)}.`,
        hint
          ? `Write "any" to state that there is no restriction.`
          : `Write "any" for no restriction, or use a list such as [${quote(value)}].`,
      );
    }

    case 'enum': {
      const allowed = (params.allowedValues as unknown[]).map(String);
      const suggestion = typeof value === 'string' ? nearest(value, allowed) : undefined;
      return make(
        'not-in-vocabulary',
        pointer,
        `${quote(value)} is not an allowed value here.`,
        `${suggestion ? `Did you mean "${suggestion}"? ` : ''}Use one of: ${allowed.map((v) => `"${v}"`).join(', ')}.`,
      );
    }

    case 'type': {
      const expected = String(params.type);
      if (schemaPath.startsWith('#/properties/extensions/')) {
        return make(
          'extension-not-object',
          pointer,
          'Each extension must be an object.',
          'Wrap the extension data in an object, such as { "key": "value" }.',
        );
      }
      if (/^\/(stages|sectors|geography|business_models|deal_types)$/.test(pointer)) {
        return make(
          'criterion-type',
          pointer,
          `"${criterionName(pointer)}" must be the string "any" or a list.`,
          'Write "any" for no restriction, use a list such as ["seed"], or remove the field if you do not want to state it.',
        );
      }
      if (LIMIT_POINTER.test(pointer)) {
        return make(
          'restriction-type',
          pointer,
          `"${pointerToPath(pointer)}" must be the string "none" or an object with "only", "never" or both.`,
          'Write "none" if there is no hard limit, use an object such as { "never": [...] }, or remove the field if you do not want to state it.',
        );
      }
      if (/^\/portfolio\/\d+\/year$/.test(pointer)) {
        return make(
          'year-type',
          pointer,
          `The year must be a whole number, but it is ${quote(value)}.`,
          'Write the year as four digits without quotes, such as 2024.',
        );
      }
      if (/^\/(check|revenue|ebitda)\/(min|max)$/.test(pointer)) {
        return make(
          'amount-type',
          pointer,
          `The amount must be a whole number, but it is ${quote(value)}.`,
          'Write the amount as digits only, without quotes, separators, symbols or abbreviations: 250000, not "250k" or 250,000.',
        );
      }
      return make(
        'type',
        pointer,
        `Expected ${expected === 'array' ? 'a list' : expected === 'object' ? 'an object' : `a ${expected}`}, but found ${quote(value)}.`,
        expected === 'string' ? 'Put the value in double quotes.' : `Change the value to ${expected === 'array' ? 'a list in [ ]' : expected === 'object' ? 'an object in { }' : `a ${expected}`}.`,
      );
    }

    case 'minItems':
      if (pointer === '/portfolio') {
        return make(
          'empty-list',
          pointer,
          '"portfolio" is an empty list, which does not say whether the investor has made any investments.',
          'List at least one investment, or remove the field if you do not want to publish a portfolio.',
        );
      }
      if (/^\/portfolio\/\d+\/sectors$/.test(pointer)) {
        return make('empty-list', pointer, 'The list of sectors for this investment is empty.', 'List at least one sector, or remove "sectors" from the entry.');
      }
      if (LIMIT_LIST_POINTER.test(pointer)) {
        return make(
          'empty-list',
          pointer,
          `"${pointerToPath(pointer)}" is an empty list, which does not say what the limit is.`,
          `List at least one value, or remove "${pointer.split('/')[3]}".`,
        );
      }
      return make(
        'empty-list',
        pointer,
        `"${criterionName(pointer)}" is an empty list, which does not say whether anything matches.`,
        'List at least one value, write "any" if there is no restriction, or remove the field if you do not want to state it.',
      );

    case 'maxItems':
      return make('too-many-items', pointer, `The list has more than ${String(params.limit)} items.`, 'Shorten the list.');

    case 'uniqueItems':
      return make(
        'duplicate-item',
        `${pointer}/${String(params.i)}`,
        `This item repeats item ${String(params.j)} of the list.`,
        'Remove the duplicate entry.',
      );

    case 'minProperties':
      if (pointer === '/restrictions') {
        return make(
          'restrictions-empty',
          pointer,
          '"restrictions" is empty, which does not say whether the investor has any hard limits.',
          'Add "geography", "sectors" or "notes", or remove "restrictions" if you do not want to state any.',
        );
      }
      if (LIMIT_POINTER.test(pointer)) {
        return make(
          'restriction-empty',
          pointer,
          `"${pointerToPath(pointer)}" is an empty object, which does not say what the limit is.`,
          'Add "only", "never" or both, or write "none" to state that there is no hard limit.',
        );
      }
      if (pointer === '/revenue' || pointer === '/ebitda') {
        const member = pointer.slice(1);
        return make(
          `${member}-empty`,
          pointer,
          `"${member}" states a currency but no amount.`,
          `Add "min", "max" or both. Remove "${member}" if you do not want to state a range.`,
        );
      }
      return make(
        'check-empty',
        pointer,
        '"check" states a currency but no amount.',
        'Add "min", "max" or both. Remove "check" if you do not want to state a check size.',
      );

    case 'minimum':
    case 'maximum':
      if (/^\/portfolio\/\d+\/year$/.test(pointer)) {
        return make(
          'year-range',
          pointer,
          `The year must be ${keyword === 'minimum' ? 'at least' : 'at most'} ${String(params.limit)}, but it is ${quote(value)}.`,
          'Use the four-digit calendar year of your first investment in the company, such as 2024.',
        );
      }
      return make(
        'amount-range',
        pointer,
        `The amount must be ${keyword === 'minimum' ? 'at least' : 'at most'} ${String(params.limit)}.`,
        'Use a whole number of currency units in that range.',
      );

    case 'minLength':
      return make('empty-text', pointer, 'This text must not be empty.', 'Add the text, or remove the field.');

    case 'maxLength':
      return make(
        'text-too-long',
        pointer,
        `This text is longer than ${String(params.limit)} characters.`,
        `Shorten it to ${String(params.limit)} characters or fewer.`,
      );

    case 'format':
      if (params.format === 'date') {
        return make(
          'date-format',
          pointer,
          `${quote(value)} is not a calendar date.`,
          'Use a real date written as YYYY-MM-DD, such as "2026-12-01".',
        );
      }
      return make(
        'url-format',
        pointer,
        `${quote(value)} is not a valid URL.`,
        'Use a full HTTPS URL such as "https://example.com".',
      );

    case 'pattern': {
      const text = typeof value === 'string' ? value : '';
      if (pointer === '/website' || pointer === '/inbound/apply_url' || /^\/portfolio\/\d+\/website$/.test(pointer)) {
        return make(
          'url-not-https',
          pointer,
          `${quote(value)} is not an HTTPS URL.`,
          text.startsWith('http://')
            ? `Change "http://" to "https://": "${text.replace(/^http:/, 'https:')}".`
            : `Start the URL with "https://", for example "https://${text.replace(/^[a-z]*:?\/*/i, '') || 'example.com'}".`,
        );
      }
      if (/^\/(check|revenue|ebitda)\/currency$/.test(pointer)) {
        const upper = text.toUpperCase();
        return make(
          'currency-format',
          pointer,
          `${quote(value)} is not an ISO 4217 currency code.`,
          /^[A-Z]{3}$/.test(upper) ? `Write the code in capitals: "${upper}".` : 'Use a three-letter code in capitals, such as "USD", "EUR" or "GBP".',
        );
      }
      if (/^\/(sectors|portfolio\/\d+\/sectors|restrictions\/sectors\/(only|never))\/\d+$/.test(pointer)) {
        const slug = text
          .toLowerCase()
          .replace(/&/g, ' and ')
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '');
        return make(
          'sector-format',
          pointer,
          `${quote(value)} is not a sector slug.`,
          slug ? `Use lowercase letters, digits and hyphens: "${slug}".` : 'Use lowercase letters, digits and hyphens, such as "developer-tools".',
        );
      }
      if (/^\/portfolio\/\d+\/country$/.test(pointer)) {
        const upper = text.toUpperCase();
        return make(
          'country-format',
          pointer,
          `${quote(value)} is not a country code.`,
          /^[A-Z]{2}$/.test(upper)
            ? `Write the country code in capitals: "${upper}".`
            : 'Use a two-letter ISO 3166-1 country code in capitals, such as "US". The United Kingdom is "GB".',
        );
      }
      if (pointer.startsWith('/geography/') || /^\/restrictions\/geography\/(only|never)\/\d+$/.test(pointer)) {
        const upper = text.toUpperCase();
        const region = REGION_CODES.find((code) => REGION_NAMES[code].toLowerCase() === text.toLowerCase());
        let fix = `Use a two-letter ISO 3166-1 country code such as "US", or a region code: ${REGION_LIST}.`;
        if (region) fix = `Use the region code "${region}" for ${REGION_NAMES[region]}.`;
        else if (/^[A-Z]{2}$/.test(upper)) fix = `Write the country code in capitals: "${upper}".`;
        else if (/^[A-Za-z]{3}$/.test(text)) fix = `Use the two-letter ISO 3166-1 code, not the three-letter one: for example "US", not "USA".`;
        return make('geography-format', pointer, `${quote(value)} is not a country or region code.`, fix);
      }
      return make('pattern', pointer, `${quote(value)} is not in the expected format.`, 'Check the specification for the expected format.');
    }

    default:
      return make(keyword, pointer, error.message ?? 'Does not match the schema.', 'Check this value against the specification.');
  }
}

const STRING_SHAPE_CODES = new Set(['url-format', 'url-not-https', 'date-format', 'pattern']);

function schemaIssues(value: unknown): Issue[] {
  const validate = schemaValidator();
  if (validate(value)) return [];
  const issues: Issue[] = [];
  const seen = new Set<string>();
  for (const error of validate.errors ?? []) {
    const described = describeSchemaError(error, value);
    if (!described) continue;
    const key = `${described.pointer}|${described.code}`;
    if (seen.has(key)) continue;
    seen.add(key);
    issues.push(described);
  }
  // One complaint per value is enough: a wrong type, or a non-HTTPS URL,
  // makes the format complaint about the same value redundant.
  return issues.filter((candidate) => {
    if (!STRING_SHAPE_CODES.has(candidate.code)) return true;
    return !issues.some(
      (other) =>
        other !== candidate &&
        other.pointer === candidate.pointer &&
        (other.code === 'type' || (other.code === 'url-not-https' && candidate.code === 'url-format')),
    );
  });
}

/* ------------------------------------------------------------------------ */
/* Semantic rules                                                           */
/* ------------------------------------------------------------------------ */

function knownCurrency(code: string): boolean | undefined {
  try {
    const supported = (Intl as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf?.('currency');
    return supported ? supported.includes(code) : undefined;
  } catch {
    return undefined;
  }
}

function urlShapeIssue(value: unknown, pointer: string): Issue | undefined {
  if (typeof value !== 'string' || !value.startsWith('https://')) return undefined;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return issue('error', 'schema', 'url-format', pointer, `${JSON.stringify(value)} is not a valid URL.`, 'Use a full HTTPS URL such as "https://example.com".');
  }
  if (url.username || url.password) {
    return issue('error', 'semantic', 'url-credentials', pointer, 'The URL contains a username or password.', 'Remove the credentials from the URL.');
  }
  if (pointer === '/website' && (url.search || url.hash)) {
    return issue(
      'error',
      'semantic',
      'website-not-canonical',
      pointer,
      'The canonical website must not include a query string or fragment.',
      `Use the plain address: "${url.origin}${url.pathname === '/' ? '' : url.pathname}".`,
    );
  }
  return undefined;
}

function semanticIssues(value: Record<string, unknown>, today: string): Issue[] {
  const issues: Issue[] = [];
  const error = (code: string, pointer: string, message: string, fix: string) =>
    issues.push(issue('error', 'semantic', code, pointer, message, fix));
  const warning = (code: string, pointer: string, message: string, fix: string) =>
    issues.push(issue('warning', 'semantic', code, pointer, message, fix));

  for (const [member, noun] of [
    ['check', 'check'],
    ['revenue', 'revenue'],
    ['ebitda', 'EBITDA'],
  ] as const) {
    const range = value[member];
    if (!isPlainObject(range)) continue;
    const { min, max, currency } = range;
    if (Number.isInteger(min) && Number.isInteger(max) && (min as number) > (max as number)) {
      error(
        `${member}-min-greater-than-max`,
        `/${member}/min`,
        `The minimum ${noun} (${String(min)}) is greater than the maximum (${String(max)}).`,
        'Swap the two amounts, or correct whichever is wrong. "min" must not be greater than "max".',
      );
    }
    if (typeof currency === 'string' && /^[A-Z]{3}$/.test(currency) && knownCurrency(currency) === false) {
      warning(
        'currency-unknown',
        `/${member}/currency`,
        `"${currency}" is not a currency code this validator recognises.`,
        'Check the code against ISO 4217. Common codes are "USD", "EUR" and "GBP".',
      );
    }
  }

  const reviewed = value.last_reviewed;
  if (typeof reviewed === 'string') {
    const age = daysBetween(reviewed, today);
    if (age !== undefined && age < -1) {
      error(
        'last-reviewed-in-future',
        '/last_reviewed',
        `"last_reviewed" is ${reviewed}, which is in the future.`,
        `Use the date you actually last confirmed the profile, no later than today (${today}).`,
      );
    } else if (age !== undefined && age > STALE_AFTER_DAYS) {
      warning(
        'last-reviewed-stale',
        '/last_reviewed',
        `The profile was last reviewed ${age} days ago. Consumers treat profiles older than ${STALE_AFTER_DAYS} days as stale.`,
        'Confirm the profile is still accurate, then update "last_reviewed".',
      );
    }
  }

  const websiteIssue = urlShapeIssue(value.website, '/website');
  if (websiteIssue) issues.push(websiteIssue);

  const inbound = value.inbound;
  if (isPlainObject(inbound)) {
    const applyIssue = urlShapeIssue(inbound.apply_url, '/inbound/apply_url');
    if (applyIssue) issues.push(applyIssue);
    if (inbound.policy === 'closed' && typeof inbound.apply_url === 'string') {
      warning(
        'inbound-closed-with-url',
        '/inbound/apply_url',
        'The inbound policy is "closed" but an application URL is published.',
        'Remove "apply_url", or change the policy to "open" or "warm-intro".',
      );
    }
    if (inbound.policy === 'open' && (value.status === 'closed' || value.status === 'paused')) {
      warning(
        'inbound-open-while-not-investing',
        '/inbound/policy',
        `The status is "${String(value.status)}" but the inbound policy is "open".`,
        'Set the inbound policy to "closed", or correct "status" if the investor is making new investments.',
      );
    }
  }

  const geography = value.geography;
  if (Array.isArray(geography)) {
    const regions = geography.filter((code): code is string => typeof code === 'string' && isRegionCode(code));
    geography.forEach((code, index) => {
      if (typeof code !== 'string' || !/^[A-Z]{2}$/.test(code)) return;
      const pointer = `/geography/${index}`;
      if (!isKnownCountry(code)) {
        warning(
          'country-unknown',
          pointer,
          `"${code}" is not a country code this validator recognises.`,
          'Check the code against ISO 3166-1 alpha-2. The United Kingdom is "GB", not "UK".',
        );
        return;
      }
      const covering = regions.find((region) => isRegionCode(region) && regionContains(region, code));
      if (covering && isRegionCode(covering)) {
        warning(
          'country-covered-by-region',
          pointer,
          `"${code}" is already covered by region ${covering} (${REGION_NAMES[covering]}).`,
          'Remove one of the two. Listing both is allowed but redundant.',
        );
      }
    });
  }

  const restrictions = value.restrictions;
  if (isPlainObject(restrictions)) {
    const codes = (list: unknown) => (Array.isArray(list) ? list.filter((item): item is string => typeof item === 'string') : []);
    const countryFix = 'Check the code against ISO 3166-1 alpha-2. The United Kingdom is "GB", not "UK".';

    const place = restrictions.geography;
    if (isPlainObject(place)) {
      const only = codes(place.only);
      const never = codes(place.never);
      const covered = (code: string, by: string) => placeCovers(by, code);
      for (const [key, list] of [['only', only], ['never', never]] as const) {
        list.forEach((code, index) => {
          if (/^[A-Z]{2}$/.test(code) && !isKnownCountry(code)) {
            warning('country-unknown', `/restrictions/geography/${key}/${index}`, `"${code}" is not a country code this validator recognises.`, countryFix);
          }
        });
      }
      only.forEach((code, index) => {
        const by = never.find((other) => covered(code, other));
        if (by !== undefined) {
          error(
            'restriction-only-and-never',
            `/restrictions/geography/only/${index}`,
            by === code ? `"${code}" is in both "only" and "never".` : `"${code}" is in "only", but "never" rules out region ${by}, which contains it.`,
            'Remove it from one of the two lists. A place cannot be both the only one allowed and never allowed.',
          );
        }
      });
      if (only.length > 0) {
        never.forEach((code, index) => {
          if (only.some((other) => covered(code, other)) || !(isRegionCode(code) || isKnownCountry(code))) return;
          if (isRegionCode(code) && only.some((other) => covered(other, code))) return;
          warning(
            'restriction-never-redundant',
            `/restrictions/geography/never/${index}`,
            `"${code}" is already ruled out, because it is not within "only".`,
            'Remove it from "never". Listing it is allowed but redundant.',
          );
        });
      }

      const ruledOut = (code: string) =>
        never.some((other) => covered(code, other)) || (only.length > 0 && !isRegionCode(code) && !only.some((other) => covered(code, other)));
      if (value.geography === 'any' && only.length > 0) {
        warning(
          'focus-wider-than-restriction',
          '/geography',
          '"geography" is "any", but "restrictions.geography.only" limits where the investor can invest.',
          'List the places you focus on in "geography", or remove it. Consumers apply the restriction either way.',
        );
      } else if (Array.isArray(value.geography)) {
        value.geography.forEach((code, index) => {
          if (typeof code !== 'string' || !(isRegionCode(code) || isKnownCountry(code)) || !ruledOut(code)) return;
          warning(
            'focus-outside-restriction',
            `/geography/${index}`,
            `"${code}" is listed in "geography", but "restrictions.geography" rules it out.`,
            'Remove it from "geography", or correct the restriction. Consumers apply the restriction.',
          );
        });
      }
    }

    const field = restrictions.sectors;
    if (isPlainObject(field)) {
      const only = codes(field.only);
      const never = codes(field.never);
      only.forEach((slug, index) => {
        if (!never.includes(slug)) return;
        error(
          'restriction-only-and-never',
          `/restrictions/sectors/only/${index}`,
          `"${slug}" is in both "only" and "never".`,
          'Remove it from one of the two lists. A sector cannot be both the only one allowed and never allowed.',
        );
      });
      if (value.sectors === 'any' && only.length > 0) {
        warning(
          'focus-wider-than-restriction',
          '/sectors',
          '"sectors" is "any", but "restrictions.sectors.only" limits which sectors the investor can invest in.',
          'List the sectors you focus on in "sectors", or remove it. Consumers apply the restriction either way.',
        );
      } else if (Array.isArray(value.sectors)) {
        value.sectors.forEach((slug, index) => {
          if (typeof slug !== 'string') return;
          if (!never.includes(slug) && (only.length === 0 || only.includes(slug))) return;
          warning(
            'focus-outside-restriction',
            `/sectors/${index}`,
            `"${slug}" is listed in "sectors", but "restrictions.sectors" rules it out.`,
            'Remove it from "sectors", or correct the restriction. Consumers apply the restriction.',
          );
        });
      }
    }
  }

  const portfolio = value.portfolio;
  if (Array.isArray(portfolio)) {
    const latest = currentYear(today);
    const names = new Map<string, number>();
    portfolio.forEach((entry, index) => {
      if (!isPlainObject(entry)) return;
      const at = `/portfolio/${index}`;
      const siteIssue = urlShapeIssue(entry.website, `${at}/website`);
      if (siteIssue) issues.push(siteIssue);
      if (Number.isInteger(entry.year) && latest !== undefined && (entry.year as number) > latest && (entry.year as number) <= 2100) {
        error(
          'portfolio-year-in-future',
          `${at}/year`,
          `The year of this investment is ${String(entry.year)}, which is in the future.`,
          `Use the year you first invested in the company, no later than ${latest}.`,
        );
      }
      if (typeof entry.country === 'string' && /^[A-Z]{2}$/.test(entry.country) && !isKnownCountry(entry.country)) {
        warning(
          'country-unknown',
          `${at}/country`,
          `"${entry.country}" is not a country code this validator recognises.`,
          'Check the code against ISO 3166-1 alpha-2. The United Kingdom is "GB", not "UK".',
        );
      }
      if (typeof entry.name === 'string' && entry.name.trim() !== '') {
        const key = entry.name.trim().toLowerCase();
        const first = names.get(key);
        if (first === undefined) names.set(key, index);
        else {
          warning(
            'portfolio-duplicate-name',
            `${at}/name`,
            `This investment has the same name as investment ${first + 1} in the list.`,
            'List each company once. If these are two different companies, add a detail to one of the names.',
          );
        }
      }
    });
  }

  return issues;
}

/* ------------------------------------------------------------------------ */
/* Public API                                                               */
/* ------------------------------------------------------------------------ */

function finish(issues: Issue[], version: string | null, value?: unknown): ValidationResult {
  const valid = !issues.some((entry) => entry.severity === 'error');
  const result: ValidationResult = { valid, version, issues };
  if (valid && value !== undefined) result.profile = value as Profile;
  return result;
}

/** Validate an already-parsed JSON value. */
export function validateProfile(value: unknown, options: ValidateOptions = {}): ValidationResult {
  if (!isPlainObject(value)) {
    const found = value === null ? 'null' : Array.isArray(value) ? 'a list' : `a ${typeof value}`;
    return finish(
      [
        issue(
          'error',
          'parse',
          'not-an-object',
          '',
          `A profile must be a JSON object, but this document is ${found}.`,
          'Wrap the profile in { } with one member per field.',
        ),
      ],
      null,
    );
  }

  const version = typeof value.fundspec === 'string' ? value.fundspec : null;
  const versionProblem = versionIssue(value);
  if (versionProblem) return finish([versionProblem], version);

  const seen = new Set<string>();
  const issues = [...schemaIssues(value), ...semanticIssues(value, options.today ?? todayUTC())].filter((entry) => {
    const key = `${entry.pointer}|${entry.code}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return finish(issues, version, value);
}

/** Validate the text of a fundspec.json document. */
export function validateText(text: string, options: ValidateOptions = {}): ValidationResult {
  const source = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;

  if (source.trim() === '') {
    return finish(
      [issue('error', 'parse', 'empty', '', 'The document is empty.', 'Paste or load the contents of a fundspec.json file.')],
      null,
    );
  }

  let value: unknown;
  try {
    value = JSON.parse(source);
  } catch (caught) {
    const found = findJsonError(source);
    const where = found ? position(source, found.offset) : undefined;
    const detail = found?.message ?? (caught instanceof Error ? caught.message : String(caught));
    const parseIssue = issue(
      'error',
      'parse',
      'invalid-json',
      '',
      where ? `Not valid JSON at line ${where.line}, column ${where.column}: ${detail}.` : `Not valid JSON: ${detail}.`,
      parseFix(source, found?.offset),
    );
    if (where) {
      parseIssue.line = where.line;
      parseIssue.column = where.column;
    }
    return finish([parseIssue], null);
  }

  const bytes = new TextEncoder().encode(text).length;
  if (bytes <= MAX_PROFILE_BYTES) {
    const duplicate = duplicateMember(source);
    if (duplicate) return finish([duplicate], null);
  }

  const result = validateProfile(value, options);
  if (bytes > MAX_PROFILE_BYTES) {
    result.issues.unshift(
      issue(
        'error',
        'parse',
        'too-large',
        '',
        `The document is ${bytes} bytes. Profiles must not exceed ${MAX_PROFILE_BYTES} bytes.`,
        'Shorten free-text fields or move bulky extension data elsewhere.',
      ),
    );
    result.valid = false;
    delete result.profile;
  }
  return result;
}

/**
 * Serialise a profile the way FundSpec tools write it: known members in a
 * stable order, two-space indentation and a trailing newline.
 */
export function formatProfile(profile: Record<string, unknown>): string {
  const ordered: Record<string, unknown> = {};
  for (const key of CANONICAL_KEY_ORDER) if (key in profile) ordered[key] = profile[key];
  if (Array.isArray(ordered.portfolio)) {
    ordered.portfolio = ordered.portfolio.map((entry: unknown) => {
      if (!isPlainObject(entry)) return entry;
      const sorted: Record<string, unknown> = {};
      for (const key of PORTFOLIO_KEY_ORDER) if (key in entry) sorted[key] = entry[key];
      for (const key of Object.keys(entry)) if (!(key in sorted)) sorted[key] = entry[key];
      return sorted;
    });
  }
  if (isPlainObject(ordered.restrictions)) {
    const source = ordered.restrictions;
    const sorted: Record<string, unknown> = {};
    for (const key of RESTRICTIONS_KEY_ORDER) {
      if (!(key in source)) continue;
      const limit = source[key];
      if (!isPlainObject(limit)) {
        sorted[key] = limit;
        continue;
      }
      const inner: Record<string, unknown> = {};
      for (const name of LIMIT_KEY_ORDER) if (name in limit) inner[name] = limit[name];
      for (const name of Object.keys(limit)) if (!(name in inner)) inner[name] = limit[name];
      sorted[key] = inner;
    }
    for (const key of Object.keys(source)) if (!(key in sorted)) sorted[key] = source[key];
    ordered.restrictions = sorted;
  }
  for (const key of Object.keys(profile)) if (!(key in ordered)) ordered[key] = profile[key];
  return `${JSON.stringify(ordered, null, 2)}\n`;
}
