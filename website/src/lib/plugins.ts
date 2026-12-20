import { REPO_URL } from './site.ts';

type Role = 'investors' | 'founders';
type Listing = { label: 'View in Claude' | 'View in ChatGPT / Codex'; href: `https://${string}` };

// Add each role's direct listing URL only after that listing goes live.
const listings: Record<Role, Listing[]> = {
  investors: [],
  founders: [],
};

/** Shared by the HTML and Markdown versions of the Agents page. */
export function pluginLinks(role: Role) {
  return [
    ...listings[role],
    {
      label: role === 'investors' ? 'FundSpec for Investors on GitHub' : 'FundSpec for Founders on GitHub',
      href: `${REPO_URL}/tree/main/plugins/fundspec-${role}`,
    },
  ];
}
