/**
 * The global setup that watches a run of live checks (see `createLiveConfig`). Vitest's main process
 * looks at the memory of the whole run: its own, its worker's, and that of each process that a check
 * started. Over the limit, it stops the run and names the check. A Ctrl-C or a SIGTERM stops the run
 * the same way. A run of several projects has one watch.
 */
import { randomUUID } from 'node:crypto';
import type { TestProject, Vitest } from 'vite-plus/test/node';
import { checkNow } from './check-now.ts';
import { memoryOf } from './memory.ts';
import {
  endStarted,
  idOf,
  idsOf,
  RUN_MARK,
  runningProcesses,
  startedBy,
  startedSince,
} from './processes.ts';
import type { RunningProcess } from './processes.ts';

const GIGABYTE = 1024 ** 3;

/** The most memory that a run of live checks holds, with all that it starts, in bytes. */
export const MEMORY_LIMIT: number = 8 * GIGABYTE;

/** How long the watch waits from one look to the next, in milliseconds. */
export const LOOK_EVERY_MS = 1000;

/** How long a run that stops may take to clean up, in milliseconds, before the watch ends it all. */
export const CLEAN_UP_MS: number = 5 * 60_000;

/** The signals that ask a run to stop, with the exit code that each gives. */
const SIGNALS = [
  ['SIGINT', 130],
  ['SIGTERM', 143],
] as const;

const inGigabytes = (bytes: number) => `${(bytes / GIGABYTE).toFixed(1)} GB`;

/**
 * The mark of a run that has a watch, on Vitest's own object. Vitest loads this module once for each
 * project of a run, so a mark in the module would not be the same one.
 */
const WATCHED = Symbol.for('live-checks.watched');

/** The check that a run is at: as its worker wrote it, or as Vitest knows a check in a browser. */
function nameOfCheck(vitest: Vitest): string {
  const written = checkNow();
  if (written !== undefined) {
    return written;
  }
  const file = vitest.state.getTestModules().find((each) => each.state() === 'pending');
  if (file === undefined) {
    return 'Before the first live check, the run';
  }
  // The checks of a file run one after another, so the first with no result is the one that runs.
  const [check] = file.children.allTests('pending');
  return check === undefined
    ? file.relativeModuleId
    : `${file.relativeModuleId} > ${check.fullName}`;
}

/** The watch of one run. */
class RunWatch {
  private readonly vitest: Vitest;
  private readonly before: ReadonlySet<string>;
  /** Each process that was under the run at some look, which proves it the run's own. */
  private readonly seen = new Set<string>();
  private next: ReturnType<typeof setTimeout> | undefined;
  private lastEnd: ReturnType<typeof setTimeout> | undefined;
  private isOver = false;

  constructor(vitest: Vitest, before: ReadonlySet<string>) {
    this.vitest = vitest;
    this.before = before;
    this.lookLater();
  }

  /** `started`, and each process that runs and was under the run at an earlier look. */
  private withSeen(running: readonly RunningProcess[], started: readonly RunningProcess[]) {
    const known = idsOf(started);
    return [
      ...started,
      ...running.filter((each) => this.seen.has(idOf(each)) && !known.has(idOf(each))),
    ];
  }

  /** Each process that the run can prove its own, among those that run. */
  private readonly own = async (running: readonly RunningProcess[]) =>
    this.withSeen(running, await startedSince(running, process.pid, this.before));

  /** Looks once more after a wait. The next wait starts once a look is over, so no two overlap. */
  private lookLater() {
    this.next = setTimeout(() => {
      void this.look()
        .catch((failed: unknown) =>
          this.vitest.logger.error(`The watch of the memory failed: ${String(failed)}`),
        )
        .finally(() => this.isOver || this.lookLater());
    }, LOOK_EVERY_MS);
  }

  private async look() {
    const running = await runningProcesses();
    const own = this.withSeen(running, startedBy(running, new Set([process.pid]), this.before));
    own.forEach((each) => this.seen.add(idOf(each)));
    const held = await memoryOf([...running.filter(({ pid }) => pid === process.pid), ...own]);
    if (held <= MEMORY_LIMIT || this.isOver) {
      return;
    }
    const isStopping = this.lastEnd !== undefined;
    const why = `${nameOfCheck(this.vitest)} went over the memory limit: ${inGigabytes(held)} of ${inGigabytes(MEMORY_LIMIT)}.`;
    if (isStopping) {
      this.vitest.logger.error(`${why} The run ends now, with no more cleanup.`);
      await endStarted(this.own);
      return;
    }
    this.stop(`${why} The run stops.`, 1);
    // The worker, a child of this process, stays to clean up, and so does what its cleanup starts.
    const holders = idsOf(own.filter(({ parent }) => parent !== process.pid));
    await endStarted((now) => now.filter((each) => holders.has(idOf(each))));
  }

  /** Stops the run: the check's signal aborts, its cleanup runs, and no other check starts. */
  private stop(why: string, exitCode: number) {
    this.vitest.logger.error(why);
    process.exitCode = exitCode;
    // It settles once the run is over, which is after this.
    void this.vitest.cancelCurrentRun('test-failure');
    this.lastEnd = setTimeout(() => void endStarted(this.own), CLEAN_UP_MS);
  }

  /** Answers a signal: the first stops the run, and the second ends it with no more cleanup. */
  answer(exitCode: number) {
    if (this.lastEnd === undefined) {
      const check = nameOfCheck(this.vitest);
      this.stop(`${check} stops, and cleans up. Stop it again to end it now.`, exitCode);
    } else {
      void endStarted(this.own).finally(() => process.exit());
    }
  }

  /** Ends the watch as the run ends, with each process that a worker left when it ended. */
  async over(): Promise<void> {
    this.isOver = true;
    clearTimeout(this.next);
    clearTimeout(this.lastEnd);
    // Vitest ends its own processes, which are the children of this one.
    await endStarted(async (running) => {
      const vitests = new Set(running.filter(({ parent }) => parent === process.pid).map(idOf));
      return (await this.own(running)).filter((each) => !vitests.has(idOf(each)));
    });
  }
}

/**
 * Watches the run of a project, unless a watch does.
 *
 * @returns What ends the watch as the run ends.
 */
export default async function watchRun({
  vitest,
}: TestProject): Promise<(() => Promise<void>) | undefined> {
  if (Reflect.has(vitest, WATCHED)) {
    return undefined;
  }
  Reflect.set(vitest, WATCHED, true);
  process.env[RUN_MARK] = randomUUID();
  const watch = new RunWatch(vitest, idsOf(await runningProcesses()));
  const giveBack = SIGNALS.map(([signal, exitCode]) => {
    // Vitest's own listeners end this process at once, which leaves no time to clean up.
    const vitests = process.listeners(signal);
    const answer = () => watch.answer(exitCode);
    process.removeAllListeners(signal);
    process.on(signal, answer);
    return () => {
      process.off(signal, answer);
      vitests.forEach((listener) => process.on(signal, listener));
    };
  });
  return async () => {
    giveBack.forEach((give) => give());
    await watch.over();
    delete process.env[RUN_MARK];
  };
}
