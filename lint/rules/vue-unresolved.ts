import { basename } from 'node:path';
import { compileTemplate, walkIdentifiers } from 'vue/compiler-sfc';
import type { SFCDescriptor } from 'vue/compiler-sfc';
import { isGuarded } from './guarded-name.ts';
import { SCOPE_ID } from './vue-given.ts';
import type { Bindings } from './vue-given.ts';
import { componentName } from './vue-template.ts';
import type { TemplateElement, TemplateRoot } from './vue-template.ts';

/** What Vue's compiler puts before a name of the template that the script does not give. */
const FROM_INSTANCE = '_ctx.';
/** What starts each name that Vue puts on a component itself, such as `$emit` and `$t`. */
const VUE_OWN = '$';
/** What Vue's compiler puts after a tag that has the name of the component's own file. */
const SELF = /__self$/u;

/** The tag of Vue's dynamic component. */
const DYNAMIC = 'component';

/** A name that a template uses, and the line of the file that holds it. */
export interface TemplateName {
  name: string;
  line: number;
  /** Whether the name is a component's, from a tag. */
  component: boolean;
  /** Whether it is the name of the component's own file, so Vue renders the component in itself. */
  self: boolean;
}

/** An expression of a template, such as what `{{ }}` holds. */
type Expression = Extract<
  Extract<TemplateRoot['children'][number], { content: object }>['content'],
  { isStatic: boolean }
>;
/** A node of a template that a name can stand on. */
type NamedNode = TemplateElement | Expression;
/**
 * Whether a value in a compiled template is a node with a place in the file: an element or an
 * expression. A tagged template in an expression, and the code that the compiler makes, have a `tag`
 * too, and are neither.
 */
function isNamedNode(value: object): value is NamedNode {
  return 'tagType' in value || 'isStatic' in value;
}

/** An expression of several parts in a compiled template, with the tree that the compiler parsed. */
interface ParsedExpression {
  ast: Parameters<typeof walkIdentifiers>[0];
  children: unknown[];
}

/** Whether a value in a compiled template is an expression of several parts. */
function isParsedExpression(value: object): value is ParsedExpression {
  return 'ast' in value && 'children' in value && Boolean(value.ast);
}

/** The parts of an expression whose name is only asked for, or stands where a `typeof` found it. */
function guardedParts({ ast, children }: ParsedExpression): unknown[] {
  const guarded = new Set<string>();
  const needed = new Set<string>();
  walkIdentifiers(ast, (identifier, _parent, parents) => {
    const around = [identifier, ...parents.toReversed()];
    (isGuarded(identifier.name, around) ? guarded : needed).add(identifier.name);
  });
  return children.filter(
    (part) =>
      typeof part === 'object' &&
      part !== null &&
      'content' in part &&
      guarded.has(String(part.content)) &&
      !needed.has(String(part.content)),
  );
}

/**
 * Each element and expression in a compiled template, but no name that a `typeof` guards. The
 * compiler moves the parts of a slot, a branch or a list into nodes of its own, so this reads every
 * object that the template holds.
 */
function namedNodes(root: object): NamedNode[] {
  const seen = new Set([root]);
  // A set gives each value that joins it during the loop too.
  for (const node of seen) {
    for (const value of Object.values(node)) {
      if (typeof value === 'object' && value !== null) {
        seen.add(value);
      }
    }
  }
  const guarded = new Set([...seen].filter(isParsedExpression).flatMap(guardedParts));
  return [...seen].filter(isNamedNode).filter((node) => !guarded.has(node));
}

/** The static name that a dynamic component takes, as in `<component is="UButton" />`. */
function staticIs({ props }: TemplateElement): string | undefined {
  const is = props.find((prop) => prop.name === 'is');
  return is !== undefined && 'value' in is ? is.value?.content : undefined;
}

/** Compiles the templates of one file with what its scripts give, each to a tree. */
function templateCompiler(filename: string, bindingMetadata: Bindings) {
  const compilerOptions = { bindingMetadata, expressionPlugins: ['typescript' as const] };
  return (source: string, ast?: TemplateRoot) =>
    compileTemplate({ source, ast, filename, id: SCOPE_ID, compilerOptions }).ast!;
}

/** The component that an element uses and the script does not give. */
function unresolvedComponent(
  node: TemplateElement,
  unresolved: ReadonlySet<string>,
  compile: ReturnType<typeof templateCompiler>,
): string | undefined {
  if (node.tag !== DYNAMIC) {
    return unresolved.has(node.tag) ? componentName(node.tag) : undefined;
  }
  const name = staticIs(node);
  // Vue reads a static name only as the component renders, so its compiler reads it here as a tag.
  return name && compile(`<${name} />`).components.length > 0 ? componentName(name) : undefined;
}

/** The name that an expression uses, when the compiler looks for it on the component itself. */
function unresolvedName({ content, isStatic }: Expression): string | undefined {
  const name = content.slice(FROM_INSTANCE.length);
  return !isStatic && content.startsWith(FROM_INSTANCE) && !name.startsWith(VUE_OWN)
    ? name
    : undefined;
}

/**
 * The components and names that a component's template uses and `bindings` does not give, each once,
 * at the line of its first use. Vue's compiler finds them. It knows the elements of HTML, SVG and
 * MathML, Vue's own components, and the names that a `v-for` or a slot declares.
 */
export function unresolvedInTemplate(
  { template, filename }: SFCDescriptor,
  bindings: Bindings,
): TemplateName[] {
  if (!template?.ast) {
    return [];
  }
  const compile = templateCompiler(filename, bindings);
  const tree = compile(template.content, template.ast);
  const unresolved = new Set(tree.components.map((tag) => tag.replace(SELF, '')));
  const ownName = componentName(basename(filename, '.vue'));
  const names = new Map<string, TemplateName>();
  const nodes = namedNodes(tree).toSorted((a, b) => a.loc.start.offset - b.loc.start.offset);
  for (const node of nodes) {
    const component = 'tag' in node;
    const name = component ? unresolvedComponent(node, unresolved, compile) : unresolvedName(node);
    if (name !== undefined && !names.has(name)) {
      names.set(name, {
        name,
        line: node.loc.start.line,
        component,
        self: component && name === ownName,
      });
    }
  }
  return [...names.values()];
}
