/**
 * The TypeScript Language Idioms page (docs/standards/language-idioms/typescript.md), with the real
 * tools. For each idiom that a rule keeps, a small sample breaks it, and the rule must report it:
 * Oxlint with `lint`, Oxfmt with `fmt`, or the slop check with `.aislop/config.yml`. A file that
 * keeps every idiom, in each form the page allows, must get no finding. The rules of the
 * `magicians` plugin have tests of their own, but Oxlint's and aislop's rules run only in their own
 * tools, so only this check shows that the config turns each one on. No test reads it (see
 * `live-checks.config.ts` at the root of the repository).
 */
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { fmt } from '../fmt.ts';
import { folderOf, jsonText, linted, PACKAGE, run } from './live-tools.ts';

/** A sample that breaks one idiom: its files, and the rules that must report them. */
interface Sample {
  idiom: string;
  files: Record<string, string>;
  rules: string[];
}

/** One finding, as the check reads it from a tool's JSON: the file, and the rule that reported it. */
interface Finding {
  file: string;
  rule: string;
}

/** The repository's slop check config. */
const SLOP_CONFIG = join(PACKAGE, '..', '..', '..', '.aislop', 'config.yml');
/** The file that the check writes Oxfmt's config to, in a sample's folder. */
const FMT_CONFIG_FILE = 'oxfmtrc.json';

/** A cast through `unknown`, which both Oxlint and the slop check report. */
const AS_UNKNOWN =
  '/** The text as a size. */\nexport function sizeOf(text: string): number {\n  return text as unknown as number;\n}\n';

/**
 * Files that keep every idiom, in the forms the page allows: an inline callback of one expression,
 * a closure that captures a value for each call, a module-level arrow of one expression, an arrow
 * whose const carries a type, a double-quoted string that holds a single quote, numbers in a
 * module-level const's value, and an entry file that names each export.
 */
const KEPT = {
  'kept.ts': [
    '/** A name that a sample imports. */',
    'export interface Kept {',
    '  name: string;',
    '}',
    '',
    '/** The name that a sample imports. */',
    "export const kept: Kept = { name: 'kept' };",
    '',
    '/** A word that holds a single quote. */',
    'export const contraction = "isn\'t";',
    '',
    '/** The largest size, in bytes: a module-level const names the numbers in its value. */',
    'export const LARGEST = 48 * 1024;',
    '',
    '/** Each name, doubled. */',
    'export function doubled(names: string[]): string[] {',
    '  return names.map((name) => name + name);',
    '}',
    '',
    '/** Each name, with a count of the names said before it. */',
    'export function counted(names: string[]): string[] {',
    '  let said = 0;',
    '  return names.map((name) => {',
    '    said += 1;',
    '    return `${name} ${said}`;',
    '  });',
    '}',
    '',
    '/** A name, said twice. */',
    'export const twice = (name: string): string => name + name;',
    '',
    '/** A function that turns a name into another. */',
    'export type Naming = (name: string) => string;',
    '',
    '/** A name, said aloud. */',
    'export const loud: Naming = (name) => {',
    '  const shouted = name.toUpperCase();',
    '  return shouted;',
    '};',
    '',
  ].join('\n'),
  'entry.ts': "export { kept } from './kept.ts';\nexport type { Kept } from './kept.ts';\n",
};

/**
 * The files that keep every idiom, with a Nuxt `#` import, which only lint reads: the slop check
 * knows the imports of a Nuxt app only in one. A docblock may use TSDoc's own tags, such as
 * `@remarks` and `@typeParam`, which JSDoc does not know.
 */
const LINT_KEPT = {
  ...KEPT,
  'tsdoc.ts': [
    '/**',
    ' * The first of some values.',
    ' *',
    ' * @remarks It reads no further than the first.',
    ' * @typeParam Value - The type of each value.',
    ' * @param values - The values.',
    ' * @returns The first value, or nothing when there is none.',
    ' */',
    'export function first<Value>(values: Value[]): Value | undefined {',
    '  return values[0];',
    '}',
    '',
  ].join('\n'),
  'nuxt.ts':
    "import { useHead } from '#imports';\n\n/** The page title, set. */\nexport function titled(title: string): void {\n  useHead({ title });\n}\n",
};

