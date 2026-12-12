import type * as ChildProcess from 'node:child_process';
import { describe, expect, it, vi } from 'vite-plus/test';
import { guardedChildProcessModule } from './guarded-module.ts';

describe('guardedChildProcessModule', () => {
  it('gives the module that it loads, with each run of git in this repository refused', async () => {
    const real = await vi.importActual<typeof ChildProcess>('node:child_process');

    const guarded = await guardedChildProcessModule(async () => real);

    expect(() => guarded.execFileSync('git', ['status'])).toThrow(process.cwd());
    expect(guarded.exec).toBe(real.exec);
  });
});
