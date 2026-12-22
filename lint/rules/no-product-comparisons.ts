import { defineRule } from 'vite-plus/lint/plugins';
import type { Context, Ranged, Visitor } from 'vite-plus/lint/plugins';
import { addedTo } from './added-to.ts';
import { commentTexts } from './comment-texts.ts';
import { productComparison } from './product-comparison.ts';
import { ruleUrl } from '../rule-url.ts';

/** Reports each string, comment and TSDoc block that compares the code with a brand. */
function checkText(context: Context): Visitor {
  const comparisons = addedTo([], context.options[0]).map((brand) => ({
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
