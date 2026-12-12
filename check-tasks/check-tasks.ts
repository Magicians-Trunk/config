import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, extname, join, relative } from 'node:path';
import { shellWord } from './vitest-run.ts';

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
 * A list runs every command even after one fails, and fails once, naming each that failed. A
 * Vitest run checks the coverage thresholds only when `vp run` names no test files (VitestRun).
 */
export type CheckCommands = Record<string, string | string[] | VitestRun>;

/** A glob resolved from the workspace root, as Vite Task takes it. */
export interface WorkspaceGlob {
  /** The glob, such as `pnpm-lock.yaml` or `!.scratch`. */
  pattern: string;
  /** Where the glob starts: always the workspace root. */
  base: 'workspace';
}

/** What an install, a build and a test write: never an input. */
const generated = [
  'node_modules',
  'coverage',
  'dist',
  '.nuxt',
  '.output',
  '.data',
  'storybook-static',
  'release',
  'desktop-out',
  'charts',
  // Python tooling's environment and caches (uv, ruff, pytest, coverage).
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

/** One check, as Vite Task runs and caches it. */
export interface CheckTask {
  /** The command line that the task runs. */
  command: string;
  /** What Vite Task caches the task on: the files it reads, and no output. */
  cache: { input: (WorkspaceGlob | typeof readFiles)[]; output: never[] };
}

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

function workspaceRoot(from: string): string {
  for (let folder = from; ; folder = dirname(folder)) {
    if (existsSync(join(folder, 'pnpm-workspace.yaml'))) {
      return folder;
    }
    if (dirname(folder) === folder) {
      throw new Error(
        `${from} is not in a workspace. Run it in a folder under a pnpm-workspace.yaml.`,
      );
    }
  }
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
  const manifest = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'));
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
 * Vite Task definitions for a package's checks, cached on what they read: the package, every
 * workspace package it depends on, and the workspace's lockfile and root config. A change to any
 * of them runs the task again. The cache restores nothing but its output to the terminal.
 * `build` caches on the files that it reads, as Vite Task records them, since a SERVICE's build
 * reads only part of the packages it depends on.
 */
export function checkTasks<Name extends string>(
  packageFolder: string,
  commands: Record<Name, CheckCommands[string]>,
): Record<Name, CheckTask>;
export function checkTasks(
  packageFolder: string,
  commands: CheckCommands,
): Record<string, CheckTask> {
  const root = workspaceRoot(packageFolder);
  const excluded = [
    ...generated.map((folder) => glob(`!**/${folder}/**`)),
    glob('!**/Chart.lock'),
    // Finder's folder settings: git ignores them, and they change whenever someone opens a folder.
    glob('!**/.DS_Store'),
    // The scratch folder at the workspace root. A build lists the root, so a file there would
    // rebuild every SERVICE.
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
export function buildFromEmptyDist(command: string) {
  return {
    command: [
      `node -e "fs.rmSync('dist', { recursive: true, force: true })"`,
      command,
      `node -e "const { bin = {} } = require('./package.json'); for (const file of typeof bin === 'string' ? [bin] : Object.values(bin)) fs.chmodSync(file, 0o755)"`,
    ],
    cache: false,
  };
}
