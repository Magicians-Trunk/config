import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { describe, expect, it, vi } from 'vite-plus/test';
import {
  gitIn,
  guardedChildProcess,
  REFUSED_CODE,
  refusedGit,
  repositoryOf,
} from './repository-git.ts';
import type { Refusal } from './repository-git.ts';

const repo = '/work/trunk';
const temporary = '/work/trunk/.scratch';

/** A disk with a repository in /work and another in /work/trunk. */
const exists = (path: string) => path === '/work/trunk/.git' || path === '/work/.git';

describe('repositoryOf()', () => {
  it('is the nearest folder holding a .git, from the folder up', () => {
    expect(repositoryOf('/work/trunk/packages/tool', exists)).toBe(repo);
    expect(repositoryOf('/work/trunk', exists)).toBe(repo);
    expect(repositoryOf('/work/other', exists)).toBe('/work');
  });

  it('is none outside any repository', () => {
    expect(repositoryOf('/elsewhere/folder', () => false)).toBeUndefined();
  });

  it('looks on disk when it is given no way to', () => {
    const found = repositoryOf(import.meta.dirname);
    expect(found).toBeDefined();
    expect(existsSync(join(found!, '.git'))).toBe(true);
  });
});

describe('gitIn()', () => {
  const refuse = gitIn(repo, temporary);

  it('refuses git in the repository or any folder inside it', () => {
    expect(refuse('git', ['status'], repo)).toBe(refusedGit(repo));
    expect(refuse('/usr/bin/git', [], `${repo}/packages`)).toBe(refusedGit(`${repo}/packages`));
  });

  it('takes a folder whose name starts with two dots as inside', () => {
    expect(refuse('git', ['status'], `${repo}/..cache`)).toBe(refusedGit(`${repo}/..cache`));
    expect(refuse('git', ['status'], `${temporary}/..cache`)).toBeUndefined();
    expect(refuse('git', ['status'], '/work')).toBeUndefined();
  });

  it("lets git run outside the repository, and in a test's own temporary folders", () => {
    expect(refuse('git', ['status'], '/work/other')).toBeUndefined();
    expect(refuse('git', ['status'], '/work/trunk-other')).toBeUndefined();
    expect(refuse('git', ['status'], temporary)).toBeUndefined();
    expect(refuse('git', ['status'], `${temporary}/clone`)).toBeUndefined();
  });

  it("lets a test's own stand-in for git run, and every other program", () => {
    expect(refuse(`${temporary}/bin/git`, ['status'], repo)).toBeUndefined();
    expect(refuse('ls', [], repo)).toBeUndefined();
  });

  it('follows each -C before the command, each from the one before', () => {
    expect(refuse('git', ['-C', temporary, 'status'], repo)).toBeUndefined();
    expect(refuse('git', ['-C', repo, 'status'], temporary)).toBe(refusedGit(repo));
    expect(refuse('git', ['-C', '/work', '-C', 'trunk', 'status'], '/elsewhere')).toBe(
      refusedGit(repo),
    );
    expect(refuse('git', ['-C', '..', 'status'], `${temporary}/clone`)).toBeUndefined();
  });

  it('skips the value of each -c, and reads no -C after the command', () => {
    expect(refuse('git', ['-c', '-C', 'status'], temporary)).toBeUndefined();
    expect(refuse('git', ['--no-pager', 'log', '-C', repo], temporary)).toBeUndefined();
    expect(refuse('git', [3, '-C', repo], temporary)).toBeUndefined();
    expect(refuse('git', ['-C'], repo)).toBe(refusedGit(repo));
  });

  it('lets clone and init make a repository in a folder they are given outside it', () => {
    expect(
      refuse('git', ['clone', '--quiet', '--branch', 'main', repo, `${temporary}/copy`], repo),
    ).toBeUndefined();
    expect(refuse('git', ['init', '--bare', '--quiet', '/work/other.git'], repo)).toBeUndefined();
    expect(refuse('git', ['clone', 'https://example.test/x.git', 'x'], repo)).toBe(
      refusedGit(`${repo}/x`),
    );
    expect(refuse('git', ['clone', 'https://example.test/x.git'], repo)).toBe(refusedGit(repo));
    expect(refuse('git', ['init'], repo)).toBe(refusedGit(repo));
    expect(refuse('git', ['init', '--quiet', 'packages/new'], repo)).toBe(
      refusedGit(`${repo}/packages/new`),
    );
  });

  it('lets ls-remote read a remote it is given, and refuses it the repository its own', () => {
    expect(
      refuse('git', ['ls-remote', 'file:///work/other.git', 'refs/heads/main'], repo),
    ).toBeUndefined();
    expect(refuse('git', ['ls-remote', 'ssh://git@example.test/x.git'], repo)).toBeUndefined();
    expect(refuse('git', ['ls-remote', `file://${repo}`], '/work/other')).toBe(refusedGit(repo));
    expect(refuse('git', ['ls-remote'], repo)).toBe(refusedGit(repo));
  });

  it('refuses nothing outside any repository', () => {
    expect(gitIn(undefined, temporary)('git', ['status'], repo)).toBeUndefined();
  });

  it("takes the system's temporary folder when it is given none", () => {
    expect(gitIn(repo)(join(tmpdir(), 'bin', 'git'), [], repo)).toBeUndefined();
    expect(gitIn(repo)('git', [], repo)).toBe(refusedGit(repo));
  });
});

