import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { OxlintConfig } from 'vite-plus/lint';
import plugin from './plugin.ts';
import { rulesPage } from './rules-page.ts';

/** The package's folder, whose `vite.config.ts` gives Oxlint `lint`. */
const folder = join(import.meta.dirname, '..');

/** The folder of the reference, which TypeDoc reads the rules page from (see: `typedoc.json`). */
const reference = join(folder, 'docs/reference');

/** `lint` as Oxlint resolves it, with each rule of its categories named. */
const printed: OxlintConfig = JSON.parse(
  execFileSync('vp', ['lint', '--print-config'], { cwd: folder, encoding: 'utf8' }),
);

mkdirSync(reference, { recursive: true });
writeFileSync(join(reference, 'lint-rules.md'), rulesPage(plugin.rules, printed));
