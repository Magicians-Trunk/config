import { defineRule } from 'vite-plus/lint/plugins';
import type { Context, Visitor } from 'vite-plus/lint/plugins';
import { addedTo } from './added-to.ts';
import { ruleUrl } from '../rule-url.ts';

/** Reports each `import()` type of a package that the option names. */
function checkImportTypes(context: Context): Visitor {
  const names = addedTo([], context.options[0]);
  return {
    TSImportType({ source }) {
      const path = `/${source.value}/`;
      const name = names.find((named) => path.includes(`/${named}/`));
      if (name !== undefined) {
        context.report({ node: source, messageId: 'importType', data: { name } });
      }
    },
  };
}

/**
 * Refuses a type taken through `import()` from a package that the rule's option names, as in
 * `['error', ['app-tools']]`. The name counts as the package, and as its folder in a relative path.
 * Oxlint's `no-restricted-imports` refuses the package's other imports, and reads no `import()` type.
 * With no package named, the rule reports nothing.
 *
 * @example
 * Fails, where the option names `app-tools`:
 * ```ts
 * type Tree = import('app-tools').Tree;
 * ```
 * Passes:
 * ```ts
 * type Tree = import('./tree.ts').Tree;
 * ```
 */
export const noImportTypesFrom = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow an import() type from the packages that a project names',
      url: ruleUrl('no-import-types-from'),
    },
    schema: [{ type: 'array', items: { type: 'string' }, uniqueItems: true }],
    messages: { importType: 'This package never uses {{name}}, in a type too.' },
  },
  create: checkImportTypes,
});
