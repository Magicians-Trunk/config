import { defineRule } from 'vite-plus/lint/plugins';
import type { Context, ESTree, Scope, Variable, Visitor } from 'vite-plus/lint/plugins';
import { vitestCall } from './vitest-callee.ts';
import type { VitestCall } from './vitest-callee.ts';
import { inSetupBlock } from './vue-setup-block.ts';
import { ruleUrl } from '../rule-url.ts';

type Callback = ESTree.ArrowFunctionExpression | ESTree.Function;

/** The scopes whose variables hold a value for each call, or each turn, of the code around them. */
const PER_CALL_SCOPES = new Set<Scope['type']>([
  'function',
  'block',
  'for',
  'catch',
  'switch',
  'class-static-block',
]);

/** The Vitest functions whose bodies stay inline: tests, groups of them, and their hooks. */
const TEST_FRAMEWORK = new Set([
  'describe',
  'it',
  'test',
  'beforeEach',
  'afterEach',
  'beforeAll',
  'afterAll',
]);

/** The calls of `vi` whose bodies stay inline: the module mocks, and what they hoist. */
const VI_CALLS = new Set(['mock', 'doMock', 'hoisted']);

/** The nodes that only give an expression a type: `as`, `satisfies`, `!` and `<Type>`. */
const TYPE_WRAPPERS = new Set([
  'TSAsExpression',
  'TSSatisfiesExpression',
  'TSNonNullExpression',
  'TSTypeAssertion',
]);

/** The nodes where a name stands for a type, or for a value's type, and not for a value. */
const TYPE_PLACES = new Set([
  'TSTypeReference',
  'TSTypeQuery',
  'TSClassImplements',
  'TSInterfaceHeritage',
]);

/** A node with any type wrappers around it: `(run as Run)` for `run`. */
function wrapped(node: ESTree.Node): ESTree.Node {
  let outer = node;
  while (outer.parent !== null && TYPE_WRAPPERS.has(outer.parent.type)) {
    outer = outer.parent;
  }
  return outer;
}

/** The call or `new` that takes a node as an argument, as `list.map(callback)` takes `callback`. */
function takenBy(node: ESTree.Node) {
  const { parent } = node;
  if (
    (parent?.type === 'CallExpression' || parent?.type === 'NewExpression') &&
    parent.arguments.some((argument) => argument === node)
  ) {
    return parent;
  }
  return undefined;
}

/**
 * The call a callback is passed to: as an argument, or as a property, a method, a getter or a
 * setter of an object, or an element of an array, that is an argument, at any depth. It says
 * whether the callback is in such an object or array.
 */
function passedTo(node: Callback) {
  let part = wrapped(node);
  let inObject = false;
  for (;;) {
    const call = takenBy(part);
    if (call !== undefined) {
      return { call, inObject };
    }
    const holder = part.parent;
    if (holder?.type === 'ArrayExpression') {
      part = wrapped(holder);
    } else if (holder?.type === 'Property' && holder.value === part) {
      part = wrapped(holder.parent);
    } else {
      return undefined;
    }
    inObject = true;
  }
}

/** Whether a name stands for a type, as `T` does in `each: T` and `k` in `typeof k`. */
function typeOnly(identifier: ESTree.Node) {
  let place = identifier.parent;
  while (place?.type === 'TSQualifiedName') {
    place = place.parent;
  }
  return place !== null && TYPE_PLACES.has(place.type);
}

/**
 * Whether a variable holds a value for each call of the code around a callback: it belongs to a
 * function, a block or a static block. In a Vue `<script setup>` block, each component instance
 * has its own top-level variables, so those count too, though not what the block imports.
 */
function perCall(variable: Variable, setupBlock: boolean) {
  if (PER_CALL_SCOPES.has(variable.scope.type)) {
    return true;
  }
  return (
    setupBlock &&
    variable.scope.type === 'module' &&
    variable.defs.every((definition) => definition.type !== 'ImportBinding')
  );
}

/** Whether a callback reads or writes a value that the code around it holds for each call. */
function captures(scope: Scope, setupBlock: boolean) {
  return scope.through.some(
    (reference) =>
      reference.resolved !== null &&
      !typeOnly(reference.identifier) &&
      perCall(reference.resolved, setupBlock),
  );
}

/**
 * Whether a node has a `this` of its own for the part of it that `this` is in: a function, a static
 * block, or a class field's value.
 */
function ownsThis(around: ESTree.Node, part: ESTree.Node) {
  if (
    around.type === 'FunctionExpression' ||
    around.type === 'FunctionDeclaration' ||
    around.type === 'StaticBlock'
  ) {
    return true;
  }
  return (
    (around.type === 'PropertyDefinition' || around.type === 'AccessorProperty') &&
    around.value === part
  );
}

