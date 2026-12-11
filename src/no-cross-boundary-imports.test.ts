import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RuleTester } from 'vite-plus/lint/plugins-dev';
import { afterAll, describe, it } from 'vite-plus/test';
import plugin from './oxlint-plugin.ts';

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const root = realpathSync(mkdtempSync(join(tmpdir(), 'boundary-')));
writeFileSync(join(root, 'pnpm-workspace.yaml'), 'packages: []\n');
const folders = {
  'services/alpha': '@magicians/alpha',
  'services/beta': 'beta-server',
  'services/omega': '@magicians/omega',
  'packages/kit': '@magicians/kit',
  'apps/gamma': '@magicians/gamma',
  'apps/delta': '@magicians/delta',
};
for (const [folder, name] of Object.entries(folders)) {
  mkdirSync(join(root, folder, 'src'), { recursive: true });
  writeFileSync(join(root, folder, 'package.json'), JSON.stringify({ name }));
}
mkdirSync(join(root, 'services/no-manifest'));
mkdirSync(join(root, 'services/unnamed'));
writeFileSync(join(root, 'services/unnamed/package.json'), '{}');

const noServices = realpathSync(mkdtempSync(join(tmpdir(), 'no-services-')));
writeFileSync(join(noServices, 'pnpm-workspace.yaml'), 'packages: []\n');
// A folder in no workspace: the temporary folder can be inside one, as a worktree's .scratch/ is.
const outside = '/no-workspace';
afterAll(() => {
  for (const folder of [root, noServices]) {
    rmSync(folder, { recursive: true });
  }
});

const alpha = join(root, 'services/alpha/src/index.ts');
const kit = join(root, 'packages/kit/src/index.ts');
const proxy = join(root, 'services/omega/apps/proxy/hooks.ts');
const gamma = join(root, 'apps/gamma/src/index.ts');

new RuleTester().run('no-cross-boundary-imports', plugin.rules['no-cross-boundary-imports']!, {
  valid: [
    { filename: alpha, code: "import { x } from './local.ts';" },
    { filename: alpha, code: "import { db } from '../db/client.ts';" },
    { filename: alpha, code: "import { contract } from '@magicians/kit';" },
    { filename: alpha, code: "import { z } from 'zod';" },
    { filename: alpha, code: "import { self } from '@magicians/alpha/contract';" },
    { filename: alpha, code: 'const m = await import(name);' },
    { filename: alpha, code: 'const m = await import(1);' },
    { filename: alpha, code: 'export const value = 1;' },
    { filename: proxy, code: "import { app } from '../../server/app.ts';" },
    { filename: kit, code: "import { x } from '../../kit/src/x.ts';" },
    { filename: join(root, 'vite.config.ts'), code: "import { y } from './services';" },
    {
      filename: join(noServices, 'packages/a/x.ts'),
      options: [['services']],
      code: "import { y } from 'beta-server';",
    },
    // A folder that no option adds is not a boundary.
    { filename: gamma, code: "import { d } from '@magicians/delta';" },
    {
      filename: join(outside, 'file.ts'),
      options: [['services']],
      code: "import { y } from '@magicians/alpha';",
    },
  ],
  invalid: [
    {
      filename: alpha,
      code: "import { db } from '../../beta/src/db.ts';",
      errors: [
        { messageId: 'crossBoundary', data: { from: 'services/alpha', to: 'services/beta' } },
      ],
    },
    {
      filename: alpha,
      code: "import { client } from 'beta-server/db';",
      errors: [
        { messageId: 'crossBoundary', data: { from: 'services/alpha', to: 'services/beta' } },
      ],
    },
    {
      filename: proxy,
      code: "export * from '@magicians/alpha';",
      errors: [
        { messageId: 'crossBoundary', data: { from: 'services/omega', to: 'services/alpha' } },
      ],
    },
    {
      filename: alpha,
      code: "export { a } from '../../omega/apps/proxy/a.ts';",
      errors: [{ messageId: 'crossBoundary' }],
    },
    {
      filename: kit,
      code: "const m = await import('@magicians/alpha');",
      errors: [
        { messageId: 'crossBoundary', data: { from: 'this package', to: 'services/alpha' } },
      ],
    },
    // A file in a folder that the option adds names its own boundary.
    {
      filename: alpha,
      options: [['apps']],
      code: "import { g } from '@magicians/gamma';",
      errors: [{ messageId: 'crossBoundary', data: { from: 'services/alpha', to: 'apps/gamma' } }],
    },
    // An option that names services again reports an import once.
    {
      filename: alpha,
      options: [['services']],
      code: "import { db } from '../../beta/src/db.ts';",
      errors: [{ messageId: 'crossBoundary' }],
    },
    // The option adds apps, and services stays a boundary.
    {
      filename: gamma,
      options: [['apps']],
      code: "import { d } from '@magicians/delta';",
      errors: [{ messageId: 'crossBoundary', data: { from: 'apps/gamma', to: 'apps/delta' } }],
    },
    {
      filename: gamma,
      options: [['apps']],
      code: "import { a } from '../../../services/alpha/src/a.ts';",
      errors: [{ messageId: 'crossBoundary', data: { from: 'apps/gamma', to: 'services/alpha' } }],
    },
  ],
});
