import * as fs from 'node:fs';
import { tmpdir } from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { release, releasePack, runRelease } from './release.ts';
import type { ReleasedPackage } from './release.ts';

/** How the faked tools answer, as each test sets it. */
const tools = vi.hoisted(() => ({
  /** What `git status --porcelain` prints. */
  status: '',
  /** The files `tar -tzf` lists in the tarball. */
  held: ['package/LICENSE', 'package/NOTICE', 'package/package.json'],
  /** The repository's root, which `git rev-parse --show-toplevel` prints. */
  root: '',
  /** The files beside `package.json` while the pack ran. */
  besidePack: [] as string[],
  /** Whether `vp pack` fails. */
  bundleFails: false,
}));

/** Answers a call of git, vp or tar as the tool would, on the test's folders. */
function answer(command: string, args: readonly string[], options: { cwd: string }): string {
  const line = [command, ...args].join(' ');
  if (line === 'git rev-parse --show-toplevel') {
    return `${tools.root}\n`;
  }
  if (line === 'git status --porcelain -- .') {
    return tools.status;
  }
  if (line === 'git rev-parse --short HEAD') {
    return 'abc1234\n';
  }
  if (command === 'vp' && args[0] === 'pm') {
    tools.besidePack = fs.readdirSync(options.cwd).toSorted();
    fs.writeFileSync(path.join(args[3]!, 'notes-1.2.3.tgz'), '');
    return '';
  }
  if (command === 'vp' && args[0] === 'pack') {
    if (tools.bundleFails) {
      throw new Error('vp pack failed');
    }
    fs.mkdirSync(args[2]!, { recursive: true });
    fs.writeFileSync(path.join(args[2]!, 'notes.mjs'), '#!/usr/bin/env node\n');
    return '';
  }
  if (command === 'tar') {
    return `${tools.held.join('\n')}\n`;
  }
  throw new Error(`No fake for ${line}`);
}

vi.mock('node:child_process', () => ({ execFileSync: vi.fn<typeof answer>(answer) }));

let notes: ReleasedPackage;
let releases: string;

beforeEach(() => {
  tools.root = fs.mkdtempSync(path.join(tmpdir(), 'release-'));
  tools.status = '';
  tools.held = ['package/LICENSE', 'package/NOTICE', 'package/package.json'];
  tools.bundleFails = false;
  fs.writeFileSync(path.join(tools.root, 'LICENSE'), 'Apache-2.0\n');
  fs.writeFileSync(path.join(tools.root, 'NOTICE'), 'Notice\n');
  const packageDir = path.join(tools.root, 'packages', 'notes');
  fs.mkdirSync(packageDir, { recursive: true });
  fs.writeFileSync(path.join(packageDir, 'package.json'), '{ "version": "1.2.3" }\n');
  notes = { packageDir, tool: 'notes' };
  releases = path.join(tools.root, 'releases');
});

afterEach(() => {
  fs.rmSync(tools.root, { recursive: true, force: true });
  vi.restoreAllMocks();
});

describe('release', () => {
  it('puts the tarball, the command line and its release file in a folder named by version and commit', () => {
    const out = release(notes, releases);
    expect(out).toBe(path.join(releases, '1.2.3-abc1234'));
    expect(fs.readdirSync(out).toSorted()).toEqual(['bin', 'notes-1.2.3.tgz']);
    expect(fs.readdirSync(path.join(out, 'bin')).toSorted()).toEqual([
      'notes.mjs',
      'notes.release.json',
    ]);
    expect(
      JSON.parse(fs.readFileSync(path.join(out, 'bin', 'notes.release.json'), 'utf8')),
    ).toEqual({ version: '1.2.3', commit: 'abc1234' });
  });

  it('puts the repository’s LICENSE and NOTICE beside package.json for the pack, then takes them away', () => {
    release(notes, releases);
    expect(tools.besidePack).toEqual(['LICENSE', 'NOTICE', 'package.json']);
    expect(fs.readdirSync(notes.packageDir)).toEqual(['package.json']);
  });

  it('keeps a LICENSE of the package’s own', () => {
    fs.writeFileSync(path.join(notes.packageDir, 'LICENSE'), 'Own\n');
    release(notes, releases);
    expect(fs.readFileSync(path.join(notes.packageDir, 'LICENSE'), 'utf8')).toBe('Own\n');
  });

  it('adds -dirty after the commit when the checkout has changes not committed', () => {
    tools.status = ' M src/cli.ts\n';
    expect(path.basename(release(notes, releases))).toBe('1.2.3-abc1234-dirty');
  });

  it('never writes over a release that is there', () => {
    release(notes, releases);
    expect(() => release(notes, releases)).toThrow(
      `${path.join(releases, '1.2.3-abc1234')} is already there. A release never writes over another. Raise the version in package.json.`,
    );
  });

  it('stops when package.json gives no version', () => {
    fs.writeFileSync(path.join(notes.packageDir, 'package.json'), '{}\n');
    expect(() => release(notes, releases)).toThrow(
      'package.json gives no version. Add its "version" field.',
    );
  });

  it('stops when package.json holds null, which gives no version', () => {
    fs.writeFileSync(path.join(notes.packageDir, 'package.json'), 'null\n');
    expect(() => release(notes, releases)).toThrow(
      'package.json gives no version. Add its "version" field.',
    );
  });

  it('stops when the tarball holds no NOTICE, and leaves no folder behind', () => {
    tools.held = ['package/LICENSE', 'package/package.json'];
    expect(() => release(notes, releases)).toThrow('notes-1.2.3.tgz holds no package/NOTICE');
    expect(fs.readdirSync(releases)).toEqual([]);
  });

  it('leaves no folder behind when the bundle fails', () => {
    tools.bundleFails = true;
    expect(() => release(notes, releases)).toThrow('vp pack failed');
    expect(fs.readdirSync(releases)).toEqual([]);
  });
});

describe('runRelease', () => {
  it('makes the release, and says where its command line is and how to link it', () => {
    const said = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
    runRelease(notes, [releases]);
    const out = path.join(releases, '1.2.3-abc1234');
    const bin = path.join(out, 'bin', 'notes.mjs');
    expect(said).toHaveBeenCalledWith(`\nReleased ${out}\n  ${bin}\n\nTo link it: ${bin} link\n`);
  });

  it('needs the folder that releases go in', () => {
    expect(() => runRelease(notes, [])).toThrow(
      'Name the folder releases go in: vp run release <folder>',
    );
  });
});

describe('releasePack', () => {
  it('bundles src/cli.ts with every dependency into the command line named after the tool, for Node', () => {
    expect(releasePack('notes')).toMatchObject({
      entry: { notes: 'src/cli.ts' },
      platform: 'node',
      format: 'esm',
      fixedExtension: true,
      deps: { alwaysBundle: [/./] },
      dts: false,
    });
  });
});
