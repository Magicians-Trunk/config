/**
 * The writing check: what a rule can measure in the text written about the code, such as a commit
 * message or the text of a pull request. textlint reads the text as Markdown, so the check leaves
 * out code. Its rules are data, in `rules.json`.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { TextlintKernel } from '@textlint/kernel';
import type { TextlintKernelRule, TextlintMessage } from '@textlint/kernel';
import markdown from '@textlint/textlint-plugin-markdown';
import patternRule from '@textlint-rule/textlint-rule-pattern';
import type { Pattern } from '@textlint-rule/textlint-rule-pattern';
import maxWordCount from 'textlint-rule-en-max-word-count';
import ownRules from './rules.json' with { type: 'json' };

/** The file descriptor of stdin. */
const STDIN = 0;

/** The exit codes of the check. */
const EXIT = { clean: 0, found: 1, usage: 2 } as const;

/** What the check prints for a command line that it does not take. */
const USAGE = 'Give the text on stdin, or name a base: vp run writing:check --changes <base>';

/**
 * A project's own rules, by rule id. Each is a list of patterns, as `@textlint-rule/pattern` takes
 * them: a `pattern`, the `message` of a finding, and what it `allows`. The patterns of an id that
 * the check has go on top of the check's own.
 */
export type WritingRules = Record<string, Pattern[]>;

/** A text to check, and the name of its place, such as `stdin` or `commit 1a2b3c4`. */
interface Text {
  place: string;
  text: string;
}

/**
 * A finding as the check prints it. The sentence rule gives a wrong column in a list, and a right
 * offset, so the column comes from the offset.
 */
function finding(place: string, text: string, { line, range, message, ruleId }: TextlintMessage) {
  const [start] = range;
  const column = start - text.lastIndexOf('\n', start - 1);
  return `${place}:${line}:${column}  ${message}  ${ruleId}\n`;
}

/** Each rule as textlint takes it: the sentence length, then the check's own and the project's. */
function textlintRules(projectRules: WritingRules): TextlintKernelRule[] {
  const own: WritingRules = ownRules.patterns;
  const ids = new Set([...Object.keys(own), ...Object.keys(projectRules)]);
  return [
    {
      ruleId: ownRules.sentence.id,
      rule: maxWordCount.default,
      options: { max: ownRules.sentence.maxWords },
    },
    ...[...ids].map((ruleId): TextlintKernelRule => ({
      ruleId,
      rule: (context) =>
        patternRule.default.linter(context, {
          patterns: [...(own[ruleId] ?? []), ...(projectRules[ruleId] ?? [])],
        }),
    })),
  ];
}

/** One commit of `git log` as a text, without the trailers that git reads at the message's end. */
function commitText(entry: string): Text {
  const [hash, message = '', trailers = ''] = entry.split('\u0001');
  const end = trailers.trim() === '' ? message.length : message.lastIndexOf(trailers.trim());
  return { place: `commit ${hash}`, text: message.slice(0, end) };
}

/** The message of each commit since `base`. */
function commitMessages(base: string): Text[] {
  const log = execFileSync(
    'git',
    ['log', '-z', '--format=%h%x01%B%x01%(trailers)', '--end-of-options', `${base}..HEAD`, '--'],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  );
  return log
    .split('\0')
    .filter((entry) => entry !== '')
    .map(commitText);
}

/** What `args` asks to check. It throws for another argument, a base git has not, or no text. */
function textsOf(args: readonly string[]): Text[] {
  const { values } = parseArgs({ args: [...args], options: { changes: { type: 'string' } } });
  if (values.changes !== undefined) {
    return commitMessages(values.changes);
  }
  if (process.stdin.isTTY) {
    throw new Error('There is no text to check.');
  }
  return [{ place: 'stdin', text: readFileSync(STDIN, 'utf8') }];
}

/**
 * Runs a project's `writing:check` script. It checks the text on stdin, or with `--changes <base>`
 * the message of each commit since the base. It prints each finding on a line of its own: its
 * place, line and column, its message, and its rule id.
 *
 * @param args - The script's arguments.
 * @param projectRules - The project's own rules, on top of the check's own.
 * @returns The exit code: 0 with no finding, 1 with one or more, and 2 when there is no text to
 *   read, such as for a wrong command line.
 *
 * @example
 * ```ts
 * process.exitCode = await runWritingCheck(process.argv.slice(2), {
 *   'product-name': [{ pattern: '/\\bGithub\\b/', message: 'Write GitHub.' }],
 * });
 * ```
 */
export async function runWritingCheck(
  args: readonly string[],
  projectRules: WritingRules = {},
): Promise<number> {
  let texts: Text[];
  try {
    texts = textsOf(args);
  } catch (error) {
    process.stderr.write(`${String(error)}\n${USAGE}\n`);
    return EXIT.usage;
  }
  const kernel = new TextlintKernel();
  const options = {
    ext: '.md',
    plugins: [{ pluginId: 'markdown', plugin: markdown }],
    rules: textlintRules(projectRules),
  };
  const results = await Promise.all(
    texts.map(async ({ place, text }) => {
      const { messages } = await kernel.lintText(text, options);
      return messages.map((message) => finding(place, text, message));
    }),
  );
  const findings = results.flat();
  process.stdout.write(findings.join(''));
  return findings.length === 0 ? EXIT.clean : EXIT.found;
}
