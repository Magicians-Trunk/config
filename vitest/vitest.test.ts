import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import type { TestProjectInlineConfiguration } from 'vite-plus/test/config';
import {
  SUSPENSE_NOTICE,
  appLoadedFirst,
  createVitestConfig,
  dropSuspenseNotice,
  nuxtTestProject,
  unshippedSourceMaps,
} from './vitest.ts';

/** The files of the made-up disk, by path, which the source-map plugin reads. */
const disk = vi.hoisted(() => new Map<string, string>());

/** The made-up folder of the made-up disk. */
const DISK = join(sep, 'memory-disk');

/**
 * `node:fs` and `node:fs/promises`, which read a file under the made-up folder from `disk`. A
 * read of any other file reaches the disk.
 */
vi.mock('node:fs', async (real) => {
  const fs = await real<typeof import('node:fs')>();
  const existsSync = (path: string) =>
    path.startsWith(`${DISK}${sep}`) ? disk.has(path) : fs.existsSync(path);
  return { ...fs, existsSync, default: { ...fs, existsSync } };
});
vi.mock('node:fs/promises', async (real) => {
  const fs = await real<typeof import('node:fs/promises')>();
  const readFile = async (path: string, encoding: BufferEncoding) =>
    path.startsWith(`${DISK}${sep}`) ? (disk.get(path) ?? '') : fs.readFile(path, encoding);
  return { ...fs, readFile, default: { ...fs, readFile } };
});

/** The transpile list that the fake defineVitestProject inlines. */
const fake = vi.hoisted(() => ({ inlined: [] as (string | RegExp)[] }));

// defineVitestProject loads a whole Nuxt app. This one gives back its input, with the transpile
// list it inlines.
vi.mock('@nuxt/test-utils/config', () => ({
  defineVitestProject: vi.fn<
    (project: TestProjectInlineConfiguration) => Promise<TestProjectInlineConfiguration>
  >(async (project) => ({
    ...project,
    test: { ...project.test, server: { deps: { inline: [...fake.inlined] } } },
  })),
}));

/** A file of this folder, `vitest`, by its path from the folder. */
const own = (file: string) => fileURLToPath(new URL(`./${file}`, import.meta.url));

/** The setup that frees each wrapper a test unmounted, first in each Nuxt test project. */
const unmountedWrappers = fileURLToPath(new URL('./nuxt/unmounted-wrappers.ts', import.meta.url));
/** The setup that fails a test on an error Vue only logs, second in each Nuxt test project. */
const unhandledVueErrors = fileURLToPath(
  new URL('./nuxt/unhandled-vue-errors.ts', import.meta.url),
);
/** The setup that loads what Nuxt UI loads on first use, third in each Nuxt test project. */
const lazyComponents = fileURLToPath(new URL('./nuxt/lazy-components.ts', import.meta.url));

