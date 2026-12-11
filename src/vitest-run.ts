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

/** One shell word: `text` in single quotes, its own single quotes kept. */
export const shellWord = (text: string) => `'${text.replaceAll("'", `'\\''`)}'`;

/** The `vp test run` command that `run` takes, with `files` the test files a person named. */
export function vitestCommand({ flags = [] }: VitestRun, files: string[]): string {
  const own = flags.map(shellWord);
  const run = files.length > 0 ? [...own, ...files.map(shellWord)] : ['--coverage', ...own];
  return ['vp test run', ...run].join(' ');
}
