import { join, sep } from 'node:path';
import { RuleTester } from 'vite-plus/lint/plugins-dev';
import { describe, expect, it, vi } from 'vite-plus/test';
import plugin from './oxlint-plugin.ts';
import { inSetupBlock } from './vue-setup-block.ts';

/** The Vue files the rule reads, by path, in the place of the disk. */
const files = vi.hoisted(() => new Map<string, string>());

/**
 * `node:fs`, whose `readFileSync` reads the Vue files from `files`, and fails as the disk does on
 * one that is not there. A read of any other file reaches the disk.
 */
vi.mock('node:fs', async (real) => {
  const fs = await real<typeof import('node:fs')>();
  function readFileSync(...args: Parameters<typeof fs.readFileSync>) {
    const [path] = args;
    if (typeof path !== 'string' || !path.endsWith('.vue')) {
      return fs.readFileSync(...args);
    }
    const text = files.get(path);
    if (text === undefined) {
      throw Object.assign(new Error(`ENOENT: no such file or directory, open '${path}'`), {
        code: 'ENOENT',
      });
    }
    return text;
  }
  return { ...fs, readFileSync, default: { ...fs, readFileSync } };
});

/** The made-up folder of the Vue files. */
const FOLDER = join(sep, 'memory-disk', 'components');

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

/** The path of a Vue file in the made-up folder. */
function onDisk(name: string) {
  return join(FOLDER, name);
}

/** A Vue file in `files`, made of the blocks given. */
function component(name: string, blocks: string) {
  const path = onDisk(name);
  files.set(path, blocks);
  return path;
}

/** A `<script setup>` block, and a plain `<script>` block, holding `code`. */
function setupBlock(code: string, end = '\n') {
  return `<script setup lang="ts">${end}${code}${end}</script>${end}`;
}
function plainBlock(code: string, end = '\n') {
  return `<script lang="ts">${end}${code}${end}</script>${end}`;
}

const filename = '/repo/packages/app/list.ts';
/** A test file, where a callback passed to any call stays inline. */
const testFile = '/repo/packages/app/list.test.ts';
/** A callback with a block body, passed to a test helper. */
const helperCall = 'const shown = styled(() => { grow(); shrink(); });';
/** Components' `<script setup>` code, each in a file of its own. */
const setupCode = {
  ref: "import { ref, watch } from 'vue';\nconst count = ref(0);\nwatch(count, () => { console.warn(count.value); });",
  imported:
    "import { watch } from 'vue';\nimport { count } from './count.ts';\nwatch(count, () => { console.warn(count.value); });",
  local:
    "import { watch } from 'vue';\nimport { count } from './count.ts';\nfunction grow() { count.value += 1; }\nwatch(count, () => { grow(); });",
};
/** Plain `<script>` code at the top level, which every instance shares. */
const plainCode = 'const count = start();\nwatch(count, () => { console.warn(count); });';
const withRef = component('WithRef.vue', setupBlock(setupCode.ref));
const withImport = component('WithImport.vue', setupBlock(setupCode.imported));
const withLocal = component('WithLocal.vue', setupBlock(setupCode.local));
const plain = component('Plain.vue', plainBlock(plainCode));
const both = component('Both.vue', `${plainBlock(plainCode)}\n${setupBlock(setupCode.ref)}`);
const edited = component(
  'Edited.vue',
  `${plainBlock('export const kept = 1;')}\n${setupBlock('const kept = 2;')}`,
);
/** The same two blocks, with Windows line ends. */
const crlf = (code: string) => code.replaceAll('\n', '\r\n');
const bothCrlf = component(
  'BothCrlf.vue',
  `${plainBlock(crlf(plainCode), '\r\n')}\r\n${setupBlock(crlf(setupCode.ref), '\r\n')}`,
);
/** Files whose one block changes kind between two lints, as under an editor. */
const changed = onDisk('Changed.vue');
const flipped = onDisk('Flipped.vue');
const named = [{ messageId: 'named' }];
/** A test file's own import of Vitest. */
const vitest = "import { afterAll, beforeEach, describe, it, test, vi } from 'vite-plus/test';\n";

