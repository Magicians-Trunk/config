/**
 * The global setup that gives each test run a folder of its own as TMPDIR (see
 * `createVitestConfig`). Vitest's main process runs it before the run's first test file, and each
 * worker it starts takes that TMPDIR. A package's run makes the folder. A run of several package
 * configs, such as `vp test` from the repository's root, runs the setup for each, and only the
 * first makes a folder: the rest use it. The folder goes with all in it when the run ends, failed
 * or not. No test file's hook touches the disk for it, so a disk that stalls counts against no
 * test's time limit.
 */
import { runTempFolder } from './src/own-temp-folder.ts';

export default runTempFolder;
