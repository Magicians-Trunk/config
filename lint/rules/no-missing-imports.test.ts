import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { testRule } from './rule-tester.ts';

const folder = mkdtempSync(join(tmpdir(), 'no-missing-imports-'));
/** The line of a component's template that holds its content, when its script is one line. */
const TEMPLATE_LINE = 6;
let files = 0;

/** A component on disk, as the rule reads it, with the `<script setup>` code that it lints. */
function component(code: string, template: string, script = '') {
  files += 1;
  const filename = join(folder, `Component${files}.vue`);
  writeFileSync(
    filename,
    `${script}<script setup lang="ts">\n${code}\n</script>\n\n<template>\n${template}\n</template>\n`,
  );
  return { filename, code: `${code}\n` };
}

/** A component with a plain script and no `<script setup>`. */
function plainComponent(code: string, template: string) {
  files += 1;
  const filename = join(folder, `Component${files}.vue`);
  writeFileSync(
    filename,
    `<script lang="ts">\n${code}\n</script>\n\n<template>\n${template}\n</template>\n`,
  );
  return { filename, code: `${code}\n` };
}

const filename = '/repo/app/use-count.ts';
const missing = (name: string) => ({ messageId: 'missing', data: { name } });
const inTemplate = (name: string, line = TEMPLATE_LINE) => ({
  messageId: 'missingInTemplate',
  data: { name, line: String(line) },
});