new RuleTester().run('no-inline-block-callbacks', plugin.rules['no-inline-block-callbacks']!, {
  valid: [
    { filename, code: 'const doubled = list.map((each) => each * 2);' },
    { filename, code: 'function double(each) { return each * 2; }\nlist.map(double);' },
    { filename, code: 'const run = (() => { return 1; })();' },
    {
      filename,
      code: 'export function scale(list, by) { return list.map((each) => { return each * by; }); }',
    },
    {
      filename,
      code: 'export function count(list) { let total = 0; list.forEach(() => { total += 1; }); return total; }',
    },
    {
      filename,
      code: 'export class Box { size = 1; grow(list) { list.forEach(() => { this.size += 1; }); } }',
    },
    {
      filename,
      code: 'export class Box { size = 1; grow(list) { list.forEach(() => { [1].map(() => this.size); }); } }',
    },
    // A variable of a block, such as a for...of variable, holds a value for each turn.
    {
      filename,
      code: 'for (const each of lists) { each.forEach((item) => { console.warn(item, each); }); }',
    },
    // The test framework's own calls, imported from Vitest, in any of their forms.
    { filename, code: vitest + "describe('a list', () => { it('grows', () => { grow(); }); });" },
    { filename, code: vitest + "test.only('grows', async () => { await grow(); });" },
    { filename, code: vitest + "it.each([1, 2])('grows by %i', (by) => { grow(by); });" },
    { filename, code: vitest + "describe.skip('a list', function () { grow(); });" },
    { filename, code: vitest + 'beforeEach(() => { grow(); });\nafterAll(() => { shrink(); });' },
    { filename, code: vitest + "vi.mock('./list.ts', () => { return { grow }; });" },
    { filename, code: vitest + "vi.doMock('./list.ts', () => { return { grow }; });" },
    { filename, code: vitest + 'const grown = vi.hoisted(() => { return { grow }; });' },
    {
      filename,
      code: "import { it as check } from 'vitest';\ncheck('grows', () => { grow(); });",
    },
    {
      filename: withRef,
      code: `${setupCode.ref}\n`,
    },
    // A function at the top level of `<script setup>` belongs to each component instance.
    {
      filename: withLocal,
      code: `${setupCode.local}\n`,
    },
    { filename: bothCrlf, code: `${crlf(setupCode.ref)}\r\n` },
    // The `<script setup>` block of a file that also has a plain one.
    { filename: both, code: `${setupCode.ref}\n` },
    // An arrow that uses `super` or `new.target` cannot leave the method around it.
    {
      filename,
      code: 'export class Box extends Base { grow(list) { list.forEach(() => { super.grow(); }); } }',
    },
    {
      filename,
      code: 'export function Box(list) { list.forEach(() => { console.warn(new.target); }); }',
    },
    { filename, code: 'foo([{ onClick() { grow(); } }]);' },
    // In an object passed to a call: a wrapper of one statement, a closure, and an accessor.
    { filename, code: 'foo({ onClick: () => { grow(); } });' },
    {
      filename,
      code: 'export function make(size) { return foo({ grow() { grow(size); shrink(); } }); }',
    },
    { filename, code: 'foo({ get size() { return 1; } });' },
    { filename, code: 'const handlers = { onClick() { grow(); shrink(); } };' },
    { filename, code: 'foo({ onClick: run, [key]: () => 1 });' },
    // A body with no statements is a no-op, not a block of logic.
    { filename, code: 'promise.catch(() => {});' },
    { filename, code: 'promise.catch(function () {});' },
    { filename, code: 'defineCommand({ run() {} });' },
    { filename, code: 'promise.catch(() => {\n  // Nobody waits on it.\n});' },
    // In a test file, a callback passed to a test helper stays inline, as one passed to Vitest does.
    { filename: testFile, code: helperCall },
  ],
  invalid: [
    { filename, code: 'list.forEach((each) => { console.warn(each); });', errors: named },
    { filename, code: 'list.forEach((each) => { grow(each); shrink(each); });', errors: named },
    // A nested empty block, or a lone `;`, is one statement: the body is not empty.
    { filename, code: 'promise.catch(() => { {} });', errors: named },
    { filename, code: 'promise.catch(() => { ; });', errors: named },
    // The same callback as in a test file, in a source file.
    { filename, code: helperCall, errors: named },
    { filename, code: 'promise.then(function (value) { return value; });', errors: named },
    { filename, code: 'const watcher = new Watcher(() => { console.warn(1); });', errors: named },
    {
      filename,
      code: 'export function log(list) { list.forEach((each) => { console.warn(each); }); }',
      errors: named,
    },
    {
      filename,
      code: 'export class Box { grow(list) { list.forEach(function () { console.warn(this); }); } }',
      errors: named,
    },
    { filename, code: 'const grown = vi.fn(() => { grow(); });', errors: named },
    // Of vi's calls, only vi.mock, vi.doMock and vi.hoisted keep their bodies inline.
    { filename, code: vitest + 'const grown = vi.fn(() => { grow(); shrink(); });', errors: named },
    {
      filename,
      code: vitest + "vi.spyOn(list, 'grow').mockImplementation(() => { grow(); shrink(); });",
      errors: named,
    },
    { filename, code: vitest + "vi['mock']('./list.ts', () => { grow(); });", errors: named },
    // At a module's top level `this` is undefined, so an arrow binds nothing.
    // `import.meta` is the module's own, not the function's around an arrow.
    {
      filename,
      code: 'export function f(list) { list.forEach(() => { console.warn(import.meta.url); }); }',
      errors: named,
    },
    { filename, code: 'list.forEach(() => { console.warn(this); });', errors: named },
    // A class's implements and an interface's extends name types.
    {
      filename,
      code: 'export function f<T>(list) { list.forEach(() => { class Item implements T {} return Item; }); }',
      errors: named,
    },
    {
      filename,
      code: 'export function f<T>(list) { list.forEach(() => { interface Item extends T {} grow(); }); }',
      errors: named,
    },
    // Getters and setters in an object passed to a call, and objects in arrays in it.
    { filename, code: 'foo({ get size() { grow(); return 1; } });', errors: named },
    { filename, code: 'foo({ set size(to) { grow(to); shrink(); } });', errors: named },
    { filename, code: 'foo([{ onClick() { grow(); shrink(); } }]);', errors: named },
    { filename, code: 'foo({ steps: [() => { grow(); shrink(); }] });', errors: named },
    {
      filename,
      code: "lists['each'](() => { grow(); });\n(pick || run)(() => { grow(); });",
      errors: [...named, ...named],
    },
    {
      filename: withImport,
      code: `${setupCode.imported}\n`,
      errors: named,
    },
    { filename: bothCrlf, code: `${crlf(plainCode)}\r\n`, errors: named },
    // A plain `<script>` block's top level is shared by every instance.
    { filename: plain, code: `${plainCode}\n`, errors: named },
    { filename: both, code: `${plainCode}\n`, errors: named },
    // A block whose code the file no longer holds, as while it is edited, is not taken as setup.
    { filename: edited, code: `${plainCode}\n`, errors: named },
    // A name the test framework uses, but not imported from it.
    {
      filename,
      code: 'const it = cursor();\nit.forEach((each) => { console.warn(each); });',
      errors: named,
    },
    { filename, code: 'new Suite().describe(() => { grow(); });', errors: named },
    { filename, code: 'this.test(function () { grow(); });', errors: named },
    {
      filename,
      code: "import { it } from './cursor.ts';\nit.forEach((each) => { console.warn(each); });",
      errors: named,
    },
    // A module-level variable holds one value for every call.
    {
      filename,
      code: 'const size = 2;\nlist.forEach((each) => { console.warn(each * size); });',
      errors: named,
    },
    // A class's own name, or a function expression's, is not a value of the call around it.
    {
      filename,
      code: 'export class Box { static make(list) { return list.map((each) => { return new Box(each); }); } }',
      errors: named,
    },
    {
      filename,
      code: 'run(function again(n) { if (n) { again(n - 1); } });',
      errors: named,
    },
    // A type is not a value.
    {
      filename,
      code: 'export function f<T>(list: T[]) { list.forEach((each: T) => { console.warn(each); }); }',
      errors: named,
    },
    {
      filename,
      code: 'export function f(k: number, list) { list.forEach((each: typeof k) => { console.warn(each); }); }',
      errors: named,
    },
    {
      filename,
      code: 'export function f<Box>(list) { list.forEach((each: Box.Item) => { console.warn(each); }); }',
      errors: named,
    },
    // A `this` that a function, a class field or a static block owns is not the arrow's.
    {
      filename,
      code: 'list.forEach(() => { function show() { console.warn(this); } show(); });',
      errors: named,
    },
    {
      filename,
      code: 'list.forEach(() => { class Item { owner = this; } return Item; });',
      errors: named,
    },
    {
      filename,
      code: 'list.forEach(() => { class Item { accessor owner = this; } return Item; });',
      errors: named,
    },
    {
      filename,
      code: 'list.forEach(() => { class Item { static { console.warn(this); } } return Item; });',
      errors: named,
    },
    // A type wrapper around a callback.
    { filename, code: 'run((() => { grow(); }) as Run);', errors: named },
    { filename, code: 'run((() => { grow(); }) satisfies Run);', errors: named },
    { filename, code: 'run((function () { grow(); })!);', errors: named },
    { filename, code: 'run(<Run>(() => { grow(); }));', errors: named },
    // In an object passed to a call, as a property or a method, at any depth.
    { filename, code: 'foo({ onClick: () => { grow(); shrink(); } });', errors: named },
    {
      filename,
      code: 'defineRule({ create(context) { grow(context); return {}; } });',
      errors: named,
    },
    {
      filename,
      code: 'defineConfig({ test: { setup() { grow(); shrink(); } } });',
      errors: named,
    },
    {
      filename,
      code: 'foo({ onClick: (() => { grow(); shrink(); }) as Click });',
      errors: named,
    },
  ],
});

/** A lint of a file just written with its one block, as setup or plain, holding `plainCode`. */
function linted(path: string, block: (code: string) => string) {
  return {
    filename: path,
    code: `${plainCode}\n`,
    before: () => files.set(path, block(plainCode)),
  };
}

// Lints of one file back to back, as under an editor, whose block changes kind between them.
const rule = plugin.rules['no-inline-block-callbacks']!;
new RuleTester().run('no-inline-block-callbacks, a file turned to plain', rule, {
  valid: [linted(changed, setupBlock)],
  invalid: [{ ...linted(changed, plainBlock), errors: named }],
});
new RuleTester().run('no-inline-block-callbacks, a file plain at first', rule, {
  valid: [],
  invalid: [{ ...linted(flipped, plainBlock), errors: named }],
});
new RuleTester().run('no-inline-block-callbacks, the file turned to setup', rule, {
  valid: [linted(flipped, setupBlock)],
  invalid: [],
});

describe('A Vue file the rule reads', () => {
  it('fails as the disk does when the file is not there', () => {
    expect(() => inSetupBlock(onDisk('Missing.vue'), plainCode)).toThrow(/ENOENT/u);
  });
});
