import { dirname, join, relative, resolve, sep } from 'node:path';
import { defineRule } from 'vite-plus/lint/plugins';
import type { Context, ESTree, Visitor } from 'vite-plus/lint/plugins';

/** The folder that holds the nearest `app/` above `file`, or undefined outside one. */
function appOwner(file: string): string | undefined {
  for (let dir = dirname(file); dirname(dir) !== dir; dir = dirname(dir)) {
    if (dir.endsWith(`${sep}app`)) {
      return dirname(dir);
    }
  }
  return undefined;
}

/** Reports each import in app code from its own app's `server/`. */
function checkAppImports(context: Context): Visitor {
  const owner = appOwner(context.filename);
  if (owner === undefined || context.filename.endsWith('.test.ts')) {
    return {};
  }
  const server = join(owner, 'server');

  const check = (source: ESTree.Expression | null) => {
    if (source?.type !== 'Literal' || typeof source.value !== 'string') {
      return;
    }
    if (!source.value.startsWith('.')) {
      return;
    }
    const target = relative(server, resolve(dirname(context.filename), source.value));
    if (target.startsWith('..')) {
      return;
    }
    context.report({ node: source, messageId: 'appServer' });
  };

  return {
    ImportDeclaration: (node) => check(node.source),
    ExportNamedDeclaration: (node) => check(node.source),
    ExportAllDeclaration: (node) => check(node.source),
    ImportExpression: (node) => check(node.source),
  };
}

/**
 * A Nuxt app's code runs in the browser, so it never imports its own `server/`. What the app and
 * the server both read, such as the contract, lives in `shared/`. Tests may drive the real server.
 */
export const noAppServerImports = defineRule({
  meta: {
    type: 'problem',
    docs: { description: "Disallow an import in app code from its own Nuxt app's server/" },
    schema: [],
    messages: {
      appServer: 'app/ cannot import from server/. Move what both read into shared/.',
    },
  },
  create: checkAppImports,
});
