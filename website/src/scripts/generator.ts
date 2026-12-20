import { formatProfile, todayUTC, validateProfile, validateText, type Issue } from '@fundspec/validator';
import { emptyRow, emptyState, fieldForPointer, formToProfile, isBlankRow, profileToForm, publishHost, type FormState, type PortfolioRow } from '../lib/generator.ts';
import { highlightJson } from '../lib/highlight.ts';
import { issuesHtml, plural, summarise, summaryHtml } from '../lib/issues.ts';
import { announce, downloadText } from './copy.ts';

const form = document.querySelector<HTMLFormElement>('#gen-form')!;
const output = document.querySelector<HTMLElement>('#gen-output')!;
const status = document.querySelector<HTMLElement>('#gen-status')!;
const otherIssues = document.querySelector<HTMLElement>('#gen-issues')!;
const importStatus = document.querySelector<HTMLElement>('#gen-import-status')!;
const importText = document.querySelector<HTMLTextAreaElement>('#gen-import-text')!;
const fileInput = document.querySelector<HTMLInputElement>('#gen-file')!;
const examples = JSON.parse(document.querySelector('#gen-examples')?.textContent ?? '{}') as Record<string, string>;

const TEXT_FIELDS = ['name', 'website', 'investorType', 'status', 'sectorsOther', 'countries', 'checkCurrency', 'checkMin', 'checkMax', 'revenueCurrency', 'revenueMin', 'revenueMax', 'ebitdaCurrency', 'ebitdaMin', 'ebitdaMax', 'restrictGeographyOnly', 'restrictGeographyNever', 'restrictSectorsOnly', 'restrictSectorsNever', 'restrictionNotes', 'thesis', 'exclusions', 'inboundPolicy', 'applyUrl', 'inboundNotes', 'lastReviewed'] as const;
const MODE_FIELDS = ['stagesMode', 'sectorsMode', 'geographyMode', 'businessModelsMode', 'dealTypesMode', 'exclusionsMode', 'restrictGeographyMode', 'restrictSectorsMode'] as const;
const LIST_FIELDS = ['stages', 'sectors', 'regions', 'businessModels', 'dealTypes'] as const;

/** The form field an input belongs to, for deciding which errors to show. */
const FIELD_OF_INPUT: Record<string, string> = {
  stagesMode: 'stages',
  sectorsMode: 'sectors',
  sectorsOther: 'sectors',
  geographyMode: 'geography',
  regions: 'geography',
  countries: 'geography',
  exclusionsMode: 'exclusions',
  restrictGeographyMode: 'restrictGeography',
  restrictGeographyOnly: 'restrictGeography',
  restrictGeographyNever: 'restrictGeography',
  restrictSectorsMode: 'restrictSectors',
  restrictSectorsOnly: 'restrictSectors',
  restrictSectorsNever: 'restrictSectors',
  dealTypesMode: 'dealTypes',
  businessModelsMode: 'businessModels',
};

/** The input that carries aria-invalid for a field shown as a group. */
const INPUT_OF_FIELD: Record<string, string> = {
  sectors: 'sectorsOther',
  geography: 'countries',
  restrictGeography: 'restrictGeographyOnly',
  restrictSectors: 'restrictSectorsOnly',
};

/** Extension data from an imported file. The form does not edit it, only keeps it. */
let extensions: FormState['extensions'] = null;
let previous: FormState | null = null;
let showAll = false;
const touched = new Set<string>();
let text = '';

const PORTFOLIO_FIELDS = ['name', 'website', 'status', 'sectors', 'stage', 'country', 'year'] as const;
const portfolioRows = document.querySelector<HTMLElement>('#g-portfolio-rows')!;
const portfolioTemplate = document.querySelector<HTMLTemplateElement>('#g-portfolio-row')!;
let rowSerial = 0;

type RowControl = HTMLInputElement | HTMLSelectElement;
const rowControl = (row: Element, field: string) => row.querySelector<RowControl>(`[data-pf="${field}"]`)!;

function numberRows(): void {
  [...portfolioRows.children].forEach((row, index) => {
    row.querySelector('[data-pf-number]')!.textContent = String(index + 1);
    row.querySelector('[data-pf-remove]')!.setAttribute('aria-label', `Remove investment ${index + 1}`);
  });
}

function addRow(values: PortfolioRow): HTMLElement {
  const row = (portfolioTemplate.content.cloneNode(true) as DocumentFragment).firstElementChild as HTMLElement;
  rowSerial += 1;
  for (const field of PORTFOLIO_FIELDS) {
    const input = rowControl(row, field);
    input.id = `g-pf-${rowSerial}-${field}`;
    row.querySelector<HTMLLabelElement>(`[data-pf-label="${field}"]`)!.htmlFor = input.id;
    input.value = values[field];
  }
  portfolioRows.append(row);
  numberRows();
  return row;
}

