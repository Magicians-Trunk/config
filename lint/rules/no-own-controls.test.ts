import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll } from 'vite-plus/test';
import { testRule } from './rule-tester.ts';

const folder = mkdtempSync(join(tmpdir(), 'no-own-controls-'));
afterAll(() => rmSync(folder, { recursive: true }));
const SCRIPT = "const shown = 'diff';";
let files = 0;

/** A component on disk, as the rule reads its template from the file, and the script it lints. */
function component(template: string, after = '') {
  files += 1;
  const filename = join(folder, `Component${files}.vue`);
  writeFileSync(
    filename,
    `<script setup lang="ts">\n${SCRIPT}\n</script>\n\n<template>\n${template}\n</template>\n${after}`,
  );
  return { filename, code: SCRIPT };
}

const control = (what: string, line: number) => ({
  messageId: 'control',
  data: { what, line: String(line) },
});

testRule('no-own-controls', {
  valid: [
    { filename: '/repo/menu.ts', code: "const item = { label: 'Open' };" },
    component(`<div role="group" :role="kind" class="flex rounded" :class="look" v-bind="more">
  <UButton label="Open" title="Opens it" />
  <label for="name">Name</label> text
  <ul role="tree"><li role>One</li></ul>
</div>`),
    // A project's own component is not the native element whose name it capitalizes.
    component('<Button>Open</Button>'),
    component(`<div>
  <component :is="kind" :role="made" :ui="{ base: 'p-0' }" />
  <component is="UButton" /><component :is="'UButton'" /><component />
  <p :role="kind + 'button'">Text</p><p :role>Text</p>
</div>`),
    // Another block of the file than its first script.
    { ...component('<button>Open</button>'), code: 'const other = 1;' },
  ],
  invalid: [
    {
      ...component(`<div>
  <button>Open</button>
  <details><summary>More</summary><input /></details>
</div>`),
      errors: [
        control('<button>', 7),
        control('<details>', 8),
        control('<summary>', 8),
        control('<input>', 8),
      ],
    },
    { ...component('<span role="button">Open</span>'), errors: [control('role="button"', 6)] },
    {
      ...component(`<UButton class="focus-visible:-outline-offset-2" />
<UButton :class="on ? 'focus:ring-2' : ''" />`),
      errors: [control('focus class', 6), control('focus class', 7)],
    },
    {
      ...component(`<div>
  <p :role="'button'">Open</p>
  <component :is="'button'" />
  <component is="select" />
  <UInput :ui="{ base: 'focus:outline-2' }" />
</div>`),
      errors: [
        control('role="button"', 7),
        control('<button>', 8),
        control('<select>', 9),
        control('focus class', 10),
      ],
    },
    {
      ...component('<p>Text</p>', '<style>\np { color: red; }\n</style>\n'),
      errors: [{ messageId: 'style' }],
    },
  ],
});
