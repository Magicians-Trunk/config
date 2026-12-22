import globals from 'globals';
import { defineRule } from 'vite-plus/lint/plugins';
import type { Context, ESTree } from 'vite-plus/lint/plugins';
import { addedTo } from './added-to.ts';
import { descriptorOf, inSetupBlock } from './vue-setup-block.ts';
import { componentName } from './vue-template.ts';
import { bindingsOf, unresolvedInTemplate } from './vue-unresolved.ts';
import type { Bindings } from './vue-unresolved.ts';
import { ruleUrl } from '../rule-url.ts';

/** The names that JavaScript, the browser and Node give each file. */
const GLOBAL_NAMES = [globals.builtin, globals.browser, globals.node].flatMap(Object.keys);
/** Vue's compiler macros, such as `defineProps`, which a `<script setup>` block uses as they are. */
const COMPILER_MACROS = Object.keys(globals.vue);

/** What Vue's compiler calls a name that only `defineProps` gives. */
const PROP = 'props';

/** The nodes that hold a name in a type. A type is no component, composable or function. */
const TYPE_NODES = new Set([
  'TSTypeReference',
  'TSTypeQuery',
  'TSQualifiedName',
  'TSClassImplements',
  'TSInterfaceHeritage',
]);

/** A use of a name that a script does not declare. */
type Use = NonNullable<
  Context['sourceCode']['scopeManager']['globalScope']
>['through'][number]['identifier'];

/** Whether a name is only asked for: in a type, or in the `typeof` of a guard. */
function onlyAsked({ parent }: Use): boolean {
  const typeOf = parent.type === 'UnaryExpression' && parent.operator === 'typeof';
  return typeOf || TYPE_NODES.has(parent.type);
}

/** Each use in a script of a name that the script neither declares nor imports. */
function undeclared(context: Context): Use[] {
  return context.sourceCode.scopeManager.globalScope!.through.map(({ identifier }) => identifier);
}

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
  return undeclared(context).some(
    ({ name, parent }) =>
      name === 'defineProps' &&
      parent.type === 'CallExpression' &&
      !namesEachProp(parent.arguments[0]),
  );
}

/** Reports each use of a name that a script neither declares nor imports, and `known` lacks. */
function checkScript(context: Context, known: ReadonlySet<string>): void {
  for (const identifier of undeclared(context)) {
    if (!known.has(identifier.name) && !onlyAsked(identifier)) {
      const data = { name: identifier.name };
      context.report({ node: identifier, messageId: 'missing', data });
    }
  }
}

/** What the scripts of a component give, or what Vue's compiler says when it can't compile them. */
function bindingsOrReason(filename: string): Bindings | string {
  try {
    return bindingsOf(descriptorOf(filename));
  } catch (error) {
    return String(error);
  }
}

/** Checks the `<script setup>` block of a component, and its template. */
function checkComponent(context: Context, known: readonly string[]): void {
  const node = context.sourceCode.ast;
  const bindings = bindingsOrReason(context.filename);
  if (typeof bindings === 'string') {
    context.report({ node, messageId: 'uncompiled', data: { reason: bindings } });
    return;
  }
  // A prop is a name in the template alone. The script reads it from what `defineProps` returns.
  const declared = Object.keys(bindings).filter((name) => String(bindings[name]) !== PROP);
  checkScript(context, new Set([...known, ...COMPILER_MACROS, ...declared]));
  const names = new Set([...known, ...known.map(componentName)]);
  const unknownProps = hasUnknownProps(context);
  const used = unresolvedInTemplate(descriptorOf(context.filename), bindings);
  for (const { name, line, component } of used) {
    if (!names.has(name) && (component || !unknownProps)) {
      const data = { name, line: String(line) };
      context.report({ node, messageId: 'missingInTemplate', data });
    }
  }
}

/**
 * A `.ts` or `.vue` file imports each component, composable and function that it uses, so a reader
 * can tell where each name comes from. Nuxt's auto-imports let a file use a name with no import. The
 * rule reports a name that the file neither declares nor imports. The globals of JavaScript, the
 * browser and Node need no import, nor do Vue's compiler macros, such as `defineProps`. The rule's
 * option adds the project's own globals and global components, as in `['error', ['__BUILD__']]`.
 *
 * In a component with a `<script setup>` block, the rule checks the template too, through Vue's own
 * compiler. It checks no template of a component with only a plain script, whose options give the
 * template its names. Where `defineProps` takes props that the file does not name, such as a spread, a
 * name in the template may be a prop, so the rule checks only the template's components. Names in types are TypeScript's to check. Oxlint never lints a component with
 * no `<script>` block, so the rule never checks it.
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
        const known = addedTo(GLOBAL_NAMES, context.options[0]);
        if (filename.endsWith('.vue') && inSetupBlock(filename, sourceCode.text)) {
          checkComponent(context, known);
        } else if (filename.endsWith('.vue') || filename.endsWith('.ts')) {
          checkScript(context, new Set(known));
        }
      },
    };
  },
});
