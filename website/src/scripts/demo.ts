import type { BusinessModel, DealType, Stage } from '@fundspec/validator/vocab';
import type { Profile } from '@fundspec/validator/vocab';
import { renderReport, type DemoInput } from '../lib/demo.ts';
import { parseAmount } from '../lib/generator.ts';

const form = document.querySelector<HTMLFormElement>('#demo-form');
const output = document.querySelector<HTMLElement>('#demo-report');
const data = document.querySelector<HTMLScriptElement>('#demo-profiles');

if (form && output && data) {
  const profiles = JSON.parse(data.textContent ?? '{}') as Record<string, Profile>;
  const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement;
  // An empty optional field is undefined. A malformed amount blocks the report.
  const readAmount = (name: 'check' | 'round' | 'revenue' | 'ebitda'): number | undefined | null => {
    const input = field(name);
    const value = parseAmount(input.value);
    const invalid = typeof value === 'string' || (name === 'check' && (value === undefined || value <= 0));
    input.setAttribute('aria-invalid', String(invalid));
    const error = document.querySelector<HTMLElement>(`#demo-${name}-error`)!;
    error.textContent = invalid ? 'Enter a whole amount such as 500000, 500k or 1.5m.' : '';
    return invalid ? null : value;
  };

  const update = () => {
    const profile = profiles[field('investor').value];
    const amount = readAmount('check');
    const round = readAmount('round');
    const revenue = readAmount('revenue');
    const ebitda = readAmount('ebitda');
    if (!profile || typeof amount !== 'number' || round === null || revenue === null || ebitda === null) {
      output.replaceChildren();
      return;
    }

    const input: DemoInput = {
      stage: field('stage').value as Stage,
      country: field('country').value,
      check: { amount, currency: field('currency').value },
    };
    const sector = field('sector').value;
    if (sector) input.sectors = [sector];
    if (typeof round === 'number' && round > 0) input.round = round;
    const deal = field('deal').value;
    if (deal) input.dealType = deal as DealType;
    if (typeof revenue === 'number') input.revenue = { amount: revenue, currency: field('currency').value };
    if (typeof ebitda === 'number') input.ebitda = { amount: ebitda, currency: field('currency').value };
    const model = field('model').value;
    if (model) input.businessModel = model as BusinessModel;
    output.innerHTML = renderReport(profile, input);
  };

  form.addEventListener('input', update);
  form.addEventListener('change', update);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    update();
  });
  update();
}
