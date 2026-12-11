import { RuleTester } from 'vite-plus/lint/plugins-dev';
import { describe, it } from 'vite-plus/test';
import { lint } from '../lint.ts';
import plugin from './oxlint-plugin.ts';

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const filename = '/repo/packages/app/sizes.ts';
/** The rule's option, as the lint settings give it. */
const options = [{ ignore: [0, 1, -1, 2, 1024, 404] }];

/** A case the rule reports once, on the number it names. */
function magic(code: string, number: string) {
  return { filename, code, options, errors: [{ messageId: 'magic', data: { number } }] };
}

/** The rule's option, as the repository's lint settings give it. */
const [, settings] = lint.rules['magicians/no-magic-numbers'];

new RuleTester().run('no-magic-numbers', plugin.rules['no-magic-numbers']!, {
  valid: [
    // The numbers the option lists, and a value that is no number.
    { filename, options, code: 'grow(0, 1, -1, 2, 1024);' },
    { filename, options, code: "send(404, 'Not found');" },
    // Every HTTP status that Node names, in the repository's lint settings.
    { filename, options: [settings], code: 'send(206);\nsend(408);\nsend(411);' },
    { filename, options, code: "grow('7', true, null, /7/u, 7n);" },
    // A place that names the number.
    { filename, options, code: 'function grow() { const step = 7; let size = 3; }' },
    { filename, options, code: 'grow({ step: 7, size: -3 });' },
    { filename, options, code: 'sizes.step = 7;' },
    // A place that names the number, with a type around it.
    { filename, options, code: 'function grow() { const pad = 7 as const; }' },
    { filename, options, code: 'grow({ step: 7 satisfies Ms, size: <Ms>(-3)! });' },
    { filename, options, code: 'class Box { width = 7 as Px; }\nfunction grow(step = 7 as Ms) {}' },
    { filename, options, code: 'function grow(step = 7) {}' },
    { filename, options, code: 'class Box { width = 7; static readonly SIDES = 4; }' },
    { filename, options, code: 'enum Sides { Square = 4, Triangle = 3 }' },
    // An array index, a radix of `parseInt` and a number in a type.
    { filename, options, code: 'grow(sizes[7]);' },
    { filename, options, code: 'grow(parseInt(text, 16), Number.parseInt(text, 8));' },
    { filename, options, code: 'type Sides = 3 | 4;\nlet pair: Tuple[5];' },
    // The value of a const at a module's top level, exported or not, at any depth.
    { filename, options, code: 'const LARGEST = 48 * 1024;' },
    { filename, options, code: 'export const ICONS = [16, 32, 128].map(double);' },
    { filename, options, code: 'export const SIZES = { small: [3 * 7], large: double(9) };' },
    { filename, options, code: 'const step = 7, LARGEST = 48 * 9;' },
    { filename, code: 'const step = 7;' },
  ],
  invalid: [
    magic('grow(7);', '7'),
    magic('grow(-7);', '-7'),
    magic('grow(0.5);', '0.5'),
    magic('grow(sizes.at(-3));', '-3'),
    magic('grow([7]);', '7'),
    magic('grow(7 as Ms);', '7'),
    magic('grow({ step: size * 7 });', '7'),
    magic('let size;\nsize = 7;', '7'),
    magic('if (count > 9) {\n  grow();\n}', '9'),
    magic('grow(parseInt(text, 16), 9);', '9'),
    magic('grow(parse(text, 16));', '16'),
    magic('grow(sizes[-3]);', '-3'),
    magic('grow(sizes[1.5]);', '1.5'),
    magic('grow(sizes[4294967295]);', '4294967295'),
    magic('grow(Math.parseInt(text, 16));', '16'),
    magic('grow(Number.parse(text, 16));', '16'),
    magic('grow(Number[parseInt](text, 16));', '16'),
    magic('grow(numbers.parseInt(text, 16));', '16'),
    // A const that is not at a module's top level, or not a const.
    magic('function grow() {\n  const step = size * 7;\n}', '7'),
    magic('if (ready) {\n  const step = size * 7;\n}', '7'),
    magic('let step = size * 7;', '7'),
    magic('export let step = size * 7;', '7'),
    magic('namespace Sizes {\n  export const step = size * 7;\n}', '7'),
    // A function within a module-level const's value is code, and its numbers are not named.
    magic('const gb = (mib) => Math.round(mib / 1024 * 10);', '10'),
    magic('export const grow = function () {\n  return 7;\n};', '7'),
    // A default in a const's pattern is not its value.
    magic('const { step = size * 7 } = sizes;', '7'),
    // With no numbers to ignore, every number counts.
    { filename, code: 'grow(1);', errors: [{ messageId: 'magic', data: { number: '1' } }] },
    { filename, code: 'grow(1);', options: [{}], errors: [{ messageId: 'magic' }] },
    { filename, code: 'send(299);', options: [settings], errors: [{ messageId: 'magic' }] },
  ],
});
