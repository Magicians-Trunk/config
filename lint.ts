import { STATUS_CODES } from 'node:http';
import type { OxlintConfig } from 'vite-plus/lint';

/**
 * Vue components: type-aware rules skip `.vue` files, so a type assertion there would go unchecked.
 * Components make none (`as const` aside). A cast belongs in a `.ts` helper, where the type-aware
 * rules check it.
 */
export const vueAssertions = {
  files: ['**/*.vue'],
  rules: { 'typescript/consistent-type-assertions': ['error', { assertionStyle: 'never' }] },
} satisfies NonNullable<OxlintConfig['overrides']>[number];

/**
 * Vue components: aislop does not read `.vue` files, so this file holds their sizes instead, to the
 * same limits (a component's `<script>` block, not its template).
 */
export const vueSizes = {
  files: ['**/*.vue'],
  rules: {
    'max-lines': ['error', { max: 440, skipBlankLines: false, skipComments: false }],
    'max-lines-per-function': ['error', { max: 88 }],
  },
} satisfies NonNullable<OxlintConfig['overrides']>[number];

/**
 * TypeScript files: a function stays within 88 lines, the slop check's limit. The slop check misses a
 * function whose signature runs over several lines, so lint checks every function. A test file and
 * a live check are lists of cases, so the limit leaves them out.
 */
export const tsSizes = [
  { files: ['**/*.ts'], rules: { 'max-lines-per-function': ['error', { max: 88 }] } },
  {
    files: ['**/*.test.ts', '**/test/**/*.ts', '**/*.live.ts'],
    rules: { 'max-lines-per-function': 'off' },
  },
] satisfies NonNullable<OxlintConfig['overrides']>;

/**
 * The numbers that mean the same wherever they stand, which are never magic: 0, 1, -1 and 2, the
 * units of time and size, 24, 60, 100, 1000 and 1024, and every HTTP status that Node names, as
 * `404` is Not Found.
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
 * Where `magicians/no-magic-numbers` is off. Tests, their fixtures, live checks, stories and
 * playgrounds hold the numbers of their cases. scriv-tools' table of Unicode's case folding is code points and
 * nothing else.
 */
export const numbersOfCases = {
  files: [
    '**/*.test.*',
    '**/*.spec.*',
    '**/*.live.*',
    '**/test/**',
    '**/tests/**',
    '**/e2e/**',
    '**/fixtures/**',
    '**/*.stories.*',
    '**/.playground/**',
    '**/src/compile/full-case-folding.ts',
  ],
  rules: { 'magicians/no-magic-numbers': 'off' },
} satisfies NonNullable<OxlintConfig['overrides']>[number];

/** Oxlint settings for every package and SERVICE. Spread into `lint` in `vite.config.ts`. */
export const lint = {
  categories: { correctness: 'error', suspicious: 'error' },
  // With the `jsdoc` plugin, the correctness category checks each docblock: a generator's docblock
  // has a `@yields`, every tag is one JSDoc or TSDoc knows, `@implements` is only on a class, a
  // `@param` gives no default, an object `@typedef` has its `@property` tags, and each `@property`
  // has a name, a type and a description, and is named once.
  plugins: ['eslint', 'typescript', 'unicorn', 'oxc', 'import', 'vitest', 'vue', 'jsdoc'],
  jsPlugins: [
    { name: 'vite-plus', specifier: 'vite-plus/oxlint-plugin' },
    { name: 'magicians', specifier: '@magicians/config/oxlint-plugin' },
  ],
  rules: {
    'magicians/no-app-server-imports': 'error',
    'magicians/no-block-arrow-consts': 'error',
    'magicians/no-cross-boundary-imports': 'error',
    'magicians/no-inline-block-callbacks': 'error',
    'magicians/no-inline-reasons': 'error',
    // A number that carries meaning in source is a named constant (TypeScript standards).
    'magicians/no-magic-numbers': ['error', { ignore: PLAIN_NUMBERS }],
    'magicians/no-raised-timeouts': 'error',
    'magicians/no-self-container-queries': 'error',
    'magicians/shared-through-alias': 'error',
    'magicians/titled-buttons': 'error',
    'vite-plus/prefer-vite-plus-imports': 'error',
    'no-console': ['error', { allow: ['warn', 'error'] }],
    'typescript/restrict-template-expressions': ['error', { allowNumber: true }],
    // The repository writes TSDoc, so a tag that TSDoc defines and JSDoc does not is known too.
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
    // A function is declared at module level, not inside another function. Two kinds stay inside,
    // by what they do: a closure that captures a value for each call, as a variable of the function
    // around it, and an arrow function that binds the `this` around it. A Vue `<script setup>`
    // block's functions are at its top level, so they are at module level.
    'unicorn/consistent-function-scoping': 'error',
    // Everything is typed (TypeScript standards), so a value never takes `any`.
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
  overrides: [vueAssertions, vueSizes, ...tsSizes, numbersOfCases],
  ignorePatterns: ['**/dist/**', '**/coverage/**', '**/.nuxt/**', '**/.output/**'],
  options: { typeAware: true },
} satisfies OxlintConfig;

/**
 * `lint`, with each plugin that `files` names read from the file given there, not from its
 * package: the `magicians` plugin from its source, for one, which a fresh checkout has before it
 * is built.
 */
export function lintWithPlugins(files: Record<string, string>): OxlintConfig {
  const jsPlugins = lint.jsPlugins.map((plugin) => ({
    ...plugin,
    specifier: files[plugin.name] ?? plugin.specifier,
  }));
  return { ...lint, jsPlugins };
}
