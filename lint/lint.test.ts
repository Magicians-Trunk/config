import { describe, expect, it } from 'vite-plus/test';
import { lint, lintWithPlugins } from './lint.ts';

describe('lintWithPlugins', () => {
  it('reads each plugin that it names from the file given, and the rest from their packages', () => {
    const { jsPlugins, ...rest } = lintWithPlugins({ magicians: './lint/plugin.ts' });

    expect(jsPlugins).toEqual([
      { name: 'vite-plus', specifier: 'vite-plus/oxlint-plugin' },
      { name: 'magicians', specifier: './lint/plugin.ts' },
    ]);
    expect(rest.rules).toBe(lint.rules);
    expect(rest.overrides).toBe(lint.overrides);
  });

  it('keeps the settings of `lint` when it names no plugin', () => {
    expect(lintWithPlugins({})).toEqual(lint);
  });
});
