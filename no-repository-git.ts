/**
 * The test setup that `createVitestConfig` gives each test file: no test runs git in the
 * repository it runs from. It mocks `node:child_process` with `guardedChildProcess`.
 */
import { vi } from 'vite-plus/test';

vi.mock('node:child_process', async (original) => {
  const { guardedChildProcess } = await import('./src/repository-git.ts');
  return guardedChildProcess(await original<typeof import('node:child_process')>());
});
