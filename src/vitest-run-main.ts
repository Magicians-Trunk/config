import { everyCommand } from './every-command.ts';
import { vitestCommand } from './vitest-run.ts';

/**
 * A `test` task's Vitest run: its settings as JSON, then the test files that `vp run test` was
 * given, if any.
 */
const [settings = '{}', ...files] = process.argv.slice(2);
process.exit(
  everyCommand([
    vitestCommand(
      JSON.parse(settings),
      files.filter((file) => file !== '--'),
    ),
  ]),
);
