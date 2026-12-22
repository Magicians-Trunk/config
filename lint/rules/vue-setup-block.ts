import { readFileSync } from 'node:fs';
import { parse } from 'vue/compiler-sfc';
import type { SFCBlock, SFCDescriptor } from 'vue/compiler-sfc';

/**
 * The line break right after a block's opening tag. The parser keeps it in the block's content.
 * Oxlint leaves it out of the code it gives a rule, since the Vue file format puts it outside the
 * code.
 */
const OPENING_BREAK = /^\r?\n/u;

/** The last Vue file parsed, with the text it was parsed from, so its blocks share one parse. */
let parsed: { file: string; text: string; descriptor: SFCDescriptor } | undefined;

/** A block's code, as Oxlint gives it to a rule. */
function codeOf(block: SFCBlock) {
  return block.content.replace(OPENING_BREAK, '');
}

/**
 * The blocks of a Vue file as it is on disk now. The file is read at each call, and parsed again
 * unless it holds the text it held at the last parse.
 */
export function descriptorOf(file: string) {
  const text = readFileSync(file, 'utf8');
  if (parsed?.file !== file || parsed.text !== text) {
    parsed = { file, text, descriptor: parse(text, { filename: file }).descriptor };
  }
  return parsed.descriptor;
}

/**
 * Whether the code Oxlint gives a rule from a Vue file is the file's `<script setup>` block. Oxlint
 * gives a rule each script block's code alone, with no place in the file, so the block is the one
 * whose code it is. A file with only a `<script setup>` block holds no other. In a file with both,
 * code that is neither block's, as the file changes under an editor, is taken as plain.
 */
export function inSetupBlock(file: string, code: string) {
  const { script, scriptSetup } = descriptorOf(file);
  if (scriptSetup === null) {
    return false;
  }
  return script === null || codeOf(scriptSetup) === code;
}
