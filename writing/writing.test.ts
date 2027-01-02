import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { runWritingCheck } from './writing.ts';

/**
 * What the faked stdin and git give, as each test sets it. `files` holds the text of each Markdown
 * file by name, and `deleted` the names that git still lists after their files went.
 */
const given = vi.hoisted(() => ({
  stdin: '',
  log: '',
  gitArgs: [] as readonly string[],
  files: {} as Record<string, string>,
  deleted: [] as string[],
}));

// The check's reads of stdin, by its file descriptor, and of the Markdown files are faked. Any other
// read reaches the disk.
vi.mock('node:fs', async (real) => {
  const fs = await real<typeof import('node:fs')>();
  const readFileSync = (...args: Parameters<typeof fs.readFileSync>) =>
    args[0] === 0 ? given.stdin : (given.files[String(args[0])] ?? fs.readFileSync(...args));
  const faked = { readFileSync, existsSync: (path: string) => path in given.files };
  return { ...fs, ...faked, default: { ...fs, ...faked } };
});
vi.mock('node:child_process', () => ({
  execFileSync: (_command: string, args: readonly string[]) => {
    given.gitArgs = args;
    if (args.includes('gone..HEAD')) {
      throw new Error('fatal: bad revision');
    }
    return args[0] === 'ls-files'
      ? [...Object.keys(given.files), ...given.deleted].map((name) => `${name}\0`).join('')
      : given.log;
  },
}));

/** One commit as the faked `git log` gives it. */
const commit = (hash: string, message: string, trailers = '') =>
  `${hash}\u0001${message}\u0001${trailers}\0`;

const { isTTY } = process.stdin;
let out = '';
let err = '';

beforeEach(() => {
  out = '';
  err = '';
  given.files = {};
  given.deleted = [];
  process.stdin.isTTY = false;
  vi.spyOn(process.stdout, 'write').mockImplementation((text) => {
    out += String(text);
    return true;
  });
  vi.spyOn(process.stderr, 'write').mockImplementation((text) => {
    err += String(text);
    return true;
  });
});

afterEach(() => {
  process.stdin.isTTY = isTTY;
  vi.restoreAllMocks();
});

/** The rule id of each finding in a text on stdin. */
async function found(text: string, ...rest: [Parameters<typeof runWritingCheck>[1]?]) {
  given.stdin = text;
  out = '';
  await runWritingCheck([], ...rest);
  return out
    .split('\n')
    .filter((line) => line !== '')
    .map((line) => line.split('  ').at(-1));
}

/** A sentence of `count` words. */
const words = (count: number) => `${Array.from({ length: count }, () => 'word').join(' ')}.`;

describe('runWritingCheck on stdin', () => {
  it('prints the place, the message and the rule id of a finding, and exits with 1', async () => {
    given.stdin = 'The watcher reports a rename.\n\nIt is worth flagging.\n';

    expect(await runWritingCheck([])).toBe(1);
    expect(out).toBe(
      'stdin:3:7  Say what breaks, and where, with no phrase that announces it.  banned-phrase\n',
    );
  });

  it('exits with 0 and prints nothing for a text with no finding', async () => {
    given.stdin = 'The watcher reports a rename as one event.\n';

    expect(await runWritingCheck([])).toBe(0);
    expect(out).toBe('');
  });

  it('finds a sentence of more than 25 words, and passes one of 25', async () => {
    expect(await found(`${words(25)} ${words(25)}`)).toEqual([]);
    expect(await found(words(26))).toEqual(['sentence-length']);
  });

  it('gives the column of a long sentence in a list, counted from its own line', async () => {
    given.stdin = `Changes:\n\n* One.\n* Two.\n* ${words(26)}\n`;

    await runWritingCheck([]);

    expect(out).toMatch(/^stdin:5:3 /);
  });

  it('finds each kind of banned phrase, whatever its case', async () => {
    expect(await found('One more thing. This should work. It is basically done.')).toEqual([
      'banned-phrase',
      'banned-phrase',
      'banned-phrase',
    ]);
    expect(await found('The job adjusts the clock.')).toEqual([]);
  });

  it('finds a semicolon, and passes one that ends an HTML entity or is in code', async () => {
    expect(await found('It reads; it writes.')).toEqual(['semicolon']);
    expect(await found('Lint &amp; format run `a; b`.\n\n```\na;\n```\n')).toEqual([]);
  });

  it('finds an emoji, and passes digits and signs that are none', async () => {
    expect(await found('Done \u{1F389} and \u2764\uFE0F.')).toEqual(['emoji', 'emoji']);
    expect(await found('It takes 10 s * 2 \u00A9.')).toEqual([]);
  });

  it('finds an issue number with no brackets, and passes one after a word GitHub reads', async () => {
    expect(await found('See #0 and issue number #0.')).toEqual([
      'bare-issue-number',
      'bare-issue-number',
    ]);
    expect(await found('The rename fix (#0, #0) landed.\n\nFixes #0\n\nMerge #0')).toEqual([]);
  });

  it('finds a label with no brackets, and passes a heading level', async () => {
    expect(await found('The P2 thing is first.')).toEqual(['bare-label']);
    expect(await found('The rename fix (P2) sets an H2 and ES2024.')).toEqual([]);
  });

  it('adds the rules of a project to its own, under a new id or an id it has', async () => {
    const text = 'Github reads it; the gizmo and this should work.';

    expect(
      await found(text, {
        'product-name': [{ pattern: '/\\bGithub\\b/', message: 'Write GitHub.' }],
        'banned-phrase': [{ pattern: '/\\bgizmo\\b/', message: 'Name the part.' }],
      }),
    ).toEqual(['product-name', 'semicolon', 'banned-phrase', 'banned-phrase']);
  });

  it('stops with 2 in a terminal with no text, and says how to give one', async () => {
    process.stdin.isTTY = true;

    expect(await runWritingCheck([])).toBe(2);
    expect(err).toContain('vp run writing:check --changes <base>');
  });

  it('stops with 2 on an option it does not have', async () => {
    expect(await runWritingCheck(['--since', 'main'])).toBe(2);
    expect(err).toContain("Unknown option '--since'");
  });
});