/**
 * The arrow functions that read a `this`, a `super` or a `new.target`: each arrow around it, up to
 * the first node that has its own. None, where none does.
 */
function arrowsBinding(node: ESTree.Node) {
  const arrows: ESTree.Node[] = [];
  let part: ESTree.Node = node;
  let around: ESTree.Node | null = node.parent;
  while (around !== null && !ownsThis(around, part)) {
    if (around.type === 'ArrowFunctionExpression') {
      arrows.push(around);
    }
    part = around;
    around = around.parent;
  }
  // At a module's top level, `this` is undefined: an arrow there binds nothing.
  return around === null ? [] : arrows;
}

/** Whether a call is the test framework's own: a test, a group, a hook, or a module mock of `vi`. */
function testFramework(call: VitestCall | undefined) {
  if (call === undefined) {
    return false;
  }
  return (
    TEST_FRAMEWORK.has(call.name) ||
    (call.name === 'vi' && call.member !== undefined && VI_CALLS.has(call.member))
  );
}

/**
 * Reports each callback with a block of statements passed inline that none of the three kinds
 * covers.
 */
function checkCallbacks(context: Context): Visitor {
  // In a test file, a callback passed to a test helper stays inline, as one passed to Vitest does.
  if (context.filename.endsWith('.test.ts')) {
    return {};
  }
  const setupBlock =
    context.filename.endsWith('.vue') &&
    inSetupBlock(context.physicalFilename, context.sourceCode.text);
  /** The arrow functions that bind the `this`, `super` or `new.target` of the code around them. */
  const binding = new Set<ESTree.Node>();
  function bind(node: ESTree.Node) {
    for (const arrow of arrowsBinding(node)) {
      binding.add(arrow);
    }
  }
  function check(node: Callback) {
    const passed = passedTo(node);
    if (
      node.body?.type !== 'BlockStatement' ||
      node.body.body.length === 0 ||
      passed === undefined ||
      binding.has(node)
    ) {
      return;
    }
    if (
      testFramework(vitestCall(context.sourceCode, passed.call.callee)) ||
      (passed.inObject && node.body.body.length === 1) ||
      captures(context.sourceCode.getScope(node), setupBlock)
    ) {
      return;
    }
    context.report({ node, messageId: 'named' });
  }
  return {
    ThisExpression: bind,
    Super: bind,
    MetaProperty(node) {
      if (node.meta.name === 'new') {
        bind(node);
      }
    },
    'ArrowFunctionExpression:exit': check,
    'FunctionExpression:exit': check,
  };
}

/**
 * A callback with a block body is a named function at module level, not one written inline in a
 * call, or in an object or an array passed to a call, at any depth, as a property, a method, a
 * getter, a setter or an element. A callback whose body is one expression stays inline, and so does
 * one whose block holds no statements, or only a comment, which does nothing. One in such an object
 * or array whose block holds one statement stays too: a tiny wrapper. Three kinds stay inline with
 * a longer block body:
 *
 * - A closure that captures a value for each call: it reads or writes a variable of a function or
 *   block around it. In a Vue `<script setup>` block, each component instance has its own
 *   top-level variables, so a callback that uses one captures it. A plain `<script>` block's
 *   top-level variables are shared by every instance, as a module's are.
 * - An arrow function that binds the `this`, the `super` or the `new.target` of the method or
 *   function around it.
 * - A body passed to the test framework's own calls: `describe`, `it`, `test`, the four hooks
 *   (`beforeEach`, `afterEach`, `beforeAll`, `afterAll`), `vi.mock`, `vi.doMock` and `vi.hoisted`,
 *   in each of their forms, such as `it.each(table)`, `describe.skip` and `test.only`. The call it
 *   is passed to decides, where the file imports its name from Vitest.
 *
 * In a test file, a `*.test.ts`, a callback passed to any call stays inline: the test helpers
 * take their bodies as Vitest's own calls do.
 *
 * @example
 * Fails:
 * ```ts
 * items.forEach((item) => {
 *   console.warn(item.name);
 *   count(item);
 * });
 * ```
 * Passes:
 * ```ts
 * function report(item: Item) {
 *   console.warn(item.name);
 *   count(item);
 * }
 * items.forEach(report);
 * const names = items.map((item) => item.name);
 * ```
 */
export const noInlineBlockCallbacks = defineRule({
  meta: {
    type: 'suggestion',
    docs: {
      description: 'Disallow a callback with a block body written inline in a call',
      url: ruleUrl('no-inline-block-callbacks'),
    },
    schema: [],
    messages: {
      named:
        'A callback with a block body is a named function at module level. Declare it, and pass it by name.',
    },
  },
  create: checkCallbacks,
});
