/**
 * The agent skill: instructions an AI coding agent follows to add a FundSpec
 * profile to an investor's own website. It is served at /skill/SKILL.md in the
 * Agent Skills format (YAML frontmatter, then Markdown) and is built from the
 * same vocabularies as the schema, so the values it lists cannot drift.
 */

import {
  BUSINESS_MODELS,
  DEAL_TYPES,
  INVESTOR_TYPES,
  LINK_RELATION,
  MAX_PORTFOLIO_ENTRIES,
  PORTFOLIO_STATUSES,
  RECOMMENDED_SECTORS,
  REGION_CODES,
  REGION_NAMES,
  SCHEMA_URL,
  STAGES,
  STATUSES,
  WELL_KNOWN_PATH,
} from '@fundspec/validator';
import { SITE_URL, STATUS_LABEL, VERSION_LABEL } from './site.ts';

export const SKILL_NAME = 'fundspec';
export const SKILL_PATH = '/skill/SKILL.md';
export const SKILL_URL = `${SITE_URL}${SKILL_PATH}`;

export const SKILL_DESCRIPTION =
  "Create, validate and publish a FundSpec investor profile (fundspec.json) on the user's own website. Use when the user asks to add a FundSpec profile, a fundspec.json, or a machine-readable investor profile to their site.";

/** The sentence a person pastes into an agent to run the skill without installing it. */
export const SKILL_PROMPT = `Read ${SKILL_URL} and follow it to add a FundSpec profile to this website.`;

/** Shell command that installs the skill into the current project for Claude Code. */
export const SKILL_INSTALL = `mkdir -p .claude/skills/${SKILL_NAME} && curl -fsSL ${SKILL_URL} -o .claude/skills/${SKILL_NAME}/SKILL.md`;

const code = (values: readonly string[]) => values.map((value) => `\`${value}\``).join(', ');

