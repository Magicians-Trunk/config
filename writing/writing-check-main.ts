import { runWritingCheck } from './writing.ts';

/** This package's own `writing:check` script, with no rules of its own on top. */
process.exitCode = await runWritingCheck(process.argv.slice(2));
