import globals from 'globals';
import { defineRule } from 'vite-plus/lint/plugins';
import type { Context, ESTree } from 'vite-plus/lint/plugins';
import { addedTo } from './added-to.ts';
import { undeclaredNames } from './undeclared-names.ts';
import { givenBy, PROP } from './vue-given.ts';
import type { Given } from './vue-given.ts';
import { descriptorOf, inSetupBlock } from './vue-setup-block.ts';
import { componentName } from './vue-template.ts';
import { unresolvedInTemplate } from './vue-unresolved.ts';
import { ruleUrl } from '../rule-url.ts';

/** The names that JavaScript, the browser and Node give each file, and that Nuxt puts beside them. */
const GLOBAL_NAMES = [
  ...[globals.builtin, globals.browser, globals.node].flatMap(Object.keys),
  '$fetch',
];
/** Vue's compiler macros, such as `defineProps`, which a `<script setup>` block uses as they are. */
const COMPILER_MACROS = Object.keys(globals.vue);

/** The names that only a worker gives, so the option of a project with workers holds them. */
const WORKER_NAMES = new Set([globals.worker, globals.serviceworker].flatMap(Object.keys));
/** The shape of a name that a build sets, such as `__BUILD__`. */
const BUILD_NAME = /^__\w+__$/u;

/** The files that the rule checks. A `.d.ts` file holds only types. */
const CHECKED_FILES = /(?:\.vue|(?<!\.d)\.ts)$/u;

/** Whether an argument of `defineProps` holds the name of each prop, so Vue's compiler knows them. */
function namesEachProp(props: ESTree.CallExpression['arguments'][number] | undefined): boolean {
  if (props?.type === 'ObjectExpression') {
    return props.properties.every((prop) => prop.type === 'Property' && !prop.computed);
  }
  if (props?.type === 'ArrayExpression') {
    return props.elements.every((element) => element?.type === 'Literal');
  }
  return props === undefined;
}

/** Whether a script gives `defineProps` props that Vue's compiler can't know the names of. */
function hasUnknownProps(context: Context): boolean {
  return undeclaredNames(context).some(
    ({ name, parent }) =>
      name === 'defineProps' &&
      parent.type === 'CallExpression' &&
      !namesEachProp(parent.arguments[0]),
  );
}

/** Reports each use of a name that a script neither declares nor imports, and `known` lacks. */
function checkScript(context: Context, known: ReadonlySet<string>): void {
  for (const node of undeclaredNames(context)) {
    const { name } = node;
    if (!known.has(name)) {
      const ownGlobal = WORKER_NAMES.has(name) || BUILD_NAME.test(name);
      context.report({ node, messageId: ownGlobal ? 'ownGlobal' : 'missing', data: { name } });
    }
  }
}

/** What the scripts of a component give, or what Vue's compiler says when it can't compile them. */
function givenOrReason(filename: string): Given | string {
  try {
    return givenBy(descriptorOf(filename));
  } catch (error) {
    return String(error);
  }
}

/** Checks the `<script setup>` block of a component, and its template. `added` is the option. */
function checkComponent(context: Context, added: readonly string[]): void {
  const node = context.sourceCode.ast;
  const given = givenOrReason(context.filename);
  if (typeof given === 'string') {
    context.report({ node, messageId: 'uncompiled', data: { reason: given } });
    return;
  }
  const { bindings } = given;
  // A prop is a name in the template alone. The script reads it from what `defineProps` returns.
  const declared = Object.keys(bindings).filter((name) => String(bindings[name]) !== PROP);
  checkScript(context, new Set([...GLOBAL_NAMES, ...added, ...COMPILER_MACROS, ...declared]));
  // A component may have the name of a global, such as `Image`, so only the option excuses a tag.
  const components = new Set<string>(added.map(componentName));
  const names = new Set([...GLOBAL_NAMES, ...added]);
  const otherNames = given.otherNames || hasUnknownProps(context);
  for (const used of unresolvedInTemplate(descriptorOf(context.filename), bindings)) {
    const { name, line } = used;
    const excused = used.component
      ? given.otherComponents || components.has(name)
      : otherNames || names.has(name);
    if (!excused) {
      const data = { name, line: String(line) };
      context.report({ node, messageId: 'missingInTemplate', data });
    }
  }
}

/**
 * A `.ts` or `.vue` file imports each component, composable and function that it uses, so a reader
 * can tell where each name comes from. Nuxt's auto-imports let a file use a name with no import. The
 * rule reports a name that the file neither declares nor imports. The globals of JavaScript, the
 * browser and Node need no import, nor do `$fetch`, which Nuxt sets as a global, and Vue's compiler
 * macros, such as `defineProps`. The rule's option adds the project's own globals and global
 * components, as in `['error', ['__BUILD__', 'importScripts']]`. A name that a `typeof` guards needs
 * no import where the guard finds it, in a ternary, an `if` or an `&&`. TypeScript checks the names
 * in types, so the rule leaves them out, and each `.d.ts` file with them.
 *
 * In a component with a `<script setup>` block, the rule checks the template too, through Vue's own
 * compiler. It checks no template of a component with only a plain script, whose options give the
 * template its names. Where `defineProps` takes props that the file does not name, such as a spread,
 * a name in the template may be a prop, so the rule checks only the template's components. The options
 * of a plain script beside the block may give the template names or components too, and the rule then
 * leaves out that kind. Oxlint never lints a component with no `<script>` block, so the rule never
 * checks it.
 *
 * @example
 * Fails:
 * ```vue
 * <script setup lang="ts">
 * const count = ref(0);
 * </script>
 * <template><UButton :label="String(count)" /></template>
 * ```
 * Passes:
 * ```vue
 * <script setup lang="ts">
 * import UButton from '@nuxt/ui/components/Button.vue';
 * import { ref } from 'vue';
 * const count = ref(0);
 * </script>
 * <template><UButton :label="String(count)" /></template>
 * ```
 */
export const noMissingImports = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Require a file to import each component, composable and function that it uses',
      url: ruleUrl('no-missing-imports'),
    },
    schema: [
      {
        type: 'array',
        description: "The project's own globals and global components, which need no import",
        items: { type: 'string' },
        uniqueItems: true,
      },
    ],
    messages: {
      ownGlobal:
        "This file uses {{name}}, which looks like a global of a worker or a build. Add it to the option of this rule in the project's lint settings.",
      missing: 'This file uses {{name}} and does not import it. Import it by name.',
      missingInTemplate:
        'The template uses {{name}} (line {{line}}), which the file does not import. Import it by name.',
      uncompiled:
        "Vue can't compile this script, so the rule can't check the file's imports. Vue says: {{reason}}",
    },
  },
  create(context) {
    return {
      Program() {
        const { filename, sourceCode } = context;
        const added = addedTo([], context.options[0]);
        if (filename.endsWith('.vue') && inSetupBlock(filename, sourceCode.text)) {
          checkComponent(context, added);
        } else if (CHECKED_FILES.test(filename)) {
          checkScript(context, new Set([...GLOBAL_NAMES, ...added]));
        }
      },
    };
  },
});
