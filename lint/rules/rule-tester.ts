import { RuleTester } from 'vite-plus/lint/plugins-dev';
import { describe, it } from 'vite-plus/test';
import plugin from '../plugin.ts';

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

/** The cases of one rule, as RuleTester runs them. */
type Cases = Parameters<RuleTester['run']>[2];

/**
 * Runs `cases` against the `magicians` plugin's rule `name`, each case as a Vitest test, in a group
 * named `title`.
 */
export function testRule(name: string, cases: Cases, title = name): void {
  new RuleTester().run(title, plugin.rules[name]!, cases);
}
