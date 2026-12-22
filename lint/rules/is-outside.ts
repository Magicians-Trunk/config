import { sep } from 'node:path';

/**
 * Whether `path`, as `relative` gives it from a folder, leaves that folder. A name inside the
 * folder can start with two dots too, such as `..cache`.
 */
export function isOutside(path: string): boolean {
  return path === '..' || path.startsWith(`..${sep}`);
}
