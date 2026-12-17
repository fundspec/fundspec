# FundSpec plugins

Choose [FundSpec for Investors](fundspec-investors/) to prepare a profile or
[FundSpec for Founders](fundspec-founders/) to compare a round with investors.
Each works by itself. The [repository catalog](../.claude-plugin/marketplace.json)
lets Claude Code users install them independently.

## Refresh the packages

Edit the [investor](../website/src/lib/skill.ts) or
[founder](../website/src/lib/find-investors.ts) skill at its source. From the
repository root, run the following after `npm ci`.

```sh
npm run sync:plugins
npm run verify
```

The sync command rebuilds the public skills and copies each into its own
package, along with the MIT licence and FundSpec icon. Commit the updated
package files. Each folder has to work outside this repository. Bump the
affected plugin's version in its `.claude-plugin/plugin.json` when releasing
changes. Plugin versions are independent of the profile format.

## Test a checkout in Claude Code

Use a fresh test configuration. Add the local checkout in place of the GitHub
source in the individual installation instructions.

```sh
claude plugin validate --strict .claude-plugin/marketplace.json
claude plugin validate --strict --profile directory plugins/fundspec-investors
claude plugin validate --strict --profile directory plugins/fundspec-founders
claude plugin marketplace add ./
```

Install each plugin alone, then both. Check that the investor plugin offers
only `fundspec` and the founder plugin only `find-investors`. Removing either
should leave the other available.

## Prepare a directory release

Only a maintainer should submit the packages under the project's publisher
identity. The repository catalog works independently of directory approval.

- [Claude](https://claude.com/docs/plugins/submit) takes one submission per
  folder. Select this repository and the path `plugins/fundspec-investors`
  or `plugins/fundspec-founders`.
- [OpenAI for ChatGPT and Codex](https://developers.openai.com/plugins/guides/submit-claude-plugin)
  accepts a separate **Skills only** ZIP for each role. Create the archives
  from a verified commit, review the converted manifests in the portal and
  complete the listing details for each plugin.

```sh
mkdir -p dist
git archive --format=zip -o dist/fundspec-investors.zip HEAD:plugins/fundspec-investors
git archive --format=zip -o dist/fundspec-founders.zip HEAD:plugins/fundspec-founders
```

Each archive should open directly to `.claude-plugin/`, `skills/`, `README.md`
and `LICENSE`. Neither package includes a connector or sends submissions.
Before the initial upload, review [OpenAI's restrictions on adding servers
later](https://developers.openai.com/plugins/deploy/submission).

After publication, add the direct listing URL for the approved role and
platform to [the Agents page links](../website/src/lib/plugins.ts).
Verify that the link opens the intended plugin before releasing the site.