describe('createVitestConfig', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    fake.inlined = [];
  });

  it('leaves the worker count to Vitest in CI, where it follows the runner’s CPU limit', () => {
    vi.stubEnv('CI', 'true');

    expect(createVitestConfig().test?.maxWorkers).toBeUndefined();
  });

  it('leaves the worker count to Vitest outside CI', () => {
    vi.stubEnv('CI', '');

    expect(createVitestConfig().test?.maxWorkers).toBeUndefined();
  });

  it('makes the TMPDIR once for the run, so no test file’s hook touches the disk', () => {
    const { test } = createVitestConfig();

    expect(test?.globalSetup).toEqual([own('temp-folder/own-temp-folder.ts')]);
    expect(test?.setupFiles).toEqual([own('repository-git/no-repository-git.ts')]);
  });

  it('takes a Nuxt test project that nuxtTestProject made, awaited or not', async () => {
    const made = await nuxtTestProject({ test: { name: 'window' } });
    const later = nuxtTestProject({ test: { name: 'later' } });

    const config = createVitestConfig({ test: { projects: [made, later] } });

    expect(config.test?.projects?.[0]).toBe(made);
    await expect(config.test?.projects?.[1]).resolves.toBe(await later);
  });

  it('refuses a Nuxt test project that nuxtTestProject did not make, awaited or not', async () => {
    const bare = { test: { name: 'app', environment: 'nuxt' } };

    expect(() => createVitestConfig({ test: { projects: [bare] } })).toThrow(
      'Make each Nuxt test project with nuxtTestProject.',
    );
    const [later] = createVitestConfig({ test: { projects: [Promise.resolve(bare)] } }).test
      ?.projects ?? [''];
    await expect(later).rejects.toThrow('Make each Nuxt test project with nuxtTestProject.');
  });

  it('drops Vue’s <Suspense> notice from the log, and shows every other line', () => {
    const { test } = createVitestConfig();

    expect(
      test?.onConsoleLog?.(
        `${SUSPENSE_NOTICE} and its API will likely change.\n`,
        'stdout',
        undefined,
      ),
    ).toBe(false);
    expect(test?.onConsoleLog?.('The dialog opened.\n', 'stdout', undefined)).toBeUndefined();
  });

  it('shows the notice with another line that was logged in the same moment', () => {
    const { test } = createVitestConfig();

    expect(
      test?.onConsoleLog?.(`${SUSPENSE_NOTICE}.\nThe dialog opened.\n`, 'stdout', undefined),
    ).toBeUndefined();
  });

  it('gives the root config the same filter, which shows a line that is not the notice', () => {
    expect(dropSuspenseNotice(`${SUSPENSE_NOTICE}.\n`)).toBe(false);
    expect(dropSuspenseNotice('The dialog opened.\n')).toBe(true);
  });

  it('hands every line but the <Suspense> notice to the package’s own onConsoleLog', () => {
    const packageLog = vi.fn<(log: string) => boolean>((log) => !log.startsWith('Noise'));
    const { test } = createVitestConfig({ test: { onConsoleLog: packageLog } });

    expect(test?.onConsoleLog?.(`${SUSPENSE_NOTICE}.\n`, 'stdout', undefined)).toBe(false);
    expect(test?.onConsoleLog?.('Noise\n', 'stderr', undefined)).toBe(false);
    expect(test?.onConsoleLog?.('The dialog opened.\n', 'stdout', undefined)).toBe(true);
    expect(packageLog.mock.calls).toEqual([
      ['Noise\n', 'stderr', undefined],
      ['The dialog opened.\n', 'stdout', undefined],
    ]);
  });

  it('leaves the other projects as they are', () => {
    const node = { test: { name: 'node', server: { deps: { inline: ['reka-ui'] } } } };

    const config = createVitestConfig({ test: { projects: ['packages/*', node] } });

    expect(config.test?.projects).toEqual([
      'packages/*',
      { test: { name: 'node', server: { deps: { inline: ['reka-ui'] } } } },
    ]);
  });
});

describe('nuxtTestProject', () => {
  afterEach(() => {
    fake.inlined = [];
  });

  it('has Node load reka-ui, and Vite the rest of the transpile list', async () => {
    const nuxtModules = /\/node_modules\/(.*\/)?nuxt\//;
    fake.inlined = [nuxtModules, '@nuxt/ui', 'reka-ui'];

    const made = await nuxtTestProject({ test: { name: 'window' } });

    expect(made.test?.server?.deps?.inline).toEqual([nuxtModules, '@nuxt/ui']);
  });

  it('loads the app once for each worker, whatever the project sets', async () => {
    const none = await nuxtTestProject({ test: { name: 'window' } });
    const isolated = await nuxtTestProject({ test: { name: 'window', isolate: true } });

    expect(none.test?.isolate).toBe(false);
    expect(isolated.test?.isolate).toBe(false);
  });

  it('frees the wrappers a test unmounts, by a setup file before its own', async () => {
    const one = await nuxtTestProject({ test: { setupFiles: 'test/setup.ts' } });
    const many = await nuxtTestProject({
      test: { setupFiles: ['test/first.ts', 'test/second.ts'] },
    });
    const none = await nuxtTestProject({ test: {} });

    expect(one.test?.setupFiles).toEqual([
      unmountedWrappers,
      unhandledVueErrors,
      lazyComponents,
      'test/setup.ts',
    ]);
    expect(many.test?.setupFiles).toEqual([
      unmountedWrappers,
      unhandledVueErrors,
      lazyComponents,
      'test/first.ts',
      'test/second.ts',
    ]);
    expect(none.test?.setupFiles).toEqual([unmountedWrappers, unhandledVueErrors, lazyComponents]);
  });

  it('makes the TMPDIR once for the run, by a global setup before its own', async () => {
    const none = await nuxtTestProject({ test: {} });
    const one = await nuxtTestProject({ test: { globalSetup: 'test/global.ts' } });

    expect(none.test?.globalSetup).toEqual([own('temp-folder/own-temp-folder.ts')]);
    expect(one.test?.globalSetup).toEqual([
      own('temp-folder/own-temp-folder.ts'),
      'test/global.ts',
    ]);
  });

  it('loads the app as each test file loads, after the plugins of the project', async () => {
    const plugin = { name: 'mine' };

    expect((await nuxtTestProject({ test: {} })).plugins).toEqual([appLoadedFirst]);
    expect((await nuxtTestProject({ plugins: [plugin], test: {} })).plugins).toEqual([
      plugin,
      appLoadedFirst,
    ]);
  });

  it('refuses a project that defineVitestProject gives back with no transpile list', async () => {
    const { defineVitestProject } = await import('@nuxt/test-utils/config');
    vi.mocked(defineVitestProject).mockResolvedValueOnce({ test: { name: 'bare' } });

    await expect(nuxtTestProject({ test: { name: 'bare' } })).rejects.toThrow(
      'defineVitestProject made a Nuxt test project with no packages to inline.',
    );
  });
});

