/**
 * A release of a package's command line, which runs on Node alone. In
 * `<releases>/<version>-<short sha>` it puts the package's npm tarball, as `pnpm pack` makes it, and
 * `bin/<tool>.mjs`, the command line with every dependency bundled in, from the `pack` block of the
 * package's `vite.config.ts`. A checkout with changes not committed gets `-dirty` after the sha. A
 * release never writes over another, and one that fails leaves no folder behind.
 *
 * The tarball holds the repository's `LICENSE` and `NOTICE`, and the release stops if it does not.
 * Beside the command line goes `<tool>.release.json`: the version, and the commit that the release
 * came from, which the command line's `--version` reads.
 */
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import type { PackUserConfig } from 'vite-plus/pack';

/**
 * The repository's files that the tarball holds, which sit in the folder above the packages. The
 * pack brings in neither of them. It brings in the `LICENSE` above only when no file it packs has
 * LICENSE in its name. So each one goes beside `package.json` for the pack.
 */
const BORROWED = ['LICENSE', 'NOTICE'];

/**
 * The `pack` block of a package's `vite.config.ts` that a release bundles its command line with:
 * `src/cli.ts`, with every dependency bundled in, as `<tool>.mjs`, which runs on Node alone. A
 * package spreads it, and adds what its own code needs, such as its build plugins and the files
 * that its command line reads beside itself.
 *
 * @param tool - The name of the command line, and so of its file.
 *
 * @example
 * ```ts
 * export default defineConfig({ pack: { ...releasePack('notes'), plugins: [namesPlugin()] } });
 * ```
 */
export const releasePack = (tool: string) =>
  ({
    entry: { [tool]: 'src/cli.ts' },
    platform: 'node',
    format: 'esm',
    fixedExtension: true,
    deps: { alwaysBundle: [/./], onlyBundle: false },
    dts: false,
    report: false,
  }) satisfies PackUserConfig;

/** The package whose command line a release holds. */
export interface ReleasedPackage {
  /** The package's folder, which holds its `package.json` and its `vite.config.ts`. */
  packageDir: string;
  /** The name of the command line: `bin/<tool>.mjs` is the command line, as the `pack` block names it. */
  tool: string;
}

/** What a release's `<tool>.release.json` says of it. */
export interface Release {
  /** The package's version. */
  version: string;
  /** The short commit that the release came from, with `-dirty` when its checkout had changes. */
  commit: string;
}

/** Runs a tool in the package's folder. What it says goes to the terminal. */
const run = (packageDir: string, command: string, args: string[]) =>
  execFileSync(command, args, { cwd: packageDir, stdio: 'inherit' });

/** What git says about the package's checkout. */
const git = (packageDir: string, ...args: string[]) =>
  execFileSync('git', args, { cwd: packageDir, encoding: 'utf8' }).trim();

/** The version in the package's `package.json`. */
function packageVersion(packageDir: string): string {
  const manifest: unknown = JSON.parse(
    fs.readFileSync(path.join(packageDir, 'package.json'), 'utf8'),
  );
  const version =
    typeof manifest === 'object' && manifest !== null && 'version' in manifest
      ? manifest.version
      : undefined;
  if (typeof version !== 'string') {
    throw new Error('package.json gives no version. Add its "version" field.');
  }
  return version;
}

/** Packs the package into `out`, with the repository's files that it borrows beside it. */
function pack(packageDir: string, out: string): void {
  const root = git(packageDir, 'rev-parse', '--show-toplevel');
  const borrowed = BORROWED.map((name) => path.join(packageDir, name)).filter(
    (file) => !fs.existsSync(file),
  );
  try {
    for (const file of borrowed) {
      fs.copyFileSync(path.join(root, path.basename(file)), file);
    }
    // `prepack` builds `dist` first, and the pack makes the tarball's `catalog:` and `workspace:`
    // versions real.
    run(packageDir, 'vp', ['pm', 'pack', '--pack-destination', out]);
  } finally {
    for (const file of borrowed) {
      fs.rmSync(file, { force: true });
    }
  }
  for (const tarball of fs.readdirSync(out).filter((name) => name.endsWith('.tgz'))) {
    const held = execFileSync('tar', ['-tzf', path.join(out, tarball)], { encoding: 'utf8' });
    for (const name of BORROWED) {
      if (!held.split('\n').includes(`package/${name}`)) {
        throw new Error(`${tarball} holds no package/${name}`);
      }
    }
  }
}

/**
 * Makes a release of the command line of a package in a folder of its own in `releases`.
 *
 * @param released - The package and the name of its command line.
 * @param releases - The folder that holds each release.
 * @returns The release's folder.
 * @throws When the release is already there, or a step fails. A release that fails removes its
 *   folder.
 */
export function release({ packageDir, tool }: ReleasedPackage, releases: string): string {
  const version = packageVersion(packageDir);
  const dirty = git(packageDir, 'status', '--porcelain', '--', '.') === '' ? '' : '-dirty';
  const commit = `${git(packageDir, 'rev-parse', '--short', 'HEAD')}${dirty}`;
  const out = path.resolve(releases, `${version}-${commit}`);
  if (fs.existsSync(out)) {
    throw new Error(
      `${out} is already there. A release never writes over another. Raise the version in package.json.`,
    );
  }
  fs.mkdirSync(out, { recursive: true });
  try {
    pack(packageDir, out);
    run(packageDir, 'vp', ['pack', '--out-dir', path.join(out, 'bin')]);
    const made: Release = { version, commit };
    fs.writeFileSync(
      path.join(out, 'bin', `${tool}.release.json`),
      `${JSON.stringify(made, null, 2)}\n`,
    );
  } catch (error) {
    fs.rmSync(out, { recursive: true, force: true });
    throw error;
  }
  return out;
}

/**
 * Runs a package's `release` script: `vp run release <folder>`. It makes the release in the folder
 * that `args` names, and says where its command line is, and how to link it.
 *
 * @param released - The package and the name of its command line.
 * @param args - The script's arguments: the folder that holds each release.
 * @throws When `args` names no folder, or the release fails.
 *
 * @example
 * ```ts
 * runRelease({ packageDir: path.join(import.meta.dirname, '..'), tool: 'notes' }, process.argv.slice(2));
 * ```
 */
export function runRelease(released: ReleasedPackage, args: readonly string[]): void {
  const [releases] = args;
  if (!releases) {
    throw new Error('Name the folder releases go in: vp run release <folder>');
  }
  const out = release(released, releases);
  const bin = path.join(out, 'bin', `${released.tool}.mjs`);
  process.stdout.write(`\nReleased ${out}\n  ${bin}\n\nTo link it: ${bin} link\n`);
}
