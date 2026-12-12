import { defineRule } from 'vite-plus/lint/plugins';
import type { Context, ESTree, Visitor } from 'vite-plus/lint/plugins';
import { ruleUrl } from '../rule-url.ts';

/** The parents that give a number a name: a variable, and an object's property. */
const NAMING_PARENTS = new Set(['VariableDeclarator', 'Property']);

/** The nodes that only give an expression a type: `as`, `satisfies`, `!` and `<Type>`. */
const TYPE_WRAPPERS = new Set([
  'TSAsExpression',
  'TSSatisfiesExpression',
  'TSNonNullExpression',
  'TSTypeAssertion',
]);

/** The nodes that start code of their own, which runs apart from any value around it. */
const FUNCTIONS = new Set(['ArrowFunctionExpression', 'FunctionExpression', 'FunctionDeclaration']);

/** The longest array a JavaScript engine holds, past whose last place no index reaches. */
const ARRAY_LENGTH_LIMIT = 2 ** 32 - 1;

/** A number as the code writes it: the literal, or a `-` with the literal, as in `-1`. */
type Written = ESTree.NumericLiteral | ESTree.UnaryExpression;

/** A number with any type wrappers around it: `(7 as const)` for `7`. */
function wrapped(node: Written): ESTree.Node {
  let outer: ESTree.Node = node;
  while (outer.parent !== null && TYPE_WRAPPERS.has(outer.parent.type)) {
    outer = outer.parent;
  }
  return outer;
}

/** A number as the code writes it, and its value. */
function written(literal: ESTree.NumericLiteral): { node: Written; value: number } {
  const { parent } = literal;
  if (parent.type === 'UnaryExpression' && parent.operator === '-') {
    return { node: parent, value: -literal.value };
  }
  return { node: literal, value: literal.value };
}

/** Whether a call is `parseInt`'s or `Number.parseInt`'s, whose second argument is a radix. */
function parsesInt(callee: ESTree.Node) {
  if (callee.type === 'Identifier') {
    return callee.name === 'parseInt';
  }
  return (
    callee.type === 'MemberExpression' &&
    !callee.computed &&
    callee.object.type === 'Identifier' &&
    callee.object.name === 'Number' &&
    callee.property.type === 'Identifier' &&
    callee.property.name === 'parseInt'
  );
}

/** Whether a number is an index into an array: `list[3]`. */
function arrayIndex(node: Written, value: number) {
  const { parent } = node;
  return (
    parent.type === 'MemberExpression' &&
    parent.computed &&
    parent.property === node &&
    Number.isInteger(value) &&
    value >= 0 &&
    value < ARRAY_LENGTH_LIMIT
  );
}

/** Whether a declaration is a `const` at the top level of its module, exported or not. */
function moduleConst(declaration: ESTree.Node | null) {
  if (declaration?.type !== 'VariableDeclaration' || declaration.kind !== 'const') {
    return false;
  }
  const around = declaration.parent;
  return (
    around?.type === 'Program' ||
    (around?.type === 'ExportNamedDeclaration' && around.parent?.type === 'Program')
  );
}

/**
 * Whether a number is part of the value of a `const` at the top level of a module, such as the
 * `48` in `export const LARGEST_SECRET = 48 * 1024`: the const names it. A number in a function
 * within that value is not, since the function is code that runs, not the value.
 */
function namedByModuleConst(node: Written) {
  let part: ESTree.Node = node;
  for (let around: ESTree.Node | null = node.parent; around !== null; around = around.parent) {
    if (FUNCTIONS.has(around.type)) {
      return false;
    }
    if (around.type === 'VariableDeclarator') {
      return around.init === part && moduleConst(around.parent);
    }
    part = around;
  }
  return false;
}

/** Whether a number names itself where it stands, or is a kind that is never magic. */
function allowed(node: Written, value: number, ignore: ReadonlySet<unknown>) {
  const place = wrapped(node);
  const { parent } = place;
  return (
    ignore.has(value) ||
    (parent?.type === 'AssignmentPattern' && parent.right === place) ||
    (parent?.type === 'PropertyDefinition' && parent.value === place) ||
    (parent?.type === 'TSEnumMember' && parent.initializer === place) ||
    (node.parent.type === 'CallExpression' &&
      node.parent.arguments[1] === node &&
      parsesInt(node.parent.callee)) ||
    arrayIndex(node, value) ||
    node.parent.type === 'TSLiteralType'
  );
}

/**
 * Whether the place a number stands in gives it a name: a variable, a property, or an assignment
 * to a member. An assignment to a variable does not, as in Oxlint's rule.
 */
function named(node: Written) {
  const { parent } = wrapped(node);
  if (parent?.type === 'AssignmentExpression') {
    return parent.left.type !== 'Identifier';
  }
  return parent !== null && NAMING_PARENTS.has(parent.type);
}

/**
 * The numbers that the rule's one option, `ignore`, lists as never magic, such as 0 and 1: none,
 * where it lists none.
 */
function ignoredNumbers([option]: Context['options']) {
  const listed = option instanceof Object && 'ignore' in option ? option.ignore : undefined;
  return new Set(Array.isArray(listed) ? listed : []);
}

/** Reports each number that carries meaning with no name. */
function checkNumbers(context: Context): Visitor {
  const ignore = ignoredNumbers(context.options);
  return {
    Literal(literal) {
      if (typeof literal.value !== 'number') {
        return;
      }
      const { node, value } = written(literal);
      if (allowed(node, value, ignore) || named(node) || namedByModuleConst(node)) {
        return;
      }
      context.report({
        node,
        messageId: 'magic',
        data: { number: context.sourceCode.getText(node) },
      });
    },
  };
}

/**
 * A number that carries meaning is a named constant, as in Oxlint's own `no-magic-numbers`. A
 * number stays where the place it stands in names it: a variable's value, an object's property, a
 * class field, a default value, an enum member or an assignment to a member. It stays too where it
 * is an array index, a radix of `parseInt`, a number in a type, or one of the numbers that the
 * `ignore` option lists.
 *
 * Unlike Oxlint's rule, a number anywhere in the value of a `const` at the top level of a module
 * stays, as `48` does in `export const LARGEST_SECRET = 48 * 1024`: the const is its name. A number
 * in a function within that value does not. `lint` gives `ignore` the numbers that mean the same
 * everywhere, such as 0, 1, 1024 and each HTTP status. It turns the rule off in tests, fixtures,
 * live checks, stories and playgrounds, which hold the numbers of their cases.
 *
 * @example
 * Fails:
 * ```ts
 * wait(1500);
 * ```
 * Passes:
 * ```ts
 * const RETRY_DELAY = 1500;
 * wait(RETRY_DELAY);
 * ```
 */
export const noMagicNumbers = defineRule({
  meta: {
    type: 'suggestion',
    docs: {
      description: 'Disallow a number that carries meaning with no name',
      url: ruleUrl('no-magic-numbers'),
    },
    schema: [
      {
        type: 'object',
        properties: { ignore: { type: 'array', items: { type: 'number' } } },
        additionalProperties: false,
      },
    ],
    messages: {
      magic: 'The number {{number}} carries meaning, with no name. Declare it as a named constant.',
    },
  },
  create: checkNumbers,
});
