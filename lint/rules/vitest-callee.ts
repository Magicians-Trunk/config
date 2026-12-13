import type { ESTree, Scope, SourceCode, Variable } from 'vite-plus/lint/plugins';

type Name = Extract<ESTree.Node, { type: 'Identifier' }>;

/** The modules a test imports Vitest's functions from. */
const VITEST = new Set(['vite-plus/test', 'vitest']);

/** Vitest's calls that declare a test, or a group of them, each with its body. */
export const VITEST_TESTS = new Set(['it', 'test', 'describe', 'suite', 'bench']);

/** Vitest's hooks, each with its body. */
export const VITEST_HOOKS = new Set(['beforeAll', 'beforeEach', 'afterAll', 'afterEach']);

/** The name a call is made through, and the member named right after it, when there is one. */
interface CalleeRoot {
  root: Name;
  member: string | undefined;
}

/**
 * The name a call is made through, and the member right after it: `it` and `each` for
 * `it.each(table)(…)`, `vi` and `spyOn` for `vi.spyOn(…).mockImplementation(…)`. None for a call
 * through `this`, `new Suite()` or an expression.
 */
function calleeRoot(callee: ESTree.Node): CalleeRoot | undefined {
  if (callee.type === 'Identifier') {
    return { root: callee, member: undefined };
  }
  if (callee.type === 'CallExpression') {
    return calleeRoot(callee.callee);
  }
  if (callee.type !== 'MemberExpression') {
    return undefined;
  }
  const inner = calleeRoot(callee.object);
  if (inner === undefined || callee.object !== inner.root) {
    return inner;
  }
  const named = !callee.computed && callee.property.type === 'Identifier';
  return { root: inner.root, member: named ? callee.property.name : undefined };
}

/** The variable a name stands for, from the scope where it is used. */
function resolve(scope: Scope, name: string): Variable | undefined {
  for (let around: Scope | null = scope; around !== null; around = around.upper) {
    const variable = around.set.get(name);
    if (variable !== undefined) {
      return variable;
    }
  }
  return undefined;
}

/** A call to one of Vitest's functions: the function's own name, and the member called on it. */
export interface VitestCall {
  name: string;
  member: string | undefined;
}

/**
 * The Vitest function a call is made through, by its own name, when the name it is called by is
 * an import from Vitest. An example is `it` and `skip` for `check.skip(…)` after
 * `import { it as check } from 'vitest'`.
 */
export function vitestCall(sourceCode: SourceCode, callee: ESTree.Node): VitestCall | undefined {
  const called = calleeRoot(callee);
  if (called === undefined) {
    return undefined;
  }
  const [definition] = resolve(sourceCode.getScope(called.root), called.root.name)?.defs ?? [];
  if (
    definition?.type !== 'ImportBinding' ||
    definition.parent?.type !== 'ImportDeclaration' ||
    !VITEST.has(definition.parent.source.value) ||
    definition.node.type !== 'ImportSpecifier' ||
    definition.node.imported.type !== 'Identifier'
  ) {
    return undefined;
  }
  return { name: definition.node.imported.name, member: called.member };
}
