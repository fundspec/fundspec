/** Refresh the self-contained plugin folders from the built public skills. */
import { copyFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
for (const [role, skill] of [['investors', 'fundspec'], ['founders', 'find-investors']]) {
  const plugin = join(root, 'plugins', `fundspec-${role}`);
  const target = join(plugin, 'skills', skill);
  mkdirSync(target, { recursive: true });
  copyFileSync(join(root, 'website', 'dist', 'skills', skill, 'SKILL.md'), join(target, 'SKILL.md'));
  copyFileSync(join(root, 'LICENSE'), join(plugin, 'LICENSE'));
  copyFileSync(join(root, 'website', 'public', 'logo.png'), join(plugin, '.claude-plugin', 'icon.png'));
}