testRule('no-missing-imports', {
  valid: [
    { filename, code: "import { computed } from 'vue';\nexport const one = computed(() => 1);" },
    { filename, code: 'function useCount() { return 1; }\nexport const count = useCount();' },
    // The globals of JavaScript, the browser and Node.
    { filename, code: 'export const all = [new Map(), document.title, process.cwd(), fetch];' },
    // A type is no component, composable or function.
    { filename, code: 'export let count: Ref<number>; export type Route = typeof useRoute;' },
    { filename, code: 'export class Box extends Map<string, Ref> implements Holder {}' },
    // A guard asks whether a name is there, so it needs none.
    { filename, code: "export const inBuild = typeof __BUILD__ !== 'undefined';" },
    { filename, code: 'declare const __BUILD__: string;\nexport const build = __BUILD__;' },
    // The option names a project's own globals.
    { filename, code: 'export const build = __BUILD__;', options: [['__BUILD__']] },
    // A file that is neither `.ts` nor `.vue`.
    { filename: '/repo/app/count.js', code: 'computed();' },
    component(
      "import { ref } from 'vue';\nimport AppCard from './app-card.vue';\nconst rows = ref([1]);\nconst props = defineProps({ title: String });\nconsole.log(props);",
      `<AppCard v-for="(row, index) in rows" :key="index" v-slot="{ close }" :title="title">
  <app-card @click="close(row, $event)">{{ $t('row') }} {{ Math.max(row, 1) }}</app-card>
</AppCard>`,
    ),
    // Vue's own components, and the elements of HTML, SVG and MathML.
    component(
      'const shown = true;',
      '<Transition><KeepAlive><svg v-if="shown"><path /></svg></KeepAlive></Transition><math><mi /></math><component :is="\'p\'"><slot /></component>',
    ),
    // A component may use itself, by the name of its file.
    (() => {
      const code = 'const depth = 1;';
      const self = join(folder, 'TreeNode.vue');
      writeFileSync(
        self,
        `<script setup lang="ts">\n${code}\n</script>\n<template><TreeNode v-if="depth" /></template>\n`,
      );
      return { filename: self, code };
    })(),
    // The setup block uses what the plain script beside it declares and imports.
    component(
      'const size = computed(() => FIRST);',
      '<p>{{ size }} {{ FIRST }}</p>',
      '<script lang="ts">\nimport { computed } from \'vue\';\nexport const FIRST = 1;\n</script>\n',
    ),
    { ...component('const at = 1;', '<RouterLink :to="at" />'), options: [['router-link']] },
    { ...component('const at = 1;', '<p :title="BUILD">{{ at }}</p>'), options: [['BUILD']] },
    // Vue's compiler can't know the names of props that are spread, computed or made elsewhere.
    ...['{ ...shared }', '[...shared]', 'shared', '{ [shared]: String }'].map((props) =>
      component(
        `import { shared } from './shared.ts';\ndefineProps(${props});`,
        '<p>{{ path }}</p>',
      ),
    ),
    component("defineProps(['path']);", '<p>{{ path }}</p>'),
    // A plain script gives its template names through the component's options.
    plainComponent(
      "import { defineComponent } from 'vue';\nexport default defineComponent({ data: () => ({ size: 1 }) });",
      '<p>{{ size }}</p>',
    ),
    (() => {
      const code = 'const shown = 1;';
      const bare = join(folder, 'NoTemplate.vue');
      writeFileSync(bare, `<script setup lang="ts">\n${code}\n</script>\n`);
      return { filename: bare, code };
    })(),
  ],
  invalid: [
    {
      filename,
      code: 'const route = useRoute();\nwatch(() => route.path, () => useCount());\nwatch(route, route);',
      errors: [missing('useRoute'), missing('watch'), missing('useCount'), missing('watch')],
    },
    { filename, code: 'export const one = Boolean(count = 1);', errors: [missing('count')] },
    // Vue's compiler macros are in a component alone.
    { filename, code: 'defineProps();', errors: [missing('defineProps')] },
    { filename, code: 'other(__BUILD__);', options: [['__BUILD__']], errors: [missing('other')] },
    {
      ...component(
        'const props = defineProps({ title: String });\nconst size = computed(() => props.title);',
        '<p>{{ size }}</p>',
      ),
      errors: [missing('computed')],
    },
    {
      ...component(
        'const rows = [1];',
        `<UButton v-for="row in rows" :key="row" @click="navigateTo(row)">
  <u-icon />
  {{ useLabel(row) }}
</UButton>
<component :is="AppCard" />`,
      ),
      errors: [
        inTemplate('UButton'),
        inTemplate('navigateTo'),
        inTemplate('UIcon', TEMPLATE_LINE + 1),
        inTemplate('useLabel', TEMPLATE_LINE + 2),
        inTemplate('AppCard', TEMPLATE_LINE + 4),
      ],
    },
    // Each name once, at its first line, though Vue moves what a branch or a slot holds.
    {
      ...component(
        'const on = true;',
        '<NuxtLink v-if="on"><template #left>{{ fromSlot }}</template></NuxtLink>\n<NuxtLink v-else :to="fromElse" />',
      ),
      errors: [
        inTemplate('NuxtLink'),
        inTemplate('fromSlot'),
        inTemplate('fromElse', TEMPLATE_LINE + 1),
      ],
    },
    // A component is no prop, so the rule reports it whatever the props are.
    {
      ...component(
        "import { shared } from './shared.ts';\ndefineProps({ ...shared });",
        '<UCard :title="path" />',
      ),
      errors: [inTemplate('UCard', TEMPLATE_LINE + 1)],
    },
    {
      ...component('defineProps();', '<p>{{ useLabel() }}</p>'),
      errors: [inTemplate('useLabel')],
    },
    // The template is checked with the setup block, and not again with the plain script.
    {
      ...component('const two = 2;', '<UCard :two />', '<script lang="ts">\nlater();\n</script>\n'),
      code: 'later();',
      errors: [missing('later')],
    },
    {
      ...component(
        "import type { Shape } from './not-there.ts';\ndefineProps<Shape>();",
        '<p>{{ title }}</p>',
      ),
      // The tester reads a component's script as JavaScript, so it takes the code with no types.
      code: 'defineProps();\n',
      errors: [{ messageId: 'uncompiled' }],
    },
  ],
});
