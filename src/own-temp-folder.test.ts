import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import runSetup from '../own-temp-folder.ts';
import { ownTempFolder, RUN_TEMP_FOLDER } from './own-temp-folder.ts';

describe('ownTempFolder', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("is the run's TMPDIR, as the shared global setup makes it", () => {
    expect(basename(tmpdir())).toMatch(/^vitest-/);
    expect(existsSync(tmpdir())).toBe(true);
    expect(process.env[RUN_TEMP_FOLDER]).toBe(tmpdir());
  });

  it('makes a new folder TMPDIR, then removes it with all in it and gives TMPDIR back', () => {
    const outer = tmpdir();
    const done = ownTempFolder();
    const folder = tmpdir();
    expect(dirname(folder)).toBe(outer);
    mkdirSync(join(folder, 'made'));
    writeFileSync(join(folder, 'made', 'file'), '');
    done();
    expect(existsSync(folder)).toBe(false);
    expect(tmpdir()).toBe(outer);
  });

  it('leaves TMPDIR unset when it was unset', () => {
    const outer = tmpdir();
    vi.stubEnv('TMPDIR', undefined);
    const done = ownTempFolder();
    expect(process.env.TMPDIR).toBeDefined();
    done();
    expect(process.env.TMPDIR).toBeUndefined();
    vi.stubEnv('TMPDIR', outer);
  });
});

describe('the global setup of a test run', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('makes one folder for two setups of one run, and gives TMPDIR back as the run ends', () => {
    const outer = tmpdir();
    vi.stubEnv(RUN_TEMP_FOLDER, undefined);
    const first = runSetup();
    const folder = tmpdir();
    expect(runSetup()).toBeUndefined();
    expect(tmpdir()).toBe(folder);
    expect(dirname(folder)).toBe(outer);
    first?.();
    expect(existsSync(folder)).toBe(false);
    expect(tmpdir()).toBe(outer);
    expect(process.env[RUN_TEMP_FOLDER]).toBeUndefined();
  });

  it('makes a folder of its own when TMPDIR is not the folder the run named', () => {
    const outer = tmpdir();
    const named = join(outer, 'elsewhere');
    vi.stubEnv(RUN_TEMP_FOLDER, named);
    const done = runSetup();
    const folder = tmpdir();
    expect(dirname(folder)).toBe(outer);
    expect(process.env[RUN_TEMP_FOLDER]).toBe(folder);
    done?.();
    expect(existsSync(folder)).toBe(false);
    expect(tmpdir()).toBe(outer);
    expect(process.env[RUN_TEMP_FOLDER]).toBe(named);
  });
});
