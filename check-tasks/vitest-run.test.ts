import { describe, expect, it } from 'vite-plus/test';
import { taskCommand, vitestCommand } from './vitest-run.ts';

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

describe('taskCommand', () => {
  it("takes the task's settings, then the test files that `vp run` puts at the end", () => {
    const settings = '{"flags":["--project","node"]}';
    expect(taskCommand([settings, '--', 'a.test.ts', 'b.test.ts'])).toBe(
      "vp test run '--project' 'node' 'a.test.ts' 'b.test.ts'",
    );
    expect(taskCommand([settings, 'a.test.ts'])).toBe("vp test run '--project' 'node' 'a.test.ts'");
  });

  it('checks the coverage thresholds when it gets no test file', () => {
    expect(taskCommand(['{}'])).toBe('vp test run --coverage');
    expect(taskCommand(['{}', '--'])).toBe('vp test run --coverage');
    expect(taskCommand([])).toBe('vp test run --coverage');
  });
});
