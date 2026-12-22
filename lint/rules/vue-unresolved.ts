import { compileScript, compileTemplate } from 'vue/compiler-sfc';
import type { SFCDescriptor } from 'vue/compiler-sfc';
import { componentName } from './vue-template.ts';
import type { TemplateElement, TemplateRoot } from './vue-template.ts';

/** The scope id of a compiled block. Nothing keeps the compiled code, so any id does. */
const SCOPE_ID = 'lint';
/** What Vue's compiler puts before a name of the template that the script does not give. */
const FROM_INSTANCE = '_ctx.';
/** What starts each name that Vue puts on a component itself, such as `$emit` and `$t`. */
const VUE_OWN = '$';

/** A name that a template uses, and the line of the file that holds it. */
export interface TemplateName {
  name: string;
  line: number;
  /** Whether the name is a component's, from a tag. */
  component: boolean;
}

/** An expression of a template, such as what `{{ }}` holds. */
type Expression = Extract<
  Extract<TemplateRoot['children'][number], { content: object }>['content'],
  { isStatic: boolean }
>;
/** A node of a template that a name can stand on. */
type NamedNode = TemplateElement | Expression;
/** What the script of a component gives its template, by name. */
export type Bindings = NonNullable<ReturnType<typeof compileScript>['bindings']>;

/**
 * What the `<script setup>` block of a component, and the plain script beside it, give its template,
 * as Vue's compiler finds it. The compiler throws on a script that it can't compile, such as one
 * whose props are of a type that it can't find.
 */
export function bindingsOf(descriptor: SFCDescriptor): Bindings {
  return compileScript(descriptor, { id: SCOPE_ID }).bindings!;
}

/** Whether a value in a compiled template is a node with a place: an element or an expression. */
function isNamedNode(value: object): value is NamedNode {
  return 'loc' in value && ('tag' in value || 'isStatic' in value);
}

/**
 * Each element and expression in a compiled template. The compiler moves the parts of a slot, a
 * branch or a list into nodes of its own, so this reads every object that the template holds.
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
  return [...seen].filter(isNamedNode);
}

/**
 * The name that a node uses and the script does not give: a component of `unresolved`, or a name
 * that the compiler looks for on the component itself.
 */
function unresolvedName(node: NamedNode, unresolved: ReadonlySet<string>): string | undefined {
  if ('tag' in node) {
    return unresolved.has(node.tag) ? componentName(node.tag) : undefined;
  }
  const name = node.content.slice(FROM_INSTANCE.length);
  return !node.isStatic && node.content.startsWith(FROM_INSTANCE) && !name.startsWith(VUE_OWN)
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
  const { ast } = compileTemplate({
    source: template.content,
    ast: template.ast,
    filename,
    id: SCOPE_ID,
    compilerOptions: { bindingMetadata: bindings, expressionPlugins: ['typescript'] },
  });
  const unresolved = new Set(ast!.components);
  const names = new Map<string, TemplateName>();
  const nodes = namedNodes(ast!).toSorted((a, b) => a.loc.start.offset - b.loc.start.offset);
  for (const node of nodes) {
    const name = unresolvedName(node, unresolved);
    if (name !== undefined && !names.has(name)) {
      names.set(name, { name, line: node.loc.start.line, component: 'tag' in node });
    }
  }
  return [...names.values()];
}
