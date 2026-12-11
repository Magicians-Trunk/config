/**
 * Vue logs an error that a component's setup, render or event handler throws, and the test goes on
 * and passes. Each Nuxt test project gives Vue Test Utils an error handler that keeps each such
 * error instead (`unhandled-vue-errors.ts`), and its test fails with the first one. A test that
 * makes an error on purpose gives its mount an error handler of its own, which takes the place of
 * this one.
 */

/** The errors Vue gave its handler during one test, and the handler that keeps them. */
export interface VueErrors {
  /** Keeps an error that Vue gives the app's error handler. */
  keep: (error: unknown) => void;
  /** Throws the first error kept since the last check, and forgets them all. */
  check: () => void;
}

/** A new {@link VueErrors}, with no error kept. */
export function vueErrors(): VueErrors {
  const kept: unknown[] = [];
  return {
    keep: (error) => void kept.push(error),
    check() {
      if (kept.length === 0) {
        return;
      }
      const [first] = kept.splice(0);
      throw first;
    },
  };
}
