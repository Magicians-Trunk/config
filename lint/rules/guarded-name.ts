import type { ESTree } from 'vite-plus/lint/plugins';
import type { walkIdentifiers } from 'vue/compiler-sfc';

/** A node of a script as Oxlint parses it, or of a template's expression as Vue's compiler does. */
export type AnyNode = ESTree.Node | Parameters<typeof walkIdentifiers>[0];

/** What `typeof` gives for a name that is not there. */
const NOT_THERE = 'undefined';

/** Whether a node is `typeof name`. */
function asksFor(node: AnyNode, name: string): boolean {
  return (
    node.type === 'UnaryExpression' &&
    node.operator === 'typeof' &&
    node.argument.type === 'Identifier' &&
    node.argument.name === name
  );
}

/** Whether `name` is there wherever `test` comes out as `outcome`. */
function guards(test: AnyNode, name: string, outcome: boolean): boolean {
  // Each side of an `&&` is true where it is true, and each side of an `||` false where it is false.
  if (test.type === 'LogicalExpression' && test.operator === (outcome ? '&&' : '||')) {
    return guards(test.left, name, outcome) || guards(test.right, name, outcome);
  }
  if (test.type !== 'BinaryExpression' || !asksFor(test.left, name)) {
    return false;
  }
  const { operator, right } = test;
  if (!('value' in right) || typeof right.value !== 'string') {
    return false;
  }
  const equal = operator === '===' || operator === '==';
  const unequal = operator === '!==' || operator === '!=';
  // `typeof name === 'function'` finds a name that is there, and `=== 'undefined'` one that is not.
  return right.value === NOT_THERE ? (unequal && outcome) || (equal && !outcome) : equal && outcome;
}

/**
 * Whether a use of `name` needs no name to be there: it is what a `typeof` asks for, or it stands
 * where a `typeof` found the name, in a ternary, an `if` or an `&&`. `around` holds the node of the
 * use, then each node around it, from the inside out.
 */
export function isGuarded(name: string, around: readonly AnyNode[]): boolean {
  return around.slice(1).some((parent, inside) => {
    const child = around[inside];
    if (parent.type === 'UnaryExpression') {
      return inside === 0 && parent.operator === 'typeof';
    }
    if (parent.type === 'ConditionalExpression' || parent.type === 'IfStatement') {
      return child !== parent.test && guards(parent.test, name, child === parent.consequent);
    }
    return (
      parent.type === 'LogicalExpression' &&
      parent.operator === '&&' &&
      child === parent.right &&
      guards(parent.left, name, true)
    );
  });
}
