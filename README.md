# @magicians/config
The shared opinionated configuration for Magicians Trunk projects. It holds the build, lint, format and test setup of TypeScript and Python projects. It provides Oxlint plugins to enforce The Trunk's standards and rules.
The entire point of this package is to make a lot of decisions without duplication.
This means that you may find limited use outside of writing Magician's Trunk specific scripts, libraries or integrations, or working on trunk-created software itself. For a complete list of Trunk standards, see: The Magicians Trunk Internal Standards.

## Install @magicians/config
The package is not on npm. Install it from its public Git repository, [Magicians-Trunk/config](https://github.com/Magicians-Trunk/config).
NOTE: `pnpm` builds a package from a Git repository only when `allowBuilds` in `pnpm-workspace.yaml` names the package at its commit.
If pnpm stops and says to add an entry, add the entry then run the command again.
```
pnpm add -D github:Magicians-Trunk/config
```

## This Package's Opinions

* This package assumes you have Vite+ on your path as `vp`.
* Your project will need `vite-plus` if it uses Vite installed via `pnpm`.
* Add `"vite": "npm:@voidzero-dev/vite-plus-core@8.3.8000"` to `devDependencies` in the project's `package.json`. 
* `vite-plus` brings its own vite, and vitest must use that one.
* For test coverage, you will need `@vitest/coverage-v8`.
* Tests for vue projects need `@vue/test-utils`.
* Tests for Nuxt projects also need `@nuxt/test-utils`


## Set up a project

1. Install the package.
2. Make the project's `tsconfig.json` extend the base, as below.
3. Give `vite.config.ts` the lint and format settings, and the check tasks, as below.
4. Give `vitest.config.ts` the test settings, as below.

`tsconfig.json`:
```
{
  "extends": "@magicians/config/typescript/tsconfig.json"
}
```
`vite.config.ts`:
```
import { defineConfig } from 'vite-plus';
import { checkTasks } from '@magicians/config/check-tasks';
import { fmt } from '@magicians/config/format';
import { lint } from '@magicians/config/lint';

export default defineConfig({
  lint,
  fmt,
  run: {
    tasks: checkTasks(import.meta.dirname, {
      typecheck: 'tsc -p .',
      test: {},
      lint: 'vp lint',
    }),
  },
});
```
`vitest.config.ts`:
```
import { createVitestConfig } from '@magicians/config/vitest';
export default createVitestConfig();
```
To check the setup, run:

* `vp run typecheck`
* `vp run test`
* `vp run lint`

## Common Use Cases
Each part is an export of its own. Import or extend only the parts that your project uses. The [reference](https://magicianstrunk.org/config/reference/api) gives each export, from its TSDoc.
### TypeScript base for Node and ES2024
Your project's `tsconfig.json` extends `@magicians/config/typescript/tsconfig.json`.
### Oxlint settings
`vp lint` uses the Oxlint settings (see: [Lint rules](#lint-rules)).
### Oxfmt settings
`vp fmt` uses the Oxfmt settings. Spread [`@magicians/config/format`](https://magicianstrunk.org/config/reference/api/format/fmt/variables/fmt) into `vite.config.ts`.
### Vitest
`vp run test` runs Vitest. [`createVitestConfig`](https://magicianstrunk.org/config/reference/api/vitest/vitest/functions/createVitestConfig), from `@magicians/config/vitest`, makes the test settings, with these presets:

* 100% coverage thresholds.
* A temporary folder for each test run.
* Git isolation, through [`@magicians/config/vitest/repository-git`](https://magicianstrunk.org/config/reference/api/vitest/repository-git/repository-git).
* Test setup for Nuxt and Vue.
* No source map error for an installed package that ships no map, through [`unshippedSourceMaps`](https://magicianstrunk.org/config/reference/api/vitest/vitest/variables/unshippedSourceMaps).

### Check Tasks
[`checkTasks`](https://magicianstrunk.org/config/reference/api/check-tasks/check-tasks/functions/checkTasks), from `@magicians/config/check-tasks`, makes the build, typecheck, test and lint tasks of a project. Vite Task caches each task on the files that it reads.
### Python
`@magicians/config/python/ruff.toml` and `@magicians/config/python/pyrightconfig.json` form the basis for a Python project.

## Lint rules
`vp lint` uses the Oxlint settings. Spread [`@magicians/config/lint`](https://magicianstrunk.org/config/reference/api/lint/lint/variables/lint) into `vite.config.ts`. The settings add the `magicians` plugin, [`@magicians/config/lint/plugin`](https://magicianstrunk.org/config/reference/api/lint/plugin), and turn on these of its rules:

* [`magicians/no-cross-boundary-imports`](https://magicianstrunk.org/config/reference/api/lint/rules/no-cross-boundary-imports/variables/noCrossBoundaryImports) - fails an import of code from inside a SERVICE, from outside that SERVICE. The rule's options can name more boundaries.
* [`magicians/no-app-server-imports`](https://magicianstrunk.org/config/reference/api/lint/rules/no-app-server-imports/variables/noAppServerImports) - fails an import of a Nuxt app's own `server/` from the app's code, which runs in the browser. Code that both read goes in `shared/`.
* [`magicians/shared-through-alias`](https://magicianstrunk.org/config/reference/api/lint/rules/shared-through-alias/variables/sharedThroughAlias) - fails a relative import of a value from a SERVICE's own `shared/` in its app's code, since the server bundle fails to build. Use the `#shared` alias. The rule can fix the import.
* [`magicians/no-self-container-queries`](https://magicianstrunk.org/config/reference/api/lint/rules/no-self-container-queries/variables/noSelfContainerQueries) - fails an element marked `@container` that also asks its own size with a container variant. A container query measures only the boxes around an element. Mark the box around it `@container` instead.
* [`magicians/no-inline-reasons`](https://magicianstrunk.org/config/reference/api/lint/rules/no-inline-reasons/variables/noInlineReasons) - fails a menu item that is off and shows its reason under its name. The reason goes in the item's `title`, as its tooltip.
* [`magicians/no-raised-timeouts`](https://magicianstrunk.org/config/reference/api/lint/rules/no-raised-timeouts/variables/noRaisedTimeouts) - fails a test, a hook or a Vitest config that waits longer than Vitest's default. Fake or inject what the test waits on. A live check can wait longer.
* [`magicians/no-magic-numbers`](https://magicianstrunk.org/config/reference/api/lint/rules/no-magic-numbers/variables/noMagicNumbers) - fails a number in source code that carries meaning and has no name. Declare it as a named constant. A number stays where its place names it, such as the value of a const. The numbers that mean the same everywhere stay too, such as 0, 1 and 1024. The rule is off in tests, fixtures, live checks, stories and playgrounds, which hold the numbers of their cases.
* [`magicians/titled-buttons`](https://magicianstrunk.org/config/reference/api/lint/rules/titled-buttons/variables/titledButtons) - fails a button or a link in a Vue template that has no tooltip: a `title`, or a tooltip around it. A skip link needs none.
* [`magicians/no-inline-block-callbacks`](https://magicianstrunk.org/config/reference/api/lint/rules/no-inline-block-callbacks/variables/noInlineBlockCallbacks) - fails a callback with a block body written inline in a call, or in an object or an array passed to a call. Declare it as a named function at module level. Pass it by name. A closure over the code around it stays inline, and so does the body of a test.
* [`magicians/no-block-arrow-consts`](https://magicianstrunk.org/config/reference/api/lint/rules/no-block-arrow-consts/variables/noBlockArrowConsts) - fails a const at module level that holds an arrow function with a block body. Declare it as a named function with `function`. An arrow function stays where a type is its contract, and in a `.vue` file.

### Disabled by Default
The lint settings leave this rule off. A project turns it on in its `vite.config.ts`:

* [`magicians/no-product-comparisons`](https://magicianstrunk.org/config/reference/api/lint/rules/no-product-comparisons/variables/noProductComparisons) - fails a string, a comment or a TSDoc block outside a test or a live check that defines the code by a product. It checks for Scrivener and VS Code by default. A project adds its own products in the rule's options. [`productComparison`](https://magicianstrunk.org/config/reference/api/lint/rules/product-comparison/functions/productComparison) in `@magicians/config/lint/rules/product-comparison` gives the pattern that the rule uses.

## Develop @magicians/config
The package checks itself with its own settings. Run each check in the package folder.
```
vp run lint
vp run typecheck
vp run test
vp run build
```
The build writes the JavaScript and the types of each export into `dist`. A copy that pnpm installs from Git builds `dist` when it installs.
To make the reference in the package, run `vp run docs:reference`. It writes the reference from the TSDoc of each export into `docs/reference/api`.
### TypeScript Idiom Check
The idioms live check shows that the config keeps each idiom of the TypeScript Language Idioms page that a rule holds. It runs Oxlint, Oxfmt and the slop check on samples that break each idiom. To run it:
```
vp run live:check
```

## License
Apache-2.0. See [LICENSE](https://github.com/Magicians-Trunk/config/blob/main/LICENSE).
