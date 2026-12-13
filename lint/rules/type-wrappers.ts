import type { ESTree } from 'vite-plus/lint/plugins';

/** The nodes that only give an expression a type: `as`, `satisfies`, `!` and `<Type>`. */
const TYPE_WRAPPERS = new Set([
  'TSAsExpression',
  'TSSatisfiesExpression',
  'TSNonNullExpression',
  'TSTypeAssertion',
]);

/** A node with any type wrappers around it: `(run as Run)` for `run`, `(7 as const)` for `7`. */
export function wrapped(node: ESTree.Node): ESTree.Node {
  let outer = node;
  while (outer.parent !== null && TYPE_WRAPPERS.has(outer.parent.type)) {
    outer = outer.parent;
  }
  return outer;
}
