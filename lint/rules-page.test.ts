import type { Rule } from 'vite-plus/lint/plugins';
import { describe, expect, it } from 'vite-plus/test';
import manifest from '@magicians/config/package.json' with { type: 'json' };
import plugin from './plugin.ts';
import { RULES_PAGE, RULES_TITLE, ruleUrl } from './rule-url.ts';
import { rulesPage } from './rules-page.ts';

const create = () => ({});

/** A rule with every part of `meta` that the page shows. */
const fixing: Rule = {
  meta: {
    docs: { description: 'Disallow a relative import of shared/' },
    fixable: 'code',
    schema: [{ type: 'array', items: { type: 'string' } }],
    messages: { relative: 'Import it through the alias.', typed: 'Import its type alone.' },
  },
  create,
};

/** A rule with no `meta`. */
const bare: Rule = { create };

describe('rulesPage', () => {
  it("lists each magicians rule from its meta, then Oxlint's rules and the overrides, each with its setting", () => {
    const page = rulesPage(
      { 'uses-alias': fixing, 'no-bare': bare },
      {
        categories: { correctness: 'deny', suspicious: 'deny', pedantic: 'off', style: 'allow' },
        rules: {
          'magicians/uses-alias': ['deny', ['apps']],
          'typescript/no-explicit-any': 'deny',
          curly: ['deny', 'all'],
          'no-console': 'warn',
        },
        overrides: [
          { files: ['**/*.test.ts', '**/*.live.ts'], rules: { 'max-lines-per-function': 'allow' } },
          { files: ['**/*.vue'], env: { browser: true } },
        ],
      },
    );
    expect(page).toBe(`---
title: Lint rules
---
# Lint rules
\`lint\`, from \`@magicians/config/lint\`, turns on each rule below. Each rule gives its setting in \`lint\`. \`vp run docs:reference\` writes this page from each rule's \`meta\` and from \`lint\` as Oxlint resolves it.

## The magicians plugin's rules
The \`magicians\` plugin, from \`@magicians/config/lint/plugin\`, holds The Trunk's own rules. Each rule's full description, with its examples, is in its reference.

### no-bare

* Setting - \`off\`
* Options - none
* Fix - none
* Full description - {@link "lint/rules/no-bare"!noBare | noBare}

### uses-alias
Disallow a relative import of shared/.

* Setting - \`error\`, \`["apps"]\`
* Options - \`[{"type":"array","items":{"type":"string"}}]\`
* Fix - the rule fixes the code
* Full description - {@link "lint/rules/uses-alias"!usesAlias | usesAlias}
* Messages:
  * relative - Import it through the alias.
  * typed - Import its type alone.

## Oxlint's rules
\`lint\` turns on Oxlint's correctness and suspicious categories, and sets some rules of its own. [Oxlint's rules](https://oxc.rs/docs/guide/usage/linter/rules.html) give each rule's full description. Each rule here gives its setting.

* \`curly\` - \`error\`, \`"all"\`
* \`no-console\` - \`warn\`
* \`typescript/no-explicit-any\` - \`error\`

## Settings for some files
Each override gives the files that it names a setting of its own.

* \`**/*.test.ts\`, \`**/*.live.ts\`:
  * \`max-lines-per-function\` - \`off\`
`);
  });

  it('lists no other rule and no override when the config names none', () => {
    const page = rulesPage({}, { categories: { style: 'off' } });
    expect(page).not.toContain('\n* ');
    expect(page).toContain("`lint` sets some of Oxlint's rules.");
  });
});

describe('RULES_PAGE', () => {
  it("is the page that TypeDoc names from the page's title, in the reference under the package's homepage", () => {
    expect(RULES_PAGE).toBe(`${manifest.homepage}/reference/api/documents/Lint-rules`);
    expect(rulesPage({}, {})).toMatch(
      new RegExp(`^---\ntitle: ${RULES_TITLE}\n---\n# ${RULES_TITLE}\n`),
    );
    expect(manifest.homepage).toBe('https://magicianstrunk.org/config');
  });
});

describe('ruleUrl', () => {
  it("links each magicians rule's meta to its entry on the rules page, whose heading is its id", () => {
    for (const [id, rule] of Object.entries(plugin.rules)) {
      expect(rule.meta?.docs?.url).toBe(`${RULES_PAGE}#${id}`);
      expect(rule.meta?.docs?.url).toBe(ruleUrl(id));
    }
  });
});
