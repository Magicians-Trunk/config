/** A made-up list of processes, as the system's tools print it, for the tests of the live checks' setup. */
import { vi } from 'vite-plus/test';

/** The id of the fake `ps`, which its own list holds. */
const PS_PID = 9999;

/** When a fake process started, as `ps` prints it. */
const STARTED = 'Tue Dec 29 20:13:07 2026';

/** A process of the list. */
export interface FakeProcess {
  pid: number;
  parent: number;
  command: string;
  /** Its memory in RAM: a kilobyte by default. */
  kilobytes?: number;
  state?: string;
  started?: string;
  /** What `ps` shows of its environment. */
  environment?: string;
  /** Whether the system lets no one end it. */
  isProtected?: boolean;
}

/** Gives the code this system in the place of the computer's own, until `vi.restoreAllMocks()`. */
export function onSystem(system: NodeJS.Platform): void {
  vi.spyOn(process, 'platform', 'get').mockReturnValue(system);
}

/** The processes that run. */
export const running: FakeProcess[] = [];

/** Puts other processes in the place of those that run. */
export function run(...processes: FakeProcess[]): void {
  running.splice(0, running.length, ...processes);
}

/** The programs of the processes that run. */
export const commands = (): string[] => running.map(({ command }) => command);

type Heard = (failed: Error | null, printed: string) => void;

/** What each tool of the system prints for its arguments. A test can put another in its place. */
export const tools = {
  list: () =>
    [...running, { pid: PS_PID, parent: process.pid, command: '/bin/ps' }]
      .map(
        ({ pid, parent, command, kilobytes = 1, state = 'S', started = STARTED }: FakeProcess) =>
          `${pid}  ${parent}  ${kilobytes}  ${state}  ${started}  ${command}\n`,
      )
      .join(''),
  environments: (pids: readonly string[]) =>
    running
      .filter(({ pid }) => pids.includes(String(pid)))
      .map(({ pid, command, environment = '' }) => `${pid} ${command} ${environment}\n`)
      .join(''),
  footprint: (pids: readonly string[]) => {
    const each = running.filter(({ pid }) => pids.includes(String(pid)));
    const total = each.reduce((sum, { kilobytes = 1 }) => sum + kilobytes * 1024, 0);
    return `node [1]: 64-bit    Footprint: 5 B\nSummary Footprint: ${total} B\n`;
  },
};

/** What the system prints for a run of one of its tools. */
function printedBy(tool: string, args: readonly string[]): string {
  if (tool === '/usr/bin/footprint') {
    return tools.footprint(args.filter((_, at) => args[at - 1] === '-p'));
  }
  return args.includes('-p') ? tools.environments(args.at(-1)!.split(',')) : tools.list();
}

/** Answers for a tool that ran: with what it printed, or with why it failed. */
async function answer(tool: string, args: readonly string[], heard: Heard) {
  await Promise.resolve()
    .then(() => printedBy(tool, args))
    .then(
      (printed) => heard(null, printed),
      (failed: Error) => heard(failed, ''),
    );
}

/** Starts one of the fake tools, and gives its process. */
function runTool(tool: string, args: readonly string[], _options: object, heard: Heard) {
  void answer(tool, args, heard);
  return { pid: PS_PID };
}

/** `execFile`, which runs one of the fake tools, and answers later, as the system does. */
export const execFile =
  vi.fn<(tool: string, args: readonly string[], options: object, heard: Heard) => { pid: number }>(
    runTool,
  );

/** Ends a process of the list, as the system does: what it started goes to process 1. */
export function endProcess(pid: number): true {
  const at = running.findIndex((each) => each.pid === pid);
  if (at === -1 || running[at]!.isProtected === true) {
    const code = at === -1 ? 'ESRCH' : 'EPERM';
    throw Object.assign(new Error(`kill ${code}`), { code });
  }
  running.splice(at, 1);
  for (const each of running) {
    each.parent = each.parent === pid ? 1 : each.parent;
  }
  return true;
}
