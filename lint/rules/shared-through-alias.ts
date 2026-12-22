import { dirname, join, posix, relative, resolve, sep } from 'node:path';
import { defineRule } from 'vite-plus/lint/plugins';
import type { Context, Visitor } from 'vite-plus/lint/plugins';
import { importSources } from './import-sources.ts';
import { isOutside } from './is-outside.ts';
import { ruleUrl } from '../rule-url.ts';

/**
 * The subfolder of `services` that holds the nearest `app/` above `file`, or undefined outside one.
 */
function serviceOfApp(file: string): string | undefined {
  for (let dir = dirname(file); dirname(dir) !== dir; dir = dirname(dir)) {
    if (dir.endsWith(`${sep}app`)) {
      const service = dirname(dir);
      return dirname(service).endsWith(`${sep}services`) ? service : undefined;
    }
  }
  return undefined;
}

/** Reports each relative import of a service's `shared/` from its app. */
function checkSharedImports(context: Context): Visitor {
  const service = serviceOfApp(context.filename);
  if (service === undefined) {
    return {};
  }
  const shared = join(service, 'shared');
  return importSources((source, typeOnly) => {
    if (typeOnly || !source.value.startsWith('.')) {
      return;
    }
    const target = relative(shared, resolve(dirname(context.filename), source.value));
    if (target === '' || isOutside(target)) {
      return;
    }
    const alias = posix.join('#shared', ...target.split(sep));
    context.report({
      node: source,
      messageId: 'relativeShared',
      data: { alias },
      fix: (fixer) => fixer.replaceText(source, `'${alias}'`),
    });
  });
}

/**
 * The code of a Nuxt app in `services/<name>/app` imports a value from `services/<name>/shared` only
 * through Nuxt's `#shared` alias.
 * A relative path resolves in the client bundle, but not in Nitro's server bundle, so the build
 * fails while the tests and the typecheck pass. A type import leaves no code in either bundle.
 * Tests never go into a bundle, so `lint` turns the rule off in them. The rule fixes the import to
 * the alias.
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
      description:
        'Disallow a relative value import from services/<name>/shared in the Nuxt app of services/<name>',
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
