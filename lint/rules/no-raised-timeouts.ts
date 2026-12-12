import { defineRule } from 'vite-plus/lint/plugins';
import type { Context, ESTree, Visitor } from 'vite-plus/lint/plugins';
import { vitestCall } from './vitest-callee.ts';
import { ruleUrl } from '../rule-url.ts';

/** The keys of Vitest's config, and of `vi.setConfig`, that change how long it waits. */
const CONFIG_TIMEOUTS = new Set(['testTimeout', 'hookTimeout', 'teardownTimeout']);

/** The calls that declare a test, or a group of them, and take a timeout after their body. */
const TESTS = new Set(['it', 'test', 'describe', 'suite', 'bench']);

/** The hooks, which take a timeout after their body. */
const HOOKS = new Set(['beforeAll', 'beforeEach', 'afterAll', 'afterEach']);

/** A property's key as a name, written as `name` or `'name'`. */
function nameOf(key: ESTree.PropertyKey): string | undefined {
  if (key.type === 'Identifier') {
    return key.name;
  }
  return key.type === 'Literal' && typeof key.value === 'string' ? key.value : undefined;
}

type Argument = ESTree.CallExpression['arguments'][number] | undefined;

/** Whether options give a `timeout`: `{ timeout: 30_000 }`. */
const optionsTimeout = (argument: Argument) =>
  argument?.type === 'ObjectExpression' &&
  argument.properties.some(
    (property) => property.type === 'Property' && nameOf(property.key) === 'timeout',
  );

/**
 * Whether a test's arguments give it a timeout: options with one before the body, as in
 * `it(name, { timeout }, body)`, or anything but options after the body, as in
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

/** Reports each raised timeout of a config, a hook or a test, outside a live check. */
function checkTimeouts(context: Context): Visitor {
  if (context.filename.endsWith('.live.ts')) {
    return {};
  }
  return {
    Property(node) {
      const key = nameOf(node.key);
      if (key !== undefined && CONFIG_TIMEOUTS.has(key)) {
        context.report({ node, messageId: 'raised' });
      }
    },
    CallExpression(node) {
      const name = vitestCall(context.sourceCode, node.callee)?.name;
      if (name !== undefined && HOOKS.has(name) && node.arguments.length > 1) {
        context.report({ node, messageId: 'raised' });
      }
      if (name !== undefined && TESTS.has(name) && givesTimeout(node.arguments)) {
        context.report({ node, messageId: 'raised' });
      }
    },
  };
}

/**
 * No test, hook or Vitest config waits longer than Vitest's default. So this fails a `testTimeout`,
 * `hookTimeout` or `teardownTimeout` key, in a config or in `vi.setConfig`. It also fails a timeout
 * given to a test or a group, after its body or in its options, and one given to a hook, where the
 * test imports it from Vitest. A live check runs against real infrastructure, so the rule leaves
 * out each `*.live.ts`. Fake or inject what the test waits on, and keep the default.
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
