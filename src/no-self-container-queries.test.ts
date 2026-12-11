import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RuleTester } from 'vite-plus/lint/plugins-dev';
import { describe, it } from 'vite-plus/test';
import plugin from './oxlint-plugin.ts';

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const folder = mkdtempSync(join(tmpdir(), 'self-container-'));
const SCRIPT = "const shown = 'diff';";
let files = 0;

/** A component on disk, as the rule reads its template from the file, and the script it lints. */
function component(template: string, script = `<script setup lang="ts">\n${SCRIPT}\n</script>`) {
  files += 1;
  const filename = join(folder, `Component${files}.vue`);
  writeFileSync(filename, `${script}\n\n<template>\n${template}\n</template>\n`);
  return { filename, code: SCRIPT };
}

const selfQuery = (variant: string, where = '') => ({
  messageId: 'selfQuery',
  data: { variant, where },
});

/** The Diff as it was: the box that measures turned itself into a row, which never came. */
const OLD_DIFF = `<div class="flex flex-col">
  <div class="@container flex min-h-0 flex-1 flex-col @diff-commits-beside:flex-row">
    <nav class="max-h-48 w-full @diff-commits-beside:max-h-none @diff-commits-beside:w-48" />
    <div class="flex min-w-0 flex-1 flex-col" />
  </div>
</div>`;

/** The Diff fixed: the row sits inside the box it measures. */
const FIXED_DIFF = `<div class="@container flex min-h-0 flex-1 flex-col">
  <div class="flex min-h-0 flex-1 flex-col @diff-commits-beside:flex-row">
    <nav class="max-h-48 w-full @diff-commits-beside:max-h-none @diff-commits-beside:w-48" />
    <div class="flex min-w-0 flex-1 flex-col" />
  </div>
</div>`;

const TWO_SCRIPTS = `<script lang="ts">\nexport const FIRST = 1;\n</script>\n<script setup lang="ts">\n${SCRIPT}\n</script>`;

new RuleTester().run('no-self-container-queries', plugin.rules['no-self-container-queries']!, {
  valid: [
    { filename: '/repo/look.ts', code: "const look = 'flex flex-col @md:flex-row';" },
    { filename: '/repo/look.ts', code: "const box = '@container/main flex-col';" },
    { filename: '/repo/look.ts', code: 'const box = `@container ${size}`; const n = 1;' },
    component(FIXED_DIFF),
    component(
      `<div id="side" class v-if="shown" v-bind="$attrs" :title="'@md:x'" :class>
  <p :class="['flex', { '@md:flex-row': shown }]">Words</p>
</div>`,
    ),
    { ...component('<p class="@container @md:flex-row" />', TWO_SCRIPTS), code: SCRIPT },
    (() => {
      const filename = join(folder, 'NoTemplate.vue');
      writeFileSync(filename, `<script setup lang="ts">\n${SCRIPT}\n</script>\n`);
      return { filename, code: SCRIPT };
    })(),
  ],
  invalid: [
    {
      filename: '/repo/look.ts',
      code: "const box = '@container flex-col @diff-commits-beside:flex-row';",
      errors: [selfQuery('@diff-commits-beside:flex-row')],
    },
    {
      filename: '/repo/look.ts',
      code: 'const box = `@container/main ${gap} @sm/main:grid`;',
      errors: [selfQuery('@sm/main:grid')],
    },
    {
      filename: '/repo/look.ts',
      code: "const ui = { body: '@container @max-md:hidden', bar: '@container @[30rem]:flex' };",
      errors: [selfQuery('@max-md:hidden'), selfQuery('@[30rem]:flex')],
    },
    {
      ...component(OLD_DIFF),
      errors: [selfQuery('@diff-commits-beside:flex-row', ' (template line 7)')],
    },
    {
      ...component(`<div class="@container flex-col" :class="shown && '@md:flex-row'" />
<div :class="[\`@container/side\`, { '@xl:grid': shown }]" />`),
      errors: [
        selfQuery('@md:flex-row', ' (template line 6)'),
        selfQuery('@xl:grid', ' (template line 7)'),
      ],
    },
    {
      filename: component('<p class="@container @md:flex-row" />', TWO_SCRIPTS).filename,
      code: 'export const FIRST = 1;',
      errors: [selfQuery('@md:flex-row', ' (template line 9)')],
    },
  ],
});
