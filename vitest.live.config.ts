import { createLiveConfig } from './vitest/live-checks/live-checks.ts';

/**
 * The package's live checks, each a `*.live.ts` file in `live`. No test run reads them, and CI runs
 * none. `vp run live:check` runs them with the real Oxlint and Oxfmt, in temporary folders.
 */
export default createLiveConfig({ test: { name: 'config', include: ['live/*.live.ts'] } });
