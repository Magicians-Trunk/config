import { defineRule } from 'vite-plus/lint/plugins';
import type { Context, Ranged, Visitor } from 'vite-plus/lint/plugins';
import { addedTo } from './added-to.ts';
import { productComparison } from './product-comparison.ts';
import { ruleUrl } from '../rule-url.ts';

/** A block comment's text without the `*` at the start of each line, so wrapped words join. */
function unstarred(text: string): string {
  return text.replaceAll(/^\s*\*/gm, '');
}

/** The space between two comments on consecutive lines. */
const NEXT_LINE = /^[ \t]*\r?\n[ \t]*$/;

/** An Oxlint or ESLint directive comment, such as `oxlint-disable-next-line`. */
const DIRECTIVE = /^\s*(?:oxlint|eslint)-(?:disable|enable)/;

/** A comment as the rule reads it: its first node, and its text. */
interface CommentText {
  node: Ranged;
  text: string;
}

/**
 * Each comment's text, with the `*` of a block comment's lines taken out. Each run of line comments
 * on consecutive lines joins into one, so that a comparison wrapped across them is read whole. A
 * joined run is reported on its first comment. An Oxlint or ESLint directive is left out, since the
 * rule does not read its text. A disable comment above a run covers the line that the run is
 * reported on.
 */
function commentTexts(context: Context): CommentText[] {
  const texts: CommentText[] = [];
  // The run of line comments that the next line comment may join, and where it ends.
  let open: { entry: CommentText; end: number } | undefined;
  for (const comment of context.sourceCode.getAllComments()) {
    if (DIRECTIVE.test(comment.value)) {
      // The rule reads no directive, so a disable comment's reason may say how the brand behaves.
      // It covers the line under it, so it never starts or joins a run either.
      open = undefined;
    } else if (comment.type === 'Block') {
      texts.push({ node: comment, text: unstarred(comment.value) });
      open = undefined;
    } else if (open && NEXT_LINE.test(context.sourceCode.text.slice(open.end, comment.range[0]))) {
      open.entry.text += `\n${comment.value}`;
      open.end = comment.range[1];
    } else {
      const entry = { node: comment, text: comment.value };
      texts.push(entry);
      open = { entry, end: comment.range[1] };
    }
  }
  return texts;
}

/** Reports each string, comment and TSDoc block that compares the code with a brand. */
function checkText(context: Context): Visitor {
  const comparisons = addedTo([], context).map((brand) => ({
    brand,
    pattern: productComparison(brand),
  }));
  const check = (node: Ranged, text: string) => {
    const found = comparisons.find(({ pattern }) => pattern.test(text));
    if (found) {
      context.report({ node, messageId: 'comparison', data: { brand: found.brand } });
    }
  };
  return {
    Program() {
      for (const { node, text } of commentTexts(context)) {
        check(node, text);
      }
    },
    Literal(node) {
      if (typeof node.value === 'string') {
        check(node, node.value);
      }
    },
    TemplateElement(node) {
      check(node, node.value.cooked ?? node.value.raw);
    },
  };
}

/**
 * Code says what it does, and never compares itself with another product (Natural Language Writing
 * Standards, No comparisons). So no string, comment or TSDoc block matches
 * {@link productComparison} for a brand that the rule's option names, as in
 * `['error', ['Scrivener', 'VS Code']]`. With no brand named, the rule reports nothing. Code may
 * still name a brand's own files, settings and projects. Tests and live checks quote a comparison
 * to show that it is caught. `lint` turns the rule off in them where `rules` turns it on. An
 * override that turns it on leaves them out with `excludeFiles: [...TEST_FILES, ...LIVE_CHECK_FILES]`. An `oxlint-disable` comment
 * allows a comparison that the code needs, such as "matches VS Code's default, since we have
 * none".
 *
 * @example
 * Fails:
 * ```ts
 * const help = 'Folders work as in Scrivener.';
 * ```
 * Passes:
 * ```ts
 * const help = 'Waits until Scrivener closes the project.';
 * ```
 */
export const noProductComparisons = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow a string or comment that compares the code with another product',
      url: ruleUrl('no-product-comparisons'),
    },
    schema: [{ type: 'array', items: { type: 'string' }, uniqueItems: true }],
    messages: {
      comparison:
        'Say what the code does, with no comparison to {{brand}}. A comparison the code needs takes an oxlint-disable comment with its reason.',
    },
  },
  create: checkText,
});
