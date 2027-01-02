/**
 * The name of the live check that runs, in a file of the run's own TMPDIR. A check that waits for a
 * program holds up its worker, which then tells Vitest nothing, so the worker writes the name first.
 */
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** The file, in the TMPDIR that `testGlobalSetup` gives the run and each of its workers. */
const nameFile = () => join(tmpdir(), 'live-check-now');

/** Writes the name of the check that starts now. */
export function nameCheck(name: string): void {
  writeFileSync(nameFile(), name);
}

/** Takes the name away, once no check of a file runs. */
export function noCheck(): void {
  rmSync(nameFile(), { force: true });
}

/** The name of the check that runs, or none when no worker wrote one. */
export function checkNow(): string | undefined {
  try {
    return readFileSync(nameFile(), 'utf8');
  } catch {
    return undefined;
  }
}