function readRows(): PortfolioRow[] {
  return [...portfolioRows.children].map((row) => {
    const values = emptyRow();
    for (const field of PORTFOLIO_FIELDS) values[field] = rowControl(row, field).value;
    return values;
  });
}

const control = (name: string) => form.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
const group = (name: string) => [...form.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`)];

function readState(): FormState {
  const state = emptyState(todayUTC());
  const record = state as unknown as Record<string, unknown>;
  for (const name of TEXT_FIELDS) record[name] = control(name).value;
  for (const name of MODE_FIELDS) record[name] = group(name).find((input) => input.checked)?.value ?? 'unstated';
  for (const name of LIST_FIELDS) record[name] = group(name).filter((input) => input.checked).map((input) => input.value);
  state.includeSchema = (control('includeSchema') as HTMLInputElement).checked;
  state.portfolio = readRows();
  state.extensions = extensions;
  return state;
}

function writeState(state: FormState): void {
  const record = state as unknown as Record<string, unknown>;
  for (const name of TEXT_FIELDS) control(name).value = String(record[name] ?? '');
  for (const name of MODE_FIELDS) for (const input of group(name)) input.checked = input.value === record[name];
  for (const name of LIST_FIELDS) for (const input of group(name)) input.checked = (record[name] as string[]).includes(input.value);
  (control('includeSchema') as HTMLInputElement).checked = state.includeSchema;
  portfolioRows.replaceChildren();
  for (const row of state.portfolio) addRow(row);
  extensions = state.extensions;
}

/** Where a problem is, in the form's terms: the row a portfolio entry was typed in. */
function describe(found: Issue): string {
  const entry = /^\/portfolio\/(\d+)/.exec(found.pointer);
  if (!entry) return `${found.message} ${found.fix}`;
  const filled = readRows().flatMap((row, index) => (isBlankRow(row) ? [] : [index]));
  const row = filled[Number(entry[1])];
  return `${row === undefined ? '' : `Investment ${row + 1}: `}${found.message} ${found.fix}`;
}

function showErrors(issues: Issue[]): Issue[] {
  const byField = new Map<string, Issue[]>();
  const unplaced: Issue[] = [];
  for (const issue of issues) {
    const field = fieldForPointer(issue.pointer);
    if (field && document.getElementById(`err-${field}`)) byField.set(field, [...(byField.get(field) ?? []), issue]);
    else unplaced.push(issue);
  }

  for (const slot of form.querySelectorAll<HTMLElement>('.field-error')) {
    const field = slot.id.replace(/^err-/, '');
    const visible = showAll || touched.has(field);
    const found = visible ? (byField.get(field) ?? []) : [];
    const errors = found.filter((issue) => issue.severity === 'error');
    const shown = errors.length > 0 ? errors : found;
    slot.textContent = shown.map(describe).join(' ');
    slot.classList.toggle('warning', errors.length === 0 && shown.length > 0);
    const input = form.elements.namedItem(INPUT_OF_FIELD[field] ?? field);
    if (input instanceof HTMLElement) {
      if (errors.length > 0) input.setAttribute('aria-invalid', 'true');
      else input.removeAttribute('aria-invalid');
    }
  }
  return unplaced;
}

function render(): void {
  const state = readState();
  const profile = formToProfile(state);
  text = formatProfile(profile);
  output.innerHTML = highlightJson(text.trimEnd());

  for (const panel of form.querySelectorAll<HTMLElement>('[data-list-for]')) {
    const mode = (state as unknown as Record<string, string>)[panel.dataset.listFor!];
    panel.hidden = mode !== 'list';
  }
  form.querySelector<HTMLElement>('[data-inbound-detail]')!.hidden = state.inboundPolicy === '';

  const result = validateProfile(profile);
  const unplaced = showErrors(result.issues);
  const summary = summarise(result);
  const errors = result.issues.filter((issue) => issue.severity === 'error');
  const missing = errors.filter((issue) => issue.code === 'required');
  if (errors.length > 0 && errors.length === missing.length) {
    summary.title = `Not ready yet: ${plural(missing.length, 'required field')} to fill in`;
    summary.detail = `Still needed: ${missing.map((issue) => issue.path).join(', ')}.`;
    summary.tone = 'warn';
  } else if (errors.length > 0) {
    summary.detail = 'Each problem is shown under its field.';
  } else {
    summary.detail = 'Ready to publish. A valid file is well formed; it does not prove who you are.';
  }
  status.className = `status ${summary.tone}`;
  status.innerHTML = summaryHtml(summary);
  otherIssues.innerHTML = showAll ? issuesHtml(unplaced) : '';

  const host = publishHost(state.website) ?? 'your-domain';
  for (const slot of document.querySelectorAll<HTMLElement>('[data-host]')) slot.textContent = host;
  const website = publishHost(state.website) ? state.website.trim() : 'https://your-domain';
  for (const slot of document.querySelectorAll<HTMLElement>('[data-website]')) slot.textContent = website;
}

function replaceForm(state: FormState, message: string): void {
  previous = readState();
  writeState(state);
  showAll = true;
  render();
  importStatus.textContent = '';
  const undo = document.createElement('button');
  undo.type = 'button';
  undo.className = 'button quiet';
  undo.textContent = 'Undo';
  undo.style.marginLeft = '0.5rem';
  undo.addEventListener('click', () => {
    if (!previous) return;
    writeState(previous);
    previous = null;
    render();
    importStatus.textContent = 'Restored what was in the form before.';
  });
  importStatus.append(message, undo);
  announce(message);
}

function importProfile(source: string, label: string): void {
  if (source.trim() === '') {
    importStatus.textContent = 'There is nothing to import. Paste the contents of a fundspec.json first.';
    return;
  }
  const result = validateText(source);
  const fatal = result.issues.find((issue) => issue.stage === 'parse' || issue.stage === 'version');
  if (fatal) {
    importStatus.textContent = `Could not import ${label}. ${fatal.message} ${fatal.fix}`;
    return;
  }
  const { state, ignored } = profileToForm(JSON.parse(source.replace(/^﻿/, '')), todayUTC());
  const note = ignored.length > 0 ? ` The form could not keep: ${ignored.join(', ')}.` : '';
  replaceForm(state, `Imported ${label}.${note}`);
}

function markTouched(target: EventTarget | null): void {
  if (target instanceof Element && target.closest('#g-portfolio-rows')) touched.add('portfolio');
  const name = (target as HTMLInputElement | null)?.name;
  if (name) touched.add(FIELD_OF_INPUT[name] ?? name);
}

form.addEventListener('input', (event) => {
  markTouched(event.target);
  render();
});
form.addEventListener('change', (event) => {
  markTouched(event.target);
  render();
});
form.addEventListener('focusout', (event) => {
  markTouched(event.target);
  render();
});
form.addEventListener('submit', (event) => event.preventDefault());

document.querySelector('#g-portfolio-add')!.addEventListener('click', () => {
  const row = addRow(emptyRow());
  rowControl(row, 'name').focus();
  render();
});

portfolioRows.addEventListener('click', (event) => {
  const button = (event.target as Element).closest('[data-pf-remove]');
  if (!button) return;
  button.closest('.portfolio-row')!.remove();
  numberRows();
  touched.add('portfolio');
  render();
  document.querySelector<HTMLElement>('#g-portfolio-add')!.focus();
});

document.querySelector('#gen-download')!.addEventListener('click', () => {
  showAll = true;
  render();
  downloadText('fundspec.json', text);
  announce('Downloaded fundspec.json.');
});

document.querySelector('[data-copy="gen-output"]')!.addEventListener('click', () => {
  showAll = true;
  render();
});

document.querySelector('#gen-reset')!.addEventListener('click', () => {
  touched.clear();
  replaceForm(emptyState(todayUTC()), 'The form was cleared.');
  showAll = false;
  render();
  importStatus.scrollIntoView({ block: 'nearest' });
});

document.querySelector('#gen-import')!.addEventListener('click', () => importProfile(importText.value, 'the pasted JSON'));
document.querySelector('#gen-choose')!.addEventListener('click', () => fileInput.click());

// The file is read by the browser from disk. It is not sent anywhere.
fileInput.addEventListener('change', () => {
  const chosen = fileInput.files?.[0];
  if (!chosen) return;
  void chosen.text().then((content) => {
    importProfile(content, chosen.name);
    fileInput.value = '';
  });
});

for (const button of document.querySelectorAll<HTMLButtonElement>('button[data-example]')) {
  button.addEventListener('click', () => {
    const source = examples[button.dataset.example ?? ''];
    if (source !== undefined) importProfile(source, `the example ${button.dataset.example}.json`);
  });
}

writeState(emptyState(todayUTC()));
const requested = new URLSearchParams(window.location.search).get('example');
if (requested && examples[requested] !== undefined) importProfile(examples[requested], `the example ${requested}.json`);
else render();