/** The samples that Oxlint reports, with the repository's `lint` config. */
const LINT_SAMPLES: Sample[] = [
  {
    idiom: 'Everything is typed',
    files: {
      'untyped.ts':
        '/** The text, parsed. */\nexport function parsed(text: string): any {\n  return JSON.parse(text);\n}\n',
    },
    rules: ['typescript(no-explicit-any)'],
  },
  {
    idiom: 'No `as any`',
    files: {
      'as-any.ts':
        '/** The text as a size. */\nexport function sizeOf(text: string): number {\n  return text as any;\n}\n',
    },
    rules: ['typescript(no-explicit-any)', 'typescript(no-unsafe-type-assertion)'],
  },
  {
    idiom: 'No `as unknown as`',
    files: { 'as-unknown.ts': AS_UNKNOWN },
    rules: ['typescript(no-unsafe-type-assertion)'],
  },
  {
    idiom: 'Avoids Barrel Exports',
    files: { 'barrel.ts': "export * from './kept.ts';\n" },
    rules: ['oxc(no-barrel-file)'],
  },
  {
    idiom: 'Type imports are separate from regular imports',
    files: {
      'inline-type.ts':
        "import { type Kept } from './kept.ts';\n\n/** The kept name. */\nexport function nameOf(kept: Kept): string {\n  return kept.name;\n}\n",
    },
    rules: ['import(consistent-type-specifier-style)'],
  },
  {
    idiom: 'Each type import says it is a type import',
    files: {
      'value-type.ts':
        "import { Kept } from './kept.ts';\n\n/** The kept name. */\nexport function nameOf(kept: Kept): string {\n  return kept.name;\n}\n",
    },
    rules: ['typescript(consistent-type-imports)'],
  },
  {
    idiom: 'Internal imports by relative path, with no `~` alias',
    files: { 'tilde-alias.ts': "export { kept } from '~/kept.ts';\n" },
    rules: ['eslint(no-restricted-imports)'],
  },
  {
    idiom: 'Internal imports by relative path, with no `#` alias but Nuxt’s own',
    files: { 'hash-alias.ts': "export { kept } from '#kept';\n" },
    rules: ['eslint(no-restricted-imports)'],
  },
  {
    idiom: 'Relative imports use the `.ts` extension',
    files: { 'no-extension.ts': "export { kept } from './kept';\n" },
    rules: ['import(extensions)'],
  },
  {
    idiom: 'No inline callbacks with block bodies',
    files: {
      'inline-callback.ts':
        '/** Each name, said aloud. */\nexport function shout(names: string[]): void {\n  names.forEach((name) => {\n    const loud = name.toUpperCase();\n    console.warn(loud);\n  });\n}\n',
    },
    rules: ['magicians(no-inline-block-callbacks)'],
  },
  {
    idiom: 'No nested function definitions',
    files: {
      'nested.ts':
        '/** The sum of the prices. */\nexport function total(prices: number[]): number {\n  function add(sum: number, price: number) {\n    return sum + price;\n  }\n  return prices.reduce(add, 0);\n}\n',
    },
    rules: ['unicorn(consistent-function-scoping)'],
  },
  {
    idiom: 'Named function declarations, not const arrow functions',
    files: {
      'const-arrow.ts':
        '/** The sum of the prices. */\nexport const total = (prices: number[]): number => {\n  const sum = prices.reduce((all, price) => all + price, 0);\n  return sum;\n};\n',
    },
    rules: ['magicians(no-block-arrow-consts)'],
  },
  {
    idiom: 'Numbers that carry meaning are named constants',
    files: {
      'unnamed-number.ts':
        '/** A size in bytes, in blocks. */\nexport function blocks(bytes: number): number {\n  return Math.ceil(bytes / 4096);\n}\n',
    },
    rules: ['magicians(no-magic-numbers)'],
  },
  {
    idiom: 'Braces always',
    files: {
      'unbraced.ts':
        '/** The sign of a number. */\nexport function sign(n: number): number {\n  if (n < 0) return -1;\n  return 1;\n}\n',
    },
    rules: ['eslint(curly)'],
  },
  {
    idiom: 'Proper docblocks: a generator says what it yields',
    files: {
      'no-yields.ts':
        '/** Each name. */\nexport function* each(names: string[]): Generator<string> {\n  yield* names;\n}\n',
    },
    rules: ['jsdoc(require-yields)'],
  },
  {
    idiom: 'Proper docblocks: no tag that JSDoc does not know',
    files: {
      'unknown-tag.ts': '/**\n * A name.\n *\n * @nme The name.\n */\nexport const name = 1;\n',
    },
    rules: ['jsdoc(check-tag-names)'],
  },
  {
    idiom: 'Proper docblocks: `@implements` only on a class',
    files: {
      'implements.ts':
        "/**\n * A name.\n *\n * @implements {Named}\n */\nexport function named(): string {\n  return 'Ada';\n}\n",
    },
    rules: ['jsdoc(implements-on-classes)'],
  },
  {
    idiom: 'Proper docblocks: no default in a `@param`',
    files: {
      'param-default.ts':
        "/**\n * A greeting.\n *\n * @param [name=Ada] The name to greet.\n */\nexport function greeting(name = 'Ada'): string {\n  return name;\n}\n",
    },
    rules: ['jsdoc(no-defaults)'],
  },
  {
    idiom: 'Proper docblocks: an object `@typedef` names its properties',
    files: {
      'no-property.ts':
        '/**\n * A size.\n *\n * @typedef {object} Size\n */\nexport const size = 1;\n',
    },
    rules: ['jsdoc(require-property)'],
  },
  {
    idiom: 'Proper docblocks: each `@property` has a description',
    files: {
      'property-description.ts': [
        '/**',
        ' * A size.',
        ' *',
        ' * @typedef {object} Size',
        ' * @property {string} name',
        ' */',
        'export const size = 1;',
        '',
      ].join('\n'),
    },
    rules: ['jsdoc(require-property-description)'],
  },
  {
    idiom: 'Proper docblocks: each `@property` has a name',
    files: {
      'property-name.ts': [
        '/**',
        ' * A size.',
        ' *',
        ' * @typedef {object} Size',
        ' * @property {string}',
        ' */',
        'export const size = 1;',
        '',
      ].join('\n'),
    },
    // A `@property` with no name has no description either: its first word would be the name.
    rules: ['jsdoc(require-property-description)', 'jsdoc(require-property-name)'],
  },
  {
    idiom: 'Proper docblocks: each `@property` has a type',
    files: {
      'property-type.ts': [
        '/**',
        ' * A size.',
        ' *',
        ' * @typedef {object} Size',
        ' * @property name The name.',
        ' */',
        'export const size = 1;',
        '',
      ].join('\n'),
    },
    rules: ['jsdoc(require-property-type)'],
  },
  {
    idiom: 'Proper docblocks: no `@property` named twice',
    files: {
      'property-twice.ts': [
        '/**',
        ' * A size.',
        ' *',
        ' * @typedef {object} Size',
        ' * @property {string} name The name.',
        ' * @property {string} name The name again.',
        ' */',
        'export const size = 1;',
        '',
      ].join('\n'),
    },
    rules: ['jsdoc(check-property-names)'],
  },
];

