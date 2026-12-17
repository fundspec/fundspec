# FundSpec for Founders

Compare your round with the criteria investors publish on their own sites.
This plugin contains one skill, [`find-investors`](skills/find-investors/SKILL.md).
You can name the funds to check or ask the agent to search for candidates.
Reading live profiles requires web access. You can also provide profiles yourself.

## Install from the FundSpec repository

In Claude Code, add the catalog once and install the founder plugin for your
account. You do not need a website project.

```sh
claude plugin marketplace add fundspec/fundspec
claude plugin install fundspec-founders@fundspec-plugins --scope user
```

## Try it

> Compare these funds against our Canadian seed round. We want a USD 500,000
> check from each. Show me the evidence and what I still need to confirm.

The agent cites published criteria, flags missing information and distinguishes
matches from conflicts. A missing profile leaves the investor's criteria unknown.
The skill gives no score, sends no pitch and submits no form.

For a standalone skill or a one-time prompt, see the
[founder instructions](https://fundspec.org/agents/#founders).
