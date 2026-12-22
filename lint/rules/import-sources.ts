import type { ESTree, Visitor } from 'vite-plus/lint/plugins';

/** The module name of an import, and the node that gives it. */
export interface ImportSource {
  name: string;
  node: ESTree.Node;
}

/** The text of a string literal, or of a template literal with no expression in it. */
function stringOf(node: ESTree.Expression): string | undefined {
  if (node.type === 'TemplateLiteral' && node.expressions.length === 0) {
    return node.quasis.map(({ value }) => value.cooked).join('');
  }
  return node.type === 'Literal' && typeof node.value === 'string' ? node.value : undefined;
}

/**
 * Calls `check` with the module name of each import in a file. An import is an `import`, an
 * `export … from`, an `import … = require(…)`, or an `import()` of a string. `typeOnly` says whether
 * the statement is an `import type` or `export type`, which leaves no code in a bundle.
 */
export function importSources(check: (source: ImportSource, typeOnly: boolean) => void): Visitor {
  const named = (node: ESTree.Expression | null, typeOnly = false) => {
    const name = node === null ? undefined : stringOf(node);
    if (node !== null && name !== undefined) {
      check({ name, node }, typeOnly);
    }
  };
  return {
    ImportDeclaration: (node) => named(node.source, node.importKind === 'type'),
    ExportNamedDeclaration: (node) => named(node.source, node.exportKind === 'type'),
    ExportAllDeclaration: (node) => named(node.source, node.exportKind === 'type'),
    ImportExpression: (node) => named(node.source),
    TSImportEqualsDeclaration: ({ moduleReference, importKind }) => {
      if (moduleReference.type === 'TSExternalModuleReference') {
        named(moduleReference.expression, importKind === 'type');
      }
    },
  };
}
