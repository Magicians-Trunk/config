import { readFileSync } from 'node:fs';
import { camelize, capitalize } from 'vue';
import { parse } from 'vue/compiler-sfc';
import type { SFCTemplateBlock } from 'vue/compiler-sfc';

/** A parsed Vue template. */
export type TemplateRoot = NonNullable<SFCTemplateBlock['ast']>;
/** A node of a parsed template. */
type TemplateNode = TemplateRoot | TemplateRoot['children'][number];
/** An element of a template: a node with a tag, attributes and directives. */
export type TemplateElement = Extract<TemplateNode, { props: unknown; tag: string }>;

/** A component's name in Pascal case. Vue takes a tag in kebab case too, as `<app-tooltip>`. */
export const componentName = (tag: string) => capitalize(camelize(tag));

/**
 * The template of the Vue file `filename`, when `code` is its first `<script>` block, and none for
 * any other block. Oxlint visits each script block and reads none of the template, so a rule that
 * checks the template reads it once, on the first block.
 */
export function templateOfFirstScript(filename: string, code: string): TemplateRoot | undefined {
  const { descriptor } = parse(readFileSync(filename, 'utf8'), { filename });
  const blocks = [descriptor.script, descriptor.scriptSetup].filter((block) => block !== null);
  const first = blocks.toSorted((a, b) => a.loc.start.offset - b.loc.start.offset)[0];
  if (!descriptor.template?.ast || first!.content.trim() !== code.trim()) {
    return undefined;
  }
  return descriptor.template.ast;
}
