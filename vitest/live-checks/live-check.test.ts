import { existsSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { beforeAll, describe, expect, it, TestRunner, vi } from 'vite-plus/test';

/** The hook that the module gives the file, which each test calls itself. */
const hooks = vi.hoisted((): { afterFile: () => Promise<void> } => ({
  afterFile: () => Promise.resolve(),
}));
vi.mock('vite-plus/test', async (original) => ({
  ...(await original<typeof import('vite-plus/test')>()),
  afterAll: (hook: () => Promise<void>) => {
    hooks.afterFile = hook;
  },
}));
const { checkFolder, endAfterCheck } = await import('./live-check.ts');
const { afterFile } = hooks;

const ended: string[] = [];
let folder: string;
let kept: string;

beforeAll(() => {
  kept = checkFolder('for-the-file-');
  endAfterCheck(() => ended.push('of the file'));
});

describe('what a live check started', () => {
  it('is there while the check runs', () => {
    folder = checkFolder('for-a-check-');
    writeFileSync(join(folder, 'note.txt'), 'one');
    endAfterCheck(() => ended.push('first'));
    endAfterCheck(async () => ended.push('second'));
    expect(basename(folder)).toMatch(/^for-a-check-/);
    expect(ended).toEqual([]);
  });

  it('ends after the check, the last one first, while what the file started stays', () => {
    expect(ended.splice(0)).toEqual(['second', 'first']);
    expect(existsSync(folder)).toBe(false);
    expect(existsSync(kept)).toBe(true);
  });
});

describe('what the file started', () => {
  it('ends after the file', async () => {
    await afterFile();
    expect(ended.splice(0)).toEqual(['of the file']);
    expect(existsSync(kept)).toBe(false);
  });
});

describe('what the file could not end', () => {
  it('fails the file, and the rest ends', async () => {
    vi.resetModules();
    const another = await import('./live-check.ts');
    const inHook = vi.spyOn(TestRunner, 'getCurrentTest').mockReturnValue(undefined);
    another.endAfterCheck(() => ended.push('still ends'));
    another.endAfterCheck(() => {
      throw new Error('the server is stuck');
    });
    inHook.mockRestore();
    await expect(hooks.afterFile()).rejects.toMatchObject({
      message: 'The file could not end all that it started.',
      errors: [new Error('the server is stuck')],
    });
    expect(ended).toEqual(['still ends']);
  });
});

describe('what starts once the file is over', () => {
  beforeAll(() => {
    endAfterCheck(() => ended.push('late'));
  });

  it('ends at once', () => {
    expect(ended.at(-1)).toBe('late');
  });
});
