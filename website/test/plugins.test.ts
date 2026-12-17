import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import catalog from '../../.claude-plugin/marketplace.json';
import { FIND_NAME, findInvestorsMarkdown } from '../src/lib/find-investors.ts';
import { pluginLinks } from '../src/lib/plugins.ts';
import { REPO_URL } from '../src/lib/site.ts';
import { SKILL_NAME, skillMarkdown } from '../src/lib/skill.ts';

const root = new URL('../../', import.meta.url);
const roles = [
  { role: 'investors', skill: SKILL_NAME, render: skillMarkdown },
  { role: 'founders', skill: FIND_NAME, render: findInvestorsMarkdown },
] as const;

describe.each(roles)('plugin for $role', ({ role, skill, render }) => {
  const name = `fundspec-${role}`;
  const folder = new URL(`plugins/${name}/`, root);
  const manifest = JSON.parse(readFileSync(new URL('.claude-plugin/plugin.json', folder), 'utf8'));

  it('has its own catalog entry, manifest and installation link', () => {
    expect(catalog.plugins.filter((plugin) => plugin.name === name)).toMatchObject([
      { source: `./plugins/${name}` },
    ]);
    expect(manifest.name).toBe(name);
    expect(manifest.description).toBeTruthy();
    expect(manifest.version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(pluginLinks(role)).toContainEqual({
      label: `${manifest.displayName} on GitHub`,
      href: `${REPO_URL}/tree/main/plugins/${name}`,
    });
    expect(readFileSync(new URL('README.md', folder), 'utf8')).toContain(`${name}@${catalog.name}`);
  });

  it('ships only its own public skill, with the project licence and icon', () => {
    expect(readdirSync(new URL('skills/', folder))).toEqual([skill]);
    const bundled = readFileSync(new URL(`skills/${skill}/SKILL.md`, folder), 'utf8');
    expect(bundled, 'Run npm run sync:plugins to refresh the bundled skill').toBe(render());
    expect(readFileSync(new URL('LICENSE', folder))).toEqual(readFileSync(new URL('LICENSE', root)));
    expect(readFileSync(new URL('.claude-plugin/icon.png', folder))).toEqual(readFileSync(new URL('website/public/logo.png', root)));
  });
});
