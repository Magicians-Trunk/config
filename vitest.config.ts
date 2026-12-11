import { createVitestConfig } from './vitest.ts';

export default createVitestConfig({
  test: {
    coverage: {
      exclude: [
        'src/every-command-main.ts',
        'src/vitest-run-main.ts',
        'src/ci-tested-main.ts',
        'src/ci-test-steps-main.ts',
        // Only the live checks call it, and it runs the real tools.
        'src/live-tools.ts',
      ],
    },
  },
});
