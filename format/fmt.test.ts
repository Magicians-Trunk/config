import { describe, expect, it } from 'vite-plus/test';
import { fmt } from './fmt.ts';

describe('fmt', () => {
  it('formats no Markdown, since the docs sync writes every Markdown page', () => {
    expect(fmt.ignorePatterns).toContain('**/*.md');
  });

  it('formats nothing that a build or a test run writes', () => {
    expect(fmt.ignorePatterns).toEqual(
      expect.arrayContaining(['**/dist/**', '**/coverage/**', '**/.nuxt/**', '**/.output/**']),
    );
  });
});
