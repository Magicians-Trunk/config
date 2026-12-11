import { spawnSync } from 'node:child_process';

/**
 * Runs every command in `cwd`, one after another, even after one fails, and lists every failure
 * at the end. Returns 0 only when every command passed. Vite Task stops a run at its first
 * failure and kills what else is running, so one check's errors would hide the next one's.
 */
export function everyCommand(commands: string[], cwd = process.cwd()): number {
  const failed: string[] = [];
  for (const command of commands) {
    process.stdout.write(`$ ${command}\n`);
    const { status, signal } = spawnSync(command, { cwd, shell: true, stdio: 'inherit' });
    if (status !== 0) {
      failed.push(`  ${command} (${signal ?? `exit code ${status}`})`);
    }
  }
  if (failed.length === 0) {
    return 0;
  }
  console.error(`${failed.length} of ${commands.length} failed:\n${failed.join('\n')}`);
  return 1;
}
