import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it, onTestFinished } from 'vite-plus/test';
import { buildFromEmptyDist, checkTasks } from './check-tasks.ts';

/** A new folder in TMPDIR, which goes when the test ends. */
function scratch(): string {
  const folder = realpathSync(mkdtempSync(join(tmpdir(), 'check-tasks-')));
  onTestFinished(() => rmSync(folder, { recursive: true, force: true }));
  return folder;
}

/**
 * A workspace where `packages/app` depends on `packages/ui` and `packages/config`, and `ui` on
 * `config` too, each linked into `node_modules` as pnpm links them, beside a registry package.
 */
function workspace(): string {
  const root = scratch();
  writeFileSync(join(root, 'pnpm-workspace.yaml'), 'packages:\n  - packages/*\n');
  const add = (name: string, dependsOn: string[]) => {
    const folder = join(root, 'packages', name);
    mkdirSync(join(folder, 'node_modules'), { recursive: true });
    const dependencies = {
      typescript: '6.0.3',
      ...Object.fromEntries(dependsOn.map((other) => [other, 'workspace:*'])),
    };
    writeFileSync(join(folder, 'package.json'), JSON.stringify({ name, dependencies }));
    for (const other of dependsOn) {
      symlinkSync(join(root, 'packages', other), join(folder, 'node_modules', other));
    }
  };
  add('config', []);
  add('ui', ['config']);
  add('app', ['ui', 'config']);
  return join(root, 'packages', 'app');
}

describe('checkTasks', () => {
  it('caches each command on the package, its workspace dependencies and the root config', () => {
    const { test } = checkTasks(workspace(), { test: 'vp test run' });
    expect(test?.command).toBe('vp test run');
    expect(test?.cache.output).toEqual([]);
    const patterns = test?.cache.input.map((glob) => ('pattern' in glob ? glob.pattern : ''));
    expect(patterns).toEqual(
      expect.arrayContaining([
        'packages/app/**',
        'packages/ui/**',
        'packages/config/**',
        'pnpm-lock.yaml',
        '!**/node_modules/**',
        '!**/.DS_Store',
      ]),
    );
    expect(test?.cache.input.every((glob) => 'base' in glob && glob.base === 'workspace')).toBe(
      true,
    );
  });

  it('leaves out only the folders that its own tools write, where the options name no other', () => {
    const { test } = checkTasks(workspace(), { test: 'vp test run' });
    const patterns = test?.cache.input.map((glob) => ('pattern' in glob ? glob.pattern : ''));
    expect(patterns?.filter((pattern) => pattern.startsWith('!'))).toEqual([
      '!**/node_modules/**',
      '!**/coverage/**',
      '!**/dist/**',
      '!**/.nuxt/**',
      '!**/.output/**',
      '!**/.data/**',
      '!**/.venv/**',
      '!**/.ruff_cache/**',
      '!**/.pytest_cache/**',
      '!**/__pycache__/**',
      '!**/.coverage/**',
      '!**/.DS_Store',
      '!.scratch/**',
    ]);
  });

  it("leaves out the package's own generated folders and files, and no dependency's", () => {
    const tasks = checkTasks(
      workspace(),
      { build: 'nuxt build', test: 'vp test run' },
      { generated: ['chart/charts', 'chart/Chart.lock'] },
    );
    for (const task of [tasks.build, tasks.test]) {
      const patterns = task.cache.input.map((glob) => ('pattern' in glob ? glob.pattern : ''));
      expect(patterns.filter((pattern) => /chart/i.test(pattern))).toEqual([
        '!packages/app/chart/charts/**',
        '!packages/app/chart/Chart.lock/**',
      ]);
    }
  });

  it("leaves out a root package's own generated folder, and no other package's of that name", () => {
    const root = join(workspace(), '..', '..');
    writeFileSync(join(root, 'package.json'), '{}');
    const { test } = checkTasks(root, { test: 'vp test run' }, { generated: ['release'] });
    const patterns = test.cache.input.map((glob) => ('pattern' in glob ? glob.pattern : ''));
    expect(patterns).toContain('**');
    expect(patterns.filter((pattern) => pattern.includes('release'))).toEqual(['!release/**']);
  });

  it('caches a build on the files it reads, never on generated ones', () => {
    const { build } = checkTasks(workspace(), { build: 'nuxt build' });
    expect(build?.cache.input[0]).toEqual({ auto: true });
    expect(
      build?.cache.input
        .slice(1)
        .every((glob) => 'pattern' in glob && glob.pattern.startsWith('!')),
    ).toBe(true);
  });

  it("never caches a task on the worktree's scratch, which a build sees in the workspace root", () => {
    const tasks = checkTasks(workspace(), { build: 'nuxt build', test: 'vp test run' });
    for (const task of [tasks.build, tasks.test]) {
      expect(task?.cache.input).toContainEqual({ pattern: '!.scratch/**', base: 'workspace' });
    }
  });

  it('lists a package depended on twice once', () => {
    const { test } = checkTasks(workspace(), { test: 'vp test run' });
    const config = test?.cache.input.filter(
      (glob) => 'pattern' in glob && glob.pattern === 'packages/config/**',
    );
    expect(config).toHaveLength(1);
  });

  it('caches a package that is its own workspace on its whole folder', () => {
    const folder = scratch();
    writeFileSync(join(folder, 'pnpm-workspace.yaml'), '');
    writeFileSync(join(folder, 'package.json'), '{}');
    const { test } = checkTasks(folder, { test: 'vp test run' });
    expect(test?.cache.input[0]).toEqual({ pattern: '**', base: 'workspace' });
  });

  it('runs a list through every-command, each command one shell word', () => {
    const folder = workspace();
    const { typecheck } = checkTasks(folder, {
      typecheck: ['exit 3', "echo 'it ran'", 'exit 4'],
    });
    const main = relative(folder, join(import.meta.dirname, 'every-command-main.ts'));
    expect(typecheck?.command).toBe(`node ${main} 'exit 3' 'echo '\\''it ran'\\''' 'exit 4'`);
  });

  it('runs a Vitest run after its first command, with its settings as one shell word', () => {
    const folder = workspace();
    const main = relative(folder, join(import.meta.dirname, 'vitest-run-main.ts'));
    const { test } = checkTasks(folder, {
      test: { first: 'echo linted', flags: ['--project', 'node'] },
    });
    expect(test?.command).toBe(`echo linted && node ${main} '{"flags":["--project","node"]}'`);
    expect(checkTasks(folder, { test: {} }).test?.command).toBe(`node ${main} '{}'`);
  });

  it('caches a package that is not installed yet on its own folder', () => {
    const app = workspace();
    const folder = join(app, '..', 'fresh');
    mkdirSync(folder);
    writeFileSync(
      join(folder, 'package.json'),
      JSON.stringify({ name: 'fresh', dependencies: { config: 'workspace:*' } }),
    );
    const { test } = checkTasks(folder, { test: 'vp test run' });
    const patterns = test?.cache.input.map((glob) => ('pattern' in glob ? glob.pattern : ''));
    expect(patterns).toContain('packages/fresh/**');
    expect(patterns).not.toContain('packages/config/**');
  });

  it('needs a workspace', () => {
    expect(() => checkTasks('/', { test: 'vp test run' })).toThrow(
      '/ is not in a workspace. Run it in a folder under a pnpm-workspace.yaml.',
    );
  });
});

