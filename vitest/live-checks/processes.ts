/**
 * The processes that a run of live checks started, from the system's own list. A check starts some
 * itself, and the code under test, a browser or git starts others, so only the list has them all.
 */
import { execFile } from 'node:child_process';

/** One process that runs. */
export interface RunningProcess {
  pid: number;
  /** The process that started it, or another one once that one ended. */
  parent: number;
  /** The memory in RAM, in bytes. */
  memory: number;
  /** When it started, to the second. With the pid, it names the process: the system gives a pid again. */
  started: string;
  /** The program that it runs. */
  command: string;
}

/** `ps`, by its path, since a check can give its process another PATH. */
const PS = '/bin/ps';

/** A line of the list. The path of a program can hold a space. */
const LINE =
  /^\s*(?<pid>\d+)\s+(?<parent>\d+)\s+(?<kilobytes>\d+)\s+(?<state>\S+)\s+(?<started>\w+\s+\w+\s+\d+\s+[\d:]+\s+\d+)\s+(?<command>.+)$/;

/** The state of a process that ended, and that its parent has not asked about yet. */
const ENDED = 'Z';

const KILOBYTE = 1024;

/** How long a tool of the system may take, in milliseconds. */
const TOOL_LIMIT_MS = 10_000;

/** The most that such a tool may print, in bytes: the environments of many processes are long. */
const MOST_OUTPUT = 64 * KILOBYTE * KILOBYTE;

/** How often `endStarted` looks for what a process started just before it ended. */
const ROUNDS = 5;

/** What a tool of the system prints, and its pid. The worker goes on while the tool runs. */
export function systemTool(
  tool: string,
  args: readonly string[],
): Promise<{ pid: number | undefined; printed: string }> {
  return new Promise((resolve, reject) => {
    const child = execFile(
      tool,
      args,
      {
        encoding: 'utf8',
        env: { LC_ALL: 'C' },
        timeout: TOOL_LIMIT_MS,
        maxBuffer: MOST_OUTPUT,
      },
      (failed, printed) => {
        if (failed) {
          reject(new Error(`${tool} failed: ${failed.message}`, { cause: failed }));
        } else {
          resolve({ pid: child.pid, printed });
        }
      },
    );
  });
}

/**
 * Each process that runs on this computer, without the one that lists them. Windows has no `ps`, so
 * the list is empty there.
 */
export async function runningProcesses(): Promise<RunningProcess[]> {
  if (process.platform === 'win32') {
    return [];
  }
  const { pid, printed } = await systemTool(PS, ['-axo', 'pid=,ppid=,rss=,stat=,lstart=,comm=']);
  return printed.split('\n').flatMap((line) => {
    const found = LINE.exec(line)?.groups;
    if (!found || found.state!.startsWith(ENDED) || Number(found.pid) === pid) {
      return [];
    }
    return [
      {
        pid: Number(found.pid),
        parent: Number(found.parent),
        memory: Number(found.kilobytes) * KILOBYTE,
        started: found.started!,
        command: found.command!,
      },
    ];
  });
}

/** What names a process for as long as the computer runs. */
export const idOf = ({ pid, started }: RunningProcess): string => `${pid} ${started}`;

/** The names of some processes. */
export const idsOf = (processes: readonly RunningProcess[]): Set<string> =>
  new Set(processes.map(idOf));

/**
 * What the processes `parents` started, and all that those started. It leaves out each process of
 * `kept` with what that one started, such as the page of a browser that a whole file uses.
 */
export function startedBy(
  processes: readonly RunningProcess[],
  parents: ReadonlySet<number>,
  kept: ReadonlySet<string>,
): RunningProcess[] {
  const children = processes.filter((each) => parents.has(each.parent) && !kept.has(idOf(each)));
  return children.length === 0
    ? []
    : [...children, ...startedBy(processes, new Set(children.map(({ pid }) => pid)), kept)];
}

/** The variable that marks the environment of each process that a run starts, with the run's own id. */
export const RUN_MARK = 'LIVE_CHECK_RUN';

/** The pids among `processes` whose environment has the mark of the run `mark`. */
async function marked(processes: readonly RunningProcess[], mark: string): Promise<Set<number>> {
  const pids = processes.map(({ pid }) => String(pid));
  // `ps` fails when every process that it is asked about has ended.
  const { printed } = await systemTool(PS, [
    'eww',
    '-o',
    'pid=,command=',
    '-p',
    pids.join(','),
  ]).catch(() => ({ printed: '' }));
  const lines = printed.split('\n').filter((line) => line.includes(`${RUN_MARK}=${mark}`));
  return new Set(lines.map((line) => Number.parseInt(line, 10)));
}

/**
 * What the process `of` started, but for `before`, and all that those started. A process whose own
 * parent ended has no tie to `of` left in the list, so it needs the run's mark in its environment.
 * macOS shows no environment of its own programs, such as `/bin/sh`. Without proof, a process counts
 * as another's.
 */
export async function startedSince(
  processes: readonly RunningProcess[],
  of: number,
  before: ReadonlySet<string>,
): Promise<RunningProcess[]> {
  const under = startedBy(processes, new Set([of]), before);
  const known = new Set([of, ...under.map(({ pid }) => pid)]);
  const mark = process.env[RUN_MARK];
  const others = processes.filter((each) => !known.has(each.pid) && !before.has(idOf(each)));
  if (mark === undefined || others.length === 0) {
    return under;
  }
  const own = await marked(others, mark);
  return [...under, ...others.filter(({ pid }) => own.has(pid))];
}

/** Ends a process outright, and says whether the system let it. One that has ended counts too. */
function end(pid: number): boolean {
  try {
    process.kill(pid, 'SIGKILL');
    return true;
  } catch (failed) {
    return Reflect.get(Object(failed), 'code') === 'ESRCH';
  }
}

/** The processes that `endStarted` ended, and those that the system did not let it end. */
export interface EndedProcesses {
  ended: RunningProcess[];
  refused: RunningProcess[];
}

/**
 * Ends each process that `find` gives among those that run, and looks again for what one of them
 * started just before it ended. One that the system refuses to end stops none of the others.
 */
export async function endStarted(
  find: (processes: readonly RunningProcess[]) => Promise<RunningProcess[]> | RunningProcess[],
): Promise<EndedProcesses> {
  const ended = new Map<string, RunningProcess>();
  const refused = new Map<string, RunningProcess>();
  for (let round = 0; round < ROUNDS; round += 1) {
    const found = await find(await runningProcesses());
    const left = found.filter((each) => !refused.has(idOf(each)));
    if (left.length === 0) {
      break;
    }
    for (const each of left) {
      (end(each.pid) ? ended : refused).set(idOf(each), each);
    }
  }
  return { ended: [...ended.values()], refused: [...refused.values()] };
}
