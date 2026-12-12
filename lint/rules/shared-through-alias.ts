import { dirname, join, posix, relative, resolve, sep } from 'node:path';
import { defineRule } from 'vite-plus/lint/plugins';
import type { Context, ESTree, Visitor } from 'vite-plus/lint/plugins';
import { ruleUrl } from '../rule-url.ts';

/** The SERVICE folder that holds the nearest `app/` above `file`, or undefined outside one. */
function serviceOfApp(file: string): string | undefined {
  for (let dir = dirname(file); dirname(dir) !== dir; dir = dirname(dir)) {
    if (dir.endsWith(`${sep}app`)) {
      const service = dirname(dir);
      return dirname(service).endsWith(`${sep}services`) ? service : undefined;
    }
  }
  return undefined;
}

/** Reports each relative import of the SERVICE's `shared/` from its app. */
function checkSharedImports(context: Context): Visitor {
  const service = serviceOfApp(context.filename);
  if (service === undefined || context.filename.endsWith('.test.ts')) {
    return {};
  }
  const shared = join(service, 'shared');

  const check = (source: ESTree.Expression | null) => {
    if (source?.type !== 'Literal' || typeof source.value !== 'string') {
      return;
    }
    if (!source.value.startsWith('.')) {
      return;
    }
    const target = relative(shared, resolve(dirname(context.filename), source.value));
    if (target === '' || target.startsWith('..')) {
      return;
    }
    const alias = posix.join('#shared', ...target.split(sep));
    context.report({
      node: source,
      messageId: 'relativeShared',
      data: { alias },
      fix: (fixer) => fixer.replaceText(source, `'${alias}'`),
    });
  };

  return {
    ImportDeclaration: (node) => {
      if (node.importKind !== 'type') {
        check(node.source);
      }
    },
    ExportNamedDeclaration: (node) => {
      if (node.exportKind !== 'type') {
        check(node.source);
      }
    },
    ExportAllDeclaration: (node) => {
      if (node.exportKind !== 'type') {
        check(node.source);
      }
    },
    ImportExpression: (node) => check(node.source),
  };
}

/**
 * A SERVICE's app code imports a value from its own `shared/` only through Nuxt's `#shared` alias.
 * A relative path resolves in the client bundle, but not in Nitro's server bundle, so the build
 * fails while the tests and the typecheck pass. A type import leaves no code in either bundle.
 * Tests never go into a bundle. The rule fixes the import to the alias.
 *
 * @example
 * Fails, in `services/notes/app/pages/index.vue`:
 * ```ts
 * import { limit } from '../../shared/fields.ts';
 * ```
 * Passes:
 * ```ts
 * import { limit } from '#shared/fields.ts';
 * import type { Note } from '../../shared/fields.ts';
 * ```
 */
export const sharedThroughAlias = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: "Disallow a relative value import in a SERVICE's app code from its own shared/",
      url: ruleUrl('shared-through-alias'),
    },
    fixable: 'code',
    schema: [],
    messages: {
      relativeShared: "Import shared/ through Nuxt's alias, as '{{alias}}'.",
    },
  },
  create: checkSharedImports,
});
