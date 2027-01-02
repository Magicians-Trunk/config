import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll } from 'vite-plus/test';
import { testRule } from './rule-tester.ts';

const folder = mkdtempSync(join(tmpdir(), 'titled-buttons-'));
afterAll(() => rmSync(folder, { recursive: true }));
const SCRIPT = "const shown = 'diff';";
let files = 0;

/** A component on disk, as the rule reads its template from the file, and the script it lints. */
function component(template: string, script = `<script setup lang="ts">\n${SCRIPT}\n</script>`) {
  files += 1;
  const filename = join(folder, `Component${files}.vue`);
  writeFileSync(filename, `${script}\n\n<template>\n${template}\n</template>\n`);
  return { filename, code: SCRIPT };
}

const untitled = (line: number) => ({ messageId: 'untitled', data: { line: String(line) } });

const TWO_SCRIPTS = `<script lang="ts">\nexport const FIRST = 1;\n</script>\n<script setup lang="ts">\n${SCRIPT}\n</script>`;

testRule('titled-buttons', {
  valid: [
    { filename: '/repo/menu.ts', code: "const item = { label: 'Open' };" },
    component(`<div>
  <button title="Opens it">Open</button>
  <UButton :title="why" label="Save" />
  <ULink v-bind:title="where" to="/a">A</ULink>
  <NuxtLink v-bind="link">B</NuxtLink>
  <a class="sr-only focus:not-sr-only" href="#main">Skip to the page</a>
</div>`),
    component(`<UTooltip text="Restarts the VM">
  <span tabindex="0"><UButton label="Save the VM size" /></span>
</UTooltip>`),
    // The option adds a project's own tooltip, and Nuxt UI's stays one.
    {
      ...component(`<AppTooltip text="Opens it"><a href="/x">X</a></AppTooltip>
<UTooltip text="Saves it"><UButton label="Save" /></UTooltip>`),
      options: [['AppTooltip']],
    },
    // Vue takes a component's name in kebab case too, in the template and in the option.
    {
      ...component(`<app-tooltip text="Opens it"><a href="/x">X</a></app-tooltip>
<u-tooltip text="Saves it"><u-button label="Save" /></u-tooltip>`),
      options: [['AppTooltip']],
    },
    {
      ...component('<AppTooltip text="Opens it"><a href="/x">X</a></AppTooltip>'),
      options: [['app-tooltip']],
    },
    // A project's own component is not the native element whose name it capitalizes.
    component('<Button>Open</Button>'),
    { ...component('<button>Untitled, in the second script</button>', TWO_SCRIPTS), code: SCRIPT },
    (() => {
      const filename = join(folder, 'NoTemplate.vue');
      writeFileSync(filename, `<script setup lang="ts">\n${SCRIPT}\n</script>\n`);
      return { filename, code: SCRIPT };
    })(),
  ],
  invalid: [
    {
      ...component(`<div>
  <button>Open</button>
  <UButton label="Save" :disabled="busy" />
  <a class="underline" href="/x">X</a>
  <ULink to="/a">A</ULink>
  <NuxtLink :to="here">B</NuxtLink>
</div>`),
      errors: [untitled(7), untitled(8), untitled(9), untitled(10), untitled(11)],
    },
    {
      ...component('<div :title="whole"><UButton label="Save" /></div>'),
      errors: [untitled(6)],
    },
    { ...component('<a class href="/x">X</a>'), errors: [untitled(6)] },
    {
      ...component(
        '<div>\n  <u-button label="Save" />\n  <nuxt-link to="/a">A</nuxt-link>\n</div>',
      ),
      errors: [untitled(7), untitled(8)],
    },
    // A component that no option names is no tooltip.
    {
      ...component('<OtherTooltip text="Opens it"><a href="/x">X</a></OtherTooltip>'),
      errors: [untitled(6)],
    },
  ],
});
