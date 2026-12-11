import { RuleTester } from 'vite-plus/lint/plugins-dev';
import { describe, it } from 'vite-plus/test';
import plugin from './oxlint-plugin.ts';

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const filename = '/repo/packages/app/run.test.ts';
const raised = [{ messageId: 'raised' }];
/** A test file's own import of Vitest. */
const vitest = "import { afterEach, beforeAll, describe, it, test } from 'vite-plus/test';\n";

new RuleTester().run('no-raised-timeouts', plugin.rules['no-raised-timeouts']!, {
  valid: [
    { filename, code: vitest + "it('runs', () => {});" },
    { filename, code: vitest + "it('runs', run);" },
    { filename, code: vitest + "it('runs', { retry: 0 }, () => {});" },
    { filename, code: vitest + "it.each([1])('runs %i', (n) => {});" },
    { filename, code: vitest + "describe('a group', () => {});" },
    { filename, code: vitest + 'beforeAll(async () => {});' },
    { filename, code: vitest + "it('runs', () => {}, { retry: 0 });" },
    { filename, code: 'const request = { timeout: 30_000 };' },
    { filename, code: vitest + "it('runs', () => run({ timeout: 30_000 }));" },
    { filename, code: 'run(() => {}, 30_000);' },
    { filename, code: vitest + 'this.it(() => {}, 30_000);' },
    { filename, code: vitest + "it('runs', { ...options }, () => {});" },
    { filename, code: 'const limits = { 1: 30_000 };' },
    // A live check runs against real infrastructure, and is not a test.
    {
      filename: '/repo/services/edge/minikube.live.ts',
      code: vitest + "it('installs', () => {}, { timeout: 600_000 });",
    },
    // A function of the file's own, or one imported from elsewhere, is not Vitest's.
    { filename, code: 'describe(target, id, false);' },
    { filename, code: "import { it } from './steps.ts';\nit(target, id, false);" },
    {
      filename,
      code: "import * as v from 'vitest';\nimport v2 from 'vitest';\nv.it('runs', () => {}, 1);",
    },
  ],
  invalid: [
    { filename, code: vitest + "it('runs', () => {}, 30_000);", errors: raised },
    {
      filename,
      code: "import { it as check } from 'vitest';\ncheck('runs', () => {}, 30_000);",
      errors: raised,
    },
    { filename, code: vitest + "it('runs', async function () {}, TIMEOUT);", errors: raised },
    { filename, code: vitest + "test.skip('runs', () => {}, 30_000);", errors: raised },
    { filename, code: vitest + "it.each([1])('runs %i', (n) => {}, 30_000);", errors: raised },
    { filename, code: vitest + "it('runs', { timeout: 30_000 }, () => {});", errors: raised },
    { filename, code: vitest + "it('runs', () => {}, { timeout: 30_000 });", errors: raised },
    {
      filename,
      code: vitest + "describe('a group', { 'timeout': 30_000 }, () => {});",
      errors: raised,
    },
    { filename, code: vitest + 'beforeAll(async () => {}, 60_000);', errors: raised },
    { filename, code: vitest + 'afterEach(() => {}, 60_000);', errors: raised },
    { filename, code: 'vi.setConfig({ testTimeout: 30_000 });', errors: raised },
    {
      filename: '/repo/packages/app/vitest.config.ts',
      code: "export default { test: { 'hookTimeout': 60_000, teardownTimeout: 1, [key]: 1 } };",
      errors: [...raised, ...raised],
    },
  ],
});
