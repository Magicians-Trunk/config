import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll } from 'vite-plus/test';
import { testRule } from './rule-tester.ts';

const folder = mkdtempSync(join(tmpdir(), 'no-missing-imports-'));
afterAll(() => rmSync(folder, { recursive: true }));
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

/** A component in a file of the name given, whose template is one line. */
function named(name: string, code: string, template: string) {
  const file = join(folder, name);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(
    file,
    `<script setup lang="ts">\n${code}\n</script>\n\n<template>\n${template}\n</template>\n`,
  );
  return { filename: file, code: `${code}\n` };
}

/** The config of a Nuxt app on disk that holds `components`, each at its path in the app. */
function nuxtApp(components: Record<string, string>) {
  files += 1;
  const app = join(folder, `app${files}`);
  for (const [path, text] of Object.entries(components)) {
    mkdirSync(dirname(join(app, path)), { recursive: true });
    writeFileSync(join(app, path), text);
  }
  return { filename: join(app, 'nuxt.config.ts'), code: 'export default {};' };
}

/** A component with no script. */
const noScript = '<template>\n  <UserCard>{{ size }}</UserCard>\n</template>\n';
/** The findings of `noScript` in the file given, at the line of its card. */
const inBare = (file: string, line = 2) =>
  ['UserCard', 'size'].map((name) => ({
    messageId: 'missingInBare',
    data: { file, name, line: String(line) },
  }));

/** A plain script that stands before a `<script setup>` block, and holds `code`. */
const plainScript = (code: string) => `<script lang="ts">\n${code}\n</script>\n`;

