import type * as ChildProcess from 'node:child_process';
import { guardedChildProcess } from './repository-git.ts';

/**
 * What the test setup, `no-repository-git.ts`, puts in the place of `node:child_process`: the
 * module that `original` loads, with `guardedChildProcess` around its runs. `original` is the
 * loader that Vitest gives a mock's factory.
 */
export async function guardedChildProcessModule(
  original: () => Promise<typeof ChildProcess>,
): Promise<typeof ChildProcess> {
  return guardedChildProcess(await original());
}