/** The sample that Oxfmt changes, with the repository's `fmt` config, and what it changes it to. */
const FMT_SAMPLE = {
  idiom: 'Single quotes',
  file: 'quoted.ts',
  code: 'export const name = "Ada";\n',
  formatted: "export const name = 'Ada';\n",
};

/** The samples that the slop check reports, with the repository's `.aislop/config.yml`. */
const SLOP_SAMPLES: Sample[] = [
  {
    idiom: 'Nothing redefines a type when one is available from an owning source',
    files: {
      'owned.ts':
        '/** A size. */\nexport interface Measure {\n  name: string;\n  size: number;\n}\n',
      'copied.ts':
        '/** A size. */\nexport interface Measure {\n  name: string;\n  size: number;\n}\n',
    },
    rules: ['ai-slop/duplicate-type-declaration'],
  },
  {
    idiom: 'No `as unknown as`',
    files: { 'as-unknown.ts': AS_UNKNOWN },
    rules: ['ai-slop/double-type-assertion'],
  },
  {
    idiom: 'Self-documenting naming',
    files: {
      'vague.ts':
        '/** The length of a name, and one. */\nexport function lengthOf(name: string): number {\n  const data2 = name.length;\n  return data2 + 1;\n}\n',
    },
    rules: ['ai-slop/generic-naming'],
  },
  {
    idiom: 'Human-readable documentation matters',
    files: {
      'narrated.ts': [
        '/** The length of a name, and one. */',
        'export function lengthOf(name: string): number {',
        '  // First, we get the length of the name.',
        '  // Then we add one to it.',
        '  // Finally, we return the result.',
        '  const length = name.length;',
        '  // Increment the length',
        '  return length + 1;',
        '}',
        '',
      ].join('\n'),
    },
    rules: ['ai-slop/narrative-comment', 'ai-slop/trivial-comment'],
  },
];

