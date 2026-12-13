import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

/** The workspace root above `from`: the nearest folder that holds a `pnpm-workspace.yaml`, or none. */
export function workspaceRoot(from: string): string | undefined {
  for (let folder = from; ; folder = dirname(folder)) {
    if (existsSync(join(folder, 'pnpm-workspace.yaml'))) {
      return folder;
    }
    if (dirname(folder) === folder) {
      return undefined;
    }
  }
}
