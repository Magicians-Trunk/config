import { defineRule } from 'vite-plus/lint/plugins';
import type { Context, Visitor } from 'vite-plus/lint/plugins';
import { ATTRIBUTION } from './attribution.ts';
import { commentTexts } from './comment-texts.ts';
import { ruleUrl } from '../rule-url.ts';

/** Reports each comment and TSDoc block that credits a decision to a person or a day. */
function checkComments(context: Context): Visitor {
  return {
    Program() {
      for (const { node, text } of commentTexts(context)) {
        if (ATTRIBUTION.test(text)) {
          context.report({ node, messageId: 'attribution' });
        }
      }
    },
  };
}

// oxlint-disable-next-line magicians/no-attributions -- the example quotes a comment that the rule reports
/**
 * A comment says what its code does (Natural Language Writing Standards, Comments say what their
 * code does). So no comment or TSDoc block matches {@link ATTRIBUTION}: it names no decision, no one
 * who made it and no day it was made. A string is left alone, since the code may show or test such
 * words. The word owner in its own sense passes, and so does a day that the code works with.
 *
 * @example
 * Fails:
 * ```ts
 * // The list keeps the order of the buttons (owner, 2026-12-10).
 * const choices = ['open', 'copy'];
 * ```
 * Passes:
 * ```ts
 * // The list keeps the order of the buttons.
 * const choices = ['open', 'copy'];
 * ```
 */
export const noAttributions = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow a comment that credits a decision to a person or a day',
      url: ruleUrl('no-attributions'),
    },
    schema: [],
    messages: {
      attribution:
        'Say what the code does. A comment names no decision, no one who made it and no day it was made.',
    },
  },
  create: checkComments,
});