/** Every file of the samples given, and the files given that keep every idiom. */
function filesOf(samples: Sample[], kept: Record<string, string>): Record<string, string> {
  return Object.fromEntries([
    ...Object.entries(kept),
    ...samples.flatMap((sample) => Object.entries(sample.files)),
  ]);
}

/** The files given, as Oxfmt writes them in a folder with the repository's `fmt` config. */
function formatted(folder: string, files: string[]): Record<string, string> {
  writeFileSync(join(folder, FMT_CONFIG_FILE), JSON.stringify(fmt));
  run('vp', ['fmt', '-c', FMT_CONFIG_FILE, ...files], folder);
  return Object.fromEntries(files.map((file) => [file, readFileSync(join(folder, file), 'utf8')]));
}

/**
 * The slop check's findings in a folder, with the repository's `.aislop/config.yml`. The folder is
 * no git repository, and git looks for none above it, so aislop reads every file in it from disk.
 * Its baseline, `.aislop/ci-baseline.json`, is the folder's own, which does not exist, so it accepts
 * no finding.
 */
function slopChecked(folder: string): Finding[] {
  mkdirSync(join(folder, '.aislop'));
  copyFileSync(SLOP_CONFIG, join(folder, '.aislop', 'config.yml'));
  writeFileSync(join(folder, 'package.json'), JSON.stringify({ name: 'idioms', type: 'module' }));
  const env = { ...process.env, GIT_CEILING_DIRECTORIES: dirname(folder) };
  const output = run('vp', ['exec', 'aislop', 'ci', folder], PACKAGE, env);
  const { diagnostics }: { diagnostics: { filePath: string; rule: string }[] } = JSON.parse(
    jsonText(output),
  );
  return diagnostics.map((each) => ({ file: each.filePath, rule: each.rule }));
}

/** The rules that report the files given, once each, in order. */
function rulesOf(findings: Finding[], files: object): string[] {
  const rules = findings.filter((finding) => finding.file in files).map((finding) => finding.rule);
  return [...new Set(rules)].toSorted();
}

/** The folders that the check makes in TMPDIR, which it removes when it ends. */
const made: string[] = [];

/** A new folder in TMPDIR that holds the files given, which the check removes when it ends. */
function samplesFolder(files: Record<string, string>): string {
  const folder = folderOf('idioms-live-', files);
  made.push(folder);
  return folder;
}

afterAll(() => {
  for (const folder of made) {
    rmSync(folder, { recursive: true });
  }
});

describe('lint keeps the TypeScript idioms', () => {
  const files = filesOf(LINT_SAMPLES, LINT_KEPT);
  let findings: Finding[];
  beforeAll(() => {
    findings = linted(samplesFolder(files), Object.keys(files)).map((each) => ({
      file: each.filename,
      rule: each.code,
    }));
  });

  it.each(LINT_SAMPLES)('"$idiom"', (sample) => {
    expect(rulesOf(findings, sample.files)).toEqual(sample.rules.toSorted());
  });

  it('reports nothing in the files that keep every idiom', () => {
    expect(rulesOf(findings, LINT_KEPT)).toEqual([]);
  });
});

describe('format keeps the TypeScript idioms', () => {
  const files = { ...KEPT, [FMT_SAMPLE.file]: FMT_SAMPLE.code };
  let written: Record<string, string>;
  beforeAll(() => {
    written = formatted(samplesFolder(files), Object.keys(files));
  });

  it(`"${FMT_SAMPLE.idiom}"`, () => {
    expect(written[FMT_SAMPLE.file]).toBe(FMT_SAMPLE.formatted);
  });

  it('changes nothing in the files that keep every idiom', () => {
    expect(written).toEqual({ ...KEPT, [FMT_SAMPLE.file]: FMT_SAMPLE.formatted });
  });
});

describe('the slop check keeps the TypeScript idioms', () => {
  let findings: Finding[];
  beforeAll(() => {
    findings = slopChecked(samplesFolder(filesOf(SLOP_SAMPLES, KEPT)));
  });

  it.each(SLOP_SAMPLES)('"$idiom"', (sample) => {
    expect(rulesOf(findings, sample.files)).toEqual(sample.rules.toSorted());
  });

  it('reports nothing in the files that keep every idiom', () => {
    expect(rulesOf(findings, KEPT)).toEqual([]);
  });
});
