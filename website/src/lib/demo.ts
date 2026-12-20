/**
 * The matching demo on the home page. Rendering lives here, free of DOM
 * access, so the page can show a first result without JavaScript and the
 * browser can redraw it with the same code.
 */

import { matchProfile, type Evidence, type FounderQuery, type Outcome } from '@fundspec/validator/match';
import type { Profile } from '@fundspec/validator/vocab';
import { escapeHtml } from './highlight.ts';

export const OUTCOME_LABELS: Record<Outcome, string> = {
  match: 'Match',
  conflict: 'Conflict',
  confirm: 'Confirm',
};

const OUTCOME_MARKS: Record<Outcome, string> = { match: '✓', conflict: '✕', confirm: '?' };

/** Countries offered in the demo. Any ISO 3166-1 code works in a real comparison. */
export const DEMO_COUNTRIES = ['US', 'CA', 'GB', 'IE', 'DE', 'FR', 'NL', 'SE', 'ES', 'PL', 'TR', 'JO', 'AE', 'SA', 'EG', 'NG', 'KE', 'ZA', 'IN', 'SG', 'JP', 'AU', 'BR', 'MX'] as const;
export const DEMO_CURRENCIES = ['USD', 'EUR', 'GBP'] as const;

export interface DemoInput extends FounderQuery {
  /** Total size of the round, if the founder gave one. Shown, never compared. */
  round?: number;
}

function money(amount: number, currency: string): string {
  return `${currency} ${amount.toLocaleString('en-US')}`;
}

function evidenceHtml(items: Evidence[]): string {
  const rows = items.map((item) => {
    const value =
      item.value === undefined
        ? '<span class="absent">not published</span>'
        : escapeHtml(JSON.stringify(item.value).replace(/","/g, '", "'));
    return `<li><span class="path">${escapeHtml(item.path)}</span>: ${value}</li>`;
  });
  return `<ul class="evidence" aria-label="Published fields this rests on">${rows.join('')}</ul>`;
}

/** What the round-size field means for the comparison, in words. */
export function roundNote(input: DemoInput): string {
  const { round, check } = input;
  if (round === undefined) {
    return 'The check is what you want from this one investor. It is compared with the published check range. The size of the whole round is not part of a FundSpec v0.1 profile.';
  }
  if (check.amount > round) {
    return `You asked this investor for ${money(check.amount, check.currency)}, which is more than the whole round of ${money(round, check.currency)}. Check the two amounts.`;
  }
  const share = Math.round((check.amount / round) * 100);
  return `Only the check of ${money(check.amount, check.currency)} is compared, about ${share}% of the ${money(round, check.currency)} round. The round size itself is not compared: FundSpec v0.1 publishes the size of one investor's check, not the rounds it joins.`;
}

export function renderReport(profile: Profile, input: DemoInput): string {
  const report = matchProfile(profile, input);
  const { counts } = report;
  const findings = report.findings
    .map(
      (finding) => `<li class="finding">
  <span class="outcome ${finding.outcome}"><span aria-hidden="true">${OUTCOME_MARKS[finding.outcome]}</span> ${OUTCOME_LABELS[finding.outcome]}</span>
  <div>
    <h4>${escapeHtml(finding.label)}</h4>
    <p>${escapeHtml(finding.summary)}</p>
    ${evidenceHtml(finding.evidence)}
  </div>
</li>`,
    )
    .join('\n');

  const link = report.approach.url
    ? ` <a href="${escapeHtml(report.approach.url)}" rel="nofollow noopener">${escapeHtml(report.approach.url)}</a> <span class="muted">(fictional)</span>`
    : '';

  const ruledOut = report.ruledOut
    ? `<p class="report-note"><strong>Ruled out by a stated restriction.</strong> ${escapeHtml(profile.name)} states a hard limit that excludes this company. That is the investor's own published statement, not a verified fact.</p>
`
    : '';

  const portfolio = report.portfolio
    ? `<div class="approach">
  <h4>Portfolio</h4>
  <p>${escapeHtml(report.portfolio.summary)}</p>
  ${evidenceHtml(report.portfolio.evidence)}
</div>
`
    : '';

  return `<div class="report-summary">
  <span class="who">${escapeHtml(profile.name)}</span>
  <span>${counts.match} match</span>
  <span>${counts.conflict} conflict</span>
  <span>${counts.confirm} to confirm</span>
</div>
<ul class="findings">
${findings}
</ul>
${ruledOut}<div class="approach">
  <h4>How to approach</h4>
  <p>${escapeHtml(report.approach.summary)}${link}</p>
  ${evidenceHtml(report.approach.evidence)}
</div>
${portfolio}<p class="report-note">${escapeHtml(roundNote(input))}</p>
<p class="report-note">These are counts of published criteria, not a score. A match on every line does not mean this investor will invest, and nothing here is sent to anyone.</p>`;
}
