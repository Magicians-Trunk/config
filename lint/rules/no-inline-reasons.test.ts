import { testRule } from './rule-tester.ts';

const filename = '/repo/packages/app/menu.ts';

/** The whole message for a description of an item that is off. */
const UNDER_LABEL =
  "A disabled item's description prints under its label. Put the reason in its title.";

testRule('no-inline-reasons', {
  valid: [
    { filename, code: "const item = { label: 'Start', enabled: false, toolTip: why };" },
    { filename, code: "const item = { label: 'Open', description: 'In a tab of its own' };" },
    {
      filename,
      code: "const item = { label: 'Merge', title: why, ...itemUnavailable(why, run) };",
    },
    { filename, code: 'const { sublabel, ...item } = given;' },
    // A computed member's name is not known, so it is no named helper.
    {
      filename,
      options: [['locked']],
      code: "const item = { label: 'Merge', description: why, ...menu[locked](why, run) };",
    },
    // A helper that no option names makes no item unavailable.
    {
      filename,
      code: "const item = { label: 'Merge', description: why, ...itemUnavailable(why, run) };",
    },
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
      errors: [
        {
          message:
            "A sublabel prints under the item's name on a Mac. Put the reason in the item's toolTip.",
        },
      ],
    },
    {
      filename,
      code: "const item = { label: 'Merge', 'aria-disabled': 'true', description: why };",
      errors: [{ messageId: 'underLabel' }],
    },
    {
      filename,
      code: "const item = { label: 'Merge', disabled: true, description: why };",
      errors: [{ message: UNDER_LABEL }],
    },
    {
      filename,
      code: "const item = { label: 'Merge', ['disabled']: true, 'description': why };",
      errors: [{ messageId: 'underLabel' }],
    },
    {
      filename,
      options: [['unavailable', 'locked']],
      code: "const item = { label: 'Merge', description: why, ...locked(why, run) };",
      errors: [{ message: UNDER_LABEL }],
    },
    // A helper that is a method of an object.
    {
      filename,
      options: [['locked']],
      code: "const item = { label: 'Merge', description: why, ...menu.locked(why, run) };",
      errors: [{ message: UNDER_LABEL }],
    },
  ],
});
