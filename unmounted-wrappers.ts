/**
 * The test setup of every Nuxt test project (see `createVitestConfig`): a wrapper that a test
 * unmounted is freed (see `freeUnmountedWrappers`).
 *
 * Vitest runs the afterEach hooks of a file last-registered first, and `createVitestConfig` makes
 * this the project's first setup file. So this hook runs after every other one, once a project's
 * own hooks have unmounted what they unmount.
 */
import { config } from '@vue/test-utils';
import { afterEach } from 'vite-plus/test';
import { freeUnmountedWrappers } from './src/nuxt-wrappers.ts';

afterEach(() => {
  // The window is the DOM's, which Node's own types leave out.
  freeUnmountedWrappers(
    Reflect.get(globalThis, 'window'),
    config.plugins.VueWrapper.installedPlugins,
  );
});
