/** The one export of the rule's package that the writing check reads. The package ships no types. */
declare module 'textlint-rule-en-max-word-count' {
  import type { TextlintKernelRule } from '@textlint/kernel';

  const rule: { default: TextlintKernelRule['rule'] };
  export default rule;
}
