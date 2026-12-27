/**
 * No test runs git in the repository it runs from, or code in a Node.js process of its own. Such a
 * run throws, and the program does not run. git still runs in a test's own temporary folders. So does a test's own stand-in for git,
 * made in a temporary folder.
 */
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { isOutside } from '../../lint/rules/is-outside.ts';

/** Why a test may not run `program` with `list` in `folder`, or none when it may. */
export type Refusal = (
  program: string,
  list: readonly unknown[],
  folder: string,
) => string | undefined;

/** A way to run a program, as `node:child_process` has it. */
export type Run = (...args: never[]) => unknown;

/** The ways `node:child_process` runs a program from a file and a list, which a guard wraps. */
export interface Runs {
  execFile: Run;
  execFileSync: Run;
  spawn: Run;
  spawnSync: Run;
}

/** What a run of git in the repository throws, for git that works in `folder`. */
export function refusedGit(folder: string): string {
  return `A test tried to run git in the repository it runs from: ${folder}`;
}

/** Whether `value` is a function, which a guard can wrap as a run. */
function isRun(value: unknown): value is Run {
  return typeof value === 'function';
}

/** Whether `folder` is `within` or a folder inside it. */
function inside(folder: string, within: string) {
  const path = relative(within, folder);
  return !isOutside(path) && !path.startsWith('/');
}

/** The repository `folder` is in: the nearest folder that holds a `.git`, from it up, or none. */
export function repositoryOf(
  folder: string,
  exists: (path: string) => boolean = existsSync,
): string | undefined {
  for (let at = resolve(folder); ; at = dirname(at)) {
    if (exists(join(at, '.git'))) {
      return at;
    }
    if (dirname(at) === at) {
      return undefined;
    }
  }
}

/**
 * The commands that work on a folder or remote that they get. Each finds the name it works on among
 * the names it gets: clone's folder to clone into, init's folder and ls-remote's remote.
 */
const workOnGiven: Readonly<Record<string, (names: readonly string[]) => string | undefined>> = {
  clone: (names) => (names.length > 1 ? names.at(-1) : undefined),
  init: (names) => names.at(-1),
  'ls-remote': (names) => names[0],
};

/** The folder that a name given to git stands for, from `folder`, or none for a remote's address. */
function folderNamed(name: string, folder: string): string | undefined {
  if (name.startsWith('file://')) {
    return fileURLToPath(name);
  }
  return /^[a-z][\w+.-]*:\/\//i.test(name) ? undefined : resolve(folder, name);
}

/**
 * The folder git works in, or none when it works only on a remote. It is the folder git starts in,
 * moved by each `-C` before its command. A command that works on a folder or remote works on the
 * one it gets.
 */
function gitWorksIn(list: readonly unknown[], startsIn: string): string | undefined {
  let folder = startsIn;
  let at = 0;
  for (; at < list.length; at += 1) {
    const option = list[at];
    if (typeof option !== 'string' || !option.startsWith('-')) {
      break;
    }
    if (option === '-C' || option === '-c') {
      const value = list[(at += 1)];
      if (option === '-C' && typeof value === 'string') {
        folder = resolve(folder, value);
      }
    }
  }
  const command = list[at];
  const names = list
    .slice(at + 1)
    .filter((name): name is string => typeof name === 'string' && !name.startsWith('-'));
  const given = typeof command === 'string' ? workOnGiven[command]?.(names) : undefined;
  return given === undefined ? folder : folderNamed(given, folder);
}

/**
 * Refuses git in `repository`, outside the temporary folder `temporary`. A program inside
 * `temporary` is a test's own stand-in, and runs.
 */
export function gitIn(repository: string | undefined, temporary = tmpdir()): Refusal {
  return (program, list, folder) => {
    if (repository === undefined || basename(program) !== 'git') {
      return undefined;
    }
    if (inside(resolve(program), resolve(temporary))) {
      return undefined;
    }
    const worksIn = gitWorksIn(list, folder);
    if (worksIn === undefined || !inside(worksIn, repository)) {
      return undefined;
    }
    if (inside(worksIn, resolve(temporary))) {
      return undefined;
    }
    return refusedGit(worksIn);
  };
}

/** What a run of Node.js on code from its command line throws. */
export const REFUSED_CODE = 'A test tried to run code in a Node.js process of its own.';

/**
 * Refuses Node.js on code from its command line, as scriv-tools runs it to look at the files outside a
 * project. Such code would read the disk of the computer that the test runs on.
 */
const runsCode: Refusal = (program, list) =>
  program === process.execPath && list.includes('--eval') ? REFUSED_CODE : undefined;

/** The folder a run's options give it, or `startedIn` without one. */
function runsIn(options: unknown, startedIn: string): string {
  const cwd: unknown = options instanceof Object ? Reflect.get(options, 'cwd') : undefined;
  if (cwd instanceof URL) {
    return fileURLToPath(cwd);
  }
  return resolve(typeof cwd === 'string' ? cwd : startedIn);
}

/**
 * `run`, which throws what a refusal says in place of a run of the program. The guard covers its
 * promised form too, which `promisify` uses. Once `promisify` has run on a run with a promised
 * form, that form is its own promised form, and so is the guarded one.
 */
function guarded(run: Run, refusals: readonly Refusal[], startedIn: string): Run {
  const wrapper = (...args: unknown[]): unknown => {
    const [program, second] = args;
    const list = Array.isArray(second) ? second : [];
    const folder = runsIn(Array.isArray(second) ? args[2] : second, startedIn);
    for (const refuse of refusals) {
      const why = refuse(String(program), list, folder);
      if (why !== undefined) {
        throw new Error(why);
      }
    }
    return Reflect.apply(run, undefined, args);
  };
  const promised: unknown = Reflect.get(run, promisify.custom);
  if (!isRun(promised)) {
    return wrapper;
  }
  // Configurable, as Node's own, which promisify defines again.
  return Object.defineProperty(wrapper, promisify.custom, {
    value: promised === run ? wrapper : guarded(promised, refusals, startedIn),
    configurable: true,
  });
}

/**
 * `real`'s runs. Each one throws in place of a run of git in the repository `startedIn` is in, or
 * of Node.js on code from its command line, or of a program that any of `refusals` refuses. A run given no folder runs in `startedIn`.
 * `execFile` keeps its promised form, so `promisify(execFile)` still gives what the program wrote.
 */
export function guardedChildProcess<Module extends Runs>(
  real: Module,
  refusals: readonly Refusal[] = [],
  startedIn = process.cwd(),
): Module {
  const all = [gitIn(repositoryOf(startedIn)), runsCode, ...refusals];
  return {
    ...real,
    execFile: guarded(real.execFile, all, startedIn),
    execFileSync: guarded(real.execFileSync, all, startedIn),
    spawn: guarded(real.spawn, all, startedIn),
    spawnSync: guarded(real.spawnSync, all, startedIn),
  };
}
