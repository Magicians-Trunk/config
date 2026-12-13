import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import {
  catalogOf,
  familyDifferences,
  manifestOf,
  vitePlusDifferences,
} from './catalog-families.ts';

// The catalog check, which CI runs from the repository's root. It fails when a family's packages
// in the catalog differ, or when the catalog differs from the installed Vite+'s pins.

/** The repository's root, where `vp run catalog:check` runs, which holds the catalog and the install. */
const root = process.cwd();
const catalog = catalogOf(parse(readFileSync(join(root, 'pnpm-workspace.yaml'), 'utf8')));
const vitePlus = manifestOf(
  JSON.parse(readFileSync(join(root, 'node_modules/vite-plus/package.json'), 'utf8')),
);
const differences = [...familyDifferences(catalog), ...vitePlusDifferences(catalog, vitePlus)];
for (const line of differences) {
  console.error(line);
}
process.exit(differences.length === 0 ? 0 : 1);
