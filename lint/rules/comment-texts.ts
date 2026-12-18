import type { Context, Ranged } from 'vite-plus/lint/plugins';

/** A block comment's text without the `*` at the start of each line, so wrapped words join. */
function unstarred(text: string): string {
  return text.replaceAll(/^\s*\*/gm, '');
}

/** The space between two comments on consecutive lines. */
const NEXT_LINE = /^[ \t]*\r?\n[ \t]*$/;

/** An Oxlint or ESLint directive comment, such as `oxlint-disable-next-line`. */
const DIRECTIVE = /^\s*(?:oxlint|eslint)-(?:disable|enable)/;

/** A comment as a rule reads it: its first node, and its text. */
export interface CommentText {
  node: Ranged;
  text: string;
}

/**
 * Each comment's text, with the `*` of a block comment's lines taken out. Each run of line comments
 * on consecutive lines joins into one, so that words wrapped across them are read whole. A joined
 * run is reported on its first comment. An Oxlint or ESLint directive is left out, since a rule does
 * not read its text. A disable comment above a run covers the line that the run is reported on.
 */
export function commentTexts(context: Context): CommentText[] {
  const texts: CommentText[] = [];
  // The run of line comments that the next line comment may join, and where it ends.
  let open: { entry: CommentText; end: number } | undefined;
  for (const comment of context.sourceCode.getAllComments()) {
    if (DIRECTIVE.test(comment.value)) {
      // A rule reads no directive, so a disable comment's reason may hold what the rule reports.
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
