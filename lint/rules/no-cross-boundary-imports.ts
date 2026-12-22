import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { defineRule } from 'vite-plus/lint/plugins';
import type { Context, Visitor } from 'vite-plus/lint/plugins';
import { addedTo } from './added-to.ts';
import { importSources } from './import-sources.ts';
import { workspaceRoot } from '../../check-tasks/workspace-root.ts';
import { ruleUrl } from '../rule-url.ts';

/** `boundary/<name>` for any path inside that boundary. */
function boundaryOfPath(root: string, path: string, boundary: string): string | undefined {
  const [folder, name, ...rest] = relative(root, path).split(sep);
  return folder === boundary && rest.length > 0 ? `${boundary}/${name}` : undefined;
}

/** Each boundary's package name, read from its `package.json`. */
function boundaryPackages(root: string, boundary: string): Map<string, string> {
  const services = join(root, boundary);
  const packages = new Map<string, string>();
  if (!existsSync(services)) {
    return packages;
  }
  for (const name of readdirSync(services)) {
    const manifest = join(services, name, 'package.json');
    if (!existsSync(manifest)) {
      continue;
    }
    const pkg: { name?: unknown } = JSON.parse(readFileSync(manifest, 'utf8'));
    if (typeof pkg.name === 'string') {
      packages.set(pkg.name, `${boundary}/${name}`);
    }
  }
  return packages;
}

function packageName(specifier: string): string {
  const parts = specifier.split('/');
  return (specifier.startsWith('@') ? parts.slice(0, 2) : parts.slice(0, 1)).join('/');
}

/** The top-level folders whose subfolders are always boundaries. The rule's option adds more. */
const BUILT_IN_BOUNDARIES: readonly string[] = ['services'];

/** The boundary of a path, `folder/<name>`, in the first boundary folder that holds it. */
function boundaryAmong(root: string, path: string, boundaries: string[]): string | undefined {
  for (const boundary of boundaries) {
    const found = boundaryOfPath(root, path, boundary);
    if (found !== undefined) {
      return found;
    }
  }
  return undefined;
}

/** The package name of each boundary in every boundary folder. */
function everyBoundaryPackage(root: string, boundaries: string[]): Map<string, string> {
  return new Map(boundaries.flatMap((boundary) => [...boundaryPackages(root, boundary)]));
}

/** Reports each import of code from a boundary other than the file's own. */
function checkAllBoundaries(context: Context): Visitor {
  const root = workspaceRoot(dirname(context.filename));
  if (root === undefined) {
    return {};
  }
  const boundaries = addedTo(BUILT_IN_BOUNDARIES, context);
  const from = boundaryAmong(root, context.filename, boundaries);
  let packages: Map<string, string> | undefined;

  return importSources((source) => {
    const specifier = source.value;
    const to = specifier.startsWith('.')
      ? boundaryAmong(root, resolve(dirname(context.filename), specifier), boundaries)
      : (packages ??= everyBoundaryPackage(root, boundaries)).get(packageName(specifier));
    if (to === undefined || to === from) {
      return;
    }
    context.report({
      node: source,
      messageId: 'crossBoundary',
      data: { from: from ?? 'this package', to },
    });
  });
}

/**
 * Each subfolder of the workspace's `services` folder is a service: a program that other code calls
 * over its API, such as HTTP. So code outside a service never imports code from inside it. Each
 * service is a boundary of its own. The rule's option adds
 * top-level folders of the workspace whose subfolders are boundaries too, as in
 * `['error', ['apps']]`.
 *
 * @example
 * Fails, in `services/alpha/src/index.ts`:
 * ```ts
 * import { db } from '../../beta/src/db.ts';
 * ```
 * Passes:
 * ```ts
 * import { db } from '../db/client.ts';
 * import { contract } from '@magicians/kit';
 * ```
 */
export const noCrossBoundaryImports = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow an import of code from across a set of boundary paths',
      url: ruleUrl('no-cross-boundary-imports'),
    },
    schema: [
      {
        type: 'array',
        items: { type: 'string' },
        uniqueItems: true,
      },
    ],
    messages: {
      crossBoundary:
        '{{from}} cannot import from {{to}}. Call the API of {{to}}, or move the code that both use to a package outside both.',
    },
  },
  create: checkAllBoundaries,
});
