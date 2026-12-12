import { describe, expect, it } from 'vite-plus/test';
import { vitestCommand } from './vitest-run.ts';

describe('vitestCommand', () => {
  it('checks the coverage thresholds on a whole run', () => {
    expect(vitestCommand({}, [])).toBe('vp test run --coverage');
    expect(vitestCommand({ flags: ['--project', 'node'] }, [])).toBe(
      "vp test run --coverage '--project' 'node'",
    );
  });

  it('runs only the named files, and checks no coverage', () => {
    expect(vitestCommand({ flags: ['--project', 'node'] }, ['a.test.ts'])).toBe(
      "vp test run '--project' 'node' 'a.test.ts'",
    );
    expect(vitestCommand({}, ["it's.test.ts"])).toBe("vp test run 'it'\\''s.test.ts'");
  });
});
