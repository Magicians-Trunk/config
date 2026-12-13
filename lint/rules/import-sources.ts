import type { ESTree, Visitor } from 'vite-plus/lint/plugins';

/**
 * Calls `check` with the module name of each import in a file, as its string literal. An import is
 * an `import`, an `export … from`, or an `import()` of a string. `typeOnly` says whether the
 * statement is an `import type` or `export type`, which leaves no code in a bundle.
 */
export function importSources(
  check: (source: ESTree.StringLiteral, typeOnly: boolean) => void,
): Visitor {
  const named = (source: ESTree.Expression | null, typeOnly = false) => {
    if (source?.type === 'Literal' && typeof source.value === 'string') {
      check(source, typeOnly);
    }
  };
  return {
    ImportDeclaration: (node) => named(node.source, node.importKind === 'type'),
    ExportNamedDeclaration: (node) => named(node.source, node.exportKind === 'type'),
    ExportAllDeclaration: (node) => named(node.source, node.exportKind === 'type'),
    ImportExpression: (node) => named(node.source),
  };
}
