import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it, vi } from 'vite-plus/test';
import { checkNow } from './check-now.ts';
import { commands, endProcess, onSystem, run, running } from './fake-processes.ts';

vi.mock('node:child_process', async () => ({
  execFile: (await import('./fake-processes.ts')).execFile,
}));

const FILE = 'vitest/live-checks/end-started.test.ts';
const ME = process.pid;
const said: string[] = [];
const listeners = { int: process.listenerCount('SIGINT'), term: process.listenerCount('SIGTERM') };

// The file that holds the name of the check is in TMPDIR, which the run's other test files share.
vi.stubEnv('TMPDIR', mkdtempSync(join(tmpdir(), 'end-started-')));
onSystem('linux');
vi.spyOn(process, 'kill').mockImplementation(endProcess);
vi.spyOn(process.stderr, 'write').mockImplementation((text) => {
  said.push(String(text));
  return true;
});

run({ pid: ME, parent: 1, command: 'node' });
// Hooks run from the last to the first after the file, so this one sees what the setup did.
afterAll(() => {
  // oxlint-disable-next-line vitest/no-standalone-expect -- only a hook sees what the setup does after the last test
  expect([commands(), process.listenerCount('SIGTERM'), checkNow()]).toEqual([
    ['node'],
    listeners.term,
    undefined,
  ]);
  // oxlint-disable-next-line vitest/no-standalone-expect -- only a hook sees what the setup does after the last test
  expect(said).toEqual([`${FILE} left processes, which the run ended: browser (30)\n`]);
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});
await import('./end-started.ts');

beforeAll(() => {
  // oxlint-disable-next-line vitest/no-standalone-expect -- only a hook sees what the setup does before the first test
  expect(checkNow()).toBe(FILE);
  running.push({ pid: 30, parent: ME, command: 'browser' });
});

it('names the check that runs', () => {
  expect(checkNow()).toBe(`${FILE} > names the check that runs`);
  running.push(
    { pid: 31, parent: ME, command: 'git' },
    { pid: 32, parent: 31, command: 'hook' },
    { pid: 33, parent: ME, command: 'sudo', isProtected: true },
  );
});

it('ended what the check before left, said so, and left what the file started', () => {
  expect(commands()).toEqual(['node', 'browser', 'sudo']);
  running.pop();
  expect(said.splice(0)).toEqual([
    `${FILE} > names the check that runs left processes, which the run ended: git (31), hook (32)\n`,
    `${FILE} > names the check that runs left processes, which the system did not let the run end: sudo (33)\n`,
  ]);
});

it('stays through a signal that the main process answers', () => {
  expect(process.emit('SIGINT')).toBe(true);
  expect(process.listenerCount('SIGINT')).toBe(listeners.int + 1);
  expect(process.listenerCount('SIGTERM')).toBe(listeners.term + 1);
});

it('says nothing of a check that left no process', () => {
  expect(said).toEqual([]);
});
