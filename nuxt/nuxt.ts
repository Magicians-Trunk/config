import type { NuxtConfig } from 'nuxt/schema';

/**
 * The default Nuxt config, to spread into an app's `nuxt.config.ts`. It turns auto-imports off, so
 * the app's code imports each component, composable and function by name.
 *
 * Only an app takes it, never a layer. Nuxt merges `imports.autoImport` across an app and its
 * layers, so a layer that sets it sets it for each app that extends the layer.
 *
 * Nuxt reads `components` for each layer on its own. So a layer's `components` folder stays
 * auto-imported in the app, unless the layer sets `components: false` itself.
 *
 * @example
 * ```ts
 * import { nuxt } from '@magicians/config/nuxt';
 * import { defineNuxtConfig } from 'nuxt/config';
 *
 * export default defineNuxtConfig({ ...nuxt, extends: ['./layer'] });
 * ```
 */
export const nuxt = {
  components: false,
  imports: { autoImport: false },
} satisfies NuxtConfig;
