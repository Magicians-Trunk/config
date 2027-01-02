import { defineConfig } from 'vite-plus';
import { fmt } from './format/fmt.ts';
import { lintWithPlugins } from './lint/lint.ts';
import { buildFromEmptyDist, checkTasks } from './check-tasks/check-tasks.ts';

/** This package's checks, as Vite Tasks cached on what they read, and its lint and format rules. */
export default defineConfig({
  // Loads its own plugin from its source, since a fresh checkout has no build of it.
  lint: lintWithPlugins({ magicians: './lint/plugin.ts' }),
  fmt,
  run: {
    tasks: {
      ...checkTasks(import.meta.dirname, {
        typecheck: `node check-tasks/every-command-main.ts 'tsc -p .' 'tsc -p vitest/media-query'`,
        test: {},
        // DEVELOPING-IN-PRIVATE.md comes from The Trunk, which writes over a change made here.
        lint: 'node writing/writing-check-main.ts --markdown --leave-out DEVELOPING-IN-PRIVATE.md && vp lint',
      }),
      build: buildFromEmptyDist(
        'tsc -p tsconfig.build.json && tsc -p vitest/media-query/tsconfig.build.json',
      ),
    },
  },
});
