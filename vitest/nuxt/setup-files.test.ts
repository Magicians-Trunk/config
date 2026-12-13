import { config } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

/** The hooks that a setup file gives `afterEach`, which each test runs itself. */
const hooks: (() => void)[] = [];

/** Loads a setup file again, with an `afterEach` that keeps each hook in `hooks`. */
function keepHooks() {
  hooks.length = 0;
  vi.resetModules();
  vi.doMock('vite-plus/test', async (original) => ({
    ...(await original<object>()),
    afterEach: (hook: () => void) => hooks.push(hook),
  }));
}

describe('the setup files of a Nuxt test project', () => {
  const { errorHandler } = config.global.config;

  afterEach(() => {
    vi.doUnmock('vite-plus/test');
    vi.unstubAllGlobals();
    config.global.config.errorHandler = errorHandler;
    config.plugins.VueWrapper.reset();
  });

  it('fails a test with the first error that Vue gives the app’s error handler', async () => {
    keepHooks();
    await import('./unhandled-vue-errors.ts');
    const thrown = new Error('setup threw');

    config.global.config.errorHandler?.(thrown, null, 'setup function');

    expect(hooks).toHaveLength(1);
    expect(() => hooks[0]?.()).toThrow(thrown);
  });

  it("loads each component that Nuxt UI loads on first use, through the app's own Nuxt UI", async () => {
    vi.resetModules();
    const loaded: string[] = [];
    const lazy = ['Toast', 'CommandPalette', 'Modal', 'Slideover', 'Drawer'];
    for (const name of lazy) {
      vi.doMock(`#ui/components/${name}.vue`, () => {
        loaded.push(name);
        return {};
      });
    }

    await import('./lazy-components.ts');

    expect(loaded.toSorted()).toEqual(lazy.toSorted());
  });

  it('frees each wrapper that a test unmounted, after each test', async () => {
    keepHooks();
    await import('./unmounted-wrappers.ts');
    const mounted = new WeakRef({ exists: () => true });
    const list = [new WeakRef({ exists: () => false }), mounted];
    vi.stubGlobal('window', { __NUXT_VITEST_ENVIRONMENT__: true });
    config.plugins.VueWrapper.install(() => ({}), { _name: 'nuxt-test-utils', _instances: list });

    hooks[0]?.();

    expect(list).toEqual([mounted]);
  });
});