/**
 * Runs the script of a `node -e "<script>"` step in this process, as Node would in `folder`. The
 * script holds no character that the shell changes inside double quotes, so the shell passes it to
 * Node as it is. Node's `-e` gives it `fs` and `require`: here they read and write in `folder`.
 */
function nodeEval(command: string | undefined, folder: string): void {
  const script = /^node -e "([^"$`\\]*)"$/.exec(command ?? '')?.[1];
  expect(script).toBeDefined();
  const inFolder = (file: string) => resolve(folder, file);
  runInNewContext(script ?? '', {
    fs: {
      rmSync: (file: string, options: object) => rmSync(inFolder(file), options),
      chmodSync: (file: string, mode: number) => chmodSync(inFolder(file), mode),
    },
    require: (file: string) => JSON.parse(readFileSync(inFolder(file), 'utf8')),
  });
}

/** The permission bits `files` end with, once the build's last step runs in a package with `bin`. */
function built(bin: unknown, files: string[]): number[] {
  const folder = scratch();
  mkdirSync(join(folder, 'dist'));
  for (const file of files) {
    writeFileSync(join(folder, file), '', { mode: 0o644 });
  }
  writeFileSync(join(folder, 'package.json'), JSON.stringify({ bin }));
  nodeEval(buildFromEmptyDist('tsc').command[2], folder);
  return files.map((file) => statSync(join(folder, file)).mode & 0o777);
}

describe('buildFromEmptyDist', () => {
  it('removes what an earlier build left before it builds, every time', () => {
    const folder = scratch();
    mkdirSync(join(folder, 'dist', 'moved'), { recursive: true });
    writeFileSync(join(folder, 'dist', 'moved', 'stray.js'), '');
    const build = buildFromEmptyDist('tsc -p tsconfig.build.json');
    expect(build.command[1]).toBe('tsc -p tsconfig.build.json');
    expect(build.cache).toBe(false);
    nodeEval(build.command[0], folder);
    expect(existsSync(join(folder, 'dist'))).toBe(false);
    // A first build has no `dist` to remove.
    nodeEval(build.command[0], folder);
  });

  it("marks each of the package's commands executable, in either form of bin", () => {
    expect(built({ a: './dist/a.js', b: './dist/b.js' }, ['dist/a.js', 'dist/b.js'])).toEqual([
      0o755, 0o755,
    ]);
    expect(built('./dist/cli.js', ['dist/cli.js'])).toEqual([0o755]);
    expect(built(undefined, [])).toEqual([]);
  });
});
