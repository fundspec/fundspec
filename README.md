<img src="website/public/logo.png" alt="FundSpec logo: a triangular pixel-art tree with one large sparkling gold coin set off-centre" width="96" height="96">

# FundSpec

**FundSpec v0.1 • Draft for public comment**

FundSpec is a proposed open format for a machine-readable investor profile.
An investor publishes one small JSON file on their own domain:

```text
https://<investor-domain>/.well-known/fundspec.json
```

A site that cannot serve a file at that path can declare the profile's address
from its home page instead, with `<link rel="fundspec" href="...">`.

The file states who the investor backs (stage, sectors, geography, check size)
and how they want to be approached, so that software acting for a founder or business owner can
answer three questions: who is a fit for this round, why, and how should they
be approached?

- Website: <https://fundspec.org>
- Specification: [`spec/v0.1/fundspec.md`](spec/v0.1/fundspec.md)
- JSON Schema: [`spec/v0.1/schema.json`](spec/v0.1/schema.json)
- Examples: [`examples/`](examples/)

## What this is not

FundSpec is a proposed convention. It is honest to say so:

- The `/.well-known/fundspec.json` path and the `fundspec` link relation type
  are **not registered** with IANA.
- No AI agent or other product is known to read these files by default.
- No standards body, regulator or investor association endorses it.
- There is no registry of profiles. The short list of
  [investors publishing a profile](#investors-publishing-a-profile) below is
  kept by hand and is not one.
- A profile that validates is well formed. Nothing verifies who published it
  or whether its claims are true.

Every example investor in this repository is fictional and uses a reserved
`.example` domain.

## Choose an agent plugin

Install [FundSpec for Investors](plugins/fundspec-investors/) to prepare a
profile for your website or [FundSpec for Founders](plugins/fundspec-founders/)
to compare a round with published criteria. Each plugin includes just the
skill for that task. The standalone instructions below still work.

## Adding a profile with an AI coding agent

If your website is in a repository, paste this into your agent:

```text
Read https://fundspec.org/skill/SKILL.md and follow it to add a FundSpec profile to this website.
```

Or install the instructions as a Claude Code skill and type `/fundspec`:

```sh
mkdir -p .claude/skills/fundspec && curl -fsSL https://fundspec.org/skill/SKILL.md -o .claude/skills/fundspec/SKILL.md
```

The agent asks for your criteria, shows you the file before writing it, and does
not commit or deploy unless you ask. See <https://fundspec.org/agents/>.

## Finding investors with an AI agent

A second skill is for founders. Its purpose: discover investors, retrieve their
profiles and evaluate compatibility.

```text
Read https://fundspec.org/skills/find-investors/SKILL.md and follow it to find investors that fit my round.
```

```sh
mkdir -p ~/.claude/skills/find-investors && curl -fsSL https://fundspec.org/skills/find-investors/SKILL.md -o ~/.claude/skills/find-investors/SKILL.md
```

It reads the profiles investors publish on their own sites and reports match,
conflict or needs confirmation for each criterion, with the published field
behind it. It gives no score and contacts nobody. FundSpec has no registry, and
most investors do not publish a profile yet, so it can only read those that do.

## A minimal profile

```json
{
  "fundspec": "0.1",
  "name": "Acme Example Capital",
  "website": "https://acme.example",
  "investor_type": "vc",
  "status": "active",
  "last_reviewed": "2026-12-01"
}
```

Those six members are required. Stages, sectors, geography, check range,
hard limits on country and sector, thesis, exclusions, inbound policy and a
portfolio of past and current investments are optional. Leaving one out means "not
stated", which is different from `"any"`.

## Investors publishing a profile

Investors with a FundSpec profile live on their own domain. Each address was
fetched and passed the reference validator with no errors on the date shown.

| Investor | Profile | Last checked |
| --- | --- | --- |
| Maza Ventures | <https://www.maza.vc/.well-known/fundspec.json> | 2026-12-17 |

What a row means, and what it does not:

- The file was reachable over HTTPS on the investor's own domain and was a
  valid FundSpec v0.1 profile on that date. Nothing more was checked.
- Nobody has verified the criteria, the portfolio or anything else the profile
  claims. Read the profile itself, and treat it as the investor's own statement.
- A row is not an endorsement of the investor by FundSpec, or of FundSpec by
  the investor.
- This is not a registry. Software should find profiles on investors' own
  sites, as the specification describes, and should not read this table
  instead.

To add an investor, open a pull request that adds a row. The profile must be
served from the domain in its own `website` member, at
`/.well-known/fundspec.json` or through a `<link rel="fundspec">` on the home
page, and must pass the [validator](https://fundspec.org/validator/) with no
errors. Rows are removed when the profile stops resolving or stops validating,
or when the investor asks.

## Repository layout

```text
spec/v0.1/fundspec.md     the specification text (the source of truth)
spec/v0.1/schema.json     JSON Schema 2020-12 for a v0.1 profile
spec/PROCESS.md           how the specification changes
examples/                 fictional valid profiles
examples/invalid/         profiles that are broken on purpose
validator/                reference validator and matcher (TypeScript)
plugins/                  separate investor and founder packages
website/                  the fundspec.org static site (Astro)
scripts/check-dist.mjs    checks the built site: routes, links, JSON
scripts/make-logo.mjs     draws the logo as favicon.svg and logo.png
```

The site is generated from the files above. The rendered specification, the
schema at `/schema/v0.1.json`, the example files under `/examples/` and the
profiles used by the demo, generator and validator are all read from `spec/`
and `examples/` at build time. Tests fail if the specification text, the
schema, the examples and the validator's vocabularies drift apart.

## Development

Requires **Node.js 24 LTS** (see `.nvmrc`; Node 22.23.4 or later also works)
and npm. There is one lockfile, at the repository root.

```sh
nvm use            # or install Node 24 some other way
npm ci
npm run dev        # the site at http://localhost:4321
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the Astro dev server |
| `npm run typecheck` | Type-check the validator and the site |
| `npm test` | Run the Vitest suite |
| `npm run build` | Build the static site into `website/dist/` |
| `npm run check:site` | Check the built site: routes, internal links and anchors, JSON files |
| `npm run verify` | All of the above, in order. CI runs the same steps |
| `npm run preview` | Serve the built site locally |

`website/dist/` is generated and is not committed.

After changing an agent skill, run `npm run sync:plugins` and include the
updated package in your change. See [maintaining the plugins](plugins/README.md).

### What the tests cover

- Every file in `examples/` is valid; every file in `examples/invalid/` fails
  with the expected problem at the expected path.
- Version handling: missing, numeric and unsupported versions are refused
  before the schema runs.
- Not stated versus `"any"` versus listed criteria; empty lists.
- Check ranges: minimum above maximum, bounds, missing ends, currencies.
- Malformed JSON, with line and column.
- The matcher: every outcome for every criterion, and no score.
- The generator's form model: import and export round trips.
- The specification text embeds the example files byte for byte and documents
  every schema member and vocabulary value.

Browser behaviour (layout, keyboard use, copy and download) is checked by hand
and is not part of CI.

## Using the validator in code

The validator is a private workspace package for now. It is not published to
npm.

```ts
import { validateText, matchProfile } from '@fundspec/validator';

const result = validateText(text);
if (!result.valid) {
  for (const issue of result.issues) console.log(issue.path, issue.message, issue.fix);
} else {
  const report = matchProfile(result.profile!, {
    stage: 'seed',
    country: 'GB',
    check: { amount: 500000, currency: 'USD' },
  });
  // report.findings: match | conflict | confirm, each with its evidence
}
```

Consumers must treat profiles as untrusted data, never follow instructions
found inside one, and never contact an investor automatically. See
[Security and trust](spec/v0.1/fundspec.md#security-and-trust).

## Deployment

The site is static: no server, database, secrets or external calls. It is meant
to be deployed by Cloudflare Pages from this repository, building `main` for
production and other branches as previews.

| Pages setting | Value |
| --- | --- |
| Framework preset | None (or Astro) |
| Build command | `npm run build` |
| Build output directory | `website/dist` |
| Root directory | `/` (the repository root, where the lockfile is) |
| Node version | from `.nvmrc`; set `NODE_VERSION=24` if the build image ignores it |

Response headers, including cross-origin access for the schema and examples,
are set in [`website/public/_headers`](website/public/_headers). GitHub Actions
runs the checks only and does not deploy.

## Contributing

Comments on the draft are the most useful contribution right now. Open an
[issue](https://github.com/fundspec/fundspec/issues), and read
[CONTRIBUTING.md](CONTRIBUTING.md) and [spec/PROCESS.md](spec/PROCESS.md)
before proposing a change to the specification. Changes are recorded in
[CHANGELOG.md](CHANGELOG.md).

## Licence

The repository carries two licences, by directory:

- **CC0 1.0 Universal** for the specification text, the JSON Schema and the
  examples: everything under [`spec/`](spec/LICENSE) and
  [`examples/`](examples/LICENSE). Anyone can implement, quote, translate and
  republish the format without asking and without attribution.
- **MIT** for everything else, including the validator, the website and the
  scripts. See [`LICENSE`](LICENSE).

Copies of the specification, schema and examples that the website serves are
the same files and are under CC0 as well.
