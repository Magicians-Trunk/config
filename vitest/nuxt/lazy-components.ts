/**
 * The test setup of every Nuxt test project (see `createVitestConfig`): the Nuxt UI components that
 * load the first time a page shows one load once, before the file's tests.
 *
 * Nuxt UI loads its toast, its command palette, and its modal, slideover and drawer on first use.
 * That load reads a module on no clock a test controls, so the first test that shows one would find
 * nothing yet. Loaded here, each later comes from the module cache, on the promise queue. Each comes
 * through Nuxt UI's own `#ui` alias, so it is the copy of Nuxt UI that the app under test runs.
 */
const LAZY = ['Toast', 'CommandPalette', 'Modal', 'Slideover', 'Drawer'];

await Promise.all(LAZY.map((name) => import(`#ui/components/${name}.vue`)));