const filename = '/repo/app/use-count.ts';
/** A file of types alone. */
const typesFile = '/repo/app/env.d.ts';
const missing = (name: string) => ({ messageId: 'missing', data: { name } });
const ownGlobal = (name: string) => ({ messageId: 'ownGlobal', data: { name } });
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
    // A component renders itself on purpose when it gives its own name.
    named('TreeNode.vue', "defineOptions({ name: 'TreeNode' });", '<TreeNode /><tree-node />'),
    named(
      'tree-row.vue',
      "defineProps(['row']);\ndefineOptions({ 'name': 'TreeRow' });",
      '<TreeRow />',
    ),
    // A page may have the name of the component that it imports and shows.
    named('user-card.vue', "import UserCard from '../UserCard.vue';", '<UserCard />'),
    {
      ...named('global-card.vue', 'later;', '<GlobalCard />'),
      code: '',
      options: [['GlobalCard']],
    },
    // An app whose components with no script use nothing, and what is no part of the app.
    nuxtApp({
      'pages/index.vue': '<template><div /></template>',
      'pages/user.vue': `<script setup lang="ts">const a = 1;</script>\n${noScript}`,
      'pages/note.md': noScript,
      'node_modules/other/card.vue': noScript,
      '.output/card.vue': noScript,
      'site/nuxt.config.ts': '',
      'site/card.vue': noScript,
    }),
    { ...nuxtApp({ 'card.vue': noScript }), options: [['UserCard', 'size']] },
    // Only the config of a Nuxt app stands for its components.
    { ...nuxtApp({ 'card.vue': noScript }), filename: join(folder, 'vite.config.ts') },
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
    // A namespace of types, at any depth.
    {
      filename,
      code: 'export interface Env extends NodeJS.ProcessEnv {}\nexport class E extends Error implements NodeJS.ErrnoException {}\nexport type Deep = A.B.C;',
    },
    { filename, code: 'export declare class K extends Unk<string> {}\nexport type { Bar };' },
    { filename, code: 'export { type Bar };' },
    {
      filename: typesFile,
      code: 'interface A extends B.C {}\ndeclare class K extends Unk {}\nexport type { Bar };\nexport default Known;',
    },
    // The file declares its own globals.
    {
      filename,
      code: 'declare global { var __S__: number; function started(): void; }\nexport const at = [__S__, started()];',
    },
    // Nuxt sets it on `globalThis`, so it is no auto-import.
    { filename, code: "export const rows = await $fetch('/rows');" },
    // A guard makes the name safe where it holds.
    ...[
      "export const b = typeof BUILD !== 'undefined' ? BUILD : 'x';",
      "export const b = typeof BUILD === 'undefined' ? 'x' : BUILD.name;",
      "export const b = typeof BUILD != 'undefined' && 2 > 1 && BUILD();",
      "export const b = typeof BUILD === 'undefined' || 2 > 1 ? 'x' : BUILD;",
      "export const b = typeof BUILD !== 'undefined' && 2 > 1 ? BUILD : 'x';",
      "export const b = 2 > 1 && typeof BUILD !== 'undefined' ? BUILD : 'x';",
      "if (typeof BUILD === 'function') { BUILD(); }",
      "if (typeof BUILD == 'undefined') { stop(); } else { BUILD(); }",
    ].map((code) => ({ filename, code, options: [['stop']] })),
    component(
      'const one = 1;',
      "<p @click=\"typeof later === 'function' && later()\">{{ typeof gone }} {{ typeof BUILD !== 'undefined' ? BUILD : one }}</p>",
    ),
    // The declarations of one namespace or enum share their names.
    {
      filename,
      code: 'export namespace N { export const a = 1; export namespace M { export const c = 1; } }\nexport namespace N { export const b = a; export namespace M { export const d = c + a; } }\nexport enum Z { A = 1 }\nexport enum Z { B = A }',
    },
    // Vue gives a prop to the template in camel case.
    component("defineProps(['foo-bar']);", '<p>{{ fooBar }}</p>'),
    component(
      "defineProps({ 'foo-bar': String });\ndefineModel('full-name');",
      '<p>{{ fooBar }} {{ fullName }}</p>',
    ),
    // The options of a plain script beside the setup block give the template names too.
    ...[
      'export default { data: () => ({ size: 1 }) };',
      'export default defineComponent({ computed: { size: () => 1 } });',
      'export default { ...shared };',
      'export default shared;',
      'export default { [shared]: 1 };',
      'export default { 1: shared };',
    ].map((code) => component('const one = 1;', '<p>{{ size }} {{ one }}</p>', plainScript(code))),
    ...[
      'export default { components: { AppCard } };',
      "export default defineComponent({ 'extends': shared });",
      'export default { ...shared };',
    ].map((code) => component('const one = 1;', '<AppCard :one />', plainScript(code))),
    // A dynamic component's static name, of an element, of Vue's own and of the option's.
    component(
      "import AppCard from './app-card.vue';",
      '<component is="p" /><component is="Transition" /><component is="AppCard" /><component is />',
    ),
    {
      ...component('const at = 1;', '<component is="RouterLink" :at />'),
      options: [['RouterLink']],
    },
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
    // Vue takes a tag of the file's own name, in either case, as the component itself.
    ...['<RecoveryKit />', '<recovery-kit />', '<component is="RecoveryKit" />'].map(
      (template, one) => ({
        ...named(`${one}/recovery-kit.vue`, `const one = ${one};`, template),
        errors: [
          { messageId: 'ownName', data: { name: 'RecoveryKit', line: String(TEMPLATE_LINE) } },
        ],
      }),
    ),
    // Other options, and a name that is another component's or no text, say nothing of the tag.
    ...['{ inheritAttrs: false }', "{ name: 'AppCard' }", '{ name: 1 }', '{ ...shared }', ''].map(
      (given, at) => ({
        ...named(
          `own${at}/tree-row.vue`,
          `import { shared } from './shared.ts';\ndefineOptions(${given});`,
          '<TreeRow />',
        ),
        errors: [
          { messageId: 'ownName', data: { name: 'TreeRow', line: String(TEMPLATE_LINE + 1) } },
        ],
      }),
    ),
    {
      ...nuxtApp({
        'pages/user-card.vue': noScript,
        'pages/empty.vue': `<script setup lang="ts">\n</script>${noScript}`,
      }),
      errors: [...inBare('pages/empty.vue', 3), ...inBare('pages/user-card.vue')],
    },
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
    // A guard says nothing of the branch where the name is not there, nor of another name.
    ...[
      "export const b = typeof BUILD === 'undefined' ? BUILD : 'x';",
      "export const b = typeof other !== 'undefined' ? BUILD : 'x';",
      "export const b = typeof BUILD !== 'undefined' || BUILD;",
      "export const b = typeof BUILD !== 'undefined' || 2 > 1 ? BUILD : 'x';",
      "export const b = typeof BUILD === 'undefined' && 2 > 1 ? 'x' : BUILD;",
      "if (typeof BUILD !== 'undefined') { typeof 1; } else { BUILD(); }",
      "if (typeof BUILD < 'undefined') { BUILD(); }",
      'if (typeof BUILD === 1) { BUILD(); }',
      'if (Boolean(1)) { BUILD(); }',
      'if (void 0 === 1) { BUILD(); }',
    ].map((code) => ({ filename, code, errors: [missing('BUILD')] })),
    // A class uses the class that it extends, and an export the value that it gives.
    { filename, code: 'export class K extends Unk.Deep {}', errors: [missing('Unk')] },
    { filename, code: 'export { bar };', errors: [missing('bar')] },
    // A local name of a function in one declaration is no name of the enum's or namespace's own.
    {
      filename,
      code: 'export enum Z { A = (() => { const one = 1; return one; })() }\nexport enum Z { B = one }',
      errors: [missing('one')],
    },
    // Enums of two names share nothing.
    {
      filename,
      code: 'export enum Y { A = 1 }\nexport enum Z { B = A }',
      errors: [missing('A')],
    },
    // What the project's option is for: a name that a build sets, and the globals of a worker.
    {
      filename,
      code: "importScripts('a.js');\n__BUILD__;",
      errors: [ownGlobal('importScripts'), ownGlobal('__BUILD__')],
    },
    // A component may have the name of a global of the browser.
    {
      ...component('const one = 1;', '<Navigation :one /><Image /><Text /><Option /><Status />'),
      errors: ['Navigation', 'Image', 'Text', 'Option', 'Status'].map((name) => inTemplate(name)),
    },
    {
      ...component('const one = 1;', '<p :one />\n<component is="UButton" />'),
      errors: [inTemplate('UButton', TEMPLATE_LINE + 1)],
    },
    {
      ...component('const one = 1;', "<p :one>{{ typeof BUILD === 'undefined' ? BUILD : 1 }}</p>"),
      errors: [inTemplate('BUILD')],
    },
    // A tagged template has a tag of its own, and a place that is not the file's.
    {
      ...component('const one = 1;', '<p :one>\n{{ css`a` }}\n<UButton /></p>'),
      errors: [inTemplate('css', TEMPLATE_LINE + 1), inTemplate('UButton', TEMPLATE_LINE + 2)],
    },
    // Options that give the template nothing hide nothing, and data hides no component.
    {
      ...component(
        'const one = 1;',
        '<UCard :one>{{ size }}</UCard>',
        '<script lang="ts">export default { name: \'AppCard\', inheritAttrs: false };</script>\n',
      ),
      errors: [inTemplate('UCard', TEMPLATE_LINE + 1), inTemplate('size', TEMPLATE_LINE + 1)],
    },
    {
      ...component(
        'const one = 1;',
        '<UCard :one>{{ size }}</UCard>',
        '<script lang="ts">export default { data: () => ({}) };</script>\n',
      ),
      errors: [inTemplate('UCard', TEMPLATE_LINE + 1)],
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
