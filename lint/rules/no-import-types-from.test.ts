import { testRule } from './rule-tester.ts';

const filename = '/repo/packages/library/src/read.ts';
const options = [['app-tools', '@acme/app']];
const refused = (name: string) => [{ messageId: 'importType', data: { name } }];

testRule('no-import-types-from', {
  valid: [
    { filename, options, code: "type Tree = import('zod').Tree;" },
    { filename, options, code: "type Tree = import('./app-tools.ts').Tree;" },
    { filename, options, code: "type Tree = import('app-tools-extra').Tree;" },
    { filename, options, code: "type Real = typeof import('./tree.ts');" },
    // With no name given, the rule reports nothing.
    { filename, code: "type Tree = import('app-tools').Tree;" },
  ],
  invalid: [
    {
      filename,
      options,
      code: "type Tree = import('app-tools').Tree;",
      errors: refused('app-tools'),
    },
    {
      filename,
      options,
      code: "type Real = typeof import('app-tools');",
      errors: refused('app-tools'),
    },
    {
      filename,
      options,
      code: "type Tree = import('@acme/app/tree').Tree;",
      errors: refused('@acme/app'),
    },
    {
      filename,
      options,
      code: "type Tree = import('../../@acme/app/src/tree.ts').Tree;",
      errors: refused('@acme/app'),
    },
  ],
});
