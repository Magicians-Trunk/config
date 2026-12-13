import { describe, expect, it, vi } from 'vite-plus/test';
import { mediaQueryList } from './media-query.ts';

describe('mediaQueryList', () => {
  it('matches as it is told, for the query it names', () => {
    expect(mediaQueryList('(min-width: 1px)', true)).toMatchObject({
      media: '(min-width: 1px)',
      matches: true,
      onchange: null,
    });
    expect(mediaQueryList('(min-width: 1px)', false).matches).toBe(false);
  });

  it('tells each listener of change, by either way to listen, until it drops it', () => {
    const list = mediaQueryList('(prefers-color-scheme: dark)', false);
    const listened = vi.fn<(event: Event) => void>();
    const added = vi.fn<(event: Event) => void>();
    list.addEventListener('change', listened);
    list.addListener(added);
    list.dispatchEvent(new Event('change'));
    list.removeEventListener('change', listened);
    list.removeListener(added);
    list.dispatchEvent(new Event('change'));

    expect(listened).toHaveBeenCalledOnce();
    expect(added).toHaveBeenCalledOnce();
  });

  it('tells change to its onchange, with the list as this, until onchange is cleared', () => {
    const list = mediaQueryList('(prefers-color-scheme: dark)', false);
    const onchange = vi.fn<(this: MediaQueryList, event: Event) => void>();
    // oxlint-disable-next-line unicorn/prefer-add-event-listener -- the test checks onchange itself
    list.onchange = onchange;
    const change = new Event('change');
    list.dispatchEvent(change);
    // oxlint-disable-next-line unicorn/prefer-add-event-listener -- the test clears onchange itself
    list.onchange = null;
    list.dispatchEvent(new Event('change'));

    expect(onchange).toHaveBeenCalledOnce();
    expect(onchange).toHaveBeenCalledWith(change);
    expect(onchange.mock.contexts).toEqual([list]);
  });
});
