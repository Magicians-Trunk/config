import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

/** The test framework's part of a check: its signal, and what runs once it is over. */
const check = vi.hoisted(() => {
  const ends: (() => Promise<void>)[] = [];
  return { stop: new AbortController(), ends };
});
vi.mock('vite-plus/test', async (original) => ({
  ...(await original<typeof import('vite-plus/test')>()),
  onTestFinished: (end: () => Promise<void>) => check.ends.push(end),
  TestRunner: { getCurrentTest: () => ({ context: { signal: check.stop.signal } }) },
}));
const { BODY_ENDS_MS, bodyOver, checkSignal, stoppableBody } = await import('./check-body.ts');

afterEach(async () => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  await Promise.all(check.ends.splice(0).map((end) => end()));
});

describe('the body of a check', () => {
  it('gives its signal while it runs, and none once it is over', async () => {
    expect(checkSignal()).toBeUndefined();
    await bodyOver();
    {
      using _ = stoppableBody();
      expect(checkSignal()).toBe(check.stop.signal);
    }
    await bodyOver();
    expect(checkSignal()).toBeUndefined();
  });

  it('holds the cleanup until it is over, also when it fails', async () => {
    const goesOn = Promise.withResolvers<void>();
    const order: string[] = [];
    async function checked() {
      using _ = stoppableBody();
      await goesOn.promise.finally(() => order.push('body'));
    }
    const ran = checked();
    const cleaned = bodyOver().then(() => order.push('cleanup'));
    goesOn.reject(new Error('stopped'));
    await expect(ran).rejects.toThrow('stopped');
    await cleaned;
    expect(order).toEqual(['body', 'cleanup']);
  });

  it('holds the cleanup no longer than its limit, and says so', async () => {
    vi.useFakeTimers();
    const said = vi.spyOn(process.stderr, 'write').mockReturnValue(true);
    const body = stoppableBody();
    const over = bodyOver();
    await vi.advanceTimersByTimeAsync(BODY_ENDS_MS);
    await over;
    expect(said).toHaveBeenCalledWith(expect.stringContaining('did not stop in time'));
    body[Symbol.dispose]();
  });
});
