import type { Context } from 'vite-plus/lint/plugins';

/**
 * A rule's built-in list, then each string of its first option, once each. A rule whose option adds
 * to a list, such as `['error', ['Acme']]`, reads the list with it.
 */
export function addedTo(builtIn: readonly string[], context: Context): string[] {
  const [option] = context.options;
  const added = Array.isArray(option)
    ? option.filter((value): value is string => typeof value === 'string')
    : [];
  return [...new Set([...builtIn, ...added])];
}
