import { defineRule } from 'vite-plus/lint/plugins';
import type { Context, Ranged, Visitor } from 'vite-plus/lint/plugins';
import { addedTo } from './added-to.ts';
import { patternText } from './pattern-text.ts';
import { ruleUrl } from '../rule-url.ts';

/** What stands for a value in a template literal, whose text the rule can't read. */
const VALUE = 'x';

/** A file's name in text, alone or at the end of a path, where `*` is any part of the name. */
function namePattern(name: string): RegExp {
  const parts = name.split('*').map(patternText);
  return new RegExp(String.raw`(?<![\w.-])${parts.join(String.raw`[^\s/]*`)}(?!\w)`);
}

/** Reports each string that holds the name of a file that the option gives. */
function checkFileNames(context: Context): Visitor {
  const files = addedTo([], context.options[0]).map((name) => ({
    name,
    pattern: namePattern(name),
  }));
  const check = (node: Ranged, text: string) => {
    const found = files.find(({ pattern }) => pattern.test(text));
    if (found) {
      context.report({ node, messageId: 'fileName', data: { name: found.name } });
    }
  };
  return {
    Literal(node) {
      if (typeof node.value === 'string') {
        check(node, node.value);
      }
    },
    TemplateLiteral(node) {
      check(node, node.quasis.map((quasi) => quasi.value.raw).join(VALUE));
    },
  };
}

/**
 * Refuses a string that names a file which another package keeps, so that the code reads and writes
 * the file through that package. The rule's option gives the names, where `*` is any part of a name,
 * as in `['error', ['acme.*.json']]`. The rule reads strings and template literals, and no comment.
 * With no name given, it reports nothing.
 *
 * @example
 * Fails, where the option gives `acme.*.json`:
 * ```ts
 * const styles = await readFile(`${folder}/acme.styles.json`);
 * ```
 * Passes:
 * ```ts
 * const styles = await readStyles(folder);
 * ```
 */
export const noFileNamesAsText = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow a string that names a file which another package keeps',
      url: ruleUrl('no-file-names-as-text'),
    },
    schema: [{ type: 'array', items: { type: 'string' }, uniqueItems: true }],
    messages: {
      fileName:
        'Read and write {{name}} through the package that keeps it, with no name of the file here.',
    },
  },
  create: checkFileNames,
});
