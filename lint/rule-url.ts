import { createRequire } from 'node:module';

/**
 * The package's address, as its `package.json` names it. Node reads the file when the module loads,
 * so the built package reads its own `package.json` too.
 */
const { homepage }: { homepage: string } = createRequire(import.meta.url)(
  '@magicians/config/package.json',
);

/** The title of the rules page, which `vp run docs:reference` writes into the reference. */
export const RULES_TITLE = 'Lint rules';

/**
 * The address of the rules page, under the package's `homepage`. TypeDoc names the page's file
 * from its title, with a dash for each space.
 */
export const RULES_PAGE = `${homepage}/reference/api/documents/${RULES_TITLE.replaceAll(' ', '-')}`;

/** The address of the entry for the `magicians` rule `id` on the rules page. */
export function ruleUrl(id: string): string {
  return `${RULES_PAGE}#${id}`;
}
