import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll } from 'vite-plus/test';
import { testRule } from './rule-tester.ts';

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
mkdirSync(join(root, 'apps/gamma/src/unnamed'));
writeFileSync(join(root, 'apps/gamma/src/unnamed/package.json'), '{}');

const noServices = realpathSync(mkdtempSync(join(tmpdir(), 'no-services-')));
writeFileSync(join(noServices, 'pnpm-workspace.yaml'), 'packages: []\n');
// A folder in no workspace, since the temporary folder can be inside one.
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

/** The setting of a package that may not import the app that uses it. */
const NO_GAMMA = [{ packages: ['@magicians/gamma'] }];

/** The finding of an import of `specifier` in `file`, which the boundary of `NO_GAMMA` names. */
const namesGamma = (file: string, specifier: string) => ({
  message: `${file} imports ${specifier}, but the import boundary of its lint config names @magicians/gamma. Move the code that both use to a package that both can import.`,
});

testRule('no-cross-boundary-imports', {
  valid: [
    { filename: alpha, code: "import { x } from './local.ts';" },
    { filename: alpha, code: "import { db } from '../db/client.ts';" },
    { filename: alpha, code: "import { contract } from '@magicians/kit';" },
    { filename: alpha, code: "import { z } from 'zod';" },
    { filename: alpha, code: "import { self } from '@magicians/alpha/contract';" },
    { filename: alpha, code: 'const m = await import(name);' },
    { filename: alpha, code: 'const m = await import(1);' },
    // The name of a module with an expression in it is not known.
    { filename: alpha, code: 'const m = await import(`beta-server/${name}`);' },
    { filename: alpha, code: 'import db = beta.db;' },
    { filename: alpha, code: 'export const value = 1;' },
    { filename: proxy, code: "import { app } from '../../server/app.ts';" },
    { filename: kit, code: "import { x } from '../../kit/src/x.ts';" },
    { filename: join(root, 'vite.config.ts'), code: "import { y } from './services';" },
    {
      filename: join(noServices, 'packages/a/x.ts'),
      options: [{ folders: ['services'] }],
      code: "import { y } from 'beta-server';",
    },
    // A folder that no option adds is not a boundary.
    { filename: gamma, code: "import { d } from '@magicians/delta';" },
    {
      filename: join(outside, 'file.ts'),
      options: [{ folders: ['services'] }],
      code: "import { y } from '@magicians/alpha';",
    },
    // With no boundary named, a package may import an app.
    { filename: kit, code: "import { g } from '@magicians/gamma';" },
    { filename: kit, options: [{}], code: "import { g } from '@magicians/gamma';" },
    { filename: kit, options: [{ packages: [] }], code: "import { g } from '@magicians/gamma';" },
    // A package whose name only starts as the named one's does, and one that is not named.
    { filename: kit, options: NO_GAMMA, code: "import { g } from '@magicians/gamma-kit';" },
    { filename: kit, options: NO_GAMMA, code: "import { d } from '../../../apps/delta/src/d.ts';" },
    { filename: kit, options: NO_GAMMA, code: "import { x } from './x.ts';" },
    // A path in no package.
    { filename: kit, options: NO_GAMMA, code: "import { x } from '../../../../../x.ts';" },
    // A named package's own files import each other, by path and by name.
    { filename: gamma, options: NO_GAMMA, code: "import { x } from './x.ts';" },
    { filename: gamma, options: NO_GAMMA, code: "import { x } from '@magicians/gamma/x';" },
  ],
  invalid: [
    {
      filename: alpha,
      code: "import { db } from '../../beta/src/db.ts';",
      errors: [
        {
          message:
            'services/alpha cannot import from services/beta. Call the API of services/beta, or move the code that both use to a package outside both.',
        },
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
    {
      filename: alpha,
      code: "type Db = import('../../beta/src/db.ts').Db;",
      errors: [
        { messageId: 'crossBoundary', data: { from: 'services/alpha', to: 'services/beta' } },
      ],
    },
    // A file in a folder that the option adds names its own boundary.
    {
      filename: alpha,
      options: [{ folders: ['apps'] }],
      code: "import { g } from '@magicians/gamma';",
      errors: [{ messageId: 'crossBoundary', data: { from: 'services/alpha', to: 'apps/gamma' } }],
    },
    // An option that names services again reports an import once.
    {
      filename: alpha,
      options: [{ folders: ['services'] }],
      code: "import { db } from '../../beta/src/db.ts';",
      errors: [{ messageId: 'crossBoundary' }],
    },
    // The option adds apps, and services stays a boundary.
    {
      filename: gamma,
      options: [{ folders: ['apps'] }],
      code: "import { d } from '@magicians/delta';",
      errors: [{ messageId: 'crossBoundary', data: { from: 'apps/gamma', to: 'apps/delta' } }],
    },
    {
      filename: gamma,
      options: [{ folders: ['apps'] }],
      code: "import { a } from '../../../services/alpha/src/a.ts';",
      errors: [{ messageId: 'crossBoundary', data: { from: 'apps/gamma', to: 'services/alpha' } }],
    },
    ...[
      "import { g } from '@magicians/gamma';",
      "const g = await import('@magicians/gamma');",
      "import type { G } from '@magicians/gamma';",
      "type G = import('@magicians/gamma').G;",
      'const g = await import(`@magicians/gamma`);',
      "import g = require('@magicians/gamma');",
      "export { g } from '@magicians/gamma';",
      "export * from '@magicians/gamma';",
    ].map((code) => ({
      filename: kit,
      options: NO_GAMMA,
      code,
      errors: [namesGamma('packages/kit/src/index.ts', '@magicians/gamma')],
    })),
    {
      filename: kit,
      options: NO_GAMMA,
      code: "import { g } from '@magicians/gamma/deep/g';",
      errors: [namesGamma('packages/kit/src/index.ts', '@magicians/gamma/deep/g')],
    },
    // A path into the named package's folder, through a folder whose package.json has no name.
    {
      filename: kit,
      options: NO_GAMMA,
      code: "import { g } from '../../../apps/gamma/src/unnamed/g.ts';",
      errors: [namesGamma('packages/kit/src/index.ts', '../../../apps/gamma/src/unnamed/g.ts')],
    },
    {
      filename: kit,
      options: NO_GAMMA,
      code: "import { g } from '../../../apps/gamma';",
      errors: [namesGamma('packages/kit/src/index.ts', '../../../apps/gamma')],
    },
    // A file in no workspace, whose path the finding gives in full.
    {
      filename: join(outside, 'file.ts'),
      options: NO_GAMMA,
      code: "import { g } from '@magicians/gamma';",
      errors: [namesGamma(join(outside, 'file.ts'), '@magicians/gamma')],
    },
    // An import that both boundaries name is one finding.
    {
      filename: kit,
      options: [{ packages: ['beta-server'] }],
      code: "import { db } from 'beta-server';",
      errors: [{ messageId: 'namedPackage' }],
    },
  ],
});