/** What the plugin that loads the app makes of a file's code. */
const transform = (code: string, id: string) => appLoadedFirst.transform(code, id);

describe('appLoadedFirst', () => {
  const test = "import { it } from 'vitest';";

  it('loads the app after the code of a test file, on a line of its own', () => {
    const loaded = {
      code: `${test}\nawait import('#app/nuxt-vitest-app-entry');\n`,
      map: null,
    };
    expect(transform(test, '/app/a.test.ts')).toEqual(loaded);
    expect(transform(test, '/app/a.test.ts?v=1')).toEqual(loaded);
  });

  it('leaves a file that is no test, and a test that runs with no Nuxt app', () => {
    const inNode = `/** @vitest-environment node */\n${test}`;
    const inNuxt = `/** @vitest-environment nuxt */\n${test}`;
    expect(transform(test, '/app/a.ts')).toBeNull();
    expect(transform(inNode, '/app/a.test.ts')).toBeNull();
    expect(transform(inNuxt, '/app/a.test.ts')).not.toBeNull();
  });
});

describe('unshippedSourceMaps', () => {
  /** The folder of an installed package on the made-up disk. */
  const lib = join(DISK, 'node_modules', '@pnpm', 'reader', 'lib');

  afterEach(() => disk.clear());

  it('drops the comment of a package file whose map the package does not ship', async () => {
    disk.set(join(lib, 'index.js'), 'export const read = 1;\n//# sourceMappingURL=index.js.map');

    expect(await unshippedSourceMaps.load(join(lib, 'index.js'))).toEqual({
      code: 'export const read = 1;\n',
      map: null,
    });
  });

  it('reads the file of a request with a query by its path', async () => {
    disk.set(join(lib, 'index.js'), 'export const read = 1;\n//# sourceMappingURL=index.js.map\n');

    expect(await unshippedSourceMaps.load(`${join(lib, 'index.js')}?v=1`)).toEqual({
      code: 'export const read = 1;\n',
      map: null,
    });
  });

  it('leaves Vite to load a package file whose map the package ships', async () => {
    disk.set(join(lib, 'index.js'), 'export const read = 1;\n//# sourceMappingURL=index.js.map');
    disk.set(join(lib, 'index.js.map'), '{}');

    expect(await unshippedSourceMaps.load(join(lib, 'index.js'))).toBeNull();
  });

  it('leaves Vite to load a package file with its map inline, or with no map', async () => {
    disk.set(join(lib, 'inline.js'), 'export {};\n//# sourceMappingURL=data:application/json,{}');
    disk.set(join(lib, 'plain.js'), 'export {};\n');

    expect(await unshippedSourceMaps.load(join(lib, 'inline.js'))).toBeNull();
    expect(await unshippedSourceMaps.load(join(lib, 'plain.js'))).toBeNull();
  });

  it("leaves Vite to load The Trunk's own code, whatever its comment names", async () => {
    disk.set(join(DISK, 'src', 'main.ts'), 'export {};\n//# sourceMappingURL=main.js.map');

    expect(await unshippedSourceMaps.load(join(DISK, 'src', 'main.ts'))).toBeNull();
  });

  it('is a plugin of every package config', () => {
    expect(createVitestConfig().plugins).toContain(unshippedSourceMaps);
  });
});
