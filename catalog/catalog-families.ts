/** The catalog of `pnpm-workspace.yaml`: each package's name, with the version that it pins. */
export type Catalog = Record<string, string>;

/** A package's manifest, as far as the check reads it. */
export interface Manifest {
  version: string;
  dependencies: Record<string, string>;
}

/** Whether `value` is an object whose every value is a string. */
function isStringRecord(value: unknown): value is Record<string, string> {
  return (
    typeof value === 'object' &&
    value !== null &&
    Object.values(value).every((entry) => typeof entry === 'string')
  );
}

/** The catalog of a parsed `pnpm-workspace.yaml`. Throws when it has none of names and versions. */
export function catalogOf(workspace: unknown): Catalog {
  const catalog =
    typeof workspace === 'object' && workspace !== null && 'catalog' in workspace
      ? workspace.catalog
      : undefined;
  if (!isStringRecord(catalog)) {
    throw new Error('pnpm-workspace.yaml holds no catalog of package names and versions.');
  }
  return catalog;
}

/** A parsed `package.json`, as a Manifest. Throws when its version or dependencies are not strings. */
export function manifestOf(value: unknown): Manifest {
  if (
    typeof value === 'object' &&
    value !== null &&
    'version' in value &&
    typeof value.version === 'string'
  ) {
    const dependencies = 'dependencies' in value ? value.dependencies : {};
    if (isStringRecord(dependencies)) {
      return { version: value.version, dependencies };
    }
  }
  throw new Error('The package.json has no version, or dependencies that are not all strings.');
}

/**
 * The families of packages that release together, at one version. Each is a list of names, in
 * which a name that ends in `*` stands for each package whose name starts with what is before it. A
 * Dependabot group can hold
 * more than one family, so the groups in `.github/dependabot.yml` do not name them.
 */
const FAMILIES: readonly (readonly string[])[] = [
  ['vitest', '@vitest/*'],
  ['@orpc/*'],
  ['@tiptap/*'],
  ['@jsonforms/*'],
  ['@unovis/*'],
  ['@modelcontextprotocol/*'],
  ['tailwindcss', '@tailwindcss/node'],
  ['memfs', '@jsonjoy.com/fs-*'],
];

/** Whether `name` is one that `pattern` names: the name itself, or one that starts as its `*` says. */
function names(pattern: string, name: string): boolean {
  return pattern.endsWith('*') ? name.startsWith(pattern.slice(0, -1)) : name === pattern;
}

/** What npm takes before an exact version: `=`, spaces and `v`, each of them or none. */
const EXACT_PREFIX = /^=?\s*v?(?=\d)/;

/** The version that `pin` names, without what npm takes before it. */
const exact = (pin: string): string => pin.replace(EXACT_PREFIX, '');

/** One line for each family whose packages in the catalog pin more than one version. */
export function familyDifferences(catalog: Catalog): string[] {
  return FAMILIES.flatMap((family) => {
    const members = Object.entries(catalog).filter(([name]) =>
      family.some((pattern) => names(pattern, name)),
    );
    if (new Set(members.map(([, version]) => exact(version))).size < 2) {
      return [];
    }
    const versions = members.map(([name, version]) => `${name} ${version}`).join(', ');
    return [`The family ${family.join(' and ')} pins more than one version: ${versions}.`];
  });
}

/** The packages of the catalog that Vite+ pins: vitest, its `@vitest` packages and the `vite` alias. */
const VITE_PLUS_PINS = ['vite', 'vitest', '@vitest/*'];

/**
 * One line for each of Vite+'s pins that the catalog pins at another version. Dependabot does not
 * move the `vite` alias (see: Tooling Standards, Dependabot).
 */
export function vitePlusDifferences(catalog: Catalog, vitePlus: Manifest): string[] {
  const pins = Object.entries(vitePlus.dependencies).filter(([name]) =>
    VITE_PLUS_PINS.some((pattern) => names(pattern, name)),
  );
  return pins.flatMap(([name, version]) => {
    const catalogued = catalog[name];
    return catalogued === undefined || exact(catalogued) === exact(version)
      ? []
      : [
          `The catalog pins ${name} ${catalogued}, and vite-plus ${vitePlus.version} pins ${version}.`,
        ];
  });
}
