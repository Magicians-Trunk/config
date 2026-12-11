import { RuleTester } from 'vite-plus/lint/plugins-dev';
import { describe, it } from 'vite-plus/test';
import plugin from './oxlint-plugin.ts';

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const filename = '/repo/packages/app/menu.ts';

new RuleTester().run('no-inline-reasons', plugin.rules['no-inline-reasons']!, {
  valid: [
    { filename, code: "const item = { label: 'Start', enabled: false, toolTip: why };" },
    { filename, code: "const item = { label: 'Open', description: 'In a tab of its own' };" },
    {
      filename,
      code: "const item = { label: 'Merge', title: why, ...itemUnavailable(why, run) };",
    },
    { filename, code: 'const { sublabel, ...item } = given;' },
    { filename, code: "const item = { label: 'A', description: 'Taken today', disabled: busy };" },
    {
      filename,
      code: "const item = { [part.name]: true, 1: true, label: 'A', description: 'Taken today' };",
    },
    { filename: '/repo/packages/app/menu.test.ts', code: "const item = { sublabel: 'Why' };" },
  ],
  invalid: [
    {
      filename,
      code: "const item = { label: 'Start', enabled: false, sublabel: why };",
      errors: [{ messageId: 'underName' }],
    },
    {
      filename,
      code: "const item = { label: 'Merge', 'aria-disabled': 'true', description: why };",
      errors: [{ messageId: 'underLabel' }],
    },
    {
      filename,
      code: "const item = { label: 'Merge', disabled: true, description: why };",
      errors: [{ messageId: 'underLabel' }],
    },
    {
      filename,
      code: "const item = { label: 'Merge', ['disabled']: true, 'description': why };",
      errors: [{ messageId: 'underLabel' }],
    },
    {
      filename,
      code: "const item = { label: 'Merge', description: why, ...itemUnavailable(why, run) };",
      errors: [{ messageId: 'underLabel' }],
    },
  ],
});
