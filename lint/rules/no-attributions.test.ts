import { testRule } from './rule-tester.ts';

const filename = '/repo/packages/app/src/choices.ts';
const errors = [{ messageId: 'attribution' }];

testRule('no-attributions', {
  valid: [
    // The word owner in its own sense.
    { filename, code: "/** Each of a PROJECT's owners may merge. */\nexport const owners = 1;" },
    { filename, code: "// The owner's approving review is the yes.\nconst yes = 1;" },
    { filename, code: "/** Leaves out the owner's name from a public file. */\nconst name = 1;" },
    { filename, code: "// Reads the owner's word list.\nconst words = 1;" },
    { filename, code: '/** The owner of the volume, as its user id. */\nconst owner = 1;' },
    // A day that the code works with.
    {
      filename,
      code: '/** The day the owner accepted it, such as `2026-12-12`. */\nconst accepted = 1;',
    },
    { filename, code: '// Expires on 2026-12-15, a day after the key.\nconst expires = 1;' },
    { filename, code: '/** Decided by the merge, on the base commit. */\nconst base = 1;' },
    // A string may hold the words, since code may show or test them.
    { filename, code: "const sample = '(owner, 2026-12-16)';" },
    // A directive's reason is no comment that the rule reads.
    {
      filename,
      code: '// oxlint-disable-next-line no-console -- the owner ruled it\nconsole.log(1);',
    },
  ],
  invalid: [
    {
      filename,
      code: '/** The choices, in the order of the buttons (owner, 2026-12-10). */\nconst a = 1;',
      errors,
    },
    { filename, code: '// Keeps the folder (the owner, 2026-12-16).\nconst a = 1;', errors },
    {
      filename,
      code: '// Lists the packages (owner, 2026-12-05, in review).\nconst a = 1;',
      errors,
    },
    // A block comment that wraps the day onto its next line.
    {
      filename,
      code: '/**\n * Asks before the delete (owner,\n * 2026-12-12).\n */\nconst a = 1;',
      errors,
    },
    // Line comments on consecutive lines join, and the run is reported once.
    { filename, code: '// Asks first (owner,\n// 2026-12-12).\nconst a = 1;', errors },
    { filename, code: '// The owner ruled that it asks first.\nconst a = 1;', errors },
    {
      filename,
      code: '/** Asks first, as the owner decided on 2026-12-15. */\nconst a = 1;',
      errors,
    },
    { filename, code: '// The owner chose this order.\nconst a = 1;', errors },
    { filename, code: "// The owner's ruling keeps the list short.\nconst a = 1;", errors },
    { filename, code: "// On the owner's word of 2026-12-17, it fails.\nconst a = 1;", errors },
    { filename, code: '// A ruling of 2026-12-15 keeps it.\nconst a = 1;', errors },
    { filename, code: '// Agreed on 2026-12-15 in review.\nconst a = 1;', errors },
  ],
});
