import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadNuxtConfig } from 'nuxt/kit';
import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test';

/** The module that holds the default Nuxt config, as an app's `nuxt.config.ts` imports it. */
const DEFAULT_CONFIG = join(import.meta.dirname, 'nuxt.ts');

/** The app's folder, with its layer in `layer`. */
let app: string;

beforeEach(() => {
  app = mkdtempSync(join(tmpdir(), 'nuxt-app-'));
  mkdirSync(join(app, 'layer'));
});

afterEach(() => {
  rmSync(app, { recursive: true });
});

/** The app's config as Nuxt resolves it, from the text of its `nuxt.config.ts` and its layer's. */
function resolved(appConfig: string, layerConfig: string) {
  writeFileSync(join(app, 'nuxt.config.ts'), appConfig);
  writeFileSync(join(app, 'layer', 'nuxt.config.ts'), layerConfig);
  return loadNuxtConfig({ cwd: app });
}

describe('nuxt', () => {
  it('turns auto-imports off in an app that takes it and extends a layer', async () => {
    const options = await resolved(
      `import { nuxt } from ${JSON.stringify(DEFAULT_CONFIG)};
      export default { ...nuxt, extends: ['./layer'], appId: 'own-app' };`,
      `export default { runtimeConfig: { public: { fromLayer: 'yes' } } };`,
    );
    // Nuxt resolves `components: false` to no folder of components.
    expect(options.components).toEqual({ dirs: [] });
    expect(options.imports.autoImport).toBe(false);
    expect(options.appId).toBe('own-app');
    expect(options.runtimeConfig.public.fromLayer).toBe('yes');
  });

  it('leaves the choice to each app, so an app that does not take it keeps auto-imports', async () => {
    const options = await resolved(
      `export default { extends: ['./layer'] };`,
      `export default { runtimeConfig: { public: { fromLayer: 'yes' } } };`,
    );
    expect(options.components).toMatchObject({
      dirs: expect.arrayContaining([expect.stringMatching(/^~\/components$/)]),
    });
    // Unset, which Nuxt takes as on.
    expect(options.imports.autoImport).toBeUndefined();
  });
});
