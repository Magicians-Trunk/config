import type { Context } from 'vite-plus/lint/plugins';

/** What a rule's option holds: a JSON value, or nothing when the setting gives none. */
type Option = Context['options'][number] | undefined;

/**
 * A rule's built-in list, then each string of `option`, once each. A rule whose option adds to a
 * list, such as `['error', ['Acme']]`, reads the list with it.
 */
export function addedTo(builtIn: readonly string[], option: Option): string[] {
  const added = Array.isArray(option)
    ? option.filter((value): value is string => typeof value === 'string')
    : [];
  return [...new Set([...builtIn, ...added])];
}

/** The value of `key` in a rule's first option, an object such as `{ folders: ['apps'] }`. */
export function optionAt(context: Context, key: string): Option {
  const [option] = context.options;
  return typeof option === 'object' && option !== null && !Array.isArray(option)
    ? option[key]
    : undefined;
}
