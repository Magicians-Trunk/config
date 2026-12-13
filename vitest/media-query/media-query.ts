/**
 * The answer of a test window's `matchMedia`, for a test that stubs it. A stub that gives only
 * `matches` breaks the code that watches the query, such as Nuxt's color mode. Its types are
 * lib.dom's, which the folder's own tsconfig brings in.
 */

/** A listener of a media query's `change`, as lib.dom types it. */
type ChangeListener = (this: MediaQueryList, event: MediaQueryListEvent) => void;

/**
 * The MediaQueryList of `media`, which matches as `matches` says. A test stubs `matchMedia` with it:
 * `vi.stubGlobal('matchMedia', (media: string) => mediaQueryList(media, wide))`. As a browser's, it
 * tells `change` to its `onchange`, and to each listener that `addEventListener` or the older
 * `addListener` adds.
 */
export function mediaQueryList(media: string, matches: boolean): MediaQueryList {
  const list: MediaQueryList = Object.assign(new EventTarget(), {
    media,
    matches,
    onchange: null,
    addListener: (listener: ChangeListener) => list.addEventListener('change', listener),
    removeListener: (listener: ChangeListener) => list.removeEventListener('change', listener),
  });
  list.addEventListener('change', (event) => list.onchange?.call(list, event));
  return list;
}
