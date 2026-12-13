import { testRule } from './rule-tester.ts';

const filename = '/repo/packages/scriv-tools/src/cli/whole.ts';
/** The rule's option, with the brands that scriv-tools names. */
const options = [['Scrivener', 'VS Code']];

testRule('no-product-comparisons', {
  valid: [
    // Scrivener's own files, settings and projects, which the commands work on.
    {
      filename,
      options,
      code: `const help = "Without it, the command uses Scrivener's names for these styles.";`,
    },
    {
      filename,
      options,
      code: "const help = 'Set the item that Scrivener opens the project on, in the editor.';",
    },
    {
      filename,
      options,
      code: "const help = 'Set up the git repository to merge Scrivener projects with scriv-tools.';",
    },
    {
      filename,
      options,
      code: "const help = 'One driver keeps the search index, which Scrivener makes again.';",
    },
    {
      filename,
      options,
      code: `const help = "Delete its entries in Scrivener's indexes of the snapshots of the item.";`,
    },
    {
      filename,
      options,
      code: "const help = 'The copy leaves out what Scrivener keeps for one person.';",
    },
    {
      filename,
      options,
      code: "const help = 'Some names come from Scrivener: the names of the folders.';",
    },
    { filename, options, code: "const help = 'An icon of Scrivener, by its name.';" },
    { filename, options, code: "const help = 'Read, compile and change Scrivener 3 projects.';" },
    { filename, options, code: 'const out = `Compiled ${name} to MultiMarkdown.`;' },
    { filename, options, code: "const count = 3; const word = 'last';" },
    // The brand's own files and settings.
    { filename, options, code: "const help = 'Open the folder as a VS Code workspace.';" },
    {
      filename,
      options,
      code: '/** Reads the VS Code settings file. */\nexport const settings = 1;',
    },
    // A plain statement about the brand is no comparison.
    { filename, options, code: "const help = 'Waits until Scrivener closes the project.';" },
    {
      filename,
      options,
      code: "const help = 'Scrivener does not lock the file while it is open.';",
    },
    { filename, options, code: "const help = 'Editors such as VS Code open the folder.';" },
    { filename, options, code: "const help = 'Editors such as VS Code.';" },
    { filename, options, code: `const help = "Editors such as VS Code's own open the folder.";` },
    {
      filename,
      options,
      code: "const help = 'A new style is plain until Scrivener gives it a look.';",
    },
    { filename, options, code: "const help = 'Scrivener makes no layout from scratch.';" },
    {
      filename,
      options,
      code: "const help = 'Scrivener asks first, as a delete cannot be undone.';",
    },
    // "As <brand> does not ..." gives a cause.
    {
      filename,
      options,
      code: "const help = 'As Scrivener does not lock the file, the watcher reads it.';",
    },
    { filename, options, code: "const help = 'As Scrivener did not save it, the file is empty.';" },
    // Line comments with code or a blank line between them are read apart.
    { filename, options, code: '// Folds each block, like\nexport const fold = 1;\n// VS Code.' },
    { filename, options, code: '// Folds each block, like\n\n// VS Code.\nexport const fold = 1;' },
    // The near misses of each form.
    { filename, options, code: "const help = 'Scrivener likes no lock on the file.';" },
    { filename, options, code: "const help = 'VS Code does as the settings say.';" },
    { filename, options, code: "const help = 'As Scrivener writes the file, the watcher waits.';" },
    { filename, options, code: "const help = 'The way Scrivener stores the binder is one file.';" },
    { filename, options, code: "const help = 'Scrivener keeps similar folds.';" },
    { filename, options, code: "const help = 'Opens the Scrivener-linked file.';" },
    { filename, options, code: "const help = 'Keeps it as in the last run, for Scrivener.';" },
    { filename, options, code: `const help = "Scrivener's RTF holds the text.";` },
    // doesn't or didn't with a further word gives a cause.
    {
      filename,
      options,
      code: `const help = "As Scrivener doesn't lock the file, the watcher reads it.";`,
    },
    { filename, options, code: "const help = 'As Scrivener didn’t save it, the file is empty.';" },
    // The near misses of the as, would and the way forms.
    {
      filename,
      options,
      code: "const help = 'As Scrivener saves the file, the watcher reloads it.';",
    },
    { filename, options, code: "const help = 'Saves it as Scrivener-ready text.';" },
    { filename, options, code: "const help = 'VS Code would fold it as well.';" },
    { filename, options, code: "const help = 'The way Scrivener writes the file is fixed.';" },
    // wouldn't with a further word gives a cause.
    {
      filename,
      options,
      code: `const help = "As VS Code wouldn't open it, the command opens the folder.";`,
    },
    // A conjunction before it or them ends the form.
    { filename, options, code: "const help = 'Opens the file as Scrivener if it is installed.';" },
    { filename, options, code: "const help = 'Shows the editor as VS Code when it is set.';" },
    {
      filename,
      options,
      code: "const help = 'Names the app as Scrivener so it opens .scriv files.';",
    },
    { filename, options, code: "const help = 'Folds them the way Scrivener and it agree.';" },
    {
      filename,
      options,
      code: "const help = 'Keeps the app as VS Code but it reads the settings.';",
    },
    {
      filename,
      options,
      code: "const help = 'Saves the file as Scrivener because it locks the folder.';",
    },
    { filename, options, code: "const help = 'Opens it as VS Code unless it is closed.';" },
    // the way <product> with no would after it.
    {
      filename,
      options,
      code: "const help = 'The way VS Code stores the folds would change the file.';",
    },
    { filename, options, code: "const help = 'VS Code would fold them the way it likes.';" },
    // The rule does not read a directive comment, so its reason may say how the brand behaves.
    {
      filename,
      options,
      code: "// oxlint-disable-next-line no-console -- logs the way Scrivener does\nconsole.info('x');",
    },
    {
      filename,
      options,
      code: '/* oxlint-disable no-console -- as Scrivener does, it logs each save */\nexport const x = 1;',
    },
    {
      filename,
      options,
      code: "// eslint-disable-next-line no-console -- like VS Code, it logs\nconsole.info('x');",
    },
    // A brand that ends in a mark is still a whole word.
    { filename, code: "const help = 'Builds it unlike C++x.';", options: [['C++']] },
    // The near misses of the one, a and an, does, by and subject forms.
    { filename, options, code: "const help = 'Scrivener shows one document at a time.';" },
    { filename, options, code: "const help = 'Names the app as Scrivener so it opens a file.';" },
    { filename, options, code: "const help = 'Opens the file as Scrivener when one is open.';" },
    {
      filename,
      options,
      code: "const help = 'As Scrivener also does not lock it, the watcher reads it.';",
    },
    { filename, options, code: "const help = 'Opens the file as Scrivener if it does.';" },
    { filename, options, code: "const help = 'Writes the file as it does each time.';" },
    { filename, options, code: `const help = "Sorts the items by Scrivener's binder order.";` },
    {
      filename,
      options,
      code: "const help = 'Scrivener writes the file the same way each time.';",
    },
    { filename, options, code: "const help = 'Scrivener locks it. The app does the same.';" },
    {
      filename,
      options,
      code: `const help = "Deletes the entries Scrivener's index keeps for the item.";`,
    },
    {
      filename,
      options,
      code: `const help = "Lists the fields Scrivener's inspector holds for each item.";`,
    },
    // A preposition before a, an or one, and "as" with no mark before it, give no comparison.
    {
      filename,
      options,
      code: "const help = 'Opens the project as Scrivener in a new window.';",
    },
    { filename, options, code: "const help = 'Registers it as Scrivener for one person.';" },
    {
      filename,
      options,
      code: "const help = 'Reloads the binder as Scrivener saves a new version.';",
    },
    // The brand as an object, and what the brand owns showing its own data.
    {
      filename,
      options,
      code: "const help = 'Reads the Scrivener project, and writes each copy the same way.';",
    },
    {
      filename,
      options,
      code: "const help = 'Opens it when Scrivener closes, and the watcher does the same.';",
    },
    {
      filename,
      options,
      code: `const help = "Reads the title Scrivener's binder shows for each item.";`,
    },
    {
      filename,
      options,
      code: `const help = "Parses each date by Scrivener's rules for the format.";`,
    },
    // A brand that the option does not name is not checked.
    { filename, options, code: "const help = 'Lays out the page as Acme does.';" },
    // With no option, the rule checks no brand.
    { filename, code: "const help = 'Folders work as in Scrivener.';" },
  ],
  invalid: [
    // No Vitest config picks up a spec file, so it is source.
    {
      filename: '/repo/packages/scriv-tools/src/cli/help.spec.ts',
      options,
      code: "const help = 'Left as written, as Scrivener does.';",
      errors: [{ messageId: 'comparison' }],
    },
    {
      filename,
      options,
      code: "const help = 'Compiles them to MultiMarkdown as Scrivener does.';",
      errors: [{ messageId: 'comparison' }],
    },
    {
      filename,
      options,
      code: 'const out = `Left as written, as Scrivener does: ${names}`;',
      errors: [{ messageId: 'comparison' }],
    },
    {
      filename,
      options,
      code: 'const out = `${count} placeholders\\nlike Scrivener\\u0027s own.`;',
      errors: [{ messageId: 'comparison' }],
    },
    {
      filename,
      options,
      code: 'const out = String.raw`\\unicode, as Scrivener does`;',
      errors: [{ messageId: 'comparison' }],
    },
    {
      filename,
      options,
      code: "const help = 'Matches the default, as VS Code does.';",
      errors: [{ messageId: 'comparison', data: { brand: 'VS Code' } }],
    },
    {
      filename,
      options,
      code: "const help = 'A plain theme, unlike VS   Code.';",
      errors: [{ messageId: 'comparison', data: { brand: 'VS Code' } }],
    },
    {
      filename,
      code: "const help = 'Lays out the page as Acme does.';",
      options: [['Acme']],
      errors: [{ messageId: 'comparison', data: { brand: 'Acme' } }],
    },
    // "as" before what the brand owns.
    {
      filename,
      options,
      code: `const help = "Writes the file as VS Code's settings.json reads it.";`,
      errors: [{ messageId: 'comparison', data: { brand: 'VS Code' } }],
    },
    {
      filename,
      options,
      code: `const help = "The author, as Scrivener's Author Information gives it.";`,
      errors: [{ messageId: 'comparison', data: { brand: 'Scrivener' } }],
    },
    {
      filename,
      options,
      code: "const help = 'Saves the settings, as Scrivener’s Compile saves them.';",
      errors: [{ messageId: 'comparison', data: { brand: 'Scrivener' } }],
    },
    {
      filename,
      options,
      code: `const help = "The theme matches VS Code's.";`,
      errors: [{ messageId: 'comparison', data: { brand: 'VS Code' } }],
    },
    {
      filename,
      options,
      code: "const help = 'Saves the file faster than Scrivener.';",
      errors: [{ messageId: 'comparison', data: { brand: 'Scrivener' } }],
    },
    {
      filename,
      options,
      code: "const help = 'Keeps the folds, the same as VS Code.';",
      errors: [{ messageId: 'comparison', data: { brand: 'VS Code' } }],
    },
    {
      filename,
      options,
      code: "const help = 'Keeps the folds as in VS Code';",
      errors: [{ messageId: 'comparison', data: { brand: 'VS Code' } }],
    },
    {
      filename,
      options,
      code: "const help = 'Saves each draft, as Scrivener did.';",
      errors: [{ messageId: 'comparison', data: { brand: 'Scrivener' } }],
    },
    {
      filename,
      options,
      code: "const help = 'Keeps no lock, as Scrivener does not.';",
      errors: [{ messageId: 'comparison', data: { brand: 'Scrivener' } }],
    },
    // A comparison wrapped across two line comments, reported once, on the first.
    {
      filename,
      options,
      code: '// Folds each block of the outline, like\n// VS Code.\nexport const fold = 1;',
      errors: [{ messageId: 'comparison', data: { brand: 'VS Code' }, line: 1 }],
    },
    {
      filename,
      options,
      code: 'export const fold = 1; // Folds each block, unlike VS\n  // Code.\n',
      errors: [{ messageId: 'comparison', data: { brand: 'VS Code' }, line: 1 }],
    },
    // A line comment after a block comment, or after a blank line, starts a run of its own.
    {
      filename,
      options,
      code: '/* Folds. */\n// Folds it like VS Code.\n\n// Folds it like Scrivener.\nexport const fold = 1;',
      errors: [
        { messageId: 'comparison', data: { brand: 'VS Code' }, line: 2 },
        { messageId: 'comparison', data: { brand: 'Scrivener' }, line: 4 },
      ],
    },
    // Each form of a comparison.
    {
      filename,
      options,
      code: "const help = 'Editors like VS Code open the folder.';",
      errors: [{ messageId: 'comparison', data: { brand: 'VS Code' } }],
    },
    {
      filename,
      options,
      code: "const help = 'A plain theme, unlike Scrivener.';",
      errors: [{ messageId: 'comparison', data: { brand: 'Scrivener' } }],
    },
    {
      filename,
      options,
      code: `const help = "Saves the text as Scrivener's RTF.";`,
      errors: [{ messageId: 'comparison', data: { brand: 'Scrivener' } }],
    },
    {
      filename,
      options,
      code: `const help = "Saves it, as Scrivener's Compile saves the settings.";`,
      errors: [{ messageId: 'comparison', data: { brand: 'Scrivener' } }],
    },
    {
      filename,
      options,
      code: `const help = "Within them, as Scrivener's Search Binder Selection Only takes them.";`,
      errors: [{ messageId: 'comparison', data: { brand: 'Scrivener' } }],
    },
    {
      filename,
      options,
      code: "const help = 'Folds each block, as does VS Code.';",
      errors: [{ messageId: 'comparison', data: { brand: 'VS Code' } }],
    },
    {
      filename,
      options,
      code: "const help = 'Reads the file as Scrivener writes it.';",
      errors: [{ messageId: 'comparison', data: { brand: 'Scrivener' } }],
    },
    {
      filename,
      options,
      code: "const help = 'Reads the files as VS Code opens them.';",
      errors: [{ messageId: 'comparison', data: { brand: 'VS Code' } }],
    },
    {
      filename,
      options,
      code: "const help = 'Folds them the way Scrivener does.';",
      errors: [{ messageId: 'comparison', data: { brand: 'Scrivener' } }],
    },
    {
      filename,
      options,
      code: "const help = 'Similar to Scrivener, it keeps the folds.';",
      errors: [{ messageId: 'comparison', data: { brand: 'Scrivener' } }],
    },
    {
      filename,
      options,
      code: "const help = 'A Scrivener-like outline.';",
      errors: [{ messageId: 'comparison', data: { brand: 'Scrivener' } }],
    },
    {
      filename,
      options,
      code: "const help = 'A VS Code-like theme.';",
      errors: [{ messageId: 'comparison', data: { brand: 'VS Code' } }],
    },
    {
      filename,
      options,
      code: "const help = 'Just as in Scrivener the binder holds them.';",
      errors: [{ messageId: 'comparison', data: { brand: 'Scrivener' } }],
    },
    // A directive comment stays out of every run, so a run under it is reported on the line that
    // the directive covers. RuleTester applies no directive, so the report shows.
    {
      filename,
      options,
      code: `// oxlint-disable-next-line magicians/no-product-comparisons -- the format is the spec\n// Saves the text as\n// Scrivener's RTF.\nexport const rtf = 1;`,
      errors: [{ messageId: 'comparison', line: 2 }],
    },
    {
      filename,
      options,
      code: `// Saves the text\n// oxlint-disable-next-line magicians/no-product-comparisons -- the format is the spec\n// as Scrivener's RTF.\nexport const rtf = 1;`,
      errors: [{ messageId: 'comparison', line: 3 }],
    },
    // doesn't and didn't, and "the same way".
    {
      filename,
      options,
      code: `const help = "Keeps it, as Scrivener doesn't.";`,
      errors: [{ messageId: 'comparison', data: { brand: 'Scrivener' } }],
    },
    {
      filename,
      options,
      code: "const help = 'Saved no draft, as Scrivener didn’t.';",
      errors: [{ messageId: 'comparison', data: { brand: 'Scrivener' } }],
    },
    {
      filename,
      options,
      code: "const help = 'Folds them the same way VS Code does.';",
      errors: [{ messageId: 'comparison', data: { brand: 'VS Code' } }],
    },
    {
      filename,
      options,
      code: `const help = "Keeps no lock, the way Scrivener doesn't.";`,
      errors: [{ messageId: 'comparison', data: { brand: 'Scrivener' } }],
    },
    // The as, would and the way forms.
    {
      filename,
      options,
      code: "const help = 'As Scrivener saves it, the watcher reloads the file.';",
      errors: [{ messageId: 'comparison', data: { brand: 'Scrivener' } }],
    },
    {
      filename,
      options,
      code: "const help = 'Known to users as Scrivener.';",
      errors: [{ messageId: 'comparison', data: { brand: 'Scrivener' } }],
    },
    {
      filename,
      options,
      code: "const help = 'Folds it as VS Code would.';",
      errors: [{ messageId: 'comparison', data: { brand: 'VS Code' } }],
    },
    {
      filename,
      options,
      code: "const help = 'Reads the file the way Scrivener writes it.';",
      errors: [{ messageId: 'comparison', data: { brand: 'Scrivener' } }],
    },
    {
      filename,
      options,
      code: "const help = 'Folds them the same way VS Code folds them.';",
      errors: [{ messageId: 'comparison', data: { brand: 'VS Code' } }],
    },
    // wouldn't, as would not is.
    {
      filename,
      options,
      code: `const help = "Folds it as VS Code wouldn't.";`,
      errors: [{ messageId: 'comparison', data: { brand: 'VS Code' } }],
    },
    {
      filename,
      options,
      code: "const help = 'Folds it as VS Code wouldn’t.';",
      errors: [{ messageId: 'comparison', data: { brand: 'VS Code' } }],
    },
    {
      filename,
      options,
      code: "const help = 'Folds it as VS Code would not.';",
      errors: [{ messageId: 'comparison', data: { brand: 'VS Code' } }],
    },
    // A verb before it or them, after a conjunction is ruled out.
    {
      filename,
      options,
      code: "const help = 'Reads the file as Scrivener writes it, when it opens.';",
      errors: [{ messageId: 'comparison', data: { brand: 'Scrivener' } }],
    },
    // the way <product> would, wouldn't and would not.
    {
      filename,
      options,
      code: "const help = 'Folds them the way VS Code would.';",
      errors: [{ messageId: 'comparison', data: { brand: 'VS Code' } }],
    },
    {
      filename,
      options,
      code: `const help = "Folds them the same way Scrivener wouldn't.";`,
      errors: [{ messageId: 'comparison', data: { brand: 'Scrivener' } }],
    },
    {
      filename,
      options,
      code: "const help = 'Folds them the way VS Code would not.';",
      errors: [{ messageId: 'comparison', data: { brand: 'VS Code' } }],
    },
    // A comment that only names a directive later on is read.
    {
      filename,
      options,
      code: '// Logs like VS Code; see oxlint-disable-next-line.\nexport const x = 1;',
      errors: [{ messageId: 'comparison', data: { brand: 'VS Code' } }],
    },
    {
      filename,
      options,
      code: '/* Folds like Scrivener, with no eslint-disable */\nexport const x = 1;',
      errors: [{ messageId: 'comparison', data: { brand: 'Scrivener' } }],
    },
    // A brand that ends in a mark.
    {
      filename,
      code: "const help = 'A plain build, unlike C++.';",
      options: [['C++']],
      errors: [{ messageId: 'comparison', data: { brand: 'C++' } }],
    },
    {
      filename,
      options,
      code: '// Keeps the line endings, as Scrivener does.\nexport const eol = 1;',
      errors: [{ messageId: 'comparison', data: { brand: 'Scrivener' } }],
    },
    {
      filename,
      options,
      code: '/**\n * Folds each block, like VS Code.\n */\nexport function fold() {}',
      errors: [{ messageId: 'comparison', data: { brand: 'VS Code' } }],
    },
    // The formatter wraps a TSDoc block, so a comparison can run across two of its lines.
    {
      filename,
      options,
      code: '/**\n * Folds each block of the outline, like\n * VS Code.\n */\nexport function fold() {}',
      errors: [{ messageId: 'comparison', data: { brand: 'VS Code' } }],
    },
    {
      filename,
      options,
      code: '/**\n * Folds each block of the outline, unlike VS\n * Code.\n */\nexport const fold = 1;',
      errors: [{ messageId: 'comparison', data: { brand: 'VS Code' } }],
    },
    // A verb with one, a or an after "as <brand>".
    {
      filename,
      options,
      code: "const help = 'The Replace field under the search, as VS Code shows one.';",
      errors: [{ messageId: 'comparison', data: { brand: 'VS Code' } }],
    },
    {
      filename,
      options,
      code: "const help = 'Grey italic, as Scrivener shows a type from the structure.';",
      errors: [{ messageId: 'comparison', data: { brand: 'Scrivener' } }],
    },
    {
      filename,
      options,
      code: "const help = 'Adds the row, as Scrivener adds an item.';",
      errors: [{ messageId: 'comparison', data: { brand: 'Scrivener' } }],
    },
    // "as <brand> does", with words between, and "as it does in <brand>".
    {
      filename,
      options,
      code: "const help = 'Keeps the folds, as VS Code also does.';",
      errors: [{ messageId: 'comparison', data: { brand: 'VS Code' } }],
    },
    {
      filename,
      options,
      code: "const help = 'Saves each draft, as Scrivener for Windows does.';",
      errors: [{ messageId: 'comparison', data: { brand: 'Scrivener' } }],
    },
    {
      filename,
      options,
      code: "const help = 'Turned off, a setting keeps its value, as it does in Scrivener.';",
      errors: [{ messageId: 'comparison', data: { brand: 'Scrivener' } }],
    },
    // "by <brand>'s names".
    {
      filename,
      options,
      code: `const help = "The window's commands for its editor groups, by VS Code's names.";`,
      errors: [{ messageId: 'comparison', data: { brand: 'VS Code' } }],
    },
    {
      filename,
      options,
      code: "const help = 'A backup on the desktop, by Scrivener’s word.';",
      errors: [{ messageId: 'comparison', data: { brand: 'Scrivener' } }],
    },
    // The brand, or what it owns, as the subject.
    {
      filename,
      options,
      code: `const help = "Scrivener's Edit > Move moves text the same way: up or down.";`,
      errors: [{ messageId: 'comparison', data: { brand: 'Scrivener' } }],
    },
    {
      filename,
      options,
      code: "const help = 'Opens the last document. Scrivener does the same.';",
      errors: [{ messageId: 'comparison', data: { brand: 'Scrivener' } }],
    },
    {
      filename,
      options,
      code: `const help = "The Replace field VS Code's search shows under its search field.";`,
      errors: [{ messageId: 'comparison', data: { brand: 'VS Code' } }],
    },
    {
      filename,
      options,
      code: `const help = "The find field that Scrivener's toolbar offers in its place.";`,
      errors: [{ messageId: 'comparison', data: { brand: 'Scrivener' } }],
    },
    {
      filename,
      options,
      code: `const help = "Moves text the same way Scrivener's Edit > Move does.";`,
      errors: [{ messageId: 'comparison', data: { brand: 'Scrivener' } }],
    },
  ],
});
