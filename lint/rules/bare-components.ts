import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { descriptorOf } from './vue-setup-block.ts';

/** The file that holds a Nuxt app's config, at the top of the app's folder. */
export const NUXT_CONFIG = 'nuxt.config.ts';

/** Whether a folder is no part of an app: installed packages, or a folder that a tool writes. */
const isLeftOut = (name: string) => name === 'node_modules' || name.startsWith('.');

/** The `.vue` files in a folder of a Nuxt app, but none of another app inside it. */
function componentsIn(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) {
      return isLeftOut(entry.name) || existsSync(join(path, NUXT_CONFIG)) ? [] : componentsIn(path);
    }
    return entry.name.endsWith('.vue') ? [path] : [];
  });
}

/** Whether a component has no script, or only an empty one, which Vue's parser leaves out. */
function isBare(file: string): boolean {
  const { script, scriptSetup } = descriptorOf(file);
  return script === null && scriptSetup === null;
}

/**
 * The components of a Nuxt app that have no script, or only an empty one. Oxlint gives a rule none
 * of these files.
 */
export function bareComponentsIn(app: string): string[] {
  return componentsIn(app).filter(isBare);
}
