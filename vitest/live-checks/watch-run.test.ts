import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import type { TestProject } from 'vite-plus/test/node';
import { nameCheck } from './check-now.ts';
import { commands, endProcess, execFile, onSystem, run, running, tools } from './fake-processes.ts';
import { RUN_MARK } from './processes.ts';
import watchRun, { CLEAN_UP_MS, LOOK_EVERY_MS, MEMORY_LIMIT } from './watch-run.ts';

vi.mock('node:child_process', async () => ({
  execFile: (await import('./fake-processes.ts')).execFile,
}));

/** The limit, in the kilobytes that `ps` counts. */
const LIMIT = MEMORY_LIMIT / 1024;
const ME = process.pid;
const WORKER = 20;

/** A file of checks, as Vitest's state gives it. */
interface FakeFile {
  relativeModuleId: string;
  state: () => string;
  children: { allTests: () => { fullName: string }[] };
}

const fakeFile = (name: string, state: string, ...checks: string[]): FakeFile => ({
  relativeModuleId: name,
  state: () => state,
  children: { allTests: () => checks.map((fullName) => ({ fullName })) },
});

/** A project of a run, as Vitest gives a global setup, with the parts that the watch uses. */
function fakeProject(files: FakeFile[] = []) {
  const error = vi.fn<(text: string) => void>();
  const cancelCurrentRun = vi.fn<() => Promise<void>>(async () => {});
  const vitest = { logger: { error }, cancelCurrentRun, state: { getTestModules: () => files } };
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the watch uses these parts of Vitest alone
  return { error, cancelCurrentRun, project: { vitest } as unknown as TestProject };
}

const kill = vi.fn<(pid: number) => true>();
let vitests: NodeJS.SignalsListener;
const before = { int: process.listeners('SIGINT'), exitCode: process.exitCode };

beforeEach(() => {
  onSystem('darwin');
  // The file that holds the name of the check is in TMPDIR, which the run's other test files share.
  vi.stubEnv('TMPDIR', mkdtempSync(join(tmpdir(), 'watch-run-')));
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  kill.mockReset().mockImplementation(endProcess);
  vi.spyOn(process, 'kill').mockImplementation(kill);
  vitests = vi.fn<NodeJS.SignalsListener>();
  process.on('SIGINT', vitests);
  run(
    { pid: ME, parent: 1, command: 'node' },
    { pid: 3, parent: ME, kilobytes: LIMIT, command: 'ran before' },
  );
});

afterEach(() => {
  process.off('SIGINT', vitests);
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  execFile.mockClear();
  process.exitCode = before.exitCode;
});

const look = () => vi.advanceTimersByTimeAsync(LOOK_EVERY_MS);
/** The worker, with one process that a check started, which holds `kilobytes`. */
const startWorker = (kilobytes: number) =>
  running.push(
    { pid: WORKER, parent: ME, command: 'worker' },
    { pid: 21, parent: WORKER, kilobytes, command: 'git' },
  );

describe('the memory limit', () => {
  it.each([
    ['darwin', 1],
    ['linux', 0],
  ] as const)(
    'stops a run over the limit, with the name of the check, and not at it, on %s',
    async (system, footprints) => {
      onSystem(system);
      const footprint = vi.spyOn(tools, 'footprint');
      const { error, cancelCurrentRun, project } = fakeProject();
      const done = await watchRun(project);
      nameCheck('notes.live.ts > saves a note');
      startWorker(LIMIT - 2);
      await look();
      expect(footprint).toHaveBeenCalledTimes(footprints);
      expect(error).not.toHaveBeenCalled();
      running.at(-1)!.kilobytes! += 1;
      await look();
      expect(error).toHaveBeenCalledExactlyOnceWith(
        'notes.live.ts > saves a note went over the memory limit: 8.0 GB of 8.0 GB. The run stops.',
      );
      expect(cancelCurrentRun).toHaveBeenCalledOnce();
      expect(process.exitCode).toBe(1);
      // The worker stays, to clean up.
      expect(commands()).toEqual(['node', 'ran before', 'worker']);
      await done!();
    },
  );

  it('spares what the cleanup starts, unless the run goes over the limit again', async () => {
    const { error, cancelCurrentRun, project } = fakeProject();
    const done = await watchRun(project);
    startWorker(LIMIT);
    kill.mockImplementation((pid) => {
      running.push({ pid: 22, parent: WORKER, command: 'cleanup' });
      return endProcess(pid);
    });
    await look();
    expect(commands()).toEqual(['node', 'ran before', 'worker', 'cleanup']);
    kill.mockImplementation(endProcess);
    running.at(-1)!.kilobytes = LIMIT;
    await look();
    expect(error).toHaveBeenLastCalledWith(expect.stringMatching(/with no more cleanup\.$/));
    expect(cancelCurrentRun).toHaveBeenCalledOnce();
    expect(commands()).toEqual(['node', 'ran before']);
    await done!();
  });

  it('ends a cleanup that takes too long', async () => {
    const done = await watchRun(fakeProject().project);
    startWorker(LIMIT);
    await look();
    await vi.advanceTimersByTimeAsync(CLEAN_UP_MS);
    expect(commands()).toEqual(['node', 'ran before']);
    await done!();
  });

  it.each([
    ['none', [], 'Before the first live check, the run'],
    ['a file', [fakeFile('a.live.ts', 'passed'), fakeFile('b.live.ts', 'pending')], 'b.live.ts'],
    ['a check', [fakeFile('b.live.ts', 'pending', 'draws', 'closes')], 'b.live.ts > draws'],
  ])('names what Vitest knows of a run in a browser: %s', async (_what, files, name) => {
    const { error, project } = fakeProject(files);
    const done = await watchRun(project);
    startWorker(LIMIT);
    await look();
    expect(error).toHaveBeenCalledWith(expect.stringContaining(`${name} went over`));
    await done!();
  });
});

