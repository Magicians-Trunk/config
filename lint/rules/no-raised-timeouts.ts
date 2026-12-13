import { defineRule } from 'vite-plus/lint/plugins';
import type { Context, ESTree, Visitor } from 'vite-plus/lint/plugins';
import { keyName } from './property-key.ts';
import { VITEST_HOOKS, VITEST_TESTS, vitestCall } from './vitest-callee.ts';
import { ruleUrl } from '../rule-url.ts';

/** The keys of Vitest's config, and of `vi.setConfig`, that change how long it waits. */
const CONFIG_TIMEOUTS = new Set(['testTimeout', 'hookTimeout', 'teardownTimeout']);

type Argument = ESTree.CallExpression['arguments'][number] | undefined;

/** Whether options give a `timeout`: `{ timeout: 30_000 }`. */
const optionsTimeout = (argument: Argument) =>
  argument?.type === 'ObjectExpression' &&
  argument.properties.some(
    (property) => property.type === 'Property' && keyName(property.key) === 'timeout',
  );

/**
 * Whether a test's arguments give it a timeout. Options with one can come before the body, as in
 * `it(name, { timeout }, body)`. Anything but options can come after the body, as in
 * `it(name, body, 30_000)`.
 */
function givesTimeout([, second, third]: Argument[]): boolean {
  if (optionsTimeout(second)) {
    return true;
  }
  if (third === undefined || third.type.endsWith('FunctionExpression')) {
    return false;
  }
  return third.type !== 'ObjectExpression' || optionsTimeout(third);
}

/** Reports each raised timeout of a config, a hook or a test. */
function checkTimeouts(context: Context): Visitor {
  return {
    Property(node) {
      const key = keyName(node.key);
      if (key !== undefined && CONFIG_TIMEOUTS.has(key)) {
        context.report({ node, messageId: 'raised' });
      }
    },
    CallExpression(node) {
      const name = vitestCall(context.sourceCode, node.callee)?.name;
      if (name !== undefined && VITEST_HOOKS.has(name) && node.arguments.length > 1) {
        context.report({ node, messageId: 'raised' });
      }
      if (name !== undefined && VITEST_TESTS.has(name) && givesTimeout(node.arguments)) {
        context.report({ node, messageId: 'raised' });
      }
    },
  };
}

/**
 * No test, hook or Vitest config waits longer than Vitest's default. So this fails a `testTimeout`,
 * `hookTimeout` or `teardownTimeout` key, in a config or in `vi.setConfig`. It also fails a timeout
 * given to a test or a group, after its body or in its options. It fails one given to a hook too.
 * The rule checks a test, a group or a hook where the file imports it from Vitest. A live check runs against real infrastructure, so `lint` turns the
 * rule off in live checks. Fake or inject what the test waits on, and keep the default.
 *
 * @example
 * Fails, in a test:
 * ```ts
 * import { it } from 'vite-plus/test';
 * it('starts', async () => {
 *   await start();
 * }, 30_000);
 * ```
 * Passes:
 * ```ts
 * import { it } from 'vite-plus/test';
 * it('starts', async () => {
 *   await start(fakeClock);
 * });
 * ```
 */
export const noRaisedTimeouts = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: "Disallow a timeout longer than Vitest's default, in a test or a config",
      url: ruleUrl('no-raised-timeouts'),
    },
    schema: [],
    messages: {
      raised:
        'A raised timeout hides a wait on something real. Fake or inject what the test waits on, and keep the default.',
    },
  },
  create: checkTimeouts,
});
