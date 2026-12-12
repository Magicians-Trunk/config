import { everyCommand } from './every-command.ts';

/** A check task made of several commands: runs them all and fails once, listing each failure. */
process.exit(everyCommand(process.argv.slice(2)));
