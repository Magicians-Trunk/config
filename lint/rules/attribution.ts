/** A day as ISO 8601 writes it, such as 2026-12-16. */
const DAY = String.raw`\d{4}-\d{2}-\d{2}`;

/** The verbs that make a decision. */
const DECIDED = String.raw`(?:ruled|decided|chose|agreed|settled)`;

/** The words that name a decision. */
const DECISION = String.raw`(?:ruling|decision)`;

// oxlint-disable-next-line magicians/no-attributions -- the examples quote what the pattern matches
/**
 * Words that credit a decision to a person or a day. These match:
 *
 * - "(owner, 2026-12-16)" and "(the owner, 2026-12-16)", also when a comment wraps the line
 *   after "owner,".
 * - "the owner ruled", "as the owner decided" and "the owner chose".
 * - "the owner's ruling" and "the owner's word of 2026-12-17".
 * - "decided on 2026-12-15" and "a ruling of 2026-12-15", whoever made it.
 *
 * The word owner in its own sense does not match, as in "a PROJECT's owners", "the owner's
 * approving review" and "the owner's word list". Nor does a day that the code works with, as in "The
 * day the owner accepted it, such as `2026-12-12`.".
 */
export const ATTRIBUTION = new RegExp(
  [
    String.raw`\bowner,?\s+${DAY}`,
    String.raw`\bowner\s+${DECIDED}\b`,
    String.raw`\bowner['’]s\s+${DECISION}\b`,
    String.raw`\bowner['’]s\s+word\s+(?:of|on)\s+${DAY}`,
    String.raw`\b(?:${DECIDED}|${DECISION})\s+(?:on|of|in)\s+${DAY}`,
  ].join('|'),
  'i',
);
