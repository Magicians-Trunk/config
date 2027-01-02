/**
 * What the live checks of this package share: a folder of samples, and a run of a real tool on it.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { OxlintConfig } from 'vite-plus/lint';
import { lintWithPlugins } from '../lint/lint.ts';
import { checkFolder, ENDS_IN_TIME } from '../vitest/live-checks/live-check.ts';

/** This package's folder, which holds its `magicians` plugin and the shared tsconfig. */
const PACKAGE = join(import.meta.dirname, '..');
/** The file that a live check writes Oxlint's config to, in a sample's folder. */
const LINT_CONFIG_FILE = 'oxlintrc.json';
/** The exit statuses of a tool that ran: 0 when it found nothing, and 1 when it found problems. */
const RAN = new Set([0, 1]);

/** One finding, as Oxlint's JSON gives it. */
export interface OxlintDiagnostic {
  filename: string;
  code: string;
  labels: { span: { line: number } }[];
}

/**
 * A new folder in TMPDIR, named from `prefix`, that holds the files given, each at its path, and
 * goes after the checks. It has
 * a `package.json` of its own, since `vp` stops in a folder with none in it or above it.
 */
export function folderOf(prefix: string, files: Record<string, string>): string {
  const folder = checkFolder(prefix);
  writeFileSync(join(folder, 'package.json'), '{}');
  for (const [name, code] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, name)), { recursive: true });
    writeFileSync(join(folder, name), code);
  }
  return folder;
}

/** The path of a module as a file, for a config that a folder outside the repository reads. */
function pathOf(specifier: string): string {
  return fileURLToPath(import.meta.resolve(specifier));
}

/**
 * A tool's output. A check that finds problems exits 1, so the check reads its output then too. A
 * tool that could not start, or that stopped on an error of its own, fails the check with what it
 * said.
 */
export function run(command: string, args: string[], cwd: string, env = process.env): string {
  const result = spawnSync(command, args, { ...ENDS_IN_TIME, cwd, env, encoding: 'utf8' });
  if (result.error !== undefined) {
    throw result.error;
  }
  if (result.status === null || !RAN.has(result.status)) {
    throw new Error(`${command} ${args.join(' ')} stopped with ${result.status}: ${result.stderr}`);
  }
  return result.stdout;
}

/** The JSON object in a tool's output. Vite+ prints a note before Oxlint's. */
function jsonText(output: string): string {
  const start = output.indexOf('{');
  if (start === -1) {
    throw new Error(`No JSON in the output: ${output}`);
  }
  return output.slice(start);
}

/**
 * Oxlint's findings in the files given, in a folder, with the repository's `lint` config, the
 * rules given on top of it, and its shared tsconfig. The check names each file, since a folder in
 * TMPDIR may be one that `.gitignore` leaves out. The folder has no `node_modules`, so each plugin
 * is a path to its file.
 */
export function linted(
  folder: string,
  files: string[],
  rules: NonNullable<OxlintConfig['rules']> = {},
): OxlintDiagnostic[] {
  const config = lintWithPlugins({
    'vite-plus': pathOf('vite-plus/oxlint-plugin'),
    magicians: join(PACKAGE, 'lint', 'plugin.ts'),
  });
  writeFileSync(
    join(folder, LINT_CONFIG_FILE),
    JSON.stringify({ ...config, rules: { ...config.rules, ...rules } }),
  );
  writeFileSync(
    join(folder, 'tsconfig.json'),
    JSON.stringify({
      extends: join(PACKAGE, 'typescript', 'tsconfig.json'),
      // Without Node's types, which the shared tsconfig names, the type-aware rules skip each file.
      compilerOptions: { typeRoots: [join(PACKAGE, 'node_modules', '@types')] },
      include: files,
    }),
  );
  const output = run('vp', ['lint', '-c', LINT_CONFIG_FILE, '--format=json', ...files], folder);
  const { diagnostics }: { diagnostics: OxlintDiagnostic[] } = JSON.parse(jsonText(output));
  return diagnostics;
}
