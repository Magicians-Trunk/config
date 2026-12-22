import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import type { ViteUserConfig } from 'vite-plus';
import { shellWord } from './vitest-run.ts';
import { workspaceRoot } from './workspace-root.ts';

/**
 * A package's `test` task as Vitest runs it. A whole run checks the 100% coverage thresholds
 * (Testing Standards). A run of named test files, `vp run test <files>`, runs only those files and
 * checks no coverage, since the thresholds hold for the whole package.
 */
export interface VitestRun {
  /** A command line that runs before Vitest, such as a chart's lint. */
  first?: string;
  /** Vitest's own flags for this package, such as `--project node`. */
  flags?: string[];
}

/**
 * The commands a package's checks run, by task name: `build`, `typecheck`, `test` and the like.
 * A list runs every command even after one fails, and then fails once. Its error names each command
 * that failed. A Vitest run checks the coverage thresholds only when `vp run` names no test files (VitestRun).
 */
export type CheckCommands = Record<string, string | string[] | VitestRun>;

/** A task as `run.tasks` in a Vite+ config takes it: a command line, or the task in full. */
export type TaskDefinition = NonNullable<NonNullable<ViteUserConfig['run']>['tasks']>[string];

/** A task in full, with its command line and its cache. */
export type Task = Exclude<TaskDefinition, string | string[]>;

/** What Vite Task caches a task on, and what it keeps of it. */
export type TaskCache = Exclude<NonNullable<Task['cache']>, boolean>;

/** One entry of what Vite Task caches a task on: a glob, or its own record of the files read. */
export type CacheInput = NonNullable<TaskCache['input']>[number];

/** A glob resolved from the workspace root, as Vite Task takes it. */
export type WorkspaceGlob = Extract<CacheInput, { pattern: string }> & { base: 'workspace' };

/** The folders that this config's own tools write, which are never an input. */
const TOOL_FOLDERS = [
  'node_modules',
  'coverage',
  'dist',
  '.nuxt',
  '.output',
  '.data',
  // The Python tools' environment and caches (uv, ruff, pytest, coverage).
  '.venv',
  '.ruff_cache',
  '.pytest_cache',
  '__pycache__',
  '.coverage',
];

/** Workspace files every package's checks read: pinned versions, root config, the Node version. */
const workspaceFiles = [
  'pnpm-lock.yaml',
  'pnpm-workspace.yaml',
  'vite.config.ts',
  'tsconfig.json',
  '.node-version',
];

const glob = (pattern: string): WorkspaceGlob => ({ pattern, base: 'workspace' });

/** Vite Task's own record of the files a task reads. */
const readFiles = { auto: true } as const;

/** One check, as Vite Task runs and caches it: one command line, cached on the files it reads. */
export type CheckTask = Omit<Task, 'cache'> & {
  command: string;
  cache: { input: (WorkspaceGlob | Extract<CacheInput, { auto: boolean }>)[]; output: never[] };
};

/** How `folder` runs one of this package's entry points, `.ts` from source and `.js` once built. */
function entryPoint(folder: string, name: string): string {
  return `node ${relative(folder, join(import.meta.dirname, name + extname(import.meta.filename)))}`;
}

/** The command line of one task. `vp run` puts the arguments it is given at the end. */
function commandLine(folder: string, command: CheckCommands[string]): string {
  if (typeof command === 'string') {
    return command;
  }
  if (Array.isArray(command)) {
    return `${entryPoint(folder, 'every-command-main')} ${command.map(shellWord).join(' ')}`;
  }
  const { first, ...run } = command;
  const vitest = `${entryPoint(folder, 'vitest-run-main')} ${shellWord(JSON.stringify(run))}`;
  return first === undefined ? vitest : `${first} && ${vitest}`;
}

/** The settings of `checkTasks` for a package. */
export interface CheckTasksOptions {
  /**
   * The names of the folders and files that the package's own tools write, such as `release`, or
   * `charts` and `Chart.lock` for a Helm chart. A task never takes one as an input, at any depth
   * of the package. In every other package, a folder or file of that name stays an input.
   */
  generated?: readonly string[];
}

