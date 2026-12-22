import type { VitestRun } from './check-tasks.ts';

/** One shell word: `text` in single quotes, its own single quotes kept. */
export const shellWord = (text: string) => `'${text.replaceAll("'", `'\\''`)}'`;

/** The `vp test run` command that `run` takes, with `files` the test files a person named. */
export function vitestCommand({ flags = [] }: VitestRun, files: string[]): string {
  const own = flags.map(shellWord);
  const run = files.length > 0 ? [...own, ...files.map(shellWord)] : ['--coverage', ...own];
  return ['vp test run', ...run].join(' ');
}

/**
 * The command that a `test` task runs, from the arguments of its command line. They are its settings
 * as JSON, then the test files that `vp run test` was given, if any.
 */
export function taskCommand([settings = '{}', ...files]: string[]): string {
  return vitestCommand(
    JSON.parse(settings),
    files.filter((file) => file !== '--'),
  );
}
