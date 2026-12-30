import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { run, tools } from './fake-processes.ts';
import { memoryOf } from './memory.ts';
import { runningProcesses } from './processes.ts';

vi.mock('node:child_process', async () => ({
  execFile: (await import('./fake-processes.ts')).execFile,
}));

const SYSTEM = process.platform;
const onSystem = (value: string) => Object.defineProperty(process, 'platform', { value });

beforeEach(() => {
  onSystem('darwin');
  run({ pid: 6, parent: 5, kilobytes: 2, command: 'node' }, { pid: 7, parent: 5, command: 'git' });
});

afterEach(() => {
  vi.restoreAllMocks();
  onSystem(SYSTEM);
});

describe('memoryOf', () => {
  it('is the physical footprint of all the processes together on macOS', async () => {
    vi.spyOn(tools, 'footprint').mockReturnValue(
      'node [6]: 64-bit    Footprint: 900 B\ngit [7]: 64-bit    Footprint: 700 B\nSummary Footprint: 1500 B\n',
    );
    expect(await memoryOf(await runningProcesses())).toBe(1500);
  });

  it('is the footprint of the one process, which gets no summary', async () => {
    vi.spyOn(tools, 'footprint').mockReturnValue('node [6]: 64-bit    Footprint: 900 B\n');
    expect(await memoryOf(await runningProcesses())).toBe(900);
  });

  it('is the memory in RAM where the tool fails or says nothing, and on another system', async () => {
    const footprint = vi.spyOn(tools, 'footprint').mockReturnValueOnce('');
    expect(await memoryOf(await runningProcesses())).toBe(3072);
    footprint.mockImplementationOnce(() => {
      throw new Error('no such process');
    });
    expect(await memoryOf(await runningProcesses())).toBe(3072);
    onSystem('linux');
    expect(await memoryOf(await runningProcesses())).toBe(3072);
    expect(footprint).toHaveBeenCalledTimes(2);
  });
});
