import type { Context, ESTree } from 'vite-plus/lint/plugins';
import { isGuarded } from './guarded-name.ts';

type ScopeManager = Context['sourceCode']['scopeManager'];
type Scope = ScopeManager['scopes'][number];
type Reference = Scope['through'][number];

/** The nodes that join a name to the names after its dot, in a value and in a type. */
const DOTTED = new Set(['MemberExpression', 'TSQualifiedName']);
/** The nodes that hold a type's name. A type is no component, composable or function. */
const TYPE_NODES = new Set([
  'TSTypeReference',
  'TSTypeQuery',
  'TSClassImplements',
  'TSInterfaceHeritage',
  'TSImportEqualsDeclaration',
]);

/** A node, then each node around it, from the inside out. */
function nodesAround(node: ESTree.Node): ESTree.Node[] {
  const around: ESTree.Node[] = [];
  for (let each: ESTree.Node | null = node; each !== null; each = each.parent) {
    around.push(each);
  }
  return around;
}

/** Whether a name stands in a type, in a `declare class`, or in an export of a type. */
function inType(around: readonly ESTree.Node[]): boolean {
  const holder = around.slice(1).find(({ type }) => !DOTTED.has(type))!;
  if (holder.type === 'ExportSpecifier') {
    return [holder, holder.parent].some(
      (node) => 'exportKind' in node && node.exportKind === 'type',
    );
  }
  const declared = holder.type === 'ClassDeclaration' && holder.declare;
  return declared || TYPE_NODES.has(holder.type);
}

/** The names that the `declare global` blocks of a file declare. */
function ownGlobals({ scopes }: ScopeManager): Set<string> {
  const blocks = scopes.filter(
    ({ block }) => block.type === 'TSModuleDeclaration' && block.kind === 'global',
  );
  return new Set(blocks.flatMap(({ set }) => [...set.keys()]));
}

/** Whether a node is a namespace or an enum, whose declarations of one name share their names. */
function isMergeable(
  node: ESTree.Node,
): node is Extract<ESTree.Node, { type: 'TSModuleDeclaration' | 'TSEnumDeclaration' }> {
  return node.type === 'TSModuleDeclaration' || node.type === 'TSEnumDeclaration';
}

/**
 * The namespaces and enums around a scope, each as its own name after those around it, such as
 * `['Outer', 'Outer.Inner']`. Two declarations of one namespace or enum have one path.
 */
function pathsOf(scope: Scope | null, context: Context): string[] {
  if (scope === null) {
    return [];
  }
  const outer = pathsOf(scope.upper, context);
  const { block } = scope;
  if (!isMergeable(block)) {
    return outer;
  }
  return [...outer, [...outer.slice(-1), context.sourceCode.getText(block.id)].join('.')];
}

/** Whether another declaration of a namespace or enum around a name declares the name. */
function inMerged({ identifier, from }: Reference, context: Context): boolean {
  const around = pathsOf(from, context);
  return context.sourceCode.scopeManager.scopes.some(
    (scope) =>
      isMergeable(scope.block) &&
      scope.set.has(identifier.name) &&
      around.includes(pathsOf(scope, context).at(-1)!),
  );
}

/**
 * Each use in a script of a name that must be there, and that the script neither declares nor
 * imports. It leaves out a name in a type, and one that a `typeof` guards.
 */
export function undeclaredNames(context: Context): Reference['identifier'][] {
  const { scopeManager } = context.sourceCode;
  const own = ownGlobals(scopeManager);
  return scopeManager
    .globalScope!.through.filter((reference) => {
      const { identifier } = reference;
      const around = nodesAround(identifier);
      return !(
        own.has(identifier.name) ||
        inType(around) ||
        isGuarded(identifier.name, around) ||
        inMerged(reference, context)
      );
    })
    .map(({ identifier }) => identifier);
}
