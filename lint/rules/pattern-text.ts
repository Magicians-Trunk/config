/** Text as a pattern that matches it alone: each character that a pattern reads is escaped. */
export const patternText = (text: string): string =>
  text.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
