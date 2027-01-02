import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite-plus';
import { defineConfig, mergeConfig } from 'vite-plus/test/config';
import type {
  TestProjectConfiguration,
  TestProjectInlineConfiguration,
  UserWorkspaceConfig,
  ViteUserConfig,
} from 'vite-plus/test/config';

/** The setup that refuses each run of git by a test in the repository it runs from. */
const noRepositoryGit = fileURLToPath(
  new URL(`./repository-git/no-repository-git${extname(import.meta.filename)}`, import.meta.url),
);

/**
 * The global setup every test run runs with: a TMPDIR of the run's own, which goes when the run
 * ends. Vitest runs it for each config that lists it, so a root run of several packages runs it
 * once for each. The first makes the folder, and the rest use it.
 */
export const testGlobalSetup = [
  fileURLToPath(
    new URL(`./temp-folder/own-temp-folder${extname(import.meta.filename)}`, import.meta.url),
  ),
];

/**
 * The setup that `createVitestConfig` gives each test file: no git in the repository, and
 * no code in a Node.js process of its own.
 * `nuxtTestProject` does not add it to a Nuxt test project.
 */
export const testSetup = [noRepositoryGit];

/** The setup of each Nuxt test project, which frees each wrapper a test unmounted. */
const unmountedWrappers = fileURLToPath(
  new URL(`./nuxt/unmounted-wrappers${extname(import.meta.filename)}`, import.meta.url),
);

/** The setup of each Nuxt test project, which fails a test on an error that Vue only logs. */
const unhandledVueErrors = fileURLToPath(
  new URL(`./nuxt/unhandled-vue-errors${extname(import.meta.filename)}`, import.meta.url),
);

/** The setup of each Nuxt test project, which loads the components Nuxt UI loads on first use. */
const lazyComponents = fileURLToPath(
  new URL(`./nuxt/lazy-components${extname(import.meta.filename)}`, import.meta.url),
);

/**
 * What each Nuxt test project changes in the Nuxt app it runs. Nuxt's navigation repaint is off: it
 * holds each navigation, `mountSuspended`'s on its route too, on a frame and a real timer, which no
 * test moves. Built apps keep it. `defineVitestProject` loads Nuxt with these, so they go in its
 * input.
 *
 * `isolate: false` runs the test files of one Vitest worker after each other, with the same modules
 * and the same window. So the app loads once for each worker, not once for each test file.
 */
const NUXT_UNDER_TEST = {
  test: {
    isolate: false,
    environment: 'nuxt',
    environmentOptions: { nuxt: { overrides: { experimental: { navigationRepaint: false } } } },
  },
} satisfies TestProjectInlineConfiguration;

/**
 * The packages that Node loads in a Nuxt test project, though a Nuxt module puts them on Nuxt's
 * transpile list. `defineVitestProject` sends that whole list through Vite, one file at a time, in
 * the setup hook of each test file. Nuxt UI puts reka-ui on it. reka-ui ships plain ES modules,
 * which Node loads as it loads Vue.
 */
const LOADED_BY_NODE = ['reka-ui'];

/** A test file, by its id in Vite, which can end in a query. */
const TEST_FILE = /\.test\.[cm]?[jt]sx?(?:\?|$)/;

/** The comment that runs a test file in an environment with no Nuxt app. */
const NO_NUXT_APP = /@vitest-environment\s+(?!nuxt\b)/;

/**
 * The plugin that loads the Nuxt app at the end of each test file of a Nuxt test project.
 * `@nuxt/test-utils` starts the app in a `beforeAll` hook, which else loads it too: Vite compiles
 * each module of the app while the hook's time limit runs, and a busy machine takes longer than the
 * limit. An import has no limit. The app loads after the file's mocks and its own code, as in the
 * hook. The code goes on the last line, so each line of the file keeps its number.
 */
export const appLoadedFirst = {
  name: 'magicians:app-loaded-first',
  enforce: 'pre',
  /** Vite's transform hook. It gives a test file's code with the load after it, and null for any other file. */
  transform(code: string, id: string) {
    return TEST_FILE.test(id) && !NO_NUXT_APP.test(code)
      ? { code: `${code}\nawait import('#app/nuxt-vitest-app-entry');\n`, map: null }
      : null;
  },
} satisfies Plugin;

/** The Nuxt test projects that `nuxtTestProject` made. */
const madeForNuxt = new WeakSet<UserWorkspaceConfig>();

/**
 * A Nuxt test project, as `defineVitestProject` makes it from `project`, with its Nuxt app changed as
 * `NUXT_UNDER_TEST` says. It has `isolate: false`, whatever `project` sets. So what a test file
 * leaves behind, such as a stub, reaches the next file of its worker. `appLoadedFirst` loads the
 * app as the first test file of a worker loads, and the next files find it loaded. Node loads the
 * packages of `LOADED_BY_NODE`. The run's own TMPDIR (`testGlobalSetup`) is its first global setup,
 * and `unmountedWrappers`, `unhandledVueErrors` and `lazyComponents` its first setup files. Every
 * Nuxt test project is made with it, and `createVitestConfig` refuses one that is not.
 */
