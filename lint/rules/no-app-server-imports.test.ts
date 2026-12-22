import { testRule } from './rule-tester.ts';

const page = '/repo/services/notes/app/pages/index.vue';
const component = '/repo/services/notes/app/components/List.vue';
const errors = [{ messageId: 'appServer' }];

testRule('no-app-server-imports', {
  valid: [
    { filename: page, code: "import { contract } from '../../shared/contract.ts';" },
    { filename: page, code: "import List from '../components/List.vue';" },
    { filename: page, code: "import { z } from 'zod';" },
    { filename: page, code: 'const m = await import(name);' },
    { filename: page, code: "import { x } from '../../../other/server/x.ts';" },
    { filename: page, code: "import { x } from '../bla';" },
    { filename: page, code: "import { x } from '../../..cache/x.ts';" },
    { filename: page, code: "import { x } from '../..';" },
    {
      filename: '/repo/services/notes/server/router.ts',
      code: "import { db } from './database.ts';",
    },
  ],
  invalid: [
    { filename: page, code: "import { contract } from '../../server/contract.ts';", errors },
    { filename: component, code: "export * from '../../server/router.ts';", errors },
    { filename: component, code: "export { a } from '../../server';", errors },
    { filename: page, code: "import { x } from '../../server/..cache/x.ts';", errors },
    {
      filename: '/repo/services/notes/app/fixtures/a.ts',
      code: "const m = await import('../../server/x.ts');",
      errors,
    },
  ],
});
