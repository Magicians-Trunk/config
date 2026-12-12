import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, onTestFinished, vi } from 'vite-plus/test';
import { everyCommand } from './every-command.ts';

function failures(run: () => number): { status: number; report: string } {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  const status = run();
  const report = error.mock.calls.join('\n');
  error.mockRestore();
  return { status, report };
}

describe('everyCommand', () => {
  it('runs every command after one fails, and names each failure once at the end', () => {
    const folder = mkdtempSync(join(tmpdir(), 'every-command-'));
    onTestFinished(() => rmSync(folder, { recursive: true, force: true }));
    const { status, report } = failures(() =>
      everyCommand(['exit 2', 'touch ran', 'kill -9 $$'], folder),
    );
    expect(status).toBe(1);
    expect(report).toBe('2 of 3 failed:\n  exit 2 (exit code 2)\n  kill -9 $$ (SIGKILL)');
    expect(existsSync(join(folder, 'ran'))).toBe(true);
  });

  it('passes when every command passes', () => {
    expect(everyCommand(['true', 'true'])).toBe(0);
  });
});
