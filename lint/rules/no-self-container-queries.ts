import { readFileSync } from 'node:fs';
import { babelParse, parse, walk } from 'vue/compiler-sfc';
import type { SFCTemplateBlock } from 'vue/compiler-sfc';
import { defineRule } from 'vite-plus/lint/plugins';
import type { Context, ESTree, Visitor } from 'vite-plus/lint/plugins';
import { ruleUrl } from '../rule-url.ts';

/** Tailwind's `@container`, named (`@container/main`) or not. */
const CONTAINER = /^@container(?:\/\S+)?$/;
/** A container variant: `@md:`, `@max-md:`, `@diff-columns:`, `@sm/main:`, `@[30rem]:`. */
const VARIANT = /^@[^\s:]+:/;

/**
 * The container variant among one element's classes, where they also make it a container: a
 * container query measures only the boxes around an element, never the element itself, so the
 * variant never matches the size the class list means.
 */
function selfQuery(classes: string[]): string | undefined {
  const tokens = classes.flatMap((each) => each.split(/\s+/));
  if (!tokens.some((token) => CONTAINER.test(token))) {
    return undefined;
  }
  return tokens.find((token) => VARIANT.test(token) && !CONTAINER.test(token));
}

/** The two nodes of a parsed expression that hold text, out of every node the walk passes. */
type TextNode =
  | { type: 'StringLiteral'; value: string }
  | { type: 'TemplateElement'; value: { raw: string } }
  | { type: 'other' };

/** Each string in a bound `:class`, as its expression's literals hold them. */
function stringsIn(expression: string): string[] {
  const found: string[] = [];
  walk(babelParse(`(${expression})`), {
    enter(node: TextNode) {
      if (node.type === 'StringLiteral') {
        found.push(node.value);
      }
      if (node.type === 'TemplateElement') {
        found.push(node.value.raw);
      }
    },
  });
  return found;
}

/** A parsed template, and what is in it. */
type Root = NonNullable<SFCTemplateBlock['ast']>;
type Node = Root | Root['children'][number];
/** An element of a template: a node with attributes and directives. */
type Element = Extract<Node, { props: unknown }>;

/** The classes that one attribute or directive gives: a `class`, or a bound `:class`. */
function classesOfProp(prop: Element['props'][number]): string[] {
  if (!('exp' in prop)) {
    return prop.name === 'class' ? [prop.value?.content ?? ''] : [];
  }
  const bound = prop.name === 'bind' && prop.arg?.loc.source === 'class';
  return bound && prop.exp ? stringsIn(prop.exp.loc.source) : [];
}

/** The classes of one element: its `class`, and the strings of its bound `:class`. */
function classesOf({ props }: Element): string[] {
  return props.flatMap(classesOfProp);
}

/** Each element in a template that queries itself, with its line in the file and the variant. */
function templateHits(root: Root): { line: number; variant: string }[] {
  const hits: { line: number; variant: string }[] = [];
  const visit = (parent: Root | Element) => {
    for (const node of parent.children) {
      if (!('props' in node)) {
        continue;
      }
      const variant = selfQuery(classesOf(node));
      if (variant) {
        hits.push({ line: node.loc.start.line, variant });
      }
      visit(node);
    }
  };
  visit(root);
  return hits;
}

/**
 * The template's hits, for the first `<script>` block of a component only: Oxlint visits each
 * block, and reads none of the template, so the rule reads the file for it once.
 */
function componentHits(filename: string, text: string) {
  const { descriptor } = parse(readFileSync(filename, 'utf8'), { filename });
  const blocks = [descriptor.script, descriptor.scriptSetup].filter((block) => block !== null);
  const first = blocks.toSorted((a, b) => a.loc.start.offset - b.loc.start.offset)[0];
  if (!descriptor.template?.ast || first!.content.trim() !== text.trim()) {
    return [];
  }
  return templateHits(descriptor.template.ast);
}

/** Reports each element that queries its own container, in a template or in a class string. */
function checkContainerQueries(context: Context): Visitor {
  const report = (node: ESTree.Node, variant: string, where = '') =>
    context.report({ node, messageId: 'selfQuery', data: { variant, where } });
  const check = (node: ESTree.Node, value: string) => {
    const variant = selfQuery([value]);
    if (variant) {
      report(node, variant);
    }
  };
  return {
    Program(node) {
      if (!context.filename.endsWith('.vue')) {
        return;
      }
      for (const { line, variant } of componentHits(context.filename, context.sourceCode.text)) {
        report(node, variant, ` (template line ${line})`);
      }
    },
    Literal(node) {
      if (typeof node.value === 'string') {
        check(node, node.value);
      }
    },
    TemplateLiteral(node) {
      check(node, node.quasis.map((quasi) => quasi.value.raw).join(' '));
    },
  };
}

/**
 * Rejects an element that is a container and asks its own size with a container variant, as
 * `@container flex-col @md:flex-row`: the query asks the boxes around it, so the row never comes.
 * The rule checks Vue templates, by element, and every string of a script, as a class list there
 * is. Mark the box around it `@container` instead.
 *
 * @example
 * Fails, in a Vue template:
 * ```vue
 * <div class="@container flex flex-col @md:flex-row" />
 * ```
 * Passes:
 * ```vue
 * <div class="@container">
 *   <div class="flex flex-col @md:flex-row" />
 * </div>
 * ```
 */
export const noSelfContainerQueries = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow a container variant on the element that is the container',
      url: ruleUrl('no-self-container-queries'),
    },
    schema: [],
    messages: {
      selfQuery:
        '{{variant}} is on the element marked @container{{where}}, but a container query measures only the boxes around an element. Mark the box around it @container instead.',
    },
  },
  create: checkContainerQueries,
});
