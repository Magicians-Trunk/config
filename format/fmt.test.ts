import { describe, expect, it } from 'vite-plus/test';
import { fmt } from './fmt.ts';

describe('fmt', () => {
  it('formats every Markdown file', () => {
    expect(fmt.ignorePatterns.filter((pattern) => /\.(?:md|mdx|markdown)\b/.test(pattern))).toEqual(
      [],
    );
  });

  it('formats nothing that a build or a test run writes', () => {
    expect(fmt.ignorePatterns).toEqual(
      expect.arrayContaining(['**/dist/**', '**/coverage/**', '**/.nuxt/**', '**/.output/**']),
    );
  });
});
