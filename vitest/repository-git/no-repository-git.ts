/**
 * The test setup that `createVitestConfig` gives each test file: no test runs git in the
 * repository it runs from, or code in a Node.js process of its own. It mocks `node:child_process` with `guardedChildProcessModule`.
 */
import { vi } from 'vite-plus/test';
import { guardedChildProcessModule } from './guarded-module.ts';

vi.mock('node:child_process', (original) => guardedChildProcessModule(original));
