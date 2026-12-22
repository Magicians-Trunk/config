import { STATUS_CODES } from 'node:http';
import type { OxlintConfig } from 'vite-plus/lint';

/** The most lines a source file holds, as the Tooling Standards set it. */
export const MAX_FILE_LINES = 440;
/** The most lines a function holds, as the Tooling Standards set it. */
export const MAX_FUNCTION_LINES = 88;

/** The test files that Vitest runs. */
export const TEST_FILES = ['**/*.test.*'];
/** What only tests read: their helpers, end-to-end specs and fixtures. */
export const TEST_SUPPORT_FILES = [
  '**/*.spec.*',
  '**/test/**',
  '**/tests/**',
  '**/e2e/**',
  '**/fixtures/**',
];
/** Live checks, which run real tools against real infrastructure (Testing Standards). */
export const LIVE_CHECK_FILES = ['**/*.live.*'];

/**
 * Vue components make no type assertion, `as const` aside. The type-aware rules skip `.vue` files,
 * so they would not check one.
 */
export const vueAssertions = {
  files: ['**/*.vue'],
  rules: { 'typescript/consistent-type-assertions': ['error', { assertionStyle: 'never' }] },
} satisfies NonNullable<OxlintConfig['overrides']>[number];

/**
 * Vue components: a component's `<script>` block stays within the file's line limit, and a
 * function within the function's. The template does not count.
 */
export const vueSizes = {
  files: ['**/*.vue'],
  rules: {
    'max-lines': ['error', { max: MAX_FILE_LINES, skipBlankLines: false, skipComments: false }],
    'max-lines-per-function': ['error', { max: MAX_FUNCTION_LINES }],
  },
} satisfies NonNullable<OxlintConfig['overrides']>[number];

/**
 * TypeScript files: a function stays within the function's line limit. Tests, what only tests
 * read, and live checks are lists of cases, so the limit leaves them out.
 */
export const tsSizes = [
  {
    files: ['**/*.ts'],
    rules: { 'max-lines-per-function': ['error', { max: MAX_FUNCTION_LINES }] },
  },
  {
    files: [...TEST_FILES, ...TEST_SUPPORT_FILES, ...LIVE_CHECK_FILES],
    rules: { 'max-lines-per-function': 'off' },
  },
] satisfies NonNullable<OxlintConfig['overrides']>;

/**
 * The rules that tests and live checks are left out of. A test may import a Nuxt app's server, a
 * relative `shared/`, and pass its helpers bodies inline. It builds menu items to take them apart.
 * Tests and live checks quote comparisons with products, to show that they are caught. A live check
 * runs against real infrastructure, so it may raise a timeout. An override that turns a rule on
 * comes after these, so it leaves them out with `excludeFiles`.
 */
export const testExceptions = [
  {
    files: TEST_FILES,
    rules: {
      'magicians/no-app-server-imports': 'off',
      'magicians/no-inline-block-callbacks': 'off',
      'magicians/no-inline-reasons': 'off',
      'magicians/shared-through-alias': 'off',
    },
  },
  {
    files: [...TEST_FILES, ...LIVE_CHECK_FILES],
    rules: { 'magicians/no-product-comparisons': 'off' },
  },
  {
    files: LIVE_CHECK_FILES,
    rules: { 'magicians/no-raised-timeouts': 'off' },
  },
] satisfies NonNullable<OxlintConfig['overrides']>;

/**
 * The numbers that mean the same wherever they stand, which are never magic. They are 0, 1, -1 and
 * 2, the units of time and size, 24, 60, 100, 1000 and 1024. Every HTTP status that Node names is
 * one too, as `404` is Not Found.
 */
const PLAIN_NUMBERS = [
  0,
  1,
  -1,
  2,
  24,
  60,
  100,
  1000,
  1024,
  ...Object.keys(STATUS_CODES).map(Number),
];

/**
 * Where `magicians/no-magic-numbers` is off. Tests, what only tests read, live checks, stories and
 * playgrounds hold the numbers of their cases.
 */
export const numbersOfCases = {
  files: [
    ...TEST_FILES,
    ...TEST_SUPPORT_FILES,
    ...LIVE_CHECK_FILES,
    '**/*.stories.*',
    '**/.playground/**',
  ],
  rules: { 'magicians/no-magic-numbers': 'off' },
} satisfies NonNullable<OxlintConfig['overrides']>[number];