describe('the watch', () => {
  it('is one for a run, also where Vitest loads the module again for each project', async () => {
    const { project } = fakeProject();
    const done = await watchRun(project);
    vi.resetModules();
    const again = await import('./watch-run.ts');
    expect(again.default).not.toBe(watchRun);
    expect(await again.default(project)).toBeUndefined();
    await done!();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('starts no look before the last one is over', async () => {
    const done = await watchRun(fakeProject().project);
    execFile.mockClear();
    const slow = Promise.withResolvers<void>();
    execFile.mockImplementationOnce((_tool, _args, _options, heard) => {
      void slow.promise.then(() => heard(null, tools.list()));
      return { pid: 1 };
    });
    await vi.advanceTimersByTimeAsync(5 * LOOK_EVERY_MS);
    expect(execFile).toHaveBeenCalledOnce();
    slow.resolve();
    await look();
    expect(execFile.mock.calls.length).toBeGreaterThan(1);
    await done!();
  });

  it('says why a look failed, and looks again', async () => {
    const { error, project } = fakeProject();
    const done = await watchRun(project);
    vi.spyOn(tools, 'list').mockImplementationOnce(() => {
      throw new Error('no ps');
    });
    await look();
    expect(error).toHaveBeenCalledWith(expect.stringContaining('/bin/ps failed: no ps'));
    startWorker(LIMIT);
    await look();
    expect(error).toHaveBeenLastCalledWith(expect.stringContaining('went over'));
    await done!();
  });

  it('stops nothing when the run is over by the end of a look', async () => {
    const { error, project } = fakeProject();
    const done = await watchRun(project);
    startWorker(LIMIT);
    const slow = Promise.withResolvers<void>();
    execFile.mockImplementationOnce((_tool, _args, _options, heard) => {
      void slow.promise.then(() => heard(null, tools.list()));
      return { pid: 1 };
    });
    await look();
    const over = done!();
    slow.resolve();
    await over;
    await vi.advanceTimersByTimeAsync(0);
    expect(error).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('ends what a worker left that is the run’s own, as the run ends', async () => {
    const done = await watchRun(fakeProject().project);
    const environment = `${RUN_MARK}=${process.env[RUN_MARK]}`;
    startWorker(1);
    await look();
    // The worker ended, and left what a look saw under it, and one that has the mark.
    running.at(-1)!.parent = 1;
    running.push(
      { pid: 30, parent: 1, command: 'marked', environment },
      { pid: 31, parent: 1, command: "another program's" },
    );
    await done!();
    expect(commands()).toEqual(['node', 'ran before', 'worker', "another program's"]);
    expect(process.env[RUN_MARK]).toBeUndefined();
  });
});

describe('a signal', () => {
  it.each([
    ['SIGINT', 130],
    ['SIGTERM', 143],
  ] as const)('stops the run on %s, and leaves it time to clean up', async (signal, exitCode) => {
    const { error, cancelCurrentRun, project } = fakeProject();
    const done = await watchRun(project);
    startWorker(1);
    nameCheck('notes.live.ts');
    process.emit(signal);
    expect(error).toHaveBeenCalledWith(
      'notes.live.ts stops, and cleans up. Stop it again to end it now.',
    );
    expect(cancelCurrentRun).toHaveBeenCalledOnce();
    expect(process.exitCode).toBe(exitCode);
    expect(vitests).not.toHaveBeenCalled();
    expect(commands()).toContain('git');
    await done!();
  });

  it('ends the run at once the second time', async () => {
    const exit = Promise.withResolvers<void>();
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the real exit never returns
    vi.spyOn(process, 'exit').mockImplementation(() => exit.resolve() as never);
    const done = await watchRun(fakeProject().project);
    startWorker(1);
    process.emit('SIGINT');
    process.emit('SIGINT');
    await exit.promise;
    expect(commands()).toEqual(['node', 'ran before']);
    await done!();
    // Vitest has its own listeners back.
    expect(process.listeners('SIGINT')).toEqual([...before.int, vitests]);
  });
});