/** A run that runs nothing, and says what the caller asked. */
const runsNothing = () => vi.fn<(...args: unknown[]) => unknown>();

/** The real child_process, with each run a mock that runs nothing. */
async function fakeChildProcess() {
  const real = await vi.importActual<typeof import('node:child_process')>('node:child_process');
  return {
    ...real,
    execFile: Object.assign(runsNothing(), { [promisify.custom]: runsNothing() }),
    execFileSync: runsNothing(),
    spawn: runsNothing(),
    spawnSync: runsNothing(),
  };
}

describe('guardedChildProcess()', () => {
  const startedIn = import.meta.dirname;
  const checkout = repositoryOf(startedIn)!;

  it('throws instead of running git in the repository the tests start in', async () => {
    const real = await fakeChildProcess();
    const guarded = guardedChildProcess(real, [], startedIn);
    expect(() => guarded.execFileSync('git', ['status'])).toThrow(refusedGit(startedIn));
    expect(() => guarded.spawnSync('git', { cwd: checkout })).toThrow(refusedGit(checkout));
    expect(() => guarded.spawn('git', ['status'], { cwd: pathToFileURL(checkout) })).toThrow(
      refusedGit(checkout),
    );
    expect(() => guarded.execFile('git', ['status'], () => {})).toThrow(refusedGit(startedIn));
    expect(() => promisify(guarded.execFile)('git', ['status'])).toThrow(refusedGit(startedIn));
    for (const run of [real.execFile, real.execFileSync, real.spawn, real.spawnSync]) {
      expect(run).not.toHaveBeenCalled();
    }
  });

  it('runs git in a folder outside that repository, and every other program', async () => {
    const real = await fakeChildProcess();
    const guarded = guardedChildProcess(real, [], startedIn);
    guarded.execFileSync('git', ['status'], { cwd: '/' });
    expect(real.execFileSync).toHaveBeenCalledWith('git', ['status'], { cwd: '/' });
    guarded.spawnSync('ls');
    expect(real.spawnSync).toHaveBeenCalledWith('ls');
    guarded.spawn('git', ['status'], { cwd: pathToFileURL('/') });
    expect(real.spawn).toHaveBeenCalledWith('git', ['status'], { cwd: pathToFileURL('/') });
    void promisify(guarded.execFile)('git', ['-C', '/', 'status']);
    expect(real.execFile[promisify.custom]).toHaveBeenCalledWith('git', ['-C', '/', 'status']);
    expect(guarded.exec).toBe(real.exec);
  });

  it('gives a promised form only to a run that had one', async () => {
    const guarded = guardedChildProcess(await fakeChildProcess(), [], startedIn);
    expect(Reflect.get(guarded.spawnSync, promisify.custom)).toBeUndefined();
    expect(Reflect.get(guarded.execFile, promisify.custom)).toBeTypeOf('function');
  });

  it('guards a promised form that promisify already made its own, as Node does', async () => {
    const real = await fakeChildProcess();
    // Node's promisify marks a run's promised form as its own promised form.
    promisify(real.execFile);
    const guarded = guardedChildProcess(real, [], startedIn);
    const promised = Reflect.get(guarded.execFile, promisify.custom);
    expect(Reflect.get(promised, promisify.custom)).toBe(promised);
    expect(() => promisify(guarded.execFile)('git', ['status'])).toThrow(refusedGit(startedIn));
  });

  it('refuses code in a Node.js process of its own, and lets Node.js run a file', async () => {
    const guarded = guardedChildProcess(await fakeChildProcess(), [], startedIn);
    const code = ['--input-type=commonjs', '--eval', '1'];
    expect(() => guarded.execFile(process.execPath, code)).toThrow(REFUSED_CODE);
    expect(() => guarded.spawn(process.execPath, code)).toThrow(REFUSED_CODE);
    expect(() => guarded.execFileSync(process.execPath, ['cli.js'])).not.toThrow();
  });

  it("throws what any of a package's own refusals says, after the repository's", async () => {
    const told: Parameters<Refusal>[] = [];
    const scutil: Refusal = (program, list, folder) => {
      told.push([program, list, folder]);
      return program === 'scutil' ? "A test tried to read this computer's own name" : undefined;
    };
    const guarded = guardedChildProcess(await fakeChildProcess(), [scutil], startedIn);
    expect(() => guarded.execFileSync('scutil', ['--get'], { cwd: '/' })).toThrow(
      "A test tried to read this computer's own name",
    );
    expect(told).toEqual([['scutil', ['--get'], '/']]);
    expect(() => guarded.execFileSync('git', ['status'])).toThrow(refusedGit(startedIn));
    expect(told).toHaveLength(1);
  });

  it('starts in the folder the tests started in when it is given none', async () => {
    const guarded = guardedChildProcess(await fakeChildProcess());
    expect(() => guarded.execFileSync('git', ['status'])).toThrow(refusedGit(process.cwd()));
  });
});
