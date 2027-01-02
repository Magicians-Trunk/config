import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vite-plus/test';
import { testGlobalSetup, testSetup } from '../vitest.ts';
import { createLiveConfig, LIVE_RUN } from './live-checks.ts';

describe('createLiveConfig', () => {
  it('runs the files one after another, each with the limits and the setup, which are there', () => {
    const { test } = createLiveConfig({ test: { name: 'notes', include: ['live/*.live.ts'] } });
    expect(test).toMatchObject({ ...LIVE_RUN, name: 'notes', include: ['live/*.live.ts'] });
    expect(test?.maxWorkers).toBe(1);
    const setups = [test?.globalSetup, test?.setupFiles].flat().map(String);
    expect(setups).toEqual([
      ...testGlobalSetup,
      expect.stringMatching(/\/watch-run\.ts$/),
      ...testSetup,
      expect.stringMatching(/\/end-started\.ts$/),
    ]);
    expect(setups.filter((file) => !existsSync(file))).toEqual([]);
  });

  it('takes the time limit of a package whose checks need longer', () => {
    const longer = LIVE_RUN.testTimeout * 2;
    // oxlint-disable-next-line magicians/no-raised-timeouts -- the test is of the setting itself
    const { test } = createLiveConfig({ test: { testTimeout: longer } });
    expect(test?.testTimeout).toBe(longer);
  });
});
