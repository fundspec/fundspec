# FundSpec v0.1

- **Status:** Draft for public comment
- **Version:** 0.1
- **Schema:** <https://fundspec.org/schema/v0.1.json>
- **Discussion:** <https://github.com/fundspec/fundspec/issues>

FundSpec lets an investor publish a machine-readable profile of who they invest in, at a predictable address on their own domain, so that software acting for a founder or business owner can work out whether the investor is a plausible fit for a round and how the investor wants to be approached.

## Status of this document

This is a proposed convention, published for comment. It may change in incompatible ways before version 1.0.

- The well-known path and the link relation type used here are **not registered** with IANA, under RFC 8615 and RFC 8288 respectively. Registration may be sought once the format is stable.
- No AI agent, search engine or other product is known to consume these profiles by default. Publishing one does not make an investor discoverable anywhere in particular.
- FundSpec is not endorsed by any standards body, regulator or investor association.
- There is no registry of profiles. This document defines a file format and where to put it, nothing more.

Comments and proposed changes are welcome in the [issue tracker](https://github.com/fundspec/fundspec/issues). The process for changing this document is described in [spec/PROCESS.md](https://github.com/fundspec/fundspec/blob/main/spec/PROCESS.md).

## Introduction

Founders and business owners increasingly ask software to help answer three questions: which investors fit this round, why, and how should each be approached? Today that software has to infer the answers from marketing pages, portfolio lists and third-party databases, all of which are incomplete and frequently out of date.

A FundSpec profile is the investor's own statement of its criteria, in a form that does not need to be inferred.

### Goals

- An investor can create, validate and publish a profile in a few minutes, by hand, with no account and no software to install.
- A consumer can decide whether a published criterion covers a given round, rules it out, or leaves the question open, and can point to the exact field that supports that decision.
- The format says clearly when something is *not stated*, so that silence is never mistaken for a yes or a no.

### Non-goals

- Verifying who published a profile or whether its claims are true.
- Ranking investors, scoring fit or predicting outcomes.
- Describing portfolio companies, fund performance, team members or legal terms.
- Carrying anything addressed to the reader as an instruction. A profile is data.

## Conformance

The key words "MUST", "MUST NOT", "REQUIRED", "SHALL", "SHALL NOT", "SHOULD", "SHOULD NOT", "RECOMMENDED", "NOT RECOMMENDED", "MAY" and "OPTIONAL" in this document are to be interpreted as described in BCP 14 (RFC 2119 and RFC 8174) when, and only when, they appear in all capitals.

Everything in this document is normative except the sections titled Introduction, Examples, Creating a profile and Deferred to later versions, and any text marked as a note.

A **profile** conforms to this version if it satisfies every requirement placed on profiles here, including the [JSON Schema](https://fundspec.org/schema/v0.1.json) and the [semantic rules](#semantic-rules). Where the schema and this document disagree, this document governs and the disagreement is a defect to be reported.

A **publisher** or **consumer** conforms if it satisfies every requirement placed on its role.

## Definitions

- **Investor:** A person or organisation that invests in or acquires businesses and is described by a profile. Venture capital firms, angels, private equity firms, family offices and lenders are all investors here.
- **Company:** Any business seeking capital, from a startup that has not yet launched to an established business considering a sale.
- **Founder:** Whoever is seeking capital for a company: a startup's founder, or the owner or management of an established business. The word is used throughout for brevity.
- **Profile:** A JSON document describing one investor, in the format defined here.
- **Publisher:** Whoever controls the investor's website and publishes the profile for it.
- **Consumer:** Software that retrieves a profile and acts on it. An AI agent working for a founder is a consumer. So is a validator.
- **Criterion:** A member of a profile that limits which companies the investor backs: `stages`, `sectors`, `geography`, `business_models`, `deal_types`, `check`, `revenue`, `ebitda` or `exclusions`.
- **Round:** A single financing of a company, usually made up of checks from several investors. A transaction in which one investor buys all or most of a company is a round with one check.
- **Check:** The amount one investor puts into one round. A check is not the size of the round.
- **Restriction:** A hard limit the investor states it cannot go outside, such as a mandate set by its own investors. Restrictions are published in `restrictions`, apart from the criteria that describe the investor's focus.
- **Not stated:** The profile says nothing about a criterion, because the member is absent.
- **Unrestricted:** The profile says explicitly that a criterion places no limit, with the value `"any"`.

## Discovery

### Location

A publisher SHOULD serve the profile at the path `/.well-known/fundspec.json` on the investor's own host:

```text
https://<investor-domain>/.well-known/fundspec.json
```

The host SHOULD be the host named in the profile's [`website`](#website) member. A consumer that knows only an investor's website derives the well-known URL by replacing the path, query and fragment of that website's URL with `/.well-known/fundspec.json`.

A publisher whose hosting cannot serve a file at that path MAY use [link discovery](#link-discovery) instead. A publisher MUST use one of the two, and SHOULD NOT use both.

A profile at the well-known path describes one investor per host. See [Deferred to later versions](#deferred-to-later-versions) for firms with several funds.

### Link discovery

Some hosting services do not let a site owner place a file at a chosen path. A publisher in that position MAY store the profile at any HTTPS URL, on any host, and declare that URL from the investor's website with the link relation type `fundspec`.

The declaration is either a `link` element in the `head` of the HTML page at the investor's website:

```html
<link rel="fundspec" type="application/json" href="https://files.example/acme/fundspec.json">
```

or a `Link` header field (RFC 8288) on the response for that page:

```text
Link: <https://files.example/acme/fundspec.json>; rel="fundspec"
```

The page that carries the declaration is the **declaring page**.

- The declaring page MUST be the page at the URL given in the profile's [`website`](#website) member. Two URLs name the same page when their schemes, hosts and paths are equal, comparing hosts without regard to case and ignoring one trailing `/` on the path.
- The declared URL MUST be an `https` URL after it is resolved against the URL of the declaring page.
- The `link` element MUST be present in the HTML as served. A consumer is not required to execute scripts to find it.
- A publisher MUST NOT declare more than one profile on a page.
- The relation type is matched without regard to case, as one of the space-separated values of `rel`.

A consumer that supports link discovery proceeds as follows:

1. Request the well-known URL. If it yields a profile, use that profile and stop. A profile at the well-known path takes precedence over any declaration.
2. If, and only if, the well-known URL answers `404` or `410`, retrieve the investor's website URL and look for a declaration, first in the `Link` header fields and then in the `link` elements of the document's `head`.
3. If exactly one distinct URL is declared, retrieve it. Everything in this section about transport, redirects, size, caching and cross-origin access applies to that URL as it does to the well-known URL.
4. Compare the profile's `website` member with the URL of the declaring page. If they do not name the same page, the consumer MUST discard the profile and treat the investor as having [no profile](#unavailable-profiles).

A consumer MUST NOT fall back to link discovery when the well-known URL is temporarily unavailable, and MUST treat a page that declares more than one distinct URL as declaring none.

Link discovery describes one investor per website URL, so investors whose websites are different pages on one shared host can each publish a profile. The file's own host plays no part in identifying the investor: only the declaring page does.

> Note: a consumer that does not support link discovery sees such an investor as having no profile. That is safe, but it is why the well-known path remains the recommended location.

### Transport and media type

- A publisher MUST serve the profile over HTTPS. A consumer MUST NOT retrieve a profile over plain HTTP and MUST NOT accept a certificate it would not accept for any other request.
- A publisher MUST serve the profile with status `200` and the media type `application/json`. A consumer SHOULD accept any media type whose structured syntax is JSON and MUST NOT treat a response of any other type, such as an HTML error page, as a profile.
- The profile MUST be encoded as UTF-8. A consumer MUST ignore a leading byte order mark.
- A publisher MUST NOT require cookies, credentials, a particular `User-Agent` or script execution to retrieve the profile.

### Redirects

A publisher MAY redirect the well-known URL, for example from an apex domain to `www`. A consumer:

- SHOULD follow up to three redirects and MUST NOT follow more than five;
- MUST NOT follow a redirect to a URL that is not HTTPS;
- MUST treat the host it *first* requested as the host that published the profile. A redirect to another host does not transfer that role. Under [link discovery](#link-discovery) the same holds for the declaring page: the URL first requested is the one compared with `website`.

### Size

A profile MUST NOT exceed 65,536 bytes. A consumer SHOULD stop reading after 65,536 bytes and treat a longer response as [unavailable](#unavailable-profiles).

### Caching

- A publisher SHOULD send a `Cache-Control` header with a `max-age` of no more than 86,400 seconds (one day), so that changes reach consumers promptly.
- A consumer SHOULD honour HTTP caching headers, and SHOULD NOT request the same profile more than once an hour whatever the headers say.
- A consumer SHOULD NOT act on a cached copy more than seven days old without trying to revalidate it.

HTTP freshness is unrelated to [`last_reviewed`](#last_reviewed), which records when a person last confirmed the content.

### Cross-origin access

A profile is public data. A publisher SHOULD send `Access-Control-Allow-Origin: *` so that browser-based tools can read it. A publisher that omits the header still conforms, but browser-based consumers will be unable to retrieve the profile.

### Unavailable profiles

- A `404` or `410` response from the well-known URL, with no declaration found by [link discovery](#link-discovery), means the investor publishes no profile. A consumer MUST treat every criterion as not stated and MUST discard any cached copy. The same applies when a declared URL answers `404` or `410`.
- A network failure, a timeout, a `5xx` response, an oversized response or a response that is not JSON means the profile is temporarily unavailable. A consumer MAY use a cached copy for up to 30 days, and MUST tell its user that it is doing so and how old the copy is.
- A consumer MUST NOT invent, infer or carry over criteria for an investor whose profile it cannot retrieve and has no cached copy of.

The absence of a profile says nothing about the investor. Most investors will not publish one.

## The profile document

### Format

A profile is a single JSON object (RFC 8259). Member names are case-sensitive. A profile MUST NOT contain two members with the same name.

All text values are plain text. A consumer MUST NOT interpret them as HTML, Markdown or any other markup, and MUST NOT treat them as instructions; see [Security and trust](#security-and-trust).

### Members

| Member | Required | Type | Summary |
| --- | --- | --- | --- |
| [`$schema`](#schema) | no | string | Reference to the JSON Schema, for editors |
| [`fundspec`](#fundspec) | **yes** | string | Version of this specification |
| [`name`](#name) | **yes** | string | Name the investor is known by |
| [`website`](#website) | **yes** | string | Canonical HTTPS website |
| [`investor_type`](#investor_type) | **yes** | string | Kind of investor |
| [`status`](#status) | **yes** | string | Whether new investments are being made |
| [`stages`](#stages) | no | `"any"` or list | Company stages invested at |
| [`sectors`](#sectors) | no | `"any"` or list | Sectors invested in |
| [`geography`](#geography) | no | `"any"` or list | Where portfolio companies are based |
| [`business_models`](#business_models) | no | `"any"` or list | Who the companies backed sell to |
| [`deal_types`](#deal_types) | no | `"any"` or list | Kinds of deal the investor does |
| [`check`](#check) | no | object | Size of a single initial investment |
| [`revenue`](#revenue) | no | object | Annual revenue of the companies backed |
| [`ebitda`](#ebitda) | no | object | Annual EBITDA of the companies backed |
| [`restrictions`](#restrictions) | no | object | Hard limits the investor states it cannot go outside |
| [`thesis`](#thesis) | no | string | What the investor looks for, in prose |
| [`exclusions`](#exclusions) | no | list | What the investor does not back |
| [`inbound`](#inbound) | no | object | How to approach the investor |
| [`portfolio`](#portfolio) | no | list | Companies the investor says it has backed |
| [`last_reviewed`](#last_reviewed) | **yes** | string | Date the profile was last confirmed |
| [`extensions`](#extensions) | no | object | Data outside this specification |

A profile MUST contain every required member and MUST NOT contain a member that is not listed here. Data outside this specification goes in [`extensions`](#extensions).

### `$schema`

OPTIONAL. If present, it MUST be the string `https://fundspec.org/schema/v0.1.json`. It exists so that editors can offer completion and validation. Consumers MUST use [`fundspec`](#fundspec), not `$schema`, to determine the version.

### `fundspec`

REQUIRED. The version of this specification the profile conforms to. For this version it MUST be the string `"0.1"`. It is a string, not a number: `0.1` without quotes is invalid.

### `name`

REQUIRED. The name the investor is known by, 1 to 200 characters.

### `website`

REQUIRED. The investor's canonical website: an absolute `https` URL of at most 2,048 characters, with no user information, query or fragment. A path is permitted, for example for a corporate venture arm at `https://company.example/ventures`.

For a profile at the well-known path, the host of `website` SHOULD equal the host the profile is published on. See [Conflicting data](#conflicting-data) for what a consumer does when it does not. For a profile found by [link discovery](#link-discovery), `website` MUST name the declaring page.

### `investor_type`

REQUIRED. One value from the [investor types](#investor-types) vocabulary.

### `status`

REQUIRED. One value from the [status](#status-values) vocabulary, saying whether the investor is making new investments. See [Closed and paused investors](#closed-and-paused-investors).

### `stages`

OPTIONAL. Either `"any"` or a non-empty list of distinct values from the [stages](#stage-values) vocabulary. It describes the stage of the round at which the investor makes its *initial* investment in a company. It says nothing about follow-on investments. An investor that backs or buys mature businesses, as many private equity firms and family offices do, uses `established`.

### `sectors`

OPTIONAL. Either `"any"` or a non-empty list of up to 50 distinct [sector slugs](#sector-slugs).

### `geography`

OPTIONAL. Either `"any"` or a non-empty list of distinct [geography codes](#geography-codes). It describes where the companies the investor backs are headquartered. It does not describe where the investor is located.

### `business_models`

OPTIONAL. Either `"any"` or a non-empty list of distinct values from the [business models](#business-models) vocabulary. It describes who the companies the investor backs sell to. It is separate from [`sectors`](#sectors): a sector says what a company does, a business model says who pays for it.

### `deal_types`

OPTIONAL. Either `"any"` or a non-empty list of distinct values from the [deal types](#deal-types) vocabulary. It describes the kinds of deal the investor does: whether it takes a minority stake, a controlling one, buys the whole company, lends, or buys existing shares.

### `check`

OPTIONAL. An object describing the size of a single initial investment by this investor.

| Member | Required | Type | Meaning |
| --- | --- | --- | --- |
| `currency` | **yes** | string | ISO 4217 alphabetic code, in capitals |
| `min` | no | integer | Smallest initial check, inclusive |
| `max` | no | integer | Largest initial check, inclusive |

At least one of `min` and `max` MUST be present. See [Check range](#check-range) for units and interpretation.

### `revenue`

OPTIONAL. An object describing the annual revenue of the companies the investor backs.

| Member | Required | Type | Meaning |
| --- | --- | --- | --- |
| `currency` | **yes** | string | ISO 4217 alphabetic code, in capitals |
| `min` | no | integer | Smallest annual revenue, inclusive |
| `max` | no | integer | Largest annual revenue, inclusive |

At least one of `min` and `max` MUST be present. See [Revenue range](#revenue-range) for units and interpretation.

### `ebitda`

OPTIONAL. An object describing the annual EBITDA (earnings before interest, taxes, depreciation and amortisation) of the companies the investor backs.

| Member | Required | Type | Meaning |
| --- | --- | --- | --- |
| `currency` | **yes** | string | ISO 4217 alphabetic code, in capitals |
| `min` | no | integer | Smallest annual EBITDA, inclusive |
| `max` | no | integer | Largest annual EBITDA, inclusive |

At least one of `min` and `max` MUST be present. See [EBITDA range](#ebitda-range) for units and interpretation.

### `restrictions`

OPTIONAL. An object stating hard limits: investments the investor states it cannot make, whatever the merits of the company. A limit set on a fund by its own investors is the usual case. `restrictions` is separate from `sectors` and `geography`, which describe what the investor focuses on. See [Focus and restrictions](#focus-and-restrictions).

| Member | Required | Type | Meaning |
| --- | --- | --- | --- |
| `geography` | no | `"none"` or object | Limits on where a company is headquartered |
| `sectors` | no | `"none"` or object | Limits on the sectors a company is in |
| `notes` | no | string | Plain text about the restrictions, 1 to 500 characters, such as who set them |

At least one member MUST be present. `geography` and `sectors` are each either the string `"none"`, which states that the investor has no hard limit of that kind, or an object with at least one of:

| Member | Type | Meaning |
| --- | --- | --- |
| `only` | list | The investor states it cannot invest outside these values |
| `never` | list | The investor states it cannot invest in these values |

Each list is non-empty and holds distinct values. For `geography` the values are [geography codes](#geography-codes), up to 300 in a list, and they describe where a company is headquartered, as [`geography`](#geography) does. For `sectors` they are [sector slugs](#sector-slugs), up to 50 in a list. When both lists are present, `never` takes values away from `only`: `{ "only": ["150"], "never": ["GB"] }` is Europe without the United Kingdom.

A geography restriction describes companies. A publisher MUST NOT use it, or `notes`, to state a limit on the nationality, origin or residence of founders or of any other person, and a consumer MUST NOT read it as one.

`notes` is written for people. A consumer MAY show it, MUST attribute it to the investor, and MUST NOT derive a match or a conflict from it alone.

### `thesis`

OPTIONAL. A plain-text statement of what the investor looks for, 1 to 2,000 characters. It is written for people. A consumer MAY show it or summarise it, MUST attribute it to the investor, and MUST NOT derive a match or a conflict from it alone.

### `exclusions`

OPTIONAL. A list of up to 50 distinct plain-text descriptions, each 1 to 200 characters, of what the investor does not invest in. An empty list states that the investor has no exclusions. An absent member means exclusions are not stated.

### `inbound`

OPTIONAL. An object describing how the investor wants to be approached.

| Member | Required | Type | Meaning |
| --- | --- | --- | --- |
| `policy` | **yes** | string | One value from the [inbound policies](#inbound-policies) vocabulary |
| `apply_url` | no | string | Absolute `https` URL of the page or form where founders should apply or get in touch |
| `notes` | no | string | Plain-text guidance on approaching the investor, 1 to 500 characters |

### `portfolio`

OPTIONAL. A non-empty list of up to 200 objects, each describing one company the investor says it has invested in.

| Member | Required | Type | Meaning |
| --- | --- | --- | --- |
| `name` | **yes** | string | The name the company is known by, 1 to 200 characters |
| `website` | no | string | The company's website: an absolute `https` URL of at most 2,048 characters |
| `status` | **yes** | string | One value from the [portfolio status](#portfolio-status-values) vocabulary: whether the investor holds a stake today |
| `sectors` | no | list | 1 to 10 distinct [sector slugs](#sector-slugs) describing the company |
| `stage` | no | string | One value from the [stages](#stage-values) vocabulary: the company's stage when the investor first invested |
| `country` | no | string | ISO 3166-1 alpha-2 code of the country the company is headquartered in |
| `year` | no | integer | The calendar year of the investor's first investment in the company, from 1900 to 2100 |

An entry MUST NOT contain any other member. See [Portfolio](#portfolio-1) for what the list means and [Using a portfolio](#using-a-portfolio) for what a consumer may do with it.

### `last_reviewed`

REQUIRED. The date on which the investor last confirmed that the profile is accurate, as an ISO 8601 calendar date in the form `YYYY-MM-DD`. It MUST be a real date and MUST NOT be in the future. A publisher SHOULD update it whenever the profile is reviewed, even if nothing else changes.

### `extensions`

OPTIONAL. See [Extensions](#extensions-1).

## Criteria semantics

### Not stated, unrestricted and listed

Each of `stages`, `sectors`, `geography`, `business_models` and `deal_types` is in exactly one of three states:

| The member is | It means | A consumer concludes |
| --- | --- | --- |
| absent | **Not stated.** The investor has not said. | Nothing. The question needs confirmation. |
| `"any"` | **Unrestricted.** The investor says this criterion places no limit. | Every value is covered. |
| a non-empty list | **Listed.** The investor backs these values. | Listed values are covered; others are not. |

An empty list is invalid, because it could be read as either "nothing" or "no restriction".

A consumer MUST NOT treat a criterion that is not stated as unrestricted, and MUST NOT treat it as a conflict.

For `exclusions`, an absent member means not stated and an empty list means the investor states it has none.

### Focus and restrictions

`sectors` and `geography` state the investor's **focus**: what it looks for. A listed criterion does not say how firm the list is. One investor will never look outside it, and another will for the right company.

[`restrictions`](#restrictions) states **hard limits**: what the investor says it cannot do. It lets a founder rule an investor out, or learn that being outside the investor's focus is not the end of the question.

Each of `restrictions.geography` and `restrictions.sectors` is in exactly one of three states:

| The member is | It means | A consumer concludes |
| --- | --- | --- |
| absent | **Not stated.** The investor has not said whether it has a hard limit. | Nothing. A listed focus may or may not be firm. |
| `"none"` | **No hard limit.** The investor states that it has none of this kind. | A company outside the focus is not ruled out. |
| an object | **Restricted.** The investor states the limits in `only`, `never` or both. | A company the limits exclude is ruled out. |

A company is **excluded by a restriction** when a value that describes it is covered by `never`, or when `only` is present and does not cover it. For geography the value is the country the company is headquartered in, and a region code covers every country in the region. For sectors, a company in several sectors is excluded by `never` when any one of them is listed.

Restrictions and focus are read together, and the restriction governs:

- `"any"` in `sectors` or `geography` means any value the restrictions allow. `"geography": "any"` with `"never": ["PK"]` reads as anywhere except Pakistan.
- A restriction does not widen the focus. A company that the restrictions allow and the focus does not cover is still outside the focus.
- An absent `restrictions` member, or an absent member inside it, MUST NOT be read as `"none"`.

`exclusions` remains the place for anything that cannot be written as a country, a region or a sector slug. It is free text and is never compared mechanically.

### Check range

- Amounts are whole units of `currency`: `250000` with `"currency": "USD"` means two hundred and fifty thousand US dollars. Amounts are never in thousands, millions or minor units such as cents.
- Amounts MUST be JSON integers from 0 to 9,007,199,254,740,991. `max` MUST be at least 1.
- Both bounds are **inclusive**. A check equal to `min` or to `max` is within the range.
- `min` MUST NOT be greater than `max`. They MAY be equal.
- If only one bound is present, the other is not stated. It is not zero and it is not unlimited.
- The range describes a **single initial check** from this investor. It is not the size of the round, the investor's total commitment over the life of the company, or the size of the fund. A consumer MUST NOT compare it with a round size.

### Revenue range

- `revenue` describes the company's **annual revenue**: its sales over its last completed financial year or its most recent twelve months. It is not profit, earnings, valuation or the amount being raised.
- Amounts follow the same rules as [`check`](#check-range): whole units of `currency`, JSON integers from 0 to 9,007,199,254,740,991, inclusive bounds, and `min` no greater than `max`.
- `min` MAY be 0. A `max` of 0 states that the investor backs only companies with no revenue yet.
- If only one bound is present, the other is not stated.
- A profile with no `revenue` member does not state a revenue criterion. A consumer MUST NOT infer one from `stages`.

### EBITDA range

- `ebitda` describes the company's **annual EBITDA** over the same period as [`revenue`](#revenue-range): its last completed financial year or its most recent twelve months. It is the company's own unadjusted figure. It is not revenue, net profit, cash flow or valuation.
- Amounts are whole units of `currency` and JSON integers from -9,007,199,254,740,991 to 9,007,199,254,740,991. Unlike the other ranges, they MAY be negative, for a company that is making a loss.
- Both bounds are inclusive, and `min` MUST NOT be greater than `max`.
- A `min` of 0 states that the investor backs only companies that at least break even. If only one bound is present, the other is not stated.
- A profile with no `ebitda` member does not state an earnings criterion. A consumer MUST NOT infer one from `stages`, `revenue` or `thesis`.

### Portfolio

`portfolio` is a record of what the investor says it has done. It is not a criterion: it does not say what the investor will back next, and the three states in [Not stated, unrestricted and listed](#not-stated-unrestricted-and-listed) do not apply to it.

- An absent member means the investor has not published a portfolio. It does not mean the investor has made no investments. An empty list is invalid.
- The list MAY be a selection. A company that is not listed has not been ruled out, and a publisher need not list every investment.
- A publisher SHOULD list only investments that are already public, and SHOULD NOT list a company that has asked not to be named.
- `status` describes the investor's holding, not the company. `"active"` means the investor holds a stake today. `"past"` means it no longer does, whether the stake was sold, the company was acquired or listed, or the company closed. `"past"` says nothing about whether the investment succeeded.
- `stage` and `year` describe the investor's **first** investment in the company. `sectors` and `country` describe the company as the publisher understands it.
- Two entries SHOULD NOT name the same company.
- The criteria members state what the investor backs now. A portfolio that includes companies outside them is not an inconsistency: criteria change, and a portfolio is history.

### Closed and paused investors

- `"active"`: the investor is making new investments.
- `"paused"`: the investor is temporarily not making new investments and expects to resume.
- `"closed"`: the investor is no longer making new investments, for example because a fund is fully deployed or has been wound up.

A closed or paused investor SHOULD keep publishing its profile with the status changed, so that consumers holding an older copy learn of the change. It MAY keep its criteria as a record of what it backed, and SHOULD set [`inbound.policy`](#inbound) to `"closed"`.

A consumer MUST NOT present an investor whose status is `"closed"` or `"paused"` as a fit for a round, whatever its other criteria say.

## Vocabularies

Values are case-sensitive. Where a vocabulary is closed, a profile MUST NOT use any other value.

### Investor types

Closed vocabulary for [`investor_type`](#investor_type).

| Value | Meaning |
| --- | --- |
| `vc` | A venture capital firm investing from pooled funds |
| `angel` | An individual investing personal capital |
| `cvc` | The venture arm of an operating company |
| `family-office` | An office investing one family's capital |
| `accelerator` | An accelerator or incubator that invests in its participants |
| `syndicate` | A group of individuals that invests deal by deal |
| `private-equity` | A private equity firm, typically buying controlling stakes in established businesses |
| `growth-equity` | A firm taking minority stakes in established, growing businesses |
| `private-credit` | A lender, such as a private credit or venture debt fund |
| `search-fund` | An individual or small team raising capital to acquire and run one business |
| `holding-company` | A company that buys businesses to own for the long term |
| `venture-studio` | A studio that starts companies and invests in them |
| `sovereign-fund` | A sovereign wealth fund, development bank or other state-backed investor |
| `other` | None of the above |

### Status values

Closed vocabulary for [`status`](#status): `active`, `paused`, `closed`. See [Closed and paused investors](#closed-and-paused-investors).

### Stage values

Closed vocabulary for [`stages`](#stages). A stage names the round the company is raising or, for a business that does not raise venture rounds, says so.

| Value | Meaning |
| --- | --- |
| `pre-seed` | The first outside capital, usually before a product is in market |
| `seed` | A seed round |
| `series-a` | A Series A round |
| `series-b` | A Series B round |
| `series-c` | A Series C round |
| `growth` | A Series D or later private round |
| `established` | An operating business that is not raising in venture rounds, such as a profitable owner-run company seeking growth capital, a lender or a buyer |

### Business models

Closed vocabulary for [`business_models`](#business_models).

| Value | Meaning |
| --- | --- |
| `b2b` | The company sells to other businesses |
| `b2c` | The company sells directly to consumers |
| `b2b2c` | The company reaches consumers through other businesses that distribute or resell its product |
| `b2g` | The company sells to governments or public bodies |
| `marketplace` | The company connects buyers and sellers and earns from the transactions between them |

A company can have more than one business model. A consumer reports a match when any model the founder states is listed.

### Deal types

Closed vocabulary for [`deal_types`](#deal_types).

| Value | Meaning |
| --- | --- |
| `minority` | A stake of less than half of the company, including an ordinary venture round |
| `majority` | A controlling stake, with the existing owners keeping part of the company |
| `buyout` | The purchase of all, or nearly all, of the company |
| `debt` | A loan or other credit, including venture debt |
| `secondary` | The purchase of existing shares from current holders, with no new money going to the company |

An ordinary venture financing, in which new shares are sold to several investors, is `minority`.

### Portfolio status values

| Value | The investor |
| --- | --- |
| `active` | Holds a stake in the company today |
| `past` | No longer holds a stake, for any reason |

These are separate from the [status](#status-values) of the investor itself.

### Sector slugs

Open vocabulary for [`sectors`](#sectors). A slug is 1 to 50 characters of lowercase ASCII letters, digits and single hyphens, matching `^[a-z0-9]+(-[a-z0-9]+)*$`.

A publisher SHOULD use the recommended slugs below where one fits, and MAY use others where none does.

`ai`, `adult-content`, `advertising-marketing`, `alcohol`, `biotech`, `business-services`, `cannabis`, `climate`, `consumer`, `consumer-goods`, `crypto`, `cybersecurity`, `data-infrastructure`, `defense`, `developer-tools`, `e-commerce`, `education`, `energy`, `enterprise-software`, `financial-services`, `fintech`, `food-agriculture`, `future-of-work`, `gambling`, `gaming`, `govtech`, `hardware`, `healthcare`, `hospitality`, `industrial`, `insurance`, `legal`, `logistics`, `marketplaces`, `media`, `medical-devices`, `mobility`, `pharma`, `quantum`, `real-estate`, `retail`, `robotics`, `semiconductors`, `social-impact`, `space`, `sports`, `telecom`, `tobacco`, `travel`, `weapons`, `wellness`

`gaming` is video games and `gambling` is betting and games of chance. `adult-content`, `alcohol`, `cannabis`, `gambling`, `tobacco` and `weapons` are in the list mainly so that [`restrictions`](#restrictions) written by different investors can be compared.

Sectors overlap and companies span several. A consumer comparing a company with a list of slugs:

- MAY report a match when a slug is shared;
- MAY report a conflict only when no slug is shared and every slug on both sides is a recommended one;
- otherwise MUST report that the question needs confirmation, because it cannot know what an unrecognised slug covers.

### Geography codes

Vocabulary for [`geography`](#geography). Each value is one of:

- an **ISO 3166-1 alpha-2** country code in capitals, such as `US`, `GB` or `SG`; or
- one of these **UN M49** region codes, written as three-digit strings:

| Code | Region |
| --- | --- |
| `002` | Africa |
| `019` | Americas |
| `021` | Northern America |
| `419` | Latin America and the Caribbean |
| `142` | Asia |
| `150` | Europe |
| `009` | Oceania |

A region covers every country that UN M49 places in it. Two codes that M49 does not place are assigned as Unicode CLDR assigns them: `TW` to Asia and the user-assigned code `XK` to Europe. No other M49 code, including `001` (World), is permitted: write `"any"` instead.

> **Note:** The United Kingdom is `GB`, not `UK`. Political and economic groupings such as the European Union are not regions in M49 and have no code in this version; list the member countries.

A profile MAY list a country and a region that contains it; this is redundant, not an error. A consumer that meets a two-letter code it does not recognise MUST NOT guess what it means.

### Inbound policies

Closed vocabulary for [`inbound.policy`](#inbound).

| Value | Meaning | A consumer advises the founder to |
| --- | --- | --- |
| `open` | Unsolicited approaches are welcome | Apply through `apply_url` if present, otherwise through the website |
| `warm-intro` | The investor wants to be approached through an introduction | Seek an introduction, and not send a cold pitch |
| `closed` | The investor is not accepting inbound approaches | Not approach the investor |

## Semantic rules

The JSON Schema cannot express every requirement. A profile MUST also satisfy the rules below, and a validator MUST check them separately.

| Rule | Requirement |
| --- | --- |
| S1 | In `check`, in `revenue` and in `ebitda`, if `min` and `max` are both present, `min` MUST NOT be greater than `max`. |
| S2 | `last_reviewed` MUST NOT be later than the current date. A validator SHOULD allow one day of tolerance for time zones. |
| S3 | `website` MUST NOT contain user information, a query or a fragment. `inbound.apply_url` and the `website` of a `portfolio` entry MUST NOT contain user information. |
| S4 | The profile MUST NOT exceed 65,536 bytes as served. |
| S5 | The `year` of a `portfolio` entry MUST NOT be later than the current year. A validator SHOULD allow one day of tolerance for time zones. |
| S6 | In `restrictions.geography` and in `restrictions.sectors`, a value in `only` MUST NOT also be covered by `never`: it must not appear in both lists, and a country or region in `only` must not lie within a region in `never`. |

A validator SHOULD additionally warn, without rejecting the profile, when:

- `last_reviewed` is more than 365 days old;
- a two-letter geography code, in `geography`, in `restrictions` or as the `country` of a `portfolio` entry, is not an assigned ISO 3166-1 code, or a `currency` is not an assigned ISO 4217 code;
- a value listed in `sectors` or `geography` is excluded by `restrictions`, or one of them is `"any"` while `restrictions` has an `only` list for it;
- a value in `restrictions.geography.never` already lies outside `only`;
- two `portfolio` entries have the same `name`;
- `inbound.policy` is `"closed"` and `inbound.apply_url` is present;
- `inbound.policy` is `"open"` and `status` is `"paused"` or `"closed"`.

## Versioning

- Versions have the form `MAJOR.MINOR`. The version is carried in [`fundspec`](#fundspec).
- **Before 1.0, any new version may be incompatible with the one before it.** A consumer supports a `0.x` version only if it implements exactly that version.
- From 1.0 onward, a new minor version will only add optional members and vocabulary values, and a consumer that supports `N.x` will be able to read `N.y` for any `y` by ignoring what it does not recognise. Incompatible changes will require a new major version.
- Editorial corrections that do not change what is valid or what anything means do not change the version. They are recorded in the [change log](https://github.com/fundspec/fundspec/blob/main/CHANGELOG.md).
- Each version has its own schema URL and its own specification URL, which do not change once published. An investor publishes one profile, in one version.

## Extensions

Data that this specification does not define MAY be included in the `extensions` member and nowhere else.

- `extensions` is an object. Each key MUST be a lowercase domain name controlled by whoever defined that extension, such as `"example.com"`. Each value MUST be an object, whose contents are up to that party.
- An extension MUST NOT change the meaning of any member defined here. A profile MUST remain accurate for a consumer that ignores `extensions` entirely.
- A consumer MUST ignore extensions it does not understand, and MUST NOT reject a profile because of them.
- Everything in [Security and trust](#security-and-trust) applies to extension data.

An extension that proves widely useful can be proposed for a later version of this specification.

## Processing a profile

This section places requirements on consumers.

### Validation order

A consumer MUST check a profile in this order and stop at the first stage that fails:

1. **Parse.** The response is JSON, and the document is an object.
2. **Version.** `fundspec` is present, is a string and names a version the consumer supports.
3. **Schema.** The document satisfies the JSON Schema for that version.
4. **Semantic rules.** The document satisfies the [semantic rules](#semantic-rules).

A profile that fails any stage is **invalid**. A consumer MUST NOT act on any part of an invalid profile, MUST NOT try to repair it, and SHOULD treat the investor as it would one with no profile, while telling its user that a profile exists and could not be read.

### Unsupported versions

A consumer MUST NOT process a profile whose `fundspec` value it does not support. In particular it MUST NOT validate the profile against the schema of a different version, guess at the meaning of members it recognises, or silently fall back to an earlier interpretation. It SHOULD tell its user which version the profile declares.

### Unknown members

A profile that contains a member not defined in its version is invalid, and validators MUST report it. This catches misspelled members that would otherwise be silently ignored.

> **Note:** A consumer therefore never needs to interpret an unknown member in a `0.1` profile. From 1.0 onward, consumers will ignore unknown members within a major version, as described in [Versioning](#versioning).

### Stale profiles

A profile whose `last_reviewed` date is more than 365 days before the current date is **stale**. A consumer MAY use a stale profile, MUST tell its user that the profile is stale and when it was last reviewed, and MUST treat every match derived from it as needing confirmation.

### Conflicting data

- If the host of `website` is not the host the profile was requested from, and the two are not the same apart from a leading `www.`, the consumer MUST tell its user that the profile was published on one host and names another, and MUST NOT attribute the profile to the organisation at the named website. This applies to profiles retrieved from the well-known path. A profile found by [link discovery](#link-discovery) is compared with its declaring page instead, and is discarded if the two do not match.
- If a profile disagrees with other information the consumer holds about the investor, such as the investor's own web pages or a third-party database, the consumer MUST NOT silently prefer one source. It SHOULD report the disagreement and the `last_reviewed` date, and treat the affected criterion as needing confirmation.
- If a profile is internally inconsistent in a way the semantic rules only warn about, the consumer SHOULD prefer the more restrictive reading: a closed status overrides an open inbound policy, and a restriction overrides a focus that lists what it excludes.

### Currency differences

When a founder's amount and `check.currency` are in different currencies, a consumer:

- MUST NOT compare the numbers as if the currencies were the same;
- MAY convert using a rate it identifies by source and date, and MUST then present the result as approximate;
- MUST treat the check criterion as needing confirmation unless the converted amount is clearly inside or clearly outside the range.

The same applies to a company's revenue and `revenue.currency`, and to its EBITDA and `ebitda.currency`.

### Comparing a round with a profile

For each criterion a consumer reports one of three results:

- **Match**: the published criterion covers what the founder is raising.
- **Conflict**: the published criterion rules it out.
- **Needs confirmation**: the profile does not settle the question.

A consumer that reports these results:

- MUST be able to show, for each result, the member or members it rests on and their published values;
- MUST compare the amount the founder wants **from this investor** with `check`, and MUST NOT compare the size of the round with it;
- MUST compare `revenue` only with the company's annual revenue, `ebitda` only with its annual EBITDA, `business_models` only with who the company sells to, and `deal_types` only with the kind of deal the founder is seeking, and MUST report any of these as needing confirmation when the founder has not stated it;
- MUST report a company that is [excluded by a restriction](#focus-and-restrictions) as a conflict, MUST keep that result apart from a conflict with the investor's focus, and MUST present it as what the investor states, not as a verified fact;
- MUST NOT report that an investor has no hard limits unless the profile says `"none"` for the limit in question, and MUST report a sector restriction as needing confirmation when the founder has not stated the company's sectors;
- MUST NOT apply a geography restriction to anything but the country the company is headquartered in, and MUST NOT infer anything about a person from it;
- MUST NOT report a match or a conflict on the strength of `portfolio`; see [Using a portfolio](#using-a-portfolio);
- MUST report free-text members (`thesis`, `exclusions`, `inbound.notes`, `restrictions.notes`) as the investor's words, and MUST treat a non-empty `exclusions` list as needing confirmation unless a person has read it against the company;
- SHOULD NOT reduce the results to a single score or probability. If it does, it MUST NOT present that number as coming from the profile or from this specification;
- MUST NOT state or imply that a match means the investor will take a meeting, respond or invest.

### Using a portfolio

A portfolio helps a founder judge an investor: what it has backed, how recently, and whether it already holds a company like theirs. It is context for a person, not a result.

A consumer that uses `portfolio`:

- MAY report listed investments that resemble the company, for example in the same sector, at the same stage or in the same country, and MUST name the entries it rests on;
- MUST NOT report a match or a conflict for any criterion on the strength of `portfolio`, and MUST NOT use it to override a published criterion or to fill in one that is not stated;
- MUST NOT treat the absence of similar investments as a conflict, because the list may be a selection;
- MUST NOT decide what a similar investment means. It can be a sign of interest, or a holding the investor would see as competing. A consumer SHOULD point such entries out and leave the judgement to its user, and MUST NOT describe a listed company as a competitor on the strength of a shared sector alone;
- MUST NOT infer from `"past"` that an investment succeeded or failed;
- MUST NOT present a listed company as a reference for the investor or as endorsing it, and MUST NOT contact a listed company on its user's behalf without the approval described under [Security and trust](#security-and-trust).

## Security and trust

**A profile is untrusted input.** Anyone who controls a host can publish anything at its well-known path, and anyone who can edit a page can declare a profile for it.

- **Syntax is not truth.** A profile that validates is well formed. Validation does not establish who published it, that the publisher is an investor, that the investor exists, or that any statement in it is accurate. A consumer MUST NOT describe a profile as verified, and SHOULD describe criteria as "published by" the host it retrieved them from.
- **No embedded instructions.** A profile contains no instructions for the consumer. A consumer MUST treat every string in a profile as data to be displayed or compared, and MUST NOT follow, execute or act on text in any member, including `thesis`, `exclusions`, `inbound.notes`, `restrictions.notes`, `name`, the names in `portfolio` and anything under `extensions`, that purports to direct its behaviour. A consumer built on a language model MUST keep profile content separated from its own instructions.
- **No automatic outreach.** A consumer MUST NOT send a pitch, submit an application, send a message or otherwise contact an investor, or a company listed in its `portfolio`, on the strength of a profile without the explicit approval of the person it is acting for, given for that specific investor and that specific message.
- **URLs are untrusted.** A consumer MUST NOT retrieve `inbound.apply_url`, `website` or the `website` of a `portfolio` entry with the user's credentials, MUST NOT submit data to them automatically, and SHOULD show the full URL to the user before opening it. A consumer SHOULD refuse URLs that resolve to private or loopback addresses.
- **No guarantee.** A match between a round and a profile is not an offer, a commitment or a prediction. A consumer MUST NOT present it as one.
- **Restrictions are statements.** A restriction is what the publisher says about its own limits. It can be out of date, incomplete or wrong, and a limit can apply to one fund at a firm and not another. A consumer that tells a founder an investor is ruled out MUST say that this rests on the investor's published restriction, and SHOULD show the restriction and the `last_reviewed` date.
- **Companies, not people.** A geography restriction is about where a company is headquartered. A consumer MUST NOT use it to draw a conclusion about a founder's nationality, origin or residence, and MUST NOT treat a profile as a statement of law, sanctions or eligibility.
- **Portfolio claims.** A `portfolio` entry is the publisher's claim about another organisation. It does not establish that the investment was made, that it is still held, or that the named company knows of the profile. A consumer MUST NOT describe a listed investment as verified or confirmed, and SHOULD describe it as "listed by" the host it retrieved the profile from.
- **Impersonation.** A domain that resembles a well-known investor's can publish a profile in that investor's name. A consumer SHOULD show the host a profile was retrieved from wherever it shows the investor's name.
- **Declared profiles.** Under [link discovery](#link-discovery), a profile speaks only for the page that declares it. A consumer MUST NOT accept a profile on the strength of its own `website` member alone: it MUST have found the declaration by retrieving that website itself. A consumer SHOULD show the URL of the declaring page wherever it shows the investor's name, and SHOULD apply the same care to the declaring page and the declared URL as to any other untrusted URL.
- **Resource limits.** A consumer MUST enforce the size and redirect limits in [Discovery](#discovery) and SHOULD apply a timeout.
- **Privacy.** A profile for an individual, such as an angel investor, is personal data that the individual has chosen to publish. A profile SHOULD NOT contain personal data about anyone other than the investor, including in `portfolio`.

## Examples

This section is not normative. Every investor below is fictional and uses a reserved example domain (RFC 2606). The same files are published at [fundspec.org/examples](https://fundspec.org/examples/).

### A seed-stage venture firm

The firm lists four investments in `portfolio`: three it still holds and one it no longer does. One entry has no `website`, which is optional. Its `restrictions` say that the listed countries are a focus and not a hard limit, and that gambling is one.

<!-- example: examples/vc.json -->
```json
{
  "$schema": "https://fundspec.org/schema/v0.1.json",
  "fundspec": "0.1",
  "name": "Halcyon Example Ventures",
  "website": "https://halcyon.example",
  "investor_type": "vc",
  "status": "active",
  "stages": [
    "pre-seed",
    "seed"
  ],
  "sectors": [
    "developer-tools",
    "ai",
    "fintech"
  ],
  "geography": [
    "US",
    "CA",
    "GB"
  ],
  "check": {
    "currency": "USD",
    "min": 250000,
    "max": 1500000
  },
  "restrictions": {
    "geography": "none",
    "sectors": {
      "never": [
        "gambling"
      ]
    }
  },
  "thesis": "We back technical founders building tools that other software teams rely on. We like to be the first institutional check and we lead or co-lead.",
  "exclusions": [
    "Gambling",
    "Consumer hardware"
  ],
  "inbound": {
    "policy": "open",
    "apply_url": "https://halcyon.example/pitch"
  },
  "portfolio": [
    {
      "name": "Quillbase Example",
      "website": "https://quillbase.example",
      "status": "active",
      "sectors": [
        "developer-tools"
      ],
      "stage": "seed",
      "country": "US",
      "year": 2024
    },
    {
      "name": "Tallyfold Example",
      "website": "https://tallyfold.example",
      "status": "active",
      "sectors": [
        "fintech"
      ],
      "stage": "pre-seed",
      "country": "GB",
      "year": 2025
    },
    {
      "name": "Promptwright Example",
      "status": "active",
      "sectors": [
        "ai",
        "developer-tools"
      ],
      "stage": "seed",
      "country": "CA",
      "year": 2023
    },
    {
      "name": "Ledgerline Example",
      "website": "https://ledgerline.example",
      "status": "past",
      "sectors": [
        "fintech"
      ],
      "stage": "seed",
      "country": "US",
      "year": 2020
    }
  ],
  "last_reviewed": "2026-12-01"
}
```

### An angel investor

Sectors, geography by region, a range in euros and a warm-introduction policy. `exclusions` is absent, so exclusions are not stated.

<!-- example: examples/angel.json -->
```json
{
  "$schema": "https://fundspec.org/schema/v0.1.json",
  "fundspec": "0.1",
  "name": "Sam Example",
  "website": "https://sam-angel.example",
  "investor_type": "angel",
  "status": "active",
  "stages": [
    "pre-seed"
  ],
  "sectors": [
    "climate",
    "energy"
  ],
  "geography": [
    "150"
  ],
  "check": {
    "currency": "EUR",
    "min": 10000,
    "max": 50000
  },
  "thesis": "Former operator investing personal capital in European climate and energy companies, usually alongside a lead investor.",
  "inbound": {
    "policy": "warm-intro",
    "notes": "Introductions from founders I have backed get the fastest reply."
  },
  "last_reviewed": "2026-11-18"
}
```

### A multi-stage firm

`sectors` and `geography` are unrestricted and `exclusions` is explicitly empty. The firm describes its separate vehicles in prose and, for consumers that understand it, in an extension keyed by its own domain.

<!-- example: examples/multi-stage.json -->
```json
{
  "$schema": "https://fundspec.org/schema/v0.1.json",
  "fundspec": "0.1",
  "name": "Meridian Example Partners",
  "website": "https://meridian.example",
  "investor_type": "vc",
  "status": "active",
  "stages": [
    "seed",
    "series-a",
    "series-b",
    "series-c",
    "growth"
  ],
  "sectors": "any",
  "geography": "any",
  "check": {
    "currency": "USD",
    "min": 1000000,
    "max": 40000000
  },
  "thesis": "We invest from seed through growth out of two vehicles. Seed checks run from 1 to 4 million US dollars; growth checks from 15 to 40 million. This profile describes the firm as a whole.",
  "exclusions": [],
  "inbound": {
    "policy": "open",
    "apply_url": "https://meridian.example/founders",
    "notes": "Tell us which stage you are raising at so we route you to the right team."
  },
  "last_reviewed": "2026-12-08",
  "extensions": {
    "meridian.example": {
      "vehicles": [
        {
          "name": "Meridian Seed III",
          "stages": [
            "seed",
            "series-a"
          ],
          "check": {
            "currency": "USD",
            "min": 1000000,
            "max": 4000000
          }
        },
        {
          "name": "Meridian Growth II",
          "stages": [
            "series-b",
            "series-c",
            "growth"
          ],
          "check": {
            "currency": "USD",
            "min": 15000000,
            "max": 40000000
          }
        }
      ]
    }
  }
}
```

### A private equity firm

The firm buys established businesses, so `stages` is `established`, `business_models` says it backs companies that sell to businesses, `deal_types` lists majority stakes and buyouts, `revenue` and `ebitda` give the size and profitability it looks for, and the check is the equity it puts into one transaction. `portfolio` lists two businesses it owns and one it has sold.

<!-- example: examples/private-equity.json -->
```json
{
  "$schema": "https://fundspec.org/schema/v0.1.json",
  "fundspec": "0.1",
  "name": "Ironbridge Example Partners",
  "website": "https://ironbridge.example",
  "investor_type": "private-equity",
  "status": "active",
  "stages": [
    "established"
  ],
  "sectors": [
    "business-services",
    "industrial",
    "logistics"
  ],
  "geography": [
    "021"
  ],
  "business_models": [
    "b2b"
  ],
  "deal_types": [
    "majority",
    "buyout"
  ],
  "check": {
    "currency": "USD",
    "min": 10000000,
    "max": 75000000
  },
  "revenue": {
    "currency": "USD",
    "min": 10000000,
    "max": 150000000
  },
  "ebitda": {
    "currency": "USD",
    "min": 2000000,
    "max": 25000000
  },
  "thesis": "We buy profitable, owner-run businesses in North America that sell to other businesses, and back the existing management team. We do not invest in startups.",
  "exclusions": [
    "Turnarounds"
  ],
  "inbound": {
    "policy": "open",
    "apply_url": "https://ironbridge.example/owners",
    "notes": "Owners and their advisers can write to us directly. Tell us your earnings and what you want from a sale."
  },
  "portfolio": [
    {
      "name": "Northgate Example Fasteners",
      "website": "https://northgate.example",
      "status": "active",
      "sectors": [
        "industrial"
      ],
      "stage": "established",
      "country": "US",
      "year": 2022
    },
    {
      "name": "Carrow Example Freight",
      "website": "https://carrow.example",
      "status": "active",
      "sectors": [
        "logistics"
      ],
      "stage": "established",
      "country": "CA",
      "year": 2024
    },
    {
      "name": "Pellham Example Payroll Services",
      "status": "past",
      "sectors": [
        "business-services"
      ],
      "stage": "established",
      "country": "US",
      "year": 2017
    }
  ],
  "last_reviewed": "2026-12-10"
}
```

### A family office

A family office investing across two regions in any sector, at two stages, through minority stakes and secondary purchases. It states no revenue range and asks for an introduction.

<!-- example: examples/family-office.json -->
```json
{
  "$schema": "https://fundspec.org/schema/v0.1.json",
  "fundspec": "0.1",
  "name": "Larkspur Example Family Office",
  "website": "https://larkspur.example",
  "investor_type": "family-office",
  "status": "active",
  "stages": [
    "growth",
    "established"
  ],
  "sectors": "any",
  "geography": [
    "150",
    "021"
  ],
  "deal_types": [
    "minority",
    "secondary"
  ],
  "check": {
    "currency": "EUR",
    "min": 2000000,
    "max": 20000000
  },
  "thesis": "We invest one family's capital, usually alongside a lead investor, and can hold for decades because we have no fund to wind up.",
  "exclusions": [
    "Tobacco",
    "Weapons"
  ],
  "inbound": {
    "policy": "warm-intro",
    "notes": "We take introductions from investors and advisers we already work with."
  },
  "last_reviewed": "2026-11-25"
}
```

### A fund with a single-country mandate

A fund whose investors limit it to companies headquartered in one country and bar four sectors. `geography` states the focus and `restrictions` states the limit, so a founder elsewhere can rule the fund out. Its listed sectors are a focus only: no `only` list restricts them.

<!-- example: examples/single-country.json -->
```json
{
  "$schema": "https://fundspec.org/schema/v0.1.json",
  "fundspec": "0.1",
  "name": "Najd Example Ventures",
  "website": "https://najd.example",
  "investor_type": "vc",
  "status": "active",
  "stages": [
    "seed",
    "series-a"
  ],
  "sectors": [
    "fintech",
    "logistics",
    "e-commerce"
  ],
  "geography": [
    "SA"
  ],
  "deal_types": [
    "minority"
  ],
  "check": {
    "currency": "SAR",
    "min": 2000000,
    "max": 15000000
  },
  "restrictions": {
    "geography": {
      "only": [
        "SA"
      ]
    },
    "sectors": {
      "never": [
        "alcohol",
        "gambling",
        "tobacco",
        "weapons"
      ]
    },
    "notes": "Set by the fund's limited partners in its mandate. The fund cannot make an exception."
  },
  "thesis": "We back founders building for the Saudi market, from seed to Series A. The sectors we list are a focus: we will look at a strong company outside them. Our restrictions are a limit.",
  "inbound": {
    "policy": "open",
    "apply_url": "https://najd.example/apply"
  },
  "last_reviewed": "2026-12-01"
}
```

### A closed fund

The status is `closed` and the inbound policy is `closed`. The criteria remain as a record, and so does `portfolio`: one company the fund still holds and one it no longer does. A consumer never presents this investor as a fit.

<!-- example: examples/closed-fund.json -->
```json
{
  "$schema": "https://fundspec.org/schema/v0.1.json",
  "fundspec": "0.1",
  "name": "Old Harbour Example Fund I",
  "website": "https://oldharbour.example",
  "investor_type": "vc",
  "status": "closed",
  "stages": [
    "seed"
  ],
  "sectors": [
    "healthcare"
  ],
  "geography": [
    "GB",
    "IE"
  ],
  "check": {
    "currency": "GBP",
    "min": 100000,
    "max": 750000
  },
  "thesis": "Fund I is fully deployed. We continue to support existing portfolio companies and are not making new investments.",
  "inbound": {
    "policy": "closed"
  },
  "portfolio": [
    {
      "name": "Fenwick Example Diagnostics",
      "website": "https://fenwick.example",
      "status": "active",
      "sectors": [
        "healthcare"
      ],
      "stage": "seed",
      "country": "GB",
      "year": 2021
    },
    {
      "name": "Clarebridge Example Health",
      "status": "past",
      "sectors": [
        "healthcare"
      ],
      "stage": "seed",
      "country": "IE",
      "year": 2019
    }
  ],
  "last_reviewed": "2026-10-02"
}
```

## Creating a profile

This section is not normative. A profile is a small JSON file and can be written by hand from this document. These tools, maintained alongside the specification, do the same job:

- **With an AI coding agent.** If the investor's website is in a code repository, an agent can add the profile. Give it the instruction file at <https://fundspec.org/skill/SKILL.md>, for example by telling it: "Read https://fundspec.org/skill/SKILL.md and follow it to add a FundSpec profile to this website." The file tells the agent to ask the investor for every criterion, to show the complete profile for approval before writing it, and not to commit or deploy unless asked. <https://fundspec.org/agents/> explains how to use it and how to install it as a skill.
- **With a form.** The generator at <https://fundspec.org/generator/> writes a profile in the browser and explains how to publish it, including on website builders that cannot serve a file at a chosen path.
- **Checking the result.** The validator at <https://fundspec.org/validator/> checks a profile against this version in the browser, without uploading it.

An agent that writes a profile on an investor's behalf is not a consumer in the sense of this document, but the same care applies. A profile is the investor's own public statement, so the agent should never fill in a criterion the investor has not given it.

## Deferred to later versions

This section is not normative. These questions are open, and comments on them are especially welcome.

- **Several funds at one firm.** This version describes one investor per host, as a whole. A firm with several vehicles can publish the union of their criteria and explain the split in `thesis`, as the multi-stage example does, or publish separate profiles on separate hosts. A structured way to describe several vehicles in one profile is deferred until there is experience with real profiles.
- **Registration** of the well-known path and the `fundspec` link relation type with IANA.
- **Verification** of who published a profile, beyond control of the host.
- **Regional and economic groupings** such as the European Union, and sub-national geography.
- **A registered sector vocabulary** with definitions.
- **Restrictions on other criteria**, such as stage or kind of deal, and other ways of placing a company, such as where it is incorporated, where it operates or where it sells. This version restricts headquarters country and sector only, and `restrictions.notes` carries the rest.
- **Lead and follow preferences**, ownership targets, follow-on policy and round size.
- **More about each investment**, such as the amount invested, the round, ownership, co-investors, board seats and how a past investment ended.
- **Other measures of a company**, such as growth rate, margins, net profit, headcount or how its revenue is earned (subscriptions, transactions, licences).
- **Signalling removal**, for a publisher that wants consumers to forget a profile sooner than caches expire.

## References

- BCP 14: [RFC 2119](https://www.rfc-editor.org/rfc/rfc2119) and [RFC 8174](https://www.rfc-editor.org/rfc/rfc8174), key words for requirement levels
- [RFC 8259](https://www.rfc-editor.org/rfc/rfc8259), the JSON data interchange format
- [RFC 8615](https://www.rfc-editor.org/rfc/rfc8615), well-known URIs
- [RFC 8288](https://www.rfc-editor.org/rfc/rfc8288), web linking
- [RFC 6901](https://www.rfc-editor.org/rfc/rfc6901), JSON Pointer
- [RFC 2606](https://www.rfc-editor.org/rfc/rfc2606), reserved top-level DNS names
- [JSON Schema 2020-12](https://json-schema.org/draft/2020-12)
- ISO 3166-1, country codes; ISO 4217, currency codes; ISO 8601, dates
- [UN M49](https://unstats.un.org/unsd/methodology/m49/), standard country or area codes for statistical use
