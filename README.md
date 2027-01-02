# @magicians/config

The shared opinionated configuration for Magicians Trunk projects. It holds the build, lint, format and test setup of TypeScript and Python projects. Its Oxlint plugin enforces The Trunk's standards and rules.
**The entire point of this package is to make a lot of decisions without duplication**.
So it has little use outside The Trunk's own scripts, libraries, integrations and software.

## Install @magicians/config

```
pnpm add -D @magicians/config
```

## This Package's Opinions

* Vite+ - the package needs Vite+ on your path as `vp`.
* vite-plus - a project that installs Vite with `pnpm` needs `vite-plus`.
* vite - the project's `package.json` adds `"vite": "npm:@voidzero-dev/vite-plus-core@8.4.2000"` to `devDependencies`. `vite-plus` brings its own Vite, and Vitest uses that one.
* Test coverage - needs `@vitest/coverage-v8`.
* Vue tests - need `@vue/test-utils`.
* Nuxt tests - need `@nuxt/test-utils` too.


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

`vp fmt` uses the Oxfmt settings. Spread [`@magicians/config/format`](https://magicianstrunk.org/config/reference/api/format/fmt/variables/fmt) into `vite.config.ts`. The settings cover Markdown files too.

A package names the files that another tool writes, such as generated pages, in `ignorePatterns`:

```
fmt: { ...fmt, ignorePatterns: [...fmt.ignorePatterns, 'docs/reference/'] },
```

### Vitest

`vp run test` runs Vitest. [`createVitestConfig`](https://magicianstrunk.org/config/reference/api/vitest/vitest/functions/createVitestConfig), from `@magicians/config/vitest`, makes the test settings, with these presets:

* 100% coverage thresholds.
* A temporary folder for each test run.
* Git isolation, through [`@magicians/config/vitest/repository-git`](https://magicianstrunk.org/config/reference/api/vitest/repository-git/repository-git).
* No code in a Node.js process of its own. A run of `node --eval` by a test fails.
* Test setup for Nuxt and Vue.
* `isolate: false` for each Nuxt test project, which [`nuxtTestProject`](https://magicianstrunk.org/config/reference/api/vitest/vitest/functions/nuxtTestProject) makes. The app loads once for each Vitest worker, not once for each test file. The test files of one worker share its modules and its window, so each file puts back what it changes, such as a stub or a mounted component. A module that loads while a file mocks one of its imports keeps the mock in the next file.
* No source map error for an installed package that ships no map, through [`unshippedSourceMaps`](https://magicianstrunk.org/config/reference/api/vitest/vitest/variables/unshippedSourceMaps).

A test that stubs `matchMedia` gives a whole MediaQueryList, from [`mediaQueryList`](https://magicianstrunk.org/config/reference/api/vitest/media-query/media-query/functions/mediaQueryList) in `@magicians/config/vitest/media-query`. Code that watches the query, such as Nuxt's color mode, then finds each method it calls.

### Nuxt

[`nuxt`](https://magicianstrunk.org/config/reference/api/nuxt/nuxt/variables/nuxt), from `@magicians/config/nuxt`, is the default Nuxt config. It turns auto-imports off, so the app's code imports each component, composable and function by name. It sets:

* `components: false` - Nuxt auto-imports no component of the app.
* `imports: { autoImport: false }` - Nuxt auto-imports no composable, util or API of Vue and Nuxt.

An app spreads it into its `nuxt.config.ts`, and adds its own settings after it:

```
import { nuxt } from '@magicians/config/nuxt';
import { defineNuxtConfig } from 'nuxt/config';

export default defineNuxtConfig({ ...nuxt, extends: ['./layer'] });
```

An app that sets `imports` too spreads the default into it, as in `imports: { ...nuxt.imports, dirs: ['editor'] }`.

Only an app takes it, never a layer. Nuxt merges `imports.autoImport` across an app and its layers, so a layer that sets it sets it for each app that extends the layer. Nuxt reads `components` for each layer on its own. So a layer's `components` folder stays auto-imported in the app, unless the layer sets `components: false` itself.

### Check Tasks

[`checkTasks`](https://magicianstrunk.org/config/reference/api/check-tasks/check-tasks/functions/checkTasks), from `@magicians/config/check-tasks`, makes the build, typecheck, test and lint tasks of a project. Vite Task caches each task on the files that it reads. The folders that this config's own tools write, such as `dist` and `coverage`, are never an input.

A package names the other folders and files that its tools write in the `generated` option, each as its path in the package. An example is a package with a Helm chart in its `chart` folder:

```
checkTasks(import.meta.dirname, commands, { generated: ['chart/charts', 'chart/Chart.lock'] })
```

A folder or file of the same name elsewhere, such as in another package of the workspace, stays an input.

### Python

`@magicians/config/python/ruff.toml` and `@magicians/config/python/pyrightconfig.json` form the basis for a Python project.

### Release a command line

[`runRelease`](https://magicianstrunk.org/config/reference/api/release/release/functions/runRelease), from `@magicians/config/release`, makes a release of a package's command line, which runs on Node alone:

1. Give the package's `vite.config.ts` a `pack` block from [`releasePack`](https://magicianstrunk.org/config/reference/api/release/release/functions/releasePack), with the name of the tool. It bundles `src/cli.ts`, with every dependency, into `<tool>.mjs`. Add what the package's own code needs, such as its build plugins and the files that its command line reads beside itself.
2. Write a script that calls `runRelease` with the package's folder, the name of the tool and the script's arguments.
3. Name the script `release` in the package's `package.json`.
4. Run `vp run release <folder>` in the package's folder.

The release goes in `<folder>/<version>-<short sha>`. A checkout with changes that are not committed gives `-dirty` after the sha. The release holds the npm tarball of the package, with the `LICENSE` and `NOTICE` files from the root of the repository. If the tarball doesn't hold them, the release stops. In its `bin` folder, `<tool>.mjs` is the command line. Beside it, `<tool>.release.json` gives the version and the commit, which the command line's `--version` prints (see: @magicians/command-line, Print the version of a release). A release never writes over another, and a release that fails removes the folder that it made.

### Check the writing about the code

[`runWritingCheck`](https://magicianstrunk.org/config/reference/api/writing/writing/functions/runWritingCheck), from `@magicians/config/writing`, checks the text written about the code, such as a commit message, the text of a pull request or a Markdown file. textlint reads the text as Markdown, and the check leaves out code.

1. Write a script that sets `process.exitCode` to what `runWritingCheck` returns for the script's arguments.
2. Name the script `writing:check` in the project's `package.json`.
3. To check a text, give it on stdin: `vp run writing:check < message.md`
4. To check the commit messages since a base, name the base: `vp run writing:check --changes origin/main`
5. To check the project's Markdown files, run: `vp run writing:check --markdown`

Oxlint reads no Markdown, so this check lints it. `--markdown` checks each Markdown file in the current folder and below it that git does not ignore. To lint Markdown with the code, put the script before `vp lint` in the project's `lint` task. Each `--leave-out <path>` leaves out a file or a folder, such as a generated page:

```
lint: 'node writing-check.ts --markdown --leave-out docs/reference && vp lint',
```

The script, with one rule of the project's own on top of the check's rules:

```
import { runWritingCheck } from '@magicians/config/writing';

process.exitCode = await runWritingCheck(process.argv.slice(2), {
  'product-name': [{ pattern: '/\\bGithub\\b/', message: 'Write GitHub.' }],
});
```

The check finds:

* `sentence-length` - a sentence of more than 25 words.
* `banned-phrase` - a phrase that announces, guesses or fills, such as `worth flagging`, `should work` or `basically`.
* `semicolon` - a semicolon.
* `emoji` - an emoji.
* `bare-issue-number` - an issue number that is not in brackets. A number after a word that GitHub reads, such as `Fixes #N`, passes.
* `bare-label` - a label of one capital letter and a number, such as `P2`, that is not in brackets. The names H1 to H6 and S3 pass.

Each finding is one line, with its place, its message and its rule id. The exit code is 0 with no finding, 1 with a finding, and 2 when the check has no text to read. The phrases and the patterns are data, in `writing/rules.json`.

## Lint rules

`vp lint` uses the Oxlint settings. Spread [`@magicians/config/lint`](https://magicianstrunk.org/config/reference/api/lint/lint/variables/lint) into `vite.config.ts`. The settings add the `magicians` plugin, [`@magicians/config/lint/plugin`](https://magicianstrunk.org/config/reference/api/lint/plugin), and turn on its rules and Oxlint's own. The [rules page](https://magicianstrunk.org/config/reference/api/documents/Lint-rules) gives each rule, with its setting, its options and its messages. Each rule's reference gives its full description, with examples.

The rules fall into these buckets:

* Boundaries - keep the code of each service apart from all other code, and each Nuxt app's browser code apart from its server code. A service is a subfolder of the workspace's `services` folder. Other code calls it over its API, and never imports its code. A package can also name the packages that it may not import, such as a library that may not import the app that uses it. It names them in its own `vite.config.ts`, in the setting of `no-cross-boundary-imports`, as in `['error', { packages: ['@acme/app'] }]`. The rules are [`no-cross-boundary-imports`](https://magicianstrunk.org/config/reference/api/documents/Lint-rules#no-cross-boundary-imports), [`no-app-server-imports`](https://magicianstrunk.org/config/reference/api/documents/Lint-rules#no-app-server-imports) and [`shared-through-alias`](https://magicianstrunk.org/config/reference/api/documents/Lint-rules#shared-through-alias).
* Package boundaries - keep a package from the types and the files of another. They are [`no-import-types-from`](https://magicianstrunk.org/config/reference/api/documents/Lint-rules#no-import-types-from) and [`no-file-names-as-text`](https://magicianstrunk.org/config/reference/api/documents/Lint-rules#no-file-names-as-text). The settings leave both off. A project turns each one on in its `vite.config.ts`, and names the packages or the files.
* Code shape - keep functions named and at module level, and numbers named. They are [`no-inline-block-callbacks`](https://magicianstrunk.org/config/reference/api/documents/Lint-rules#no-inline-block-callbacks), [`no-block-arrow-consts`](https://magicianstrunk.org/config/reference/api/documents/Lint-rules#no-block-arrow-consts) and [`no-magic-numbers`](https://magicianstrunk.org/config/reference/api/documents/Lint-rules#no-magic-numbers).
* Imports - keep each file's imports explicit, so a reader can tell where each name comes from. The rule is [`no-missing-imports`](https://magicianstrunk.org/config/reference/api/documents/Lint-rules#no-missing-imports). It reports each component, composable and function that a `.vue` or `.ts` file uses and does not import, in the script and in the template. A project names its own globals and global components in the setting of the rule, as in `['error', ['__BUILD__', 'importScripts', 'RouterLink']]`. A name that a build sets, such as `__BUILD__`, goes there, and so does a name that only a worker has, such as `importScripts`. The rule also reports a tag that has the name of the component's own file, since Vue takes it as the component itself. A component that renders itself on purpose, such as a row of a tree, gives its own name with `defineOptions`, as in `defineOptions({ name: 'TreeRow' })`. Oxlint gives a rule no `.vue` file without a `<script>` block. So the rule checks those files when it reads the `nuxt.config.ts` of their app, and reports them there. Outside a Nuxt app, it checks no such file.
* Interface - keep each control's reason and name in its tooltip, and each container query on the box around it. They are [`titled-buttons`](https://magicianstrunk.org/config/reference/api/documents/Lint-rules#titled-buttons), [`no-inline-reasons`](https://magicianstrunk.org/config/reference/api/documents/Lint-rules#no-inline-reasons) and [`no-self-container-queries`](https://magicianstrunk.org/config/reference/api/documents/Lint-rules#no-self-container-queries). A project names its own tooltip components in the setting of `titled-buttons`, as in `['error', ['AppTooltip']]`. It names its own helpers that make a menu item unavailable in the setting of `no-inline-reasons`, as in `['error', ['itemUnavailable']]`. One more rule, [`no-own-controls`](https://magicianstrunk.org/config/reference/api/documents/Lint-rules#no-own-controls), keeps an app's components from drawing a control by themselves. It reports a native button, field or fold, a class that draws the focus, and a style block. The settings leave it off, and a project turns it on for the folders of its apps, as in `{ files: ['app/**/*.vue'], rules: { 'magicians/no-own-controls': 'error' } }`.
* Tests - keep each test within Vitest's default timeout. The rule is [`no-raised-timeouts`](https://magicianstrunk.org/config/reference/api/documents/Lint-rules#no-raised-timeouts).
* Writing - keep comments to what the code does, and keep text from defining the code by another product. They are [`no-attributions`](https://magicianstrunk.org/config/reference/api/documents/Lint-rules#no-attributions) and [`no-product-comparisons`](https://magicianstrunk.org/config/reference/api/documents/Lint-rules#no-product-comparisons). `no-attributions` reports a comment or TSDoc block that credits a decision to a person or a day. The settings turn it on, and leave `no-product-comparisons` off. A project turns `no-product-comparisons` on in its `vite.config.ts`, and names the brands that it checks for.
* Oxlint's own rules - catch code that is wrong or suspect. They also hold the TypeScript idioms that Oxlint can check, such as braces, type imports and no barrel files. The settings turn on Oxlint's correctness and suspicious categories, and set some rules of their own. The rules page lists [each one](https://magicianstrunk.org/config/reference/api/documents/Lint-rules#oxlints-rules).

## Develop @magicians/config

The package checks itself with its own settings. Run each check in the package folder.

```
vp run lint
vp run typecheck
vp run test
vp run build
```

The build writes the JavaScript and the types of each export into `dist`. A copy that pnpm installs from Git builds `dist` when it installs.
To make the reference in the package, run `vp run docs:reference`. It writes the reference from the TSDoc of each export into `docs/reference/api`. It also writes the rules page, from each rule's `meta` and from `lint` as Oxlint resolves it, into the reference's `documents` folder.

### Catalog Check

The catalog check reads the catalog of `pnpm-workspace.yaml`. It fails when the packages of one family pin more than one version. Such families are `vitest` and `@vitest/coverage-v8`, and `memfs` and its `@jsonjoy.com/fs-*` packages. A version with `=` before it counts as that version. It also fails when the catalog pins a package of Vite+ at another version than Vite+ does, its `vite` alias too. It checks the repository in the current folder, which needs a catalog and an installed Vite+. To run it, run this command from that repository's root:

```
node PATH_TO_CONFIG/catalog/catalog-families-main.ts
```

`PATH_TO_CONFIG` is the path to a checkout of this package, with its dependencies installed.

### Live Checks

The live checks run the real Oxlint and Oxfmt on samples, in temporary folders. CI runs no live check.

* `idioms.live.ts` - shows that the config keeps each TypeScript idiom that a rule holds. Its samples break each idiom.
* `product-comparisons.live.ts` - shows that a disable comment allows only the comparison that it covers.
* `test-exceptions.live.ts` - shows that the settings turn some rules off in tests and live checks, and only there.

To run them, run this command from the repository's root:

```
vp run live:check
```

## License

Apache-2.0. See [LICENSE](https://github.com/Magicians-Trunk/config/blob/main/LICENSE).