/** Oxlint settings, to spread into `lint` in a `vite.config.ts`. */
export const lint = {
  categories: { correctness: 'error', suspicious: 'error' },
  // With the `jsdoc` plugin, the correctness category checks each docblock. A generator's docblock
  // has a `@yields`, and every tag is one that JSDoc or TSDoc knows. `@implements` is only on a
  // class, and a `@param` gives no default. An object `@typedef` has its `@property` tags. Each
  // `@property` has a name, a type and a description, and is named once.
  plugins: ['eslint', 'typescript', 'unicorn', 'oxc', 'import', 'vitest', 'vue', 'jsdoc'],
  jsPlugins: [
    { name: 'vite-plus', specifier: 'vite-plus/oxlint-plugin' },
    { name: 'magicians', specifier: '@magicians/config/lint/plugin' },
  ],
  rules: {
    'magicians/no-app-server-imports': 'error',
    'magicians/no-attributions': 'error',
    'magicians/no-block-arrow-consts': 'error',
    'magicians/no-cross-boundary-imports': 'error',
    'magicians/no-inline-block-callbacks': 'error',
    'magicians/no-inline-reasons': 'error',
    // A number that carries meaning in source is a named constant (TypeScript standards).
    'magicians/no-magic-numbers': ['error', { ignore: PLAIN_NUMBERS }],
    'magicians/no-missing-imports': 'error',
    'magicians/no-raised-timeouts': 'error',
    'magicians/no-self-container-queries': 'error',
    'magicians/shared-through-alias': 'error',
    'magicians/titled-buttons': 'error',
    'vite-plus/prefer-vite-plus-imports': 'error',
    'no-console': ['error', { allow: ['warn', 'error'] }],
    'typescript/restrict-template-expressions': ['error', { allowNumber: true }],
    // Knows each tag that TSDoc defines and JSDoc does not.
    'jsdoc/check-tag-names': [
      'error',
      {
        definedTags: [
          'alpha',
          'beta',
          'decorator',
          'defaultValue',
          'eventProperty',
          'experimental',
          'inheritDoc',
          'label',
          'packageDocumentation',
          'privateRemarks',
          'remarks',
          'sealed',
          'typeParam',
        ],
      },
    ],
    // Every `if`, `else` and loop body is a braced block, even one line long.
    curly: ['error', 'all'],
    // A function is declared at module level, not inside another function. Two kinds stay inside.
    // One is a closure that captures a variable of the function around it, for each call. The other
    // is an arrow function that binds the `this` around it. A Vue `<script setup>` block's functions
    // are at its top level, so they are at module level.
    'unicorn/consistent-function-scoping': 'error',
    // A value never takes `any` (TypeScript standards).
    'typescript/no-explicit-any': 'error',
    // A type import is its own `import type` statement (TypeScript standards). An `import()` type
    // stays, as in a JSDoc type or a `typeof import()`.
    'import/consistent-type-specifier-style': ['error', 'prefer-top-level'],
    'typescript/consistent-type-imports': ['error', { disallowTypeAnnotations: false }],
    // Code imports a name from the module that defines it, never through an `export *` barrel
    // (TypeScript standards). An entry file that names each export passes.
    'oxc/no-barrel-file': ['error', { threshold: 0 }],
    // A relative import names its file's extension, `.ts` for TypeScript, so Node runs the source
    // directly (TypeScript standards). A package import names none.
    'import/extensions': ['error', 'always', { ignorePackages: true, checkTypeImports: true }],
    // Internal imports are relative, so a file reads the same in any app or out of The Trunk.
    // Only Nuxt's own `#` imports may use `#`. A pattern is gitignore syntax, where a leading `#`
    // starts a comment, so `[#]` matches it. A command comes from the `defineCommand` of
    // @magicians/command-line, whose `run` gives back an exit code or nothing: citty's lets any
    // value through.
    'no-restricted-imports': [
      'error',
      {
        paths: [
          {
            name: 'citty',
            importNames: ['defineCommand'],
            message:
              'Import defineCommand from @magicians/command-line/commands, whose run gives back an exit code or nothing.',
          },
        ],
        patterns: [
          {
            group: [
              '~/**',
              '~~/**',
              '@/**',
              '[#]*',
              '[#]*/**',
              '!#imports',
              '!#app',
              '!#components',
              '!#build/**',
              '!#shared/**',
            ],
            message: 'Import internal files by relative path, not through an alias.',
          },
        ],
      },
    ],
  },
  overrides: [vueAssertions, vueSizes, ...tsSizes, numbersOfCases, ...testExceptions],
  ignorePatterns: ['**/dist/**', '**/coverage/**', '**/.nuxt/**', '**/.output/**'],
  options: { typeAware: true },
} satisfies OxlintConfig;

/**
 * `lint`, with each plugin that `files` names read from the file given there, not from its
 * package. An example is the `magicians` plugin from its source, which a fresh checkout has before
 * it is built.
 */
export function lintWithPlugins(files: Record<string, string>): OxlintConfig {
  const jsPlugins = lint.jsPlugins.map((plugin) => ({
    ...plugin,
    specifier: files[plugin.name] ?? plugin.specifier,
  }));
  return { ...lint, jsPlugins };
}
