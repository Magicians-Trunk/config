import { defineConfig } from 'vite-plus';
import { fmt } from './fmt.ts';
import { lintWithPlugins } from './lint.ts';
import { buildFromEmptyDist, checkTasks } from './src/check-tasks.ts';

/** This package's checks, as Vite Tasks cached on what they read, and its lint and format rules. */
export default defineConfig({
  // Loads its own plugin from its source, since a fresh checkout has no build of it.
  lint: lintWithPlugins({ magicians: './src/oxlint-plugin.ts' }),
  fmt,
  run: {
    tasks: {
      ...checkTasks(import.meta.dirname, {
        typecheck: 'tsc -p .',
        test: {},
        lint: 'vp lint',
      }),
      build: buildFromEmptyDist('tsc -p tsconfig.build.json'),
    },
  },
});
