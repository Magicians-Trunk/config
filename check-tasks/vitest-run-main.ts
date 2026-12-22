import { everyCommand } from './every-command.ts';
import { taskCommand } from './vitest-run.ts';

/** Runs a `test` task's Vitest run, from the arguments of its command line. */
process.exit(everyCommand([taskCommand(process.argv.slice(2))]));