describe('runWritingCheck --changes', () => {
  it('checks the message of each commit since the base, and names the commit', async () => {
    given.log =
      commit('aaa1111', 'watcher: a rename is one event\n') +
      commit('bbb2222', 'watcher: it stops\n\nIt reads; it writes.\n');

    expect(await runWritingCheck(['--changes', 'origin/main'])).toBe(1);
    expect(given.gitArgs).toContain('origin/main..HEAD');
    expect(out).toBe(
      'commit bbb2222:3:9  Split the sentence at the semicolon into two.  semicolon\n',
    );
  });

  it('leaves out the trailers of a message', async () => {
    const trailers = 'Reviewed-by: A; B <a@example.com>\n';
    given.log = commit('ccc3333', `watcher: it stops\n\nIt closes.\n\n${trailers}`, trailers);

    expect(await runWritingCheck(['--changes', 'main'])).toBe(0);
  });

  it('exits with 0 when no commit is new', async () => {
    given.log = '';

    expect(await runWritingCheck(['--changes', 'main'])).toBe(0);
  });

  it('stops with 2, and what git says, when git has no such base', async () => {
    expect(await runWritingCheck(['--changes', 'gone'])).toBe(2);
    expect(err).toContain('bad revision');
  });
});

describe('runWritingCheck --markdown', () => {
  it('checks each Markdown file, and names the file of a finding', async () => {
    given.files = { 'README.md': 'It reads a file.\n', 'docs/a page.md': 'It reads; it writes.\n' };

    expect(await runWritingCheck(['--markdown'])).toBe(1);
    expect(out).toBe(
      'docs/a page.md:1:9  Split the sentence at the semicolon into two.  semicolon\n',
    );
  });

  it('asks git for the files that it tracks and the new ones, and for none that it ignores', async () => {
    await runWritingCheck(['--markdown']);

    expect(given.gitArgs).toEqual(
      expect.arrayContaining(['--cached', '--others', '--exclude-standard', ':(glob)**/*.md']),
    );
  });

  it('has git leave out each file or folder that it names, read as a plain path', async () => {
    await runWritingCheck(['--markdown', '--leave-out', 'README.md', '--leave-out', 'docs/[a]']);

    expect(given.gitArgs.slice(-2)).toEqual([
      ':(exclude,literal)README.md',
      ':(exclude,literal)docs/[a]',
    ]);
  });

  it('passes a file that is deleted and still in the index', async () => {
    given.deleted = ['gone.md'];

    expect(await runWritingCheck(['--markdown'])).toBe(0);
  });

  it('checks the commit messages too when it has a base', async () => {
    given.files = { 'README.md': 'It reads; it writes.\n' };
    given.log = commit('ddd4444', 'watcher: it stops; it starts\n');

    expect(await runWritingCheck(['--markdown', '--changes', 'main'])).toBe(1);
    expect(out).toMatch(/^commit ddd4444:.*\nREADME\.md:.*\n$/);
  });

  it('stops with 2 when it has a file to leave out and no Markdown to check', async () => {
    expect(await runWritingCheck(['--leave-out', 'README.md'])).toBe(2);
    expect(err).toContain('--leave-out goes with --markdown.');
  });
});
