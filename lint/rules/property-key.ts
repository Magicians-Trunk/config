import type { ESTree } from 'vite-plus/lint/plugins';

/** A property's key as a name, written as `name`, `'name'` or `['name']`. */
export function keyName(key: ESTree.PropertyKey): string | undefined {
  if (key.type === 'Identifier') {
    return key.name;
  }
  return key.type === 'Literal' && typeof key.value === 'string' ? key.value : undefined;
}
