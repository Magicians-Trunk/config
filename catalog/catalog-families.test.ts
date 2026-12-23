import { describe, expect, it } from 'vite-plus/test';
import {
  catalogOf,
  familyDifferences,
  manifestOf,
  vitePlusDifferences,
} from './catalog-families.ts';

describe('catalogOf', () => {
  it('gives the catalog of a parsed pnpm-workspace.yaml', () => {
    expect(catalogOf({ packages: ['packages/*'], catalog: { vitest: '5.1.2' } })).toEqual({
      vitest: '5.1.2',
    });
  });

  it('throws for a workspace with no catalog, or a catalog of more than versions', () => {
    const message = 'pnpm-workspace.yaml holds no catalog of package names and versions.';
    expect(() => catalogOf(null)).toThrow(message);
    expect(() => catalogOf({ packages: [] })).toThrow(message);
    expect(() => catalogOf({ catalog: { vitest: 5 } })).toThrow(message);
  });
});

describe('manifestOf', () => {
  it('gives the version and dependencies of a parsed package.json, and none for no dependencies', () => {
    expect(
      manifestOf({ name: 'vite-plus', version: '1.10.0', dependencies: { vitest: '5.1.2' } }),
    ).toEqual({
      version: '1.10.0',
      dependencies: { vitest: '5.1.2' },
    });
    expect(manifestOf({ version: '1.10.0' })).toEqual({ version: '1.10.0', dependencies: {} });
  });

  it('throws for a package.json with no version, or with dependencies that are not strings', () => {
    const message = 'The package.json has no version, or dependencies that are not all strings.';
    expect(() => manifestOf('1.10.0')).toThrow(message);
    expect(() => manifestOf({ version: 1 })).toThrow(message);
    expect(() => manifestOf({ version: '1.10.0', dependencies: { vitest: 5 } })).toThrow(message);
  });
});

describe('familyDifferences', () => {
  it('passes a catalog in which each family pins one version, and leaves other packages alone', () => {
    expect(
      familyDifferences({
        vitest: '5.1.2',
        '@vitest/coverage-v8': '5.1.2',
        '@orpc/server': '1.15.4',
        '@orpc/zod': '1.15.4',
        '@codemirror/view': '6.44.2',
        '@codemirror/state': '6.7.6',
      }),
    ).toEqual([]);
  });

  it('names each family that pins more than one version, with each of its packages', () => {
    expect(
      familyDifferences({
        vitest: '5.1.2',
        '@vitest/coverage-v8': '5.1.1',
        '@vitest/browser-playwright': '5.1.2',
        vite: '8.0.0',
        tailwindcss: '4.3.5',
        '@tailwindcss/node': '4.3.4',
      }),
    ).toEqual([
      'The family vitest and @vitest/* pins more than one version: vitest 5.1.2, @vitest/coverage-v8 5.1.1, @vitest/browser-playwright 5.1.2.',
      'The family tailwindcss and @tailwindcss/node pins more than one version: tailwindcss 4.3.5, @tailwindcss/node 4.3.4.',
    ]);
  });

  it('knows memfs and each of its inner packages as one family, and no other package of their scope', () => {
    expect(
      familyDifferences({
        memfs: '4.80.1',
        '@jsonjoy.com/fs-core': '4.80.1',
        '@jsonjoy.com/fs-node': '4.80.0',
        '@jsonjoy.com/fs-fsa-to-node': '4.80.1',
        '@jsonjoy.com/fs-print': '4.79.0',
        '@jsonjoy.com/util': '1.9.0',
      }),
    ).toEqual([
      'The family memfs and @jsonjoy.com/fs-* pins more than one version: memfs 4.80.1, @jsonjoy.com/fs-core 4.80.1, @jsonjoy.com/fs-node 4.80.0, @jsonjoy.com/fs-fsa-to-node 4.80.1, @jsonjoy.com/fs-print 4.79.0.',
    ]);
  });

  it('counts a version with = before it as that version', () => {
    expect(familyDifferences({ memfs: '=4.80.1', '@jsonjoy.com/fs-core': '4.80.1' })).toEqual([]);
    expect(familyDifferences({ memfs: '=4.80.1', '@jsonjoy.com/fs-core': '=4.80.0' })).toEqual([
      'The family memfs and @jsonjoy.com/fs-* pins more than one version: memfs =4.80.1, @jsonjoy.com/fs-core =4.80.0.',
    ]);
  });

  it('reads a scope as its own packages only, not as a longer name that starts the same', () => {
    expect(familyDifferences({ '@orpc/server': '1.0.0', '@orpcx/server': '2.0.0' })).toEqual([]);
  });
});

describe('vitePlusDifferences', () => {
  const vitePlus = {
    version: '1.10.0',
    dependencies: {
      vite: 'npm:@voidzero-dev/vite-plus-core@8.4.2000',
      vitest: '5.1.2',
      '@vitest/spy': '5.1.2',
      oxlint: '=1.97.0',
    },
  };

  it("passes a catalog that pins Vite+'s packages as Vite+ does, and leaves Vite+'s other pins alone", () => {
    expect(
      vitePlusDifferences(
        { vite: 'npm:@voidzero-dev/vite-plus-core@8.4.2000', vitest: '5.1.2', oxlint: '1.96.0' },
        vitePlus,
      ),
    ).toEqual([]);
  });

  it('reads each way that npm takes to write one exact version as that version', () => {
    for (const pin of ['= 4.80.1', '=v4.80.1', 'v4.80.1']) {
      expect(familyDifferences({ memfs: pin, '@jsonjoy.com/fs-core': '4.80.1' })).toEqual([]);
    }
    expect(familyDifferences({ memfs: '^4.80.1', '@jsonjoy.com/fs-core': '4.80.1' })).toEqual([
      'The family memfs and @jsonjoy.com/fs-* pins more than one version: memfs ^4.80.1, @jsonjoy.com/fs-core 4.80.1.',
    ]);
  });

  it('counts a version with = before it as that version, in the catalog and in Vite+', () => {
    const dependencies = { vitest: '=5.1.2', '@vitest/spy': '5.1.2' };
    expect(
      vitePlusDifferences(
        { vitest: '5.1.2', '@vitest/spy': '=5.1.2' },
        { version: '1.10.0', dependencies },
      ),
    ).toEqual([]);
  });

  it('names each package of the catalog that Vite+ pins at another version, its vite alias too', () => {
    expect(
      vitePlusDifferences(
        { vite: 'npm:@voidzero-dev/vite-plus-core@8.3.0', vitest: '5.1.1', zod: '4.6.7' },
        vitePlus,
      ),
    ).toEqual([
      'The catalog pins vite npm:@voidzero-dev/vite-plus-core@8.3.0, and vite-plus 1.10.0 pins npm:@voidzero-dev/vite-plus-core@8.4.2000.',
      'The catalog pins vitest 5.1.1, and vite-plus 1.10.0 pins 5.1.2.',
    ]);
  });
});
