import { testRule } from './rule-tester.ts';

const filename = '/repo/packages/app/menu.ts';

testRule('no-inline-reasons', {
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
