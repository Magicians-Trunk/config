import { createVitestConfig } from './vitest/vitest.ts';

/** The folders of this package's code, one for each kind. */
const SLICES = '{format,lint,vitest,check-tasks,catalog,release}';

export default createVitestConfig({
  test: {
    include: [`${SLICES}/**/*.test.ts`, 'nuxt/**/*.test.ts'],
    coverage: {
      // The live checks, in `live/`, are not tests, so no slice holds them.
      include: [`${SLICES}/**/*.ts`, 'nuxt/**/*.ts'],
      exclude: [
        '**/*.test.ts',
        // The node commands that check-tasks runs, which end their process with its exit code.
        'check-tasks/every-command-main.ts',
        'check-tasks/vitest-run-main.ts',
        // The catalog check that CI runs, which ends its process with its exit code.
        'catalog/catalog-families-main.ts',
        // The command that writes the rules page, which runs Oxlint.
        'lint/rules-page-main.ts',
      ],
    },
  },
});
