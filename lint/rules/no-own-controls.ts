import { defineRule } from 'vite-plus/lint/plugins';
import { templateOfFirstScript } from './vue-template.ts';
import type { TemplateElement, TemplateRoot } from './vue-template.ts';
import { descriptorOf } from './vue-setup-block.ts';
import { ruleUrl } from '../rule-url.ts';

/** The native elements that a person presses, fills in or opens. */
const CONTROLS = new Set([
  'button',
  'details',
  'dialog',
  'input',
  'menu',
  'select',
  'summary',
  'textarea',
]);
/** The roles that make a control of another element. */
const CONTROL_ROLES = new Set([
  'button',
  'checkbox',
  'combobox',
  'link',
  'menu',
  'menuitem',
  'radio',
  'switch',
  'tab',
]);
/** A class that draws the focus of an element, such as `focus-visible:outline-2`. */
const FOCUS_CLASS = /(?<![\w-])focus(?:-visible)?:-?(?:outline|ring)/;

/** The attributes that give an element its classes: its own, and those of the parts of a Nuxt UI component. */
const LOOKS = new Set(['class', 'ui']);

type Attribute = TemplateElement['props'][number];

/** The name of an attribute, bound or not, such as `class` of `:class`. */
const nameOf = (prop: Attribute) =>
  'exp' in prop && prop.name === 'bind' ? prop.arg?.loc.source : prop.name;

/** A string in quotes, as a binding gives it: `'button'`. */
const QUOTED = /^\s*(['"`])([^'"`$]*)\1\s*$/;

/** The text that an attribute gives, written plain or bound to a literal: `role="tab"`, `:role="'tab'"`. */
function textOf(props: Attribute[], name: string): string | undefined {
  const prop = props.find((each) => nameOf(each) === name);
  if (prop === undefined) {
    return undefined;
  }
  return 'exp' in prop ? QUOTED.exec(prop.exp?.loc.source ?? '')?.[2] : prop.value?.content;
}

/** What an element draws by itself: a control, by its tag or its role, or a focus of its own. */
function drawn({ tag: written, props }: TemplateElement): string[] {
  const made = textOf(props, 'role');
  const tag = written === 'component' ? textOf(props, 'is') : written;
  return [
    ...(tag !== undefined && CONTROLS.has(tag) ? [`<${tag}>`] : []),
    ...(made !== undefined && CONTROL_ROLES.has(made) ? [`role="${made}"`] : []),
    ...props
      .filter((prop) => LOOKS.has(nameOf(prop) ?? '') && FOCUS_CLASS.test(prop.loc.source))
      .map(() => 'focus class'),
  ];
}

/** Each control and focus that a template draws by itself, with its line. */
function ownControls(root: TemplateRoot | TemplateElement): { what: string; line: number }[] {
  return root.children.flatMap((node) =>
    'tag' in node
      ? [...drawn(node).map((what) => ({ what, line: node.loc.start.line })), ...ownControls(node)]
      : [],
  );
}

/**
 * A Vue component of an app draws no control by itself: no native `<button>`, `<input>`, `<select>`,
 * `<textarea>`, `<dialog>`, `<menu>` or `<details>`, no `role` that makes one of another element, no
 * class that draws the focus, and no `<style>` block. Each control comes from the project's component
 * library instead, with the sizes, colors, focus and disabled looks of its theme. The shared settings
 * leave the rule off, since a component library draws the controls itself. A project turns it on for
 * the folders of its apps.
 *
 * The rule reads the template alone. It knows a tag, a role and a class that the template writes, plain
 * or as a string in a binding. It does not know one that the script gives, such as a constant with
 * classes, a tag in a variable, or an object of `v-bind`. Oxlint never lints a component with no `<script>` block, so the rule never
 * checks it.
 *
 * @example
 * Fails, in a Vue template:
 * ```vue
 * <button title="Opens the project">Open</button>
 * ```
 * Passes:
 * ```vue
 * <UButton label="Open" title="Opens the project" />
 * ```
 */
export const noOwnControls = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow native controls, focus classes and style blocks in Vue components',
      url: ruleUrl('no-own-controls'),
    },
    messages: {
      control:
        'This component draws a control by itself ({{what}}, template line {{line}}). Use one of the component library, and add it there if it has none.',
      style:
        'This component has a style block. Use the components of the library, and the classes of its theme.',
    },
  },
  create(context) {
    return {
      Program(node) {
        if (!context.filename.endsWith('.vue')) {
          return;
        }
        const template = templateOfFirstScript(context.filename, context.sourceCode.text);
        if (template === undefined) {
          return;
        }
        for (const { what, line } of ownControls(template)) {
          context.report({ node, messageId: 'control', data: { what, line: String(line) } });
        }
        if (descriptorOf(context.filename).styles.length > 0) {
          context.report({ node, messageId: 'style' });
        }
      },
    };
  },
});
