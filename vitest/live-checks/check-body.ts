/**
 * The body of a live check that changes something outside its own process, such as a cluster. Vitest
 * does not stop a body that goes over its time limit. So the body says when it is over, and the
 * cleanup waits for that.
 */
import { onTestFinished, TestRunner } from 'vite-plus/test';

/** How long a cleanup waits for the body of its check to stop, in milliseconds. */
export const BODY_ENDS_MS = 60_000;

/** The body that runs: its signal, and when it is over. */
interface Body {
  signal: AbortSignal;
  over: Promise<void>;
}

let body: Body | undefined;

/**
 * The signal of the check whose body runs. It aborts when the check goes over its time limit, or the
 * run stops. None outside such a body, so a cleanup does not stop with its check.
 */
export const checkSignal = (): AbortSignal | undefined => body?.signal;

/** Waits until the body of the check is over, no longer than `BODY_ENDS_MS`. */
export async function bodyOver(): Promise<void> {
  if (body === undefined) {
    return;
  }
  const waited = Promise.withResolvers<'late'>();
  const timer = setTimeout(() => waited.resolve('late'), BODY_ENDS_MS);
  const ended = await Promise.race([body.over, waited.promise]);
  clearTimeout(timer);
  body = undefined;
  if (ended === 'late') {
    process.stderr.write('The check did not stop in time. Its cleanup starts beside it.\n');
  }
}

/**
 * Makes the cleanup of a check wait for the check's own body. Call it first in the body, as
 * `using _ = stoppableBody();`. From there, `runTool` and `eventually` stop with the check.
 *
 * @returns What says that the body is over, which `using` calls as the body ends.
 */
export function stoppableBody(): Disposable {
  const { promise, resolve } = Promise.withResolvers<void>();
  body = { signal: TestRunner.getCurrentTest()!.context.signal, over: promise };
  onTestFinished(bodyOver, 2 * BODY_ENDS_MS);
  return { [Symbol.dispose]: resolve };
}
