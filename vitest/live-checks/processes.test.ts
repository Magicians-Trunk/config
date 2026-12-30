import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { commands, endProcess, execFile, run, running, tools } from './fake-processes.ts';
import {
  endStarted,
  idsOf,
  RUN_MARK,
  runningProcesses,
  startedBy,
  startedSince,
} from './processes.ts';

vi.mock('node:child_process', async () => ({
  execFile: (await import('./fake-processes.ts')).execFile,
}));

const SYSTEM = process.platform;
const kill = vi.fn<(pid: number) => true>();
const OWN = `${RUN_MARK}=run-1 PATH=/bin`;

beforeEach(() => {
  kill.mockReset().mockImplementation(endProcess);
  vi.spyOn(process, 'kill').mockImplementation(kill);
  vi.stubEnv(RUN_MARK, 'run-1');
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  Object.defineProperty(process, 'platform', { value: SYSTEM });
  run();
});

const pidsOf = (processes: { pid: number }[]) => processes.map(({ pid }) => pid);
/** The pids of what the process `of` started since those of `before` ran. */
async function since(of: number, before: number[]) {
  const all = await runningProcesses();
  return pidsOf(await startedSince(all, of, idsOf(all.filter(({ pid }) => before.includes(pid)))));
}

describe('runningProcesses', () => {
  it('gives each process that runs, but not one that ended, nor ps itself', async () => {
    run(
      { pid: 10, parent: 1, kilobytes: 2, command: '/Applications/A Browser' },
      { pid: 11, parent: 10, state: 'Z+', command: '(git)' },
    );
    expect(await runningProcesses()).toEqual([
      {
        pid: 10,
        parent: 1,
        memory: 2048,
        started: 'Tue Dec 29 20:13:07 2026',
        command: '/Applications/A Browser',
      },
    ]);
  });

  it('says why ps could not list them', async () => {
    vi.spyOn(tools, 'list').mockImplementation(() => {
      throw new Error('spawn ENOENT');
    });
    await expect(runningProcesses()).rejects.toThrow('/bin/ps failed: spawn ENOENT');
  });

  it('gives none on Windows, which has no ps', async () => {
    run({ pid: 10, parent: 1, command: 'git' });
    Object.defineProperty(process, 'platform', { value: 'win32' });
    expect(await runningProcesses()).toEqual([]);
  });
});

describe('startedBy', () => {
  it('leaves out one that ran before, with a page that it opens', async () => {
    run({ pid: 6, parent: 5, command: 'browser' }, { pid: 7, parent: 6, command: 'page' });
    const all = await runningProcesses();
    expect(startedBy(all, new Set([5]), idsOf(all.slice(0, 1)))).toEqual([]);
  });
});

describe('startedSince', () => {
  it('gives what a process started, and what those started', async () => {
    run(
      { pid: 5, parent: 1, command: 'node' },
      { pid: 6, parent: 5, command: 'git' },
      { pid: 7, parent: 6, command: 'sh' },
    );
    expect(await since(5, [5])).toEqual([6, 7]);
  });

  it("gives one whose parent ended only with the run's mark, whatever process took it", async () => {
    run(
      { pid: 5, parent: 4, command: 'node' },
      { pid: 6, parent: 1, command: 'left by the check', environment: OWN },
      { pid: 7, parent: 300, command: 'left by the check too', environment: OWN },
      { pid: 8, parent: 1, command: "another program of the person's script" },
      { pid: 9, parent: 1, command: 'of another run', environment: `${RUN_MARK}=run-2` },
      { pid: 10, parent: 1, command: 'ran before', environment: OWN },
    );
    expect(await since(5, [5, 10])).toEqual([6, 7]);
  });

  it('gives none of those in a run with no mark, or when they all ended', async () => {
    run(
      { pid: 5, parent: 4, command: 'node' },
      { pid: 6, parent: 1, command: 'left by the check', environment: OWN },
    );
    vi.spyOn(tools, 'environments').mockImplementationOnce(() => {
      throw new Error('no such process');
    });
    expect(await since(5, [5])).toEqual([]);
    vi.stubEnv(RUN_MARK, undefined);
    expect(await since(5, [5])).toEqual([]);
  });

  it('takes a new process with a pid of before for a new one', async () => {
    run({ pid: 6, parent: 5, command: 'before' });
    const before = idsOf(await runningProcesses());
    run({ pid: 6, parent: 5, command: 'new', started: 'Tue Dec 29 20:14:00 2026' });
    expect(pidsOf(await startedSince(await runningProcesses(), 5, before))).toEqual([6]);
  });
});

describe('endStarted', () => {
  it('ends a process, and what that one leaves as it ends', async () => {
    run(
      { pid: 5, parent: 1, command: 'node' },
      { pid: 6, parent: 5, command: 'git' },
      { pid: 7, parent: 6, command: 'hook' },
    );
    const { ended, refused } = await endStarted((all) => startedBy(all, new Set([5]), new Set()));
    expect(ended.map(({ command }) => command)).toEqual(['git', 'hook']);
    expect(refused).toEqual([]);
    expect(commands()).toEqual(['node']);
    expect(kill).toHaveBeenCalledWith(6, 'SIGKILL');
  });

  it('looks again no more than five times for one that takes its time to end', async () => {
    kill.mockReturnValue(true);
    run({ pid: 6, parent: 5, command: 'git' });
    expect((await endStarted((all) => [...all])).ended).toHaveLength(1);
    expect(kill).toHaveBeenCalledTimes(5);
  });

  it('goes on past one that the system does not let it end, and one that ended by itself', async () => {
    run(
      { pid: 6, parent: 5, command: 'sudo', isProtected: true },
      { pid: 7, parent: 5, command: 'gone' },
      { pid: 8, parent: 5, command: 'git' },
    );
    kill.mockImplementation((pid) => {
      if (pid === 7) {
        running.splice(1, 1);
      }
      return endProcess(pid);
    });
    const { ended, refused } = await endStarted((all) => [...all]);
    expect(pidsOf(ended)).toEqual([7, 8]);
    expect(pidsOf(refused)).toEqual([6]);
    expect(commands()).toEqual(['sudo']);
    expect(execFile).toHaveBeenCalled();
  });
});
