import { defineRule } from 'vite-plus/lint/plugins';
import { camelize, capitalize } from 'vue';
import { addedTo } from './added-to.ts';
import { templateOfFirstScript } from './vue-template.ts';
import type { TemplateElement, TemplateRoot } from './vue-template.ts';
import { ruleUrl } from '../rule-url.ts';

/** The native elements that a person presses: a button, or a link. */
const PRESSED_ELEMENTS = new Set(['button', 'a']);
/** The components that a person presses: Nuxt UI's button and link, and Nuxt's own link. */
const PRESSED_COMPONENTS = new Set(['UButton', 'ULink', 'NuxtLink']);
/** What always gives what it holds a tooltip: Nuxt UI's own. The rule's option adds more. */
const BUILT_IN_TOOLTIPS: readonly string[] = ['UTooltip'];

/** A component's name in Pascal case. Vue takes a tag in kebab case too, as `<app-tooltip>`. */
const componentName = (tag: string) => capitalize(camelize(tag));

/** Whether a tag is a button or a link. */
const pressed = (tag: string) =>
  PRESSED_ELEMENTS.has(tag) || PRESSED_COMPONENTS.has(componentName(tag));

/**
 * Whether an element has a tooltip: a `title`, bound or not, or a `v-bind` of an object, which may
 * hold one. A skip link, which shows only with keyboard focus (`sr-only`), needs none.
 */
function titled({ tag, props }: TemplateElement) {
  return props.some((prop) => {
    if (!('exp' in prop)) {
      const skip =
        tag === 'a' && prop.name === 'class' && /\bsr-only\b/.test(prop.value?.content ?? '');
      return prop.name === 'title' || skip;
    }
    return prop.name === 'bind' && (prop.arg === undefined || prop.arg.loc.source === 'title');
  });
}

/**
 * The line of each button or link in a template with no tooltip, nor one of the components
 * `tooltips` around it.
 */
function untitled(root: TemplateRoot, tooltips: ReadonlySet<string>): number[] {
  const lines: number[] = [];
  const visit = (parent: TemplateRoot | TemplateElement, inTooltip: boolean) => {
    for (const node of parent.children) {
      if (!('tag' in node)) {
        continue;
      }
      if (pressed(node.tag) && !inTooltip && !titled(node)) {
        lines.push(node.loc.start.line);
      }
      visit(node, inTooltip || tooltips.has(componentName(node.tag)));
    }
  };
  visit(root, false);
  return lines;
}

/**
 * Every button and link in a Vue template has a tooltip, as the frontend standard's "Tooltips say
 * why" asks. The tooltip is a `title`, or a tooltip component around it. Nuxt UI's `UTooltip`
 * is one, and the rule's option adds the project's own, as in `['error', ['AppTooltip']]`. A tag
 * in kebab case, `<app-tooltip>`, names the same component. A skip link is the one exception. Oxlint
 * never lints a component with no `<script>` block, so the rule never checks it.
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
    schema: [
      {
        type: 'array',
        description: "The project's own tooltip components, beside UTooltip",
        items: { type: 'string' },
        uniqueItems: true,
      },
    ],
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
        const template = templateOfFirstScript(context.filename, context.sourceCode.text);
        const tooltips = new Set(addedTo(BUILT_IN_TOOLTIPS, context.options[0]).map(componentName));
        for (const line of template ? untitled(template, tooltips) : []) {
          context.report({ node, messageId: 'untitled', data: { line: String(line) } });
        }
      },
    };
  },
});
