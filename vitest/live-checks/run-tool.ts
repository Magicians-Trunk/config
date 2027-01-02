/** Runs of a tool, such as `kubectl`, that stop with the live check that they are part of. */
import { execFile } from 'node:child_process';
import { checkSignal } from './check-body.ts';

/** How long a tool has to end once its check stops, in milliseconds, before the run ends it outright. */
export const TOOL_ENDS_MS = 10_000;

/** How long `eventually` waits from one try to the next, in milliseconds. */
export const TRY_EVERY_MS = 2000;

/** How often `eventually` tries by default: for five minutes. */
const TRIES = 150;

/** The most that a tool may print, in bytes. */
const MOST_OUTPUT = 64 * 1024 * 1024;

/** How a tool runs. */
export interface ToolOptions {
  /** The folder that it runs in. */
  cwd?: string;
  /** Its environment: that of the check by default. */
  env?: NodeJS.ProcessEnv;
  /** What it reads on stdin. */
  input?: string;
}

/**
 * Runs a tool, and gives what it prints. A tool that fails gives an error that holds its `stdout` and
 * `stderr`. When the check stops, it asks the tool to end, and fails
 * once the tool has ended. So nothing of the check changes a thing while the cleanup runs.
 */
export function runTool(
  tool: string,
  args: readonly string[],
  { cwd, env, input }: ToolOptions = {},
): Promise<string> {
  const signal = checkSignal();
  if (signal?.aborted === true) {
    return Promise.reject(
      new Error(`The check stopped before ${tool} ran.`, { cause: signal.reason }),
    );
  }
  return new Promise((resolve, reject) => {
    let ending: ReturnType<typeof setTimeout> | undefined;
    const child = execFile(
      tool,
      args,
      { cwd, env, encoding: 'utf8', maxBuffer: MOST_OUTPUT },
      (failed, printed, said) => {
        clearTimeout(ending);
        signal?.removeEventListener('abort', stop);
        if (failed) {
          reject(Object.assign(failed, { stdout: printed, stderr: said }));
        } else {
          resolve(printed);
        }
      },
    );
    // What the tool started can outlive it, and hold what it prints open.
    function closeOutput() {
      child.stdout?.destroy();
      child.stderr?.destroy();
    }
    function stop() {
      if (child.exitCode !== null || child.signalCode !== null) {
        closeOutput();
        return;
      }
      child.once('exit', closeOutput);
      child.kill();
      ending = setTimeout(() => child.kill('SIGKILL'), TOOL_ENDS_MS);
    }
    signal?.addEventListener('abort', stop, { once: true });
    // A tool can end before it reads its input.
    child.stdin?.on('error', () => undefined);
    child.stdin?.end(input);
  });
}

/** Tries `check` until it passes, up to `tries` times. It stops with the check that it is part of. */
export async function eventually<T>(check: () => Promise<T>, tries = TRIES): Promise<T> {
  const signal = checkSignal();
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await check();
    } catch (error) {
      if (attempt >= tries || signal?.aborted === true) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, TRY_EVERY_MS));
    }
  }
}
