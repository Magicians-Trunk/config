/** A brand name as a pattern: its special characters escaped, and any run of spaces in it as one. */
function brandPattern(brand: string): string {
  return brand
    .trim()
    .split(/\s+/)
    .map((word) => word.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`))
    .join(String.raw`\s+`);
}

/**
 * Words that define the code by a brand. These match:
 *
 * - "like VS Code", "unlike Scrivener", "than Scrivener", "matches VS Code's" and "similar to
 *   Scrivener".
 * - "a Scrivener-like outline", "as in VS Code" and "as does Scrivener".
 * - "the same way VS Code does", "the way Scrivener writes it" and "the way VS Code would".
 * - "as Scrivener's Compile saves the settings" and "as Scrivener writes it", also at the start of
 *   a sentence.
 * - "as VS Code shows one", and ", as Scrivener makes a copy" or ", as Scrivener adds an item"
 *   after a mark.
 * - "as VS Code would", and "as Scrivener does" or "as VS Code." with a mark or the text's end,
 *   also after a name.
 * - "as Scrivener also does", "as Scrivener for Windows does" and "as it does in Scrivener".
 * - "by VS Code's names", "by Scrivener's word" and "by VS Code's terms".
 * - "Scrivener's Edit > Move moves text the same way." and "Scrivener does the same:", where the
 *   brand or what it owns starts the sentence.
 * - "the same way Scrivener's Edit > Move does", after what the brand owns too.
 * - "the Replace field VS Code's search shows", where what the brand owns shows the code's own
 *   field, button, menu, panel, bar, tab, list, dialog, box or view.
 *
 * A plain statement about the brand does not match. Examples are "Waits until Scrivener closes the
 * project.", "Scrivener does not lock the file." and "As Scrivener does not lock the file, it reads
 * it.". "Opens the file as Scrivener if it is installed." and "Editors such as VS Code open the
 * folder." do not match either. Nor do "Opens the project as Scrivener in a new window.", "Reloads
 * the binder as Scrivener saves a new version." and "Reads the title Scrivener's binder shows.".
 * After a mark, "as" with a verb and a or an still matches when it gives a cause, as in "Waits, as
 * Scrivener holds a lock on the file.". Such a sentence says "since" or "while" instead.
 */
export function productComparison(brand: string): RegExp {
  const brandName = brandPattern(brand);
  // A brand can end in a mark, such as C++, after which `\b` finds no word boundary.
  const name = String.raw`${brandName}(?!\w)`;
  // What the brand owns, as in "Scrivener's".
  const owns = String.raw`${name}['’]s\b`;
  // "such as" gives an example, so no "as" form counts after "such".
  const as = String.raw`(?<!\bsuch\s+)\bas\s+`;
  // Does or did, unless "not" and a further word follow, as in a cause. Doesn't or didn't, unless a
  // further word follows.
  const doesOrDid = String.raw`(?:does|did)\b(?!\s+not\s+\w)|(?:doesn|didn)['’]t(?!\s*\w)`;
  // Would, and wouldn't unless a further word follows.
  const would = String.raw`would\b|wouldn['’]t(?!\s*\w)`;
  // A verb with it, them or one, as in "writes it" or "shows one". A conjunction or a preposition
  // before it ends the form, as in "if it" or "for one".
  const conjunction = String.raw`(?:if|when|so|and|or|but|since|while|because|until|unless|once|before|after)\b`;
  const preposition = String.raw`(?:for|in|with|on|at|to|from|into|by|of)\b`;
  const verb = String.raw`(?!${conjunction}|${preposition})\w+\s+`;
  const verbIt = String.raw`${verb}(?:it|them|one)\b`;
  // What follows "as <brand>". It is does or did, would, or a verb with it, them or one, also at
  // the start of a sentence. It can also be a mark or the end of the text, also after a name.
  const asBrandEnds = String.raw`(?=\s+(?:${doesOrDid}|${would}|${verbIt})|\s*(?:[.,;:!?)]|$))`;
  // "as <brand>" with a verb and a or an. Without a mark before it, "as" can mean while or because,
  // as in "Reloads the binder as Scrivener saves a new version."
  const afterMark = String.raw`[,;:(—–]\s*as\s+`;
  // One or two words between the brand and does or did, as in "also" or "for Windows". A
  // conjunction ends the form, as in "if it does".
  const between = String.raw`(?:\s+(?!${conjunction})\w+){1,2}`;
  // The start of the text or of a sentence, where the brand is the subject.
  const sentenceStart = String.raw`(?:^\s*|[.!?]\s+)`;
  // The rest of the clause, which stops at a mark.
  const clause = String.raw`[^.,;!?]*?`;
  // Words that name the code's own part, such as "the Replace field".
  const part = String.raw`(?:field|button|menu|panel|bar|tab|list|dialog|box|view)s?`;
  // "the same way" or "does the same" before a mark or the text's end.
  const theSame = String.raw`\b(?:the\s+same\s+way|(?:does|did|do)\s+the\s+same)(?=\s*(?:[.,;:!?)]|$))`;
  return new RegExp(
    [
      String.raw`\b(?:like|unlike|than|match(?:es|ed|ing)?|similar\s+to)\s+${name}`,
      String.raw`(?<!\w)${brandName}-like\b`,
      String.raw`${as}(?:in|does|did)\s+${name}`,
      String.raw`${as}${owns}`,
      String.raw`${as}${name}${asBrandEnds}`,
      String.raw`${afterMark}${name}\s+${verb}an?\b`,
      String.raw`${as}${name}${between}\s+(?:${doesOrDid})`,
      String.raw`${as}(?:\w+\s+){1,2}(?:does|do|did)\s+in\s+${name}`,
      String.raw`\bby\s+${owns}\s+(?:names?|words?|terms?)\b`,
      String.raw`${sentenceStart}${name}(?:['’]s\b)?${clause}${theSame}`,
      String.raw`\bthe\s+(?:\w+\s+)?${part}\s+(?:that\s+)?${owns}\s+(?:\w+\s+){1,2}(?:shows|offers|gives|draws|displays)\b`,
      String.raw`\bthe\s+(?:same\s+)?way\s+${name}(?:['’]s(?:\s+\S+){1,3}?)?\s+(?:${doesOrDid}|${would}|${verbIt})`,
    ].join('|'),
    'i',
  );
}
