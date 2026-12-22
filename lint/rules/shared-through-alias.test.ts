import { testRule } from './rule-tester.ts';

const page = '/repo/services/notes/app/pages/index.vue';
const helper = '/repo/services/notes/app/utils/notes.ts';
const component = '/repo/services/notes/app/components/forms/List.vue';
const error = (alias: string) => [{ messageId: 'relativeShared', data: { alias } }];

testRule('shared-through-alias', {
  valid: [
    { filename: page, code: "import { limit } from '#shared/fields.ts';" },
    { filename: helper, code: "import type { Note } from '../../shared/fields.ts';" },
    { filename: helper, code: "export type { Note } from '../../shared/fields.ts';" },
    { filename: helper, code: "export type * from '../../shared/fields.ts';" },
    { filename: page, code: "import List from '../components/List.vue';" },
    { filename: page, code: "import { z } from 'zod';" },
    { filename: page, code: 'const m = await import(name);' },
    { filename: page, code: "import { x } from '../../../other/shared/x.ts';" },
    { filename: page, code: "import { x } from '../../shared';" },
    { filename: page, code: "import { x } from '../bla';" },
    { filename: page, code: "import { x } from '../../..cache/x.ts';" },
    { filename: page, code: "import { x } from '../..';" },
    {
      filename: '/repo/services/notes/server/router.ts',
      code: "import { limit } from '../shared/fields.ts';",
    },
    {
      filename: '/repo/packages/editor/app/session/project.ts',
      code: "import { reasonOf } from '../../shared/reason.ts';",
    },
    {
      filename: '/repo/services/notes/apps/web/main.ts',
      code: "import { limit } from '../../shared/fields.ts';",
    },
  ],
  invalid: [
    {
      filename: page,
      code: "import { x } from '../../shared/..cache/x.ts';",
      output: "import { x } from '#shared/..cache/x.ts';",
      errors: error('#shared/..cache/x.ts'),
    },
    {
      filename: page,
      code: "import { limit } from '../../shared/fields.ts';",
      output: "import { limit } from '#shared/fields.ts';",
      errors: error('#shared/fields.ts'),
    },
    {
      filename: component,
      code: "import { NodeState } from '../../../shared/contract/fields.ts';",
      output: "import { NodeState } from '#shared/contract/fields.ts';",
      errors: error('#shared/contract/fields.ts'),
    },
    {
      filename: '/repo/services/notes/app/app.vue',
      code: "export * from '../shared/fields.ts';",
      output: "export * from '#shared/fields.ts';",
      errors: error('#shared/fields.ts'),
    },
    {
      filename: page,
      code: "export { limit } from '../../shared/fields.ts';",
      output: "export { limit } from '#shared/fields.ts';",
      errors: error('#shared/fields.ts'),
    },
    {
      filename: '/repo/services/notes/app/fixtures/a.ts',
      code: "const m = await import('../../shared/x.ts');",
      output: "const m = await import('#shared/x.ts');",
      errors: error('#shared/x.ts'),
    },
    {
      filename: '/repo/services/notes/app/fixtures/a.ts',
      code: 'const m = await import(`../../shared/x.ts`);',
      output: "const m = await import('#shared/x.ts');",
      errors: error('#shared/x.ts'),
    },
  ],
});