export function skillMarkdown(): string {
  const regions = REGION_CODES.map((region) => `\`${region}\` ${REGION_NAMES[region]}`).join(', ');
  return `---
name: ${SKILL_NAME}
description: ${SKILL_DESCRIPTION}
---

# Add a FundSpec profile to a website

You are helping an investor publish a FundSpec profile on their own website. A profile is one JSON file, \`fundspec.json\`, served at \`https://<their-domain>${WELL_KNOWN_PATH}\`. It states who the investor backs and how they want to be approached, so that software working for founders and business owners can read it.

${VERSION_LABEL} is a ${STATUS_LABEL.toLowerCase()}: a proposed convention, not a registered standard. Do not tell the user that publishing a profile registers them anywhere or that any product reads these files by default.

The full specification is at ${SITE_URL}/spec/v0.1/index.md and the JSON Schema at ${SCHEMA_URL}. If anything here seems to disagree with them, they govern; fetch them and follow them.

## Rules you must follow

1. **Never invent the investor's criteria.** Every value in the profile comes from the user, or from their own website and then only after they confirm it. If you do not know something, ask or leave the member out. Leaving a member out means "not stated", which is a valid and honest answer.
2. **Show the complete file and get explicit approval before you write it into the site.** A published profile is a public statement of how someone invests. People will quote it.
3. **Do not commit, push or deploy unless the user asks you to.** Writing the file in the working tree is the job; shipping it is their decision.
4. **Publish nothing confidential.** A profile has no members for fund size, investors in the fund, returns, valuations, amounts invested or deal terms. Do not add them, and do not put them in \`thesis\` or \`extensions\`. \`portfolio\` names companies and nothing more: list only investments that are already public, and only the ones the user tells you to list. If the user mentions one of these, leave it out and tell them that you did and why.
5. **Do not add members that are not listed below.** Unknown members make the profile invalid.

## Step 1. Look at the site

Work only in the website project the user selected. If you have no access to it, ask for the website address and any existing profile. Prepare and check the draft with the user, return the complete JSON for review, and stop before the site setup in step 5. Tell them that no files were changed.

If you have access, check the following before asking about the criteria.

- **The domain** the site is served from, and whether it is HTTPS. The profile's \`website\` must be an \`https://\` URL, normally the site's home page.
- **How the site is built and where static files go**, so the file is served at exactly \`${WELL_KNOWN_PATH}\`:

| Site | Put the file at |
| --- | --- |
| Next.js, Astro, Vite, Nuxt, Remix, Create React App | \`public/.well-known/fundspec.json\` |
| SvelteKit, Hugo, Gatsby, Docusaurus | \`static/.well-known/fundspec.json\` |
| Eleventy | \`.well-known/fundspec.json\` in the input folder, plus a passthrough copy for \`.well-known\` in the Eleventy config |
| Jekyll, including GitHub Pages with Jekyll | \`.well-known/fundspec.json\` in the site root, plus \`include: [".well-known"]\` in \`_config.yml\`, because Jekyll skips folders that start with a dot |
| Plain HTML | \`.well-known/fundspec.json\` beside \`index.html\` |
| A server application | a static route or file mapping for \`${WELL_KNOWN_PATH}\` |
| A hosted site builder with no file access | see "If the site cannot serve a file at that path" below |

Check for a build or ignore rule that drops dot-folders, and for an existing \`.well-known\` folder to add to. If a profile already exists, read it and treat this as an update: keep what is there unless the user changes it.

## Step 2. Ask the user

Read the site's own pages (home, about, thesis, team, contact) for what the investor already says publicly, then ask the user to confirm or correct each point. Ask in one or two short batches, not one question at a time. State what you found and what you are unsure about.

**Required.** You cannot write a valid profile without these:

| Member | What to ask | Value |
| --- | --- | --- |
| \`name\` | The name the investor is known by | Text, 1 to 200 characters |
| \`website\` | The canonical website | An \`https://\` URL with no query or fragment. For a home page, write it without a trailing slash: \`https://acme.example\` |
| \`investor_type\` | What kind of investor they are | One of ${code(INVESTOR_TYPES)} |
| \`status\` | Whether they are making new investments | One of ${code(STATUSES)} |
| \`last_reviewed\` | Today's date, once they have confirmed the file is accurate | \`YYYY-MM-DD\`, not in the future |

\`fundspec\` is also required and is always the string \`"0.1"\`, in quotes.

**Optional.** Ask about each, and omit any the user does not want to state:

| Member | What to ask | Value |
| --- | --- | --- |
| \`stages\` | Which stages they make a first investment at | \`"any"\`, or a list from ${code(STAGES)}. \`growth\` is Series D and later; \`established\` is a business that does not raise venture rounds |
| \`sectors\` | Which sectors they focus on | \`"any"\`, or a list of lowercase slugs. Prefer these: ${code(RECOMMENDED_SECTORS)}. Other slugs are allowed, matching \`^[a-z0-9]+(-[a-z0-9]+)*$\` |
| \`geography\` | Where the companies they back are headquartered (not where the investor is) | \`"any"\`, or a list of ISO 3166-1 alpha-2 country codes in capitals (the United Kingdom is \`GB\`) and these region codes: ${regions} |
| \`business_models\` | Who the companies sell to | \`"any"\`, or a list from ${code(BUSINESS_MODELS)} |
| \`deal_types\` | What kinds of deal they do | \`"any"\`, or a list from ${code(DEAL_TYPES)}. An ordinary venture round is \`minority\` |
| \`check\` | The size of one initial investment by them. Not the size of the round | \`{ "currency", "min", "max" }\`: ISO 4217 code in capitals, whole units, both ends included, at least one of \`min\` and \`max\` |
| \`revenue\` | The annual revenue of the companies they back, if that is a criterion | Same shape as \`check\`. Sales, not profit |
| \`ebitda\` | The annual EBITDA of the companies they back, if that is a criterion | Same shape as \`check\`. May be negative |
| \`restrictions\` | Whether there is anything they **cannot** invest in at all, by country or by sector, for example under a mandate from their own investors | An object, described below. Omit it if they do not want to state any |
| \`thesis\` | What they look for, in their own words | Plain text, up to 2,000 characters |
| \`exclusions\` | What they do not invest in | A list of up to 50 short plain-text items, each 1 to 200 characters, written as a noun phrase with a capital first letter: \`"Gambling"\`. An empty list \`[]\` states that there are none |
| \`inbound\` | How they want to be approached | \`{ "policy", "apply_url", "notes" }\`. \`policy\` is required if \`inbound\` is present: \`open\` means unsolicited approaches are welcome, \`warm-intro\` means they want to be introduced, \`closed\` means they are not taking approaches. \`apply_url\` is the \`https://\` page or form to use. \`notes\` is up to 500 characters |
| \`portfolio\` | Which companies they have invested in and want to list, and for each whether they still hold a stake | A list of up to ${MAX_PORTFOLIO_ENTRIES} objects, described below. Omit it if they do not want to publish one. Never an empty list |

\`restrictions\` states hard limits, apart from the focus in \`sectors\` and \`geography\`:

| Member | Value |
| --- | --- |
| \`geography\` | \`"none"\` if they state they have no hard limit on where a company is headquartered, or an object with \`only\`, \`never\` or both, each a non-empty list of the same country and region codes as the profile's \`geography\` |
| \`sectors\` | \`"none"\` if they state they have no hard limit on sector, or an object with \`only\`, \`never\` or both, each a non-empty list of sector slugs |
| \`notes\` | Up to 500 characters of plain text, such as who set the limits |

\`only\` means they cannot invest outside the list. \`never\` means they cannot invest in the list. With both, \`never\` takes values away from \`only\`. At least one of the three members must be present.

Each \`portfolio\` entry is one company:

| Member | Required | Value |
| --- | --- | --- |
| \`name\` | yes | The name the company is known by |
| \`status\` | yes | One of ${code(PORTFOLIO_STATUSES)}. \`active\` means the investor holds a stake today. \`past\` means it no longer does, for any reason |
| \`website\` | no | The company's \`https://\` website |
| \`sectors\` | no | 1 to 10 sector slugs, from the same list as the profile's \`sectors\` |
| \`stage\` | no | The company's stage when the investor **first** invested, from the same list as \`stages\` |
| \`country\` | no | Where the company is headquartered, as one ISO 3166-1 alpha-2 code. No region codes here |
| \`year\` | no | The year of the first investment, as a number: \`2024\`. Not in the future |

Things to get right:

- **"Not stated" and "any" are different.** Omit a member when the user has not said. Write \`"any"\` only when they tell you there is no restriction. Never write an empty list for \`stages\`, \`sectors\`, \`geography\`, \`business_models\` or \`deal_types\`.
- **Focus and hard limits are different questions.** \`sectors\` and \`geography\` are what they look for. \`restrictions\` is what they cannot do whatever the company. Ask separately, in these words: "Is there any country or sector you cannot invest in at all?" Do not copy the focus into \`only\` because it looks firm, and do not write \`"none"\` unless they say there is no hard limit. If they have not said, omit the member.
- **A geography restriction is about companies.** It says where a company is headquartered. Never write a limit on the nationality, origin or residence of founders, in \`restrictions\`, \`notes\` or anywhere else. If the user asks for one, leave it out and tell them the format does not carry it.
- **Ranges have no "any".** \`check\`, \`revenue\` and \`ebitda\` can only be present or absent. If the user says they have no revenue or earnings requirement, omit the member and describe it to them as "not stated": the format cannot say "no requirement" for a range.
- **Amounts are whole numbers of currency units**, as JSON numbers: \`250000\`, not \`"250k"\`, \`250,000\` or \`0.25\`. \`min\` must not be greater than \`max\`.
- **\`check\` is one investor's cheque.** If the user gives a round size or a fund size, ask for the cheque size instead.
- **Use their words for \`thesis\`.** You may tidy text they give you or that is on their site, and then show it to them. Do not write marketing copy for them.
- **Only the sectors and values the user names.** Do not add a neighbouring sector because it seems related: \`fintech\` does not imply \`financial-services\`.
- **If the thesis and the structured members disagree**, for example the text says "seed fund" and the stages include pre-seed, point it out and ask which is right. Do not quietly reconcile them.
- **A portfolio is a record, not a criterion.** Take the list from the user or from their own portfolio page, and confirm every entry and its status with them. Do not add a company from your own knowledge or from a news article, do not guess a \`year\`, \`stage\` or \`sectors\` for an entry, and leave out any company the user is unsure they may name. The list may be a selection. Write each company once, with its members in this order: \`name\`, \`website\`, \`status\`, \`sectors\`, \`stage\`, \`country\`, \`year\`.
- **Several funds at one firm.** A profile describes one investor per site. Publish the combined criteria and explain the split in \`thesis\`, or give each fund its own profile on its own domain.

## Step 3. Write the file

Write the file the way \`JSON.stringify(profile, null, 2)\` would, followed by one newline: two-space indentation, and every item of a list on its own line. Put the members in this order:

\`$schema\`, \`fundspec\`, \`name\`, \`website\`, \`investor_type\`, \`status\`, \`stages\`, \`sectors\`, \`geography\`, \`business_models\`, \`deal_types\`, \`check\`, \`revenue\`, \`ebitda\`, \`restrictions\`, \`thesis\`, \`exclusions\`, \`inbound\`, \`portfolio\`, \`last_reviewed\`

Start with \`"$schema": "${SCHEMA_URL}"\` so that editors can check the file. A minimal profile:

\`\`\`json
{
  "$schema": "${SCHEMA_URL}",
  "fundspec": "0.1",
  "name": "Acme Example Capital",
  "website": "https://acme.example",
  "investor_type": "vc",
  "status": "active",
  "last_reviewed": "2026-12-01"
}
\`\`\`

Complete fictional examples: ${SITE_URL}/examples/index.md

Show the user the whole file and wait for their approval before writing it into the site.

## Step 4. Check it

Before you say the file is ready:

1. It parses as JSON and is one object.
2. \`fundspec\` is the string \`"0.1"\`.
3. It satisfies the schema at ${SCHEMA_URL} (JSON Schema 2020-12, with the \`date\` and \`uri\` formats enforced). If the project already has a JSON Schema validator that supports 2020-12, use it. Do not install new tooling for this without asking. If you cannot run a validator, check the file against the tables in step 2 by hand, say plainly that the schema check was not run, and ask the user to use the web validator below.
4. These rules, which the schema cannot express:
   - in \`check\`, \`revenue\` and \`ebitda\`, \`min\` is not greater than \`max\`;
   - \`last_reviewed\` is a real date and not later than today;
   - \`website\` has no username, query or fragment;
   - no \`year\` in \`portfolio\` is later than this year;
   - in \`restrictions\`, no value is in both \`only\` and \`never\`, and no country in \`only\` lies in a region in \`never\`;
   - the file is under 65,536 bytes.
5. Every value came from the user or was confirmed by them.

Then tell the user they can check it themselves by pasting it into ${SITE_URL}/validator/, which runs in their browser and uploads nothing.

## Step 5. Make sure the site will serve it correctly

The file must come back with status \`200\`, content type \`application/json\`, over HTTPS, with no login, cookie or script needed. Most static hosts do this for a \`.json\` file with no configuration.

Recommended, if the host's configuration lives in the repository and the user agrees: send \`Access-Control-Allow-Origin: *\` for this one path, so that browser-based tools can read it. Add it the way the host documents (for example a \`_headers\` file on Cloudflare Pages or Netlify, or a \`headers\` entry in \`vercel.json\`). Do not loosen cross-origin access for anything else. If the repository does not show how the site is hosted, do not guess: skip this, and mention it to the user as an optional follow-up.

If the site can run locally, start it and confirm the file is served:

\`\`\`sh
curl -sS -o /dev/null -w '%{http_code} %{content_type} %{size_download} bytes\\n' http://localhost:<port>${WELL_KNOWN_PATH}
\`\`\`

Give the user this command to run after they deploy, with their own domain:

\`\`\`sh
curl -sS -o /dev/null -w '%{http_code} %{content_type} %{size_download} bytes\\n' https://<their-domain>${WELL_KNOWN_PATH}
\`\`\`

They should see \`200\`, \`application/json\` and a size under 65,536 bytes. A \`404\` usually means the build dropped the dot-folder.

## If the site cannot serve a file at that path

Some hosted site builders cannot place a file at a chosen path. Then use link discovery:

1. Have the user upload \`fundspec.json\` anywhere it gets a public \`https://\` address, such as the builder's file or asset storage.
2. Add this to the \`<head>\` of the page at the profile's \`website\` URL, in the HTML as served, not inserted by a script:

\`\`\`html
<link rel="${LINK_RELATION}" type="application/json" href="https://where-it-was-uploaded/fundspec.json">
\`\`\`

The profile's \`website\` must be the address of the page that carries the tag. Tell the user that software tries the well-known path first and may not support link discovery, so the well-known path is better when it is possible.

## When you finish

Tell the user, briefly:

- where the file is in the repository and the address it will be served at;
- which optional members were left out as not stated;
- that the profile is not live until they deploy, and the command to check it once they have;
- to update the file and its \`last_reviewed\` date when their criteria change, or once a year if they do not, and to set \`status\` to \`closed\` instead of deleting the file if they stop investing;
- that a valid profile is well formed, and nothing verifies who published it or whether its claims are true.
`;
}
