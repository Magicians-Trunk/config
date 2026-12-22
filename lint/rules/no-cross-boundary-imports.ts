import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { defineRule } from 'vite-plus/lint/plugins';
import type { Context, Visitor } from 'vite-plus/lint/plugins';
import { addedTo, optionAt } from './added-to.ts';
import { importSources } from './import-sources.ts';
import type { ImportSource } from './import-sources.ts';
import { workspaceRoot } from '../../check-tasks/workspace-root.ts';
import { ruleUrl } from '../rule-url.ts';

/** `boundary/<name>` for any path inside that boundary. */
function boundaryOfPath(root: string, path: string, boundary: string): string | undefined {
  const [folder, name, ...rest] = relative(root, path).split(sep);
  return folder === boundary && rest.length > 0 ? `${boundary}/${name}` : undefined;
}

/** The package name that the `package.json` at `manifest` gives, or undefined where none does. */
function manifestName(manifest: string): string | undefined {
  if (!existsSync(manifest)) {
    return undefined;
  }
  const { name }: { name?: unknown } = JSON.parse(readFileSync(manifest, 'utf8'));
  return typeof name === 'string' ? name : undefined;
}

/** Each boundary's package name, read from its `package.json`. */
function boundaryPackages(root: string, boundary: string): Map<string, string> {
  const services = join(root, boundary);
  const packages = new Map<string, string>();
  if (!existsSync(services)) {
    return packages;
  }
  for (const name of readdirSync(services)) {
    const packageOf = manifestName(join(services, name, 'package.json'));
    if (packageOf !== undefined) {
      packages.set(packageOf, `${boundary}/${name}`);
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

/**
 * The name of the package that holds `path`, from the nearest `package.json` that gives one, in
 * `path` or above it. It is undefined where none does.
 */
function packageHolding(path: string): string | undefined {
  for (let folder = path; dirname(folder) !== folder; folder = dirname(folder)) {
    const name = manifestName(join(folder, 'package.json'));
    if (name !== undefined) {
      return name;
    }
  }
  return undefined;
}

/** The path that a relative import names, or undefined for the import of a package. */
function relativeTarget(filename: string, specifier: string): string | undefined {
  return specifier.startsWith('.') ? resolve(dirname(filename), specifier) : undefined;
}

/**
 * Finds the package that an import reaches, where the option's `packages` names it and the file is
 * not in it.
 */
function namedPackageOf(context: Context): (specifier: string) => string | undefined {
  const named = addedTo([], optionAt(context, 'packages'));
  if (named.length === 0) {
    return () => undefined;
  }
  const own = packageHolding(context.filename);
  return (specifier) => {
    const target = relativeTarget(context.filename, specifier);
    const reached = target === undefined ? packageName(specifier) : packageHolding(target);
    return reached !== undefined && reached !== own && named.includes(reached)
      ? reached
      : undefined;
  };
}

/** Finds the boundary folder that an import crosses into, in the workspace at `root`. */
function crossedFolder(
  context: Context,
  root: string,
): (specifier: string) => { from: string; to: string } | undefined {
  const boundaries = addedTo(BUILT_IN_BOUNDARIES, optionAt(context, 'folders'));
  const from = boundaryAmong(root, context.filename, boundaries);
  let packages: Map<string, string> | undefined;
  return (specifier) => {
    const target = relativeTarget(context.filename, specifier);
    const to =
      target === undefined
        ? (packages ??= everyBoundaryPackage(root, boundaries)).get(packageName(specifier))
        : boundaryAmong(root, target, boundaries);
    return to === undefined || to === from ? undefined : { from: from ?? 'this package', to };
  };
}

/** Reports each import of a package that the option names, or of code from another boundary folder. */
function checkAllBoundaries(context: Context): Visitor {
  const root = workspaceRoot(dirname(context.filename));
  const namedPackage = namedPackageOf(context);
  const crossed = root === undefined ? () => undefined : crossedFolder(context, root);
  const check = ({ name: source, node }: ImportSource) => {
    const name = namedPackage(source);
    if (name !== undefined) {
      const file = root === undefined ? context.filename : relative(root, context.filename);
      context.report({
        node,
        messageId: 'namedPackage',
        data: { file, source, name },
      });
      return;
    }
    const data = crossed(source);
    if (data !== undefined) {
      context.report({ node, messageId: 'crossBoundary', data });
    }
  };
  return {
    ...importSources(check),
    // The type `import('@acme/app').Note`, which `importSources` leaves out.
    TSImportType: ({ source }) => check({ name: source.value, node: source }),
  };
}

/**
 * Each subfolder of the workspace's `services` folder is a service: a program that other code calls
 * over its API, such as HTTP. So code outside a service never imports code from inside it. Each
 * service is a boundary of its own. The option's `folders` adds top-level folders of the workspace
 * whose subfolders are boundaries too, as in `['error', { folders: ['apps'] }]`.
 *
 * The option's `packages` names the packages that the linted code may not import, by any form of
 * import. A package names them in its own lint config, such as a library that may not import the
 * app that uses it, as in `['error', { packages: ['@acme/app'] }]`. A relative import into the
 * folder of a named package is an import of it too. With no package named, the rule checks none.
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
        type: 'object',
        properties: {
          folders: {
            type: 'array',
            description: 'Top-level folders whose subfolders are boundaries, beside services',
            items: { type: 'string' },
            uniqueItems: true,
          },
          packages: {
            type: 'array',
            description: 'Packages that the linted code may not import',
            items: { type: 'string' },
            uniqueItems: true,
          },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      namedPackage:
        '{{file}} imports {{source}}, but the import boundary of its lint config names {{name}}. Move the code that both use to a package that both can import.',
      crossBoundary:
        '{{from}} cannot import from {{to}}. Call the API of {{to}}, or move the code that both use to a package outside both.',
    },
  },
  create: checkAllBoundaries,
});
