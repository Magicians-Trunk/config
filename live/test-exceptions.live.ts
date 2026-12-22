/**
 * The test and live-check exceptions of `lint`, with the real Oxlint. Each sample in a test or a
 * live check breaks a rule that `lint` turns off there, and must get no finding. The same code
 * outside the globs must get a finding from each rule.
 */
import { rmSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { folderOf, linted } from './live-tools.ts';

/** Imports of a Nuxt app's own server, and of the `shared/` beside it by a relative path. */
const APP_IMPORTS =
  "import { router } from '../server/router.ts';\nimport { info } from '../shared/contract.ts';\n\nexport const both = [router, info];\n";

/** A callback with a block body passed inline, and a menu item with a sublabel. */
const INLINE =
  "export const shown = [1].map((each) => {\n  const twice = each * each;\n  return twice;\n});\n\nexport const item = { label: 'Start', sublabel: 'Why' };\n";

/** A test with a raised timeout. */
const RAISED =
  "import { it } from 'vite-plus/test';\n\nit('installs', () => {}, { timeout: 600_000 });\n";

/** Each sample file, and the rules of the `magicians` plugin that must report it. */
const SAMPLES: Record<string, { code: string; rules: string[] }> = {
  'services/notes/app/app.test.ts': { code: APP_IMPORTS, rules: [] },
  'services/notes/app/app.ts': {
    code: APP_IMPORTS,
    rules: ['magicians(no-app-server-imports)', 'magicians(shared-through-alias)'],
  },
  'menu.test.ts': { code: INLINE, rules: [] },
  'menu.ts': {
    code: INLINE,
    rules: ['magicians(no-inline-block-callbacks)', 'magicians(no-inline-reasons)'],
  },
  'cluster.live.ts': { code: RAISED, rules: [] },
  'cluster.test.ts': { code: RAISED, rules: ['magicians(no-raised-timeouts)'] },
};

/** The rules of the `magicians` plugin that report each sample, once each, in order. */
function reportedRules(folder: string): Record<string, string[]> {
  const files = Object.keys(SAMPLES);
  const found: Record<string, Set<string>> = Object.fromEntries(
    files.map((file) => [file, new Set<string>()]),
  );
  for (const each of linted(folder, files)) {
    if (each.code.startsWith('magicians(')) {
      found[each.filename]?.add(each.code);
    }
  }
  return Object.fromEntries(files.map((file) => [file, [...found[file]!].toSorted()]));
}

describe("lint's test and live-check exceptions", () => {
  let folder: string | undefined;
  let rules: Record<string, string[]>;
  beforeAll(() => {
    const files = Object.fromEntries(
      Object.entries(SAMPLES).map(([name, { code }]) => [name, code]),
    );
    folder = folderOf('test-exceptions-live-', files);
    rules = reportedRules(folder);
  });
  afterAll(() => {
    if (folder !== undefined) {
      rmSync(folder, { recursive: true });
    }
  });

  it.each(Object.entries(SAMPLES))('%s', (file, sample) => {
    expect(rules[file]).toEqual(sample.rules);
  });
});
