import { testRule } from './rule-tester.ts';

const filename = '/repo/packages/app/src/read.ts';
const options = [['acme.*.json', 'acme.lock']];
const named = (name: string) => [{ messageId: 'fileName', data: { name } }];

testRule('no-file-names-as-text', {
  valid: [
    { filename, options, code: "const words = t('acme.sessionOnly');" },
    { filename, options, code: "const file = 'myacme.styles.json';" },
    { filename, options, code: "const file = 'acme.styles.jsonl';" },
    { filename, options, code: "const file = 'acme.d/styles.json';" },
    { filename, options, code: 'const count = 1;' },
    { filename, options, code: '// Reads acme.styles.json.\nconst count = 1;' },
    // With no name given, the rule reports nothing.
    { filename, code: "const file = 'acme.styles.json';" },
  ],
  invalid: [
    {
      filename,
      options,
      code: "const file = 'acme.styles.json';",
      errors: named('acme.*.json'),
    },
    {
      filename,
      options,
      code: "const file = '/b/acme.styles.json';",
      errors: named('acme.*.json'),
    },
    {
      filename,
      options,
      code: 'const file = `${folder}/acme.styles.json`;',
      errors: named('acme.*.json'),
    },
    {
      filename,
      options,
      code: 'const file = `acme.${feature}.json`;',
      errors: named('acme.*.json'),
    },
    { filename, options, code: "const file = 'acme.lock';", errors: named('acme.lock') },
  ],
});
