# Changelog

Changes to the FundSpec specification, schema, validator and website. The
specification's own version is the string in a profile's `fundspec` member; the
repository does not publish releases yet.

## Unreleased

### Specification

- First draft: **FundSpec v0.1, draft for public comment**
  (`spec/v0.1/fundspec.md`).
- Profile document with six required members (`fundspec`, `name`, `website`,
  `investor_type`, `status`, `last_reviewed`) and nine optional ones
  (`$schema`, `stages`, `sectors`, `geography`, `check`, `thesis`,
  `exclusions`, `inbound`, `extensions`).
- Criteria distinguish *not stated* (member absent), *unrestricted* (`"any"`)
  and *listed* (a non-empty list). Empty lists are invalid.
- `check` is the size of one initial investment in whole ISO 4217 currency
  units, with inclusive bounds. It is not the size of a round.
- Discovery at `https://<investor-domain>/.well-known/fundspec.json`, with rules
  for media type, redirects, a 65,536-byte limit, caching and cross-origin
  access. The path is not registered with IANA.
- Link discovery: a site that cannot serve a file at the well-known path can
  declare the profile's URL from the page at its `website` with
  `<link rel="fundspec">` or a `Link` header. The profile's `website` must
  name the declaring page, the well-known path takes precedence, and the
  relation type is not registered with IANA.
- Semantic rules S1 to S4, which JSON Schema cannot express.
- Processing rules for unsupported versions, unknown members, stale profiles,
  conflicting data and currency differences.
- Scope covers any business seeking capital, not only startups: "founder"
  is defined to include the owner or management of an established business.
- `investor_type` gains `private-equity`, `growth-equity`, `private-credit`,
  `search-fund`, `holding-company`, `venture-studio` and `sovereign-fund`.
- `stages` gains `established`, for businesses that do not raise venture
  rounds.
- The recommended sector list grows from 23 to 45 slugs.
- New optional criterion `deal_types`: `"any"` or a list from `minority`,
  `majority`, `buyout`, `debt` and `secondary`.
- New optional member `revenue`: an inclusive range for the annual revenue
  of the companies backed, shaped like `check`. Rule S1 now covers both.
- New optional criterion `business_models`: `"any"` or a list from `b2b`,
  `b2c`, `b2b2c`, `b2g` and `marketplace`.
- New optional member `ebitda`: an inclusive range for the annual EBITDA of
  the companies backed. Unlike the other ranges it may be negative. Rule S1
  covers it.
- New optional member `portfolio`: a non-empty list of up to 200 companies
  the investor says it has backed. Each entry has a `name` and a `status`
  (`active`: a stake is held today; `past`: it no longer is) and may have
  `website`, `sectors`, `stage`, `country` and `year`. It is a record, not a
  criterion: consumers must not report a match or a conflict from it, must
  not treat a missing similar investment as a conflict, and must not call a
  listed investment verified. New rule S5: a `year` must not be in the
  future. Rule S3 now covers the `website` of an entry.
- New optional member `restrictions`: hard limits the investor states it
  cannot go outside, such as a mandate from its own investors, kept apart
  from the focus in `sectors` and `geography`. `restrictions.geography` and
  `restrictions.sectors` are each `"none"` (the investor states it has no
  hard limit) or an object with `only`, `never` or both; `notes` is plain
  text. Geography is where the company is headquartered and must not be used
  for, or read as, a limit on any person's nationality. Consumers report a
  company a restriction excludes as a conflict, apart from a conflict with
  the focus, and as the investor's own statement. New rule S6: a value in
  `only` must not also be covered by `never`. `"any"` now means any value the
  restrictions allow.
- Six recommended sector slugs added so that restrictions can be compared:
  `adult-content`, `alcohol`, `cannabis`, `gambling`, `tobacco`, `weapons`.
- New non-normative section, Creating a profile, pointing to the agent
  skill, the generator and the validator.
- Several funds at one firm are explicitly deferred.

### Schema

- JSON Schema 2020-12 for v0.1 at `spec/v0.1/schema.json`, published at
  `https://fundspec.org/schema/v0.1.json`.

### Tooling

- Reference validator (`validator/`): parse, version, schema (Ajv 2020 with
  formats) and semantic stages, with a JSON Pointer, a readable path and a
  suggested fix for every problem.
- Reference matcher: compares a founder's round with one profile and reports
  match, conflict or confirm per criterion, with the published fields each
  finding rests on. It produces no score.
- Discovery helpers: find a declared profile in HTML or `Link` headers and
  check that it names the declaring page. They make no network requests.
- Fictional examples (`examples/`) and deliberately broken ones
  (`examples/invalid/`).
- The matcher reports a stated restriction as its own finding, marked
  `binding`, and sets `ruledOut` on the report when one of them is a
  conflict. Nothing is reported for a restriction the profile does not
  state.

### Website

- fundspec.org as a static Astro site: home page with a matching demo,
  rendered specification, examples, generator and validator. Replaces the
  placeholder `website/public/index.html`.
- The generator and demo read `1,5m` as 1,500,000 and preserve grouped
  whole amounts such as `250,000`. Ambiguous amounts prompt a correction.

### Website, for agents

- Separate investor and founder plugins package the existing skills for
  independent installation. The Agents page keeps both standalone downloads.

- A second agent skill, `find-investors`, at
  `/skills/find-investors/SKILL.md`: discover investors, retrieve their
  profiles and evaluate compatibility. It restates the consumer rules of the
  specification for an agent. The publishing skill is also served at
  `/skills/fundspec/SKILL.md`.

- An agent skill at `/skill/SKILL.md`, in the Agent Skills format, that has an
  AI coding agent add a profile to an investor's website, and a page at
  `/agents/` explaining how to use or install it.

- Every HTML page has a Markdown version at the same address with `index.md`
  appended, built from the same sources, and names it with
  `rel="alternate" type="text/markdown"`.
- Pages, the schema and the examples point to `/llms.txt` with
  `rel="describedby"`.
- `/llms.txt` follows the structure of the llms.txt proposal and links to
  Markdown and JSON, not HTML.

### Repository

- The README lists investors who publish a profile. A row needs a profile that
  is live on the investor's own domain and passes the validator, and carries
  the date it was checked. The list is kept by hand and is not a registry.

### Licensing

- The specification, schema and examples (`spec/`, `examples/`) are released
  under CC0 1.0 Universal. Everything else is released under the MIT licence.
