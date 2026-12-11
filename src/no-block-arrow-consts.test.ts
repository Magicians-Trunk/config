import { RuleTester } from 'vite-plus/lint/plugins-dev';
import { describe, it } from 'vite-plus/test';
import plugin from './oxlint-plugin.ts';

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const filename = '/repo/packages/app/list.ts';
/** A test file, which the rule checks as it does any other. */
const testFile = '/repo/packages/app/list.test.ts';
const declared = [{ messageId: 'declared' }];

new RuleTester().run('no-block-arrow-consts', plugin.rules['no-block-arrow-consts']!, {
  valid: [
    { filename, code: 'function grow(n) { return n + 1; }' },
    { filename, code: 'const double = (n) => n * 2;' },
    { filename, code: 'export const double = (n: number): number => n * 2;' },
    { filename, code: 'const make = () => ({ size: 1 });' },
    {
      filename,
      code: "import type { StateCommand } from './commands.ts';\nexport const addCursorsToLineEnds: StateCommand = ({ state }) => { return state; };",
    },
    {
      filename,
      code: "import type { StateCommand } from './commands.ts';\nexport const run = (({ state }) => { return state; }) satisfies StateCommand;",
    },
    {
      filename,
      code: "import type { StateCommand } from './commands.ts';\nexport const run = (({ state }) => { return state; }) as StateCommand;",
    },
    { filename, code: 'const grow = function (n) { return n + 1; };' },
    { filename, code: 'let grow = (n) => { return n + 1; };' },
    { filename, code: 'const grown = grow(() => { shrink(); });' },
    { filename, code: 'const size = 1;' },
    { filename, code: 'declare const size: number;' },
    { filename, code: 'function outer() { const inner = () => { grow(); }; return inner; }' },
    { filename, code: 'if (ready) { const later = () => { grow(); }; later(); }' },
    {
      filename,
      code: "declare module 'list' { export const grow = () => { shrink(); }; }",
    },
    { filename: '/repo/packages/app/List.vue', code: 'const grow = () => { shrink(); };' },
  ],
  invalid: [
    { filename, code: 'const grow = (n) => { return n + 1; };', errors: declared },
    { filename, code: 'export const grow = (n: number) => { return n + 1; };', errors: declared },
    { filename, code: 'const load = async () => { await fetch(url); };', errors: declared },
    { filename, code: 'const empty = () => {};', errors: declared },
    { filename: testFile, code: 'const mounted = () => { mount(); };', errors: declared },
    {
      filename,
      code: 'const double = (n) => n * 2, grow = (n) => { return n + 1; };',
      errors: declared,
    },
  ],
});
