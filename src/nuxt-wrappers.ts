/**
 * @nuxt/test-utils keeps a WeakRef to each wrapper that Vue Test Utils makes, in the plugin it
 * installs in Vue Test Utils. At each mount, it reads every WeakRef on its list back. A WeakRef
 * read back keeps its wrapper alive until that job ends, so each mount kept the wrappers before it
 * alive again, each with the whole page it mounted. No wrapper of a file was ever freed: one
 * GrimSpec test file held 2.6 GB of them, past a CI worker's heap.
 *
 * @nuxt/test-utils 4.3.4 has no public way to free them, so this reads its plugin's own fields. A
 * version that renames them makes this throw, and never lets the leak come back unseen.
 */

/** The name @nuxt/test-utils gives its plugin. */
const NUXT_PLUGIN = 'nuxt-test-utils';

/** What this file reads of a wrapper: Vue Test Utils' `exists()`, false once it is unmounted. */
interface Wrapper {
  exists(): boolean;
}

/** The fields this file reads of @nuxt/test-utils' plugin. */
interface NuxtWrapperPlugin {
  _name: string;
  _instances: WeakRef<Wrapper>[];
}

/** A plugin as Vue Test Utils lists it in `config.plugins.VueWrapper.installedPlugins`. */
interface InstalledPlugin {
  options?: Partial<NuxtWrapperPlugin>;
}

/** A test file's window, which the Nuxt environment marks as its own. */
interface NuxtWindow {
  __NUXT_VITEST_ENVIRONMENT__?: boolean;
}

/**
 * Keeps on @nuxt/test-utils' list only the wrappers still mounted. It runs only in the Nuxt
 * environment, which marks its window and sets Nuxt up, plugin and all, before the file's first
 * test. A file of a Nuxt project in another environment, such as `@vitest-environment node`, has
 * no Nuxt and no plugin, so nothing of it is kept.
 */
export function freeUnmountedWrappers(
  window: NuxtWindow | undefined,
  installed: InstalledPlugin[],
): void {
  const { __NUXT_VITEST_ENVIRONMENT__: nuxt } = window ?? {};
  if (nuxt !== true) {
    return;
  }
  const plugin = installed
    .flatMap(({ options }) => (options === undefined ? [] : [options]))
    .find(({ _name: name }) => name === NUXT_PLUGIN);
  if (plugin === undefined) {
    throw new Error(`@nuxt/test-utils installed no plugin named ${NUXT_PLUGIN} in Vue Test Utils.`);
  }
  const { _instances: list } = plugin;
  if (!Array.isArray(list)) {
    throw new Error(`The ${NUXT_PLUGIN} plugin of @nuxt/test-utils keeps no list of wrappers.`);
  }
  const mounted = list.filter((ref) => ref.deref()?.exists());
  list.splice(0, list.length, ...mounted);
}
