import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { eventually, runTool, TOOL_ENDS_MS, TRY_EVERY_MS } from './run-tool.ts';

type Heard = (failed: Error | null, printed: string, said?: string) => void;

/** A tool that runs, which answers once its output closes, as `execFile` does. */
class FakeTool extends EventEmitter {
  exitCode: number | null = null;
  signalCode: string | null = null;
  stdin = new PassThrough();
  stdout = new PassThrough();
  stderr = new PassThrough();
  kill = vi.fn<(signal?: string) => boolean>(() => true);
  heard: Heard = () => {};
}

const started = vi.hoisted(() => ({
  execFile: vi.fn<(tool: string, args: string[], options: object, heard: Heard) => unknown>(),
  signal: undefined as AbortSignal | undefined,
}));
vi.mock('node:child_process', () => ({ execFile: started.execFile }));
vi.mock('./check-body.ts', () => ({ checkSignal: () => started.signal }));

/** A check that does not pass yet. */
const failing = () => vi.fn<() => Promise<string>>().mockRejectedValue(new Error('not yet'));

/** Why a promise failed. Asked for at once, so that no failure goes unheard. */
const whyOf = (ran: Promise<unknown>) =>
  ran.then(
    () => 'it passed',
    (failed: Error) => failed.message,
  );

let tool: FakeTool;
let stop: AbortController;

beforeEach(() => {
  vi.useFakeTimers();
  stop = new AbortController();
  started.signal = stop.signal;
  started.execFile.mockReset().mockImplementation((_tool, _args, _options, heard) => {
    tool = new FakeTool();
    tool.heard = heard;
    tool.stdout.on('close', () => heard(new Error('Command failed'), ''));
    return tool;
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('runTool', () => {
  it('gives what a tool prints, and gives the tool its input', async () => {
    started.signal = undefined;
    const ran = runTool('kubectl', ['apply', '-f', '-'], {
      cwd: '/w',
      env: { A: 'b' },
      input: '{}',
    });
    expect(tool.stdin.read()?.toString()).toBe('{}');
    tool.heard(null, 'applied\n');
    expect(await ran).toBe('applied\n');
    expect(started.execFile.mock.lastCall![2]).toMatchObject({ cwd: '/w', env: { A: 'b' } });
  });

  it('gives what a tool that fails printed, with its error', async () => {
    const ran = runTool('kubectl', ['auth', 'can-i']);
    tool.stdin.emit('error', new Error('EPIPE'));
    tool.heard(new Error('exit 1'), 'no\n', 'denied');
    await expect(ran).rejects.toMatchObject({
      message: 'exit 1',
      stdout: 'no\n',
      stderr: 'denied',
    });
  });

  it('asks the tool to end once its check stops, and fails when the tool has ended', async () => {
    const ran = runTool('helm', ['upgrade']);
    const settled = vi.fn<() => void>();
    const failed = whyOf(ran.finally(settled));
    stop.abort();
    expect(tool.kill).toHaveBeenCalledExactlyOnceWith();
    await vi.advanceTimersByTimeAsync(TOOL_ENDS_MS - 1);
    expect(settled).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(tool.kill).toHaveBeenLastCalledWith('SIGKILL');
    tool.emit('exit');
    expect(await failed).toBe('Command failed');
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([{ exitCode: 1 }, { signalCode: 'SIGINT' }])(
    'waits for no output that a tool left open when it had ended before: %j',
    async (end) => {
      const failed = whyOf(runTool('helm', []));
      Object.assign(tool, end);
      stop.abort();
      expect(await failed).toBe('Command failed');
      expect(tool.kill).not.toHaveBeenCalled();
    },
  );

  it('starts no tool once the check has stopped', async () => {
    stop.abort();
    await expect(runTool('helm', [])).rejects.toThrow('The check stopped before helm ran.');
    expect(started.execFile).not.toHaveBeenCalled();
  });
});

describe('eventually', () => {
  it('tries until the check passes', async () => {
    const check = failing().mockRejectedValueOnce(new Error('not yet')).mockResolvedValue('up');
    const up = eventually(check, 3);
    await vi.advanceTimersByTimeAsync(TRY_EVERY_MS);
    expect(await up).toBe('up');
  });

  it('gives up after its tries, and at once when its check stops', async () => {
    const check = failing();
    const gaveUp = whyOf(eventually(check, 2));
    await vi.advanceTimersByTimeAsync(TRY_EVERY_MS);
    expect(await gaveUp).toBe('not yet');
    expect(check).toHaveBeenCalledTimes(2);
    stop.abort();
    await expect(eventually(check, 50)).rejects.toThrow('not yet');
    expect(check).toHaveBeenCalledTimes(3);
  });
});
