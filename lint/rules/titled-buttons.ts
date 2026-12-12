import { readFileSync } from 'node:fs';
import { parse } from 'vue/compiler-sfc';
import type { SFCTemplateBlock } from 'vue/compiler-sfc';
import { defineRule } from 'vite-plus/lint/plugins';
import { ruleUrl } from '../rule-url.ts';

/** What a person presses: a button, or a link, native or Nuxt UI's. */
const PRESSED = new Set(['button', 'UButton', 'a', 'ULink', 'NuxtLink']);
/** What gives what it holds a tooltip of its own. */
const TOOLTIPS = new Set(['UTooltip', 'MagiciansTooltip']);

/** A parsed template, and what is in it. */
type Root = NonNullable<SFCTemplateBlock['ast']>;
type Node = Root | Root['children'][number];
/** An element of a template: a node with attributes and directives. */
type Element = Extract<Node, { props: unknown; tag: string }>;

/**
 * Whether an element has a tooltip: a `title`, bound or not, or a `v-bind` of an object, which may
 * hold one. A skip link, which shows only with keyboard focus (`sr-only`), needs none.
 */
function titled({ tag, props }: Element) {
  return props.some((prop) => {
    if (!('exp' in prop)) {
      const skip =
        tag === 'a' && prop.name === 'class' && /\bsr-only\b/.test(prop.value?.content ?? '');
      return prop.name === 'title' || skip;
    }
    return prop.name === 'bind' && (prop.arg === undefined || prop.arg.loc.source === 'title');
  });
}

/** The line of each button or link in a template with no tooltip, nor a tooltip around it. */
function untitled(root: Root): number[] {
  const lines: number[] = [];
  const visit = (parent: Root | Element, inTooltip: boolean) => {
    for (const node of parent.children) {
      if (!('tag' in node)) {
        continue;
      }
      if (PRESSED.has(node.tag) && !inTooltip && !titled(node)) {
        lines.push(node.loc.start.line);
      }
      visit(node, inTooltip || TOOLTIPS.has(node.tag));
    }
  };
  visit(root, false);
  return lines;
}

/**
 * The template's untitled controls, for the first `<script>` block of a component only: Oxlint
 * visits each block, and reads none of the template, so the rule reads the file for it once.
 */
function componentLines(filename: string, text: string) {
  const { descriptor } = parse(readFileSync(filename, 'utf8'), { filename });
  const blocks = [descriptor.script, descriptor.scriptSetup].filter((block) => block !== null);
  const first = blocks.toSorted((a, b) => a.loc.start.offset - b.loc.start.offset)[0];
  if (!descriptor.template?.ast || first!.content.trim() !== text.trim()) {
    return [];
  }
  return untitled(descriptor.template.ast);
}

/**
 * Every button and link in a Vue template has a tooltip, as the frontend standard's "Tooltips say
 * why" asks: a `title`, or a tooltip around it. A skip link is the one exception. Oxlint never
 * lints a component with no `<script>` block, so the rule never checks it.
 *
 * @example
 * Fails, in a Vue template:
 * ```vue
 * <button>Open</button>
 * ```
 * Passes:
 * ```vue
 * <button title="Opens the project">Open</button>
 * <UTooltip text="Restarts the VM">
 *   <UButton label="Restart" />
 * </UTooltip>
 * ```
 */
export const titledButtons = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Require every button and link in a Vue template to have a tooltip',
      url: ruleUrl('titled-buttons'),
    },
    schema: [],
    messages: {
      untitled:
        'This button or link (template line {{line}}) has no tooltip. Give it a title that says what it does, or why it cannot.',
    },
  },
  create(context) {
    return {
      Program(node) {
        if (!context.filename.endsWith('.vue')) {
          return;
        }
        for (const line of componentLines(context.filename, context.sourceCode.text)) {
          context.report({ node, messageId: 'untitled', data: { line: String(line) } });
        }
      },
    };
  },
});
