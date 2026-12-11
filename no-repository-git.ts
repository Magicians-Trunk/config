/**
 * The test setup every package's tests run with (see `createVitestConfig`): no test runs git in
 * the repository it runs from. A package whose own setup mocks `node:child_process` builds its
 * mock with `guardedChildProcess`, which keeps this guard.
 */
import { vi } from 'vite-plus/test';

vi.mock('node:child_process', async (original) => {
  const { guardedChildProcess } = await import('./src/repository-git.ts');
  return guardedChildProcess(await original<typeof import('node:child_process')>());
});
