import { describe, expect, it } from 'vite-plus/test';
import { freeUnmountedWrappers } from './nuxt-wrappers.ts';

/** The window of a file in the Nuxt environment, which marks it as its own. */
const inNuxt = { __NUXT_VITEST_ENVIRONMENT__: true };

/** A wrapper, mounted or unmounted. */
const wrapper = (mounted: boolean) => ({ exists: () => mounted });

describe('freeUnmountedWrappers', () => {
  it('keeps on the list of @nuxt/test-utils only the wrappers still mounted', () => {
    const kept = new WeakRef(wrapper(true));
    const list = [new WeakRef(wrapper(false)), kept, new WeakRef(wrapper(false))];
    const otherList = [new WeakRef(wrapper(false))];
    const other = { options: { _name: 'another', _instances: otherList } };

    freeUnmountedWrappers(inNuxt, [
      other,
      { options: { _name: 'nuxt-test-utils', _instances: list } },
    ]);

    expect(list).toEqual([kept]);
    expect(otherList).toHaveLength(1);
  });

  it('leaves a file alone outside the Nuxt environment, where Nuxt installs no plugin', () => {
    expect(() => freeUnmountedWrappers(undefined, [])).not.toThrow();
    expect(() => freeUnmountedWrappers({}, [])).not.toThrow();
  });

  it('fails in the Nuxt environment when @nuxt/test-utils installed no plugin by its name', () => {
    expect(() => freeUnmountedWrappers(inNuxt, [{}, { options: { _name: 'another' } }])).toThrow(
      '@nuxt/test-utils installed no plugin named nuxt-test-utils in Vue Test Utils.',
    );
  });

  it('fails when the plugin of @nuxt/test-utils keeps no list of wrappers', () => {
    expect(() =>
      freeUnmountedWrappers(inNuxt, [{ options: { _name: 'nuxt-test-utils' } }]),
    ).toThrow('The nuxt-test-utils plugin of @nuxt/test-utils keeps no list of wrappers.');
  });
});
