/**
 * `magicians/no-missing-imports` on components in TypeScript, with the real Oxlint. The rule's tests
 * read a component's script as JavaScript, so they can't hold a type.
 */
import { rmSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { folderOf, linted } from './live-tools.ts';
import type { OxlintDiagnostic } from './live-tools.ts';

/** A component whose props are of a type in another file, and that imports what `imports` holds. */
const card = (imports: string) => `<script setup lang="ts">
import type { CardProps } from './card-props.ts';
${imports}
const props = defineProps<CardProps>();
const label = computed<string>(() => props.title);
</script>

<template>
  <AppLabel v-for="line in lines" :key="line" :label="(label as string)">{{ title }}</AppLabel>
</template>
`;

/** The samples, by file. Each component is the same, with its imports and without. */
const SAMPLES = {
  'card-props.ts': 'export interface CardProps {\n  title: string;\n  lines: string[];\n}\n',
  'imported.vue': card("import { computed } from 'vue';\nimport AppLabel from './app-label.vue';"),
  'missing.vue': card(''),
};

describe('no-missing-imports on typed components', () => {
  let folder: string | undefined;
  let findings: OxlintDiagnostic[];
  beforeAll(() => {
    folder = folderOf('missing-imports-live-', SAMPLES);
    findings = linted(folder, Object.keys(SAMPLES)).filter(
      ({ code }) => code === 'magicians(no-missing-imports)',
    );
  });
  afterAll(() => {
    if (folder !== undefined) {
      rmSync(folder, { recursive: true });
    }
  });

  it('reports the function and the component that a component does not import', () => {
    expect(findings.map(({ filename }) => filename)).toEqual(['missing.vue', 'missing.vue']);
  });
});
