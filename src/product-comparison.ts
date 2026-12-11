/** The brands that every project checks for comparisons. A project's lint config adds its own. */
export const DEFAULT_PRODUCTS: readonly string[] = ['Scrivener', 'VS Code'];

/** A brand name as a pattern: its special characters escaped, and any run of spaces in it as one. */
function brandPattern(brand: string): string {
  return brand
    .trim()
    .split(/\s+/)
    .map((word) => word.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`))
    .join(String.raw`\s+`);
}

/**
 * Words that define the code by a brand: "like VS Code", "unlike Scrivener", "than Scrivener",
 * "matches VS Code's", "similar to Scrivener", "a Scrivener-like outline", "as in VS Code", "as
 * does Scrivener", "the same way VS Code does", "the way Scrivener writes it", "the way VS Code
 * would", "as Scrivener's Compile saves the settings", "as Scrivener writes it", also at the start
 * of a sentence, "as VS Code would", and "as Scrivener does" or "as VS Code." with a mark or the
 * text's end, also after a name. A plain statement about the brand does not match, such as "Waits
 * until Scrivener closes the project.", "Scrivener does not lock the file.", "As Scrivener does not
 * lock the file, it reads it.", "Opens the file as Scrivener if it is installed." or "Editors such
 * as VS Code open the folder."
 */
export function productComparison(brand: string): RegExp {
  const brandName = brandPattern(brand);
  // A brand can end in a mark, such as C++, after which `\b` finds no word boundary.
  const name = String.raw`${brandName}(?!\w)`;
  // "such as" gives an example, so no "as" form counts after "such".
  const as = String.raw`(?<!\bsuch\s+)\bas\s+`;
  // Does or did, unless "not" and a further word follow, as in a cause; and doesn't or didn't,
  // unless a further word follows.
  const doesOrDid = String.raw`(?:does|did)\b(?!\s+not\s+\w)|(?:doesn|didn)['’]t(?!\s*\w)`;
  // Would, and wouldn't unless a further word follows.
  const would = String.raw`would\b|wouldn['’]t(?!\s*\w)`;
  // A verb with it or them, as in "writes it". A conjunction before it ends the form, as in "if it".
  const conjunction = String.raw`(?:if|when|so|and|or|but|since|while|because|until|unless|once|before|after)\b`;
  const verbIt = String.raw`(?!${conjunction})\w+\s+(?:it|them)\b`;
  // After "as <brand>": does or did; would; a verb with it or them, also at the start of a sentence;
  // or a mark or the end of the text, also after a name.
  const asBrandEnds = String.raw`(?=\s+(?:${doesOrDid}|${would}|${verbIt})|\s*(?:[.,;:!?)]|$))`;
  return new RegExp(
    [
      String.raw`\b(?:like|unlike|than|match(?:es|ed|ing)?|similar\s+to)\s+${name}`,
      String.raw`(?<!\w)${brandName}-like\b`,
      String.raw`${as}(?:in|does|did)\s+${name}`,
      String.raw`${as}${name}['’]s\b`,
      String.raw`${as}${name}${asBrandEnds}`,
      String.raw`\bthe\s+(?:same\s+)?way\s+${name}\s+(?:${doesOrDid}|${would}|${verbIt})`,
    ].join('|'),
    'i',
  );
}

/**
 * A comparison with any brand of {@link DEFAULT_PRODUCTS}, for the help test of scriv-tools. It and
 * the `magicians/no-product-comparisons` lint rule both build their patterns with
 * {@link productComparison}, so help, output and code follow one rule.
 */
export const PRODUCT_COMPARISON = new RegExp(
  DEFAULT_PRODUCTS.map((brand) => productComparison(brand).source).join('|'),
  'i',
);
