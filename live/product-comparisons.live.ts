/**
 * The `magicians/no-product-comparisons` rule with the real Oxlint, which alone applies its disable
 * comments: RuleTester runs a rule with none of them. A comparison with no disable comment is
 * reported. `oxlint-disable-next-line` allows the one place under it, and the same comparison on
 * the next line is still reported. It allows a TSDoc block under it too, with the comparison on a
 * later line of the block. It allows a run of line comments under it. `oxlint-disable` at the top allows
 * a whole file. `lint` turns the rule off in a test, which may quote a comparison.
 */
import { rmSync } from 'node:fs';
import type { AllowWarnDeny } from 'vite-plus/lint';
import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { folderOf, linted } from './live-tools.ts';

/** The rule, as a project's lint config names it. */
const RULE = 'magicians/no-product-comparisons';
/** The rule, as Oxlint's JSON output names it. */
const REPORTED_AS = 'magicians(no-product-comparisons)';

/** The rule's setting, with the brands that it checks for. */
const SETTING: [AllowWarnDeny, string[]] = ['error', ['Scrivener', 'VS Code']];

/** A string that compares the code with VS Code. */
const COMPARISON = "export const help = 'Matches the default, as VS Code does.';";

/** Each sample file, and the lines of it that the rule must report. */
const SAMPLES: Record<string, { code: string; lines: number[] }> = {
  'reported.ts': { code: `${COMPARISON}\n`, lines: [1] },
  'one-place.ts': {
    code: [
      `// oxlint-disable-next-line ${RULE} -- there is no default of our own`,
      COMPARISON,
      COMPARISON.replace('help', 'other'),
      '',
    ].join('\n'),
    lines: [3],
  },
  // scriv-tools' form: the comment above a TSDoc block, whose comparison is on a later line. Oxlint
  // reports the block from its first line.
  'tsdoc-block.ts': {
    code: [
      `// oxlint-disable-next-line ${RULE} -- the outline folds where the editor folds it`,
      '/**',
      ' * Folds each block of the outline.',
      ' * It folds them like VS Code.',
      ' */',
      'export function fold(): void {}',
      '/**',
      ' * Unfolds each block of the outline.',
      ' * It unfolds them like VS Code.',
      ' */',
      'export function unfold(): void {}',
      '',
    ].join('\n'),
    lines: [7],
  },
  // A disable comment above a comparison in a run of line comments covers the run, which is
  // reported on its first line.
  'line-comment.ts': {
    code: [
      `// oxlint-disable-next-line ${RULE} -- the format is the spec`,
      '// Saves the text as',
      "// Scrivener's RTF.",
      'export const rtf = 1;',
      '// Reads the text as',
      "// Scrivener's RTF.",
      'export const read = 1;',
      '',
    ].join('\n'),
    lines: [5],
  },
  'whole-file.ts': {
    code: [
      `/* oxlint-disable ${RULE} -- the file follows the default that it names */`,
      COMPARISON,
      COMPARISON.replace('help', 'other'),
      '',
    ].join('\n'),
    lines: [],
  },
  'quoted.test.ts': { code: `${COMPARISON}\n`, lines: [] },
};

/**
 * The lines that the rule reports in each sample, with the repository's `lint` config and the rule
 * turned on for its brands.
 */
function reportedLines(folder: string): Record<string, number[]> {
  const files = Object.keys(SAMPLES);
  const lines: Record<string, number[]> = Object.fromEntries(files.map((file) => [file, []]));
  for (const each of linted(folder, files, { [RULE]: SETTING })) {
    if (each.code === REPORTED_AS) {
      lines[each.filename]?.push(...each.labels.map((label) => label.span.line));
    }
  }
  return lines;
}

describe('Oxlint applies its disable comments to magicians/no-product-comparisons', () => {
  let folder: string | undefined;
  let lines: Record<string, number[]>;
  beforeAll(() => {
    const files = Object.fromEntries(
      Object.entries(SAMPLES).map(([name, { code }]) => [name, code]),
    );
    folder = folderOf('product-comparisons-live-', files);
    lines = reportedLines(folder);
  });
  afterAll(() => {
    if (folder !== undefined) {
      rmSync(folder, { recursive: true });
    }
  });

  it.each(Object.entries(SAMPLES))('%s', (file, sample) => {
    expect(lines[file]).toEqual(sample.lines);
  });
});
