/**
 * The setup of each file of live checks (see `createLiveConfig`). It ends each process that a check
 * started, with all that it started, once the check is over. A failure or a time limit changes
 * nothing. A process that the file started before its checks, such as a browser, ends after the last
 * of them. It says which processes it had to end.
 */
import { relative } from 'node:path';
import { afterAll, beforeEach, expect, onTestFinished } from 'vite-plus/test';
import { nameCheck, noCheck } from './check-now.ts';
import { endStarted, idsOf, runningProcesses, startedSince } from './processes.ts';
import type { RunningProcess } from './processes.ts';

const file = relative(process.cwd(), expect.getState().testPath!);

/** Says what became of some processes that a check left, if there are any. */
function say(name: string, processes: readonly RunningProcess[], what: string) {
  if (processes.length > 0) {
    const listed = processes.map(({ pid, command }) => `${command} (${pid})`).join(', ');
    process.stderr.write(`${name} left processes, ${what}: ${listed}\n`);
  }
}

/** Ends what the check `name` left since `before`, and says so. */
async function endLeftBy(name: string, before: ReadonlySet<string>) {
  const { ended, refused } = await endStarted((running) =>
    startedSince(running, process.pid, before),
  );
  say(name, ended, 'which the run ended');
  say(name, refused, 'which the system did not let the run end');
}

/** Stays through a signal, so that the cleanup can run. */
function stay() {
  // A Ctrl-C reaches each process of the terminal, and a SIGTERM can too. Vitest's main process
  // answers either one, and stops the check.
}
process.on('SIGINT', stay);
process.on('SIGTERM', stay);

const beforeFile = idsOf(await runningProcesses());
nameCheck(file);

beforeEach(async () => {
  const name = `${file} > ${expect.getState().currentTestName}`;
  const beforeCheck = idsOf(await runningProcesses());
  nameCheck(name);
  // Vitest runs these from the last to the first, so what the check ends itself has ended by then.
  onTestFinished(async () => {
    await endLeftBy(name, beforeCheck);
    nameCheck(file);
  });
});

afterAll(async () => {
  await endLeftBy(file, beforeFile);
  noCheck();
  // Vitest ends a worker with a SIGTERM, once its file is over.
  process.off('SIGTERM', stay);
});
