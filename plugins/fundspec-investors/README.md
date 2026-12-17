# FundSpec for Investors

Prepare a public investment profile for your fund's website. This plugin
contains one skill, [`fundspec`](skills/fundspec/SKILL.md). It asks for your
criteria, shows the full JSON for review and checks the result against
[FundSpec v0.1](https://fundspec.org/spec/v0.1/).

## Install from the FundSpec repository

In Claude Code, run these commands from the website project. Add the catalog
once. The local install applies to this project on your machine.

```sh
claude plugin marketplace add fundspec/fundspec
claude plugin install fundspec-investors@fundspec-plugins --scope local
```

## Try it

> Draft our investor profile for this website. Show me the JSON before writing it.

Installation grants no website access. Without access to the project, the
agent can return the draft for you to review. With access, it asks before
writing `.well-known/fundspec.json`. Committing, pushing and deploying each
require a request from you. Include only information you want to make public.

For a standalone skill or a one-time prompt, see the
[investor instructions](https://fundspec.org/agents/#investors).
