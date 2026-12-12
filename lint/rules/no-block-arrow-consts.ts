import { defineRule } from 'vite-plus/lint/plugins';
import type { Context, ESTree, Visitor } from 'vite-plus/lint/plugins';
import { ruleUrl } from '../rule-url.ts';

/** Whether a statement is at a module's top level: in the module itself, or exported from it. */
function atModuleLevel(statement: ESTree.Node) {
  const { parent } = statement;
  if (parent?.type === 'ExportNamedDeclaration') {
    return parent.parent?.type === 'Program';
  }
  return parent?.type === 'Program';
}

/** Reports each module-level const that holds an arrow function with a block body. */
function checkConsts(context: Context): Visitor {
  if (context.filename.endsWith('.vue')) {
    return {};
  }
  return {
    VariableDeclaration(node) {
      if (node.kind !== 'const' || !atModuleLevel(node)) {
        return;
      }
      for (const declarator of node.declarations) {
        const { id, init } = declarator;
        if (
          init?.type === 'ArrowFunctionExpression' &&
          init.body.type === 'BlockStatement' &&
          id.typeAnnotation == null
        ) {
          context.report({ node: declarator, messageId: 'declared' });
        }
      }
    },
  };
}

/**
 * A module-level function with a block body is a named function declaration, not a const that
 * holds an arrow function. An arrow of one expression stays, as `const double = (n) => n * 2;`
 * does. So does an arrow whose const has a type annotation, such as
 * `const addCursorsToLineEnds: StateCommand = ...`, since the type is its contract. An arrow typed
 * through `satisfies` or `as` stays for the same reason. An arrow inside a function, a block or
 * another value, such as an object, stays. So does any arrow in a `.vue` file, whose
 * `<script setup>` block's functions belong to each component instance.
 *
 * @example
 * Fails:
 * ```ts
 * const grow = (n: number) => {
 *   return n + 1;
 * };
 * ```
 * Passes:
 * ```ts
 * function grow(n: number) {
 *   return n + 1;
 * }
 * const double = (n: number) => n * 2;
 * ```
 */
export const noBlockArrowConsts = defineRule({
  meta: {
    type: 'suggestion',
    docs: {
      description: 'Disallow a module-level const that holds an arrow function with a block body',
      url: ruleUrl('no-block-arrow-consts'),
    },
    schema: [],
    messages: {
      declared:
        'A module-level function with a block body is a named function declaration. Declare it with `function`.',
    },
  },
  create: checkConsts,
});