export async function nuxtTestProject(
  project: TestProjectInlineConfiguration,
): Promise<TestProjectInlineConfiguration> {
  // Only a package with Nuxt test projects has @nuxt/test-utils, so it loads here.
  const { defineVitestProject } = await import('@nuxt/test-utils/config');
  const made = await defineVitestProject(mergeConfig(project, NUXT_UNDER_TEST));
  const deps = made.test?.server?.deps;
  if (!made.test || !Array.isArray(deps?.inline)) {
    throw new Error('defineVitestProject made a Nuxt test project with no packages to inline.');
  }
  deps.inline = deps.inline.filter((entry) => !LOADED_BY_NODE.some((name) => entry === name));
  made.plugins = [...(made.plugins ?? []), appLoadedFirst];
  made.test.globalSetup = [...testGlobalSetup, ...[made.test.globalSetup ?? []].flat()];
  made.test.setupFiles = [
    unmountedWrappers,
    unhandledVueErrors,
    lazyComponents,
    ...[made.test.setupFiles ?? []].flat(),
  ];
  madeForNuxt.add(made);
  return made;
}

/** Refuses a Nuxt test project that `nuxtTestProject` did not make. Any other project is as it was. */
function madeByNuxtTestProject(project: UserWorkspaceConfig): UserWorkspaceConfig {
  if (project.test?.environment === 'nuxt' && !madeForNuxt.has(project)) {
    throw new Error('Make each Nuxt test project with nuxtTestProject.');
  }
  return project;
}

/**
 * A project of `test.projects`, checked by `madeByNuxtTestProject`: the project itself, or the one
 * that a Promise resolves to, such as `nuxtTestProject(…)` passed with no `await`. A path or a
 * function stays as it is.
 */
function checkedProject(project: TestProjectConfiguration): TestProjectConfiguration {
  if (project instanceof Promise) {
    return project.then(madeByNuxtTestProject);
  }
  return typeof project === 'object' ? madeByNuxtTestProject(project) : project;
}

/**
 * The notice that Vue's development build logs through `console.info`, once in each test file that
 * renders a `<Suspense>`, as each `mountSuspended` does. Vue's warning handler never sees it.
 */
export const SUSPENSE_NOTICE = '<Suspense> is an experimental feature';

/** A file's last line, when it names the file of its source map, as a built package writes it. */
const MAP_FILE_COMMENT = /\n\/\/# sourceMappingURL=(?!data:)(\S+)\s*$/;

/**
 * The plugin that loads an installed package's file whose source-map comment names a map file that
 * the package does not ship. An example is @pnpm's packages, which publishing's tests inline. It drops the
 * comment, so Vite never asks for the map, and logs no error for each file. Vite loads every other
 * file as before: The Trunk's own code, and each package that ships its maps, keep their maps.
 */
export const unshippedSourceMaps = {
  name: 'magicians:unshipped-source-maps',
  /**
   * Vite's load hook. For a file under `node_modules` whose comment names a map that is not there,
   * it gives the file's code without the comment, and no map. For any other file it gives null,
   * and Vite loads the file itself. `id` may end in a query, which it ignores.
   */
  async load(id: string) {
    const file = id.replace(/\?.*$/, '');
    if (!file.includes('/node_modules/')) {
      return null;
    }
    const code = await readFile(file, 'utf8');
    const named = MAP_FILE_COMMENT.exec(code)?.[1];
    if (named === undefined || existsSync(join(dirname(file), named))) {
      return null;
    }
    return { code: code.replace(MAP_FILE_COMMENT, '\n'), map: null };
  },
} satisfies Plugin;

/** What Vitest calls with each piece of output a test logs. One it returns false for is not shown. */
type ConsoleLogHandler = NonNullable<NonNullable<ViteUserConfig['test']>['onConsoleLog']>;

/**
 * The `onConsoleLog` that drops Vue's `<Suspense>` notice: false for a log that holds only the
 * notice, and true for any other, which Vitest shows. Vitest hands `onConsoleLog` the lines that
 * one piece of synchronous code logs as one string, so a string that holds another line too is
 * shown. `createVitestConfig` sets it for a package's run, and the repository's root config for a
 * run from the root.
 */
export function dropSuspenseNotice(log: string): boolean {
  return !log.split('\n').every((line) => line === '' || line.startsWith(SUSPENSE_NOTICE));
}

/**
 * Vitest settings with the 100% coverage thresholds (Testing Standards), the run's own TMPDIR
 * (`testGlobalSetup`), the setup every test file runs with (`testSetup`), and
 * `unshippedSourceMaps`. Vitest reads `onConsoleLog` only from the root config of a run. So this
 * config drops Vue's `<Suspense>` notice for each project of the package. It hands each other line
 * to the package's own `onConsoleLog`. Each Nuxt test project is one that
 * `nuxtTestProject` made.
 */
export function createVitestConfig(overrides: ViteUserConfig = {}): ViteUserConfig {
  const projects = overrides.test?.projects?.map(checkedProject);
  const ownConsoleLog = overrides.test?.onConsoleLog;
  const onConsoleLog: ConsoleLogHandler = (log, type, entity) =>
    dropSuspenseNotice(log) ? ownConsoleLog?.(log, type, entity) : false;
  return mergeConfig(
    defineConfig({
      plugins: [unshippedSourceMaps],
      test: {
        include: ['src/**/*.test.ts', 'test/**/*.test.ts'],
        globalSetup: testGlobalSetup,
        setupFiles: testSetup,
        coverage: {
          provider: 'v8',
          include: ['src/**/*.ts'],
          // A live check is not a test, and no test run reads it (Testing Standards, Live checks).
          exclude: ['src/**/*.test.ts', 'src/**/*.live.ts', 'src/**/*.d.ts'],
          reporter: ['text', 'json-summary'],
          thresholds: { lines: 100, branches: 100, functions: 100, statements: 100 },
        },
      },
    }),
    { ...overrides, test: { ...overrides.test, projects, onConsoleLog } },
  );
}