/** The globs that leave out each folder or file named in `generated`, at any depth of `folder`. */
function ownGenerated(folder: string, generated: readonly string[]): WorkspaceGlob[] {
  return generated.flatMap((name) => {
    const path = join(folder, '**', name);
    return [glob(`!${path}`), glob(`!${join(path, '**')}`)];
  });
}

/** The fields of a `package.json` that list the packages it depends on, each with its version. */
interface DependencyLists {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

/**
 * The package folder and the folders of every workspace package it depends on, at any depth. A
 * package with no `node_modules` has no linked dependencies.
 */
function packageFolders(folder: string, found = new Set<string>()): Set<string> {
  if (found.has(folder)) {
    return found;
  }
  found.add(folder);
  if (!existsSync(join(folder, 'node_modules'))) {
    return found;
  }
  const manifest: DependencyLists = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'));
  const dependencies: Record<string, string> = {
    ...manifest.dependencies,
    ...manifest.devDependencies,
  };
  for (const [name, version] of Object.entries(dependencies)) {
    if (version.startsWith('workspace:')) {
      packageFolders(realpathSync(join(folder, 'node_modules', name)), found);
    }
  }
  return found;
}

/**
 * Vite Task definitions for a package's checks, cached on what they read. That is the package,
 * every workspace package it depends on, and the workspace's lockfile and root config. A change to
 * any of them runs the task again. The cache restores nothing but its output to the terminal.
 * `build` caches on the files that it reads, as Vite Task records them. A package's build can
 * read only part of the packages it depends on. The package names the folders and files that its own
 * tools write in `options`, and no task takes one as an input.
 */
export function checkTasks<Name extends string>(
  packageFolder: string,
  commands: Record<Name, CheckCommands[string]>,
  options?: CheckTasksOptions,
): Record<Name, CheckTask>;
export function checkTasks(
  packageFolder: string,
  commands: CheckCommands,
  options: CheckTasksOptions = {},
): Record<string, CheckTask> {
  const root = workspaceRoot(packageFolder);
  if (root === undefined) {
    throw new Error(
      `${packageFolder} is not in a workspace. Run it in a folder under a pnpm-workspace.yaml.`,
    );
  }
  const excluded = [
    ...TOOL_FOLDERS.map((folder) => glob(`!**/${folder}/**`)),
    ...ownGenerated(relative(root, packageFolder), options.generated ?? []),
    // Finder's folder settings: git ignores them, and they change whenever someone opens a folder.
    glob('!**/.DS_Store'),
    // The scratch folder at the workspace root. A build lists the root, so a file there would
    // run every build again.
    glob('!.scratch/**'),
  ];
  const input = [
    ...[...packageFolders(packageFolder)].map((folder) => glob(join(relative(root, folder), '**'))),
    ...workspaceFiles.map(glob),
    ...excluded,
  ];
  return Object.fromEntries(
    Object.entries(commands).map(([name, command]) => [
      name,
      {
        command: commandLine(packageFolder, command),
        cache: { input: name === 'build' ? [readFiles, ...excluded] : input, output: [] },
      },
    ]),
  );
}

/**
 * A build that writes `dist`, from an empty one. `tsc` only adds and replaces, so the files of a
 * moved or deleted source would otherwise stay, and go into the pack. Never cached: a cache
 * hit runs nothing, and would leave `dist` as it found it. `tsc` writes no file executable, so the
 * last step marks each of the package's `bin` commands executable, to run straight from `dist`.
 */
export function buildFromEmptyDist(command: string): Task {
  return {
    command: [
      `node -e "fs.rmSync('dist', { recursive: true, force: true })"`,
      command,
      `node -e "const { bin = {} } = require('./package.json'); for (const file of typeof bin === 'string' ? [bin] : Object.values(bin)) fs.chmodSync(file, 0o755)"`,
    ],
    cache: false,
  };
}
