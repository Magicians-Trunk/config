import type { OxlintConfig, OxlintOverride } from 'vite-plus/lint';
import type { Rule } from 'vite-plus/lint/plugins';
import { RULES_TITLE } from './rule-url.ts';

/** The words of `lint` for each level that Oxlint prints: `deny` is `error`, `allow` is `off`. */
const LEVELS: Record<string, string> = { deny: 'error', allow: 'off' };

/** The levels that turn a rule or a category off. */
const OFF = new Set(['allow', 'off', 0]);

/** A rule's setting in a config's `rules`, where a rule that it does not name is off. */
type Setting = NonNullable<OxlintConfig['rules']>[string];

/** A rule's setting as `lint` writes it: its level, then each of its options, as JSON. */
function settingOf(rule: Setting): string {
  if (rule === undefined) {
    return '`off`';
  }
  const [level, ...options] = Array.isArray(rule) ? rule : [rule];
  const words = LEVELS[String(level)] ?? String(level);
  return [`\`${words}\``, ...options.map((option) => `\`${JSON.stringify(option)}\``)].join(', ');
}

/** The name of a rule's export: its id in camel case, as `no-magic-numbers` is `noMagicNumbers`. */
function exportOf(id: string): string {
  return id.replaceAll(/-(\w)/g, (_, letter: string) => letter.toUpperCase());
}

/** The entry of the `magicians` rule `id`: what it does, its setting, options, fix and messages. */
function pluginEntry(id: string, rule: Rule, rules: OxlintConfig['rules']): string {
  const meta = rule.meta ?? {};
  const name = exportOf(id);
  const schema = meta.schema ?? [];
  const options =
    Array.isArray(schema) && schema.length === 0 ? 'none' : `\`${JSON.stringify(schema)}\``;
  const messages = Object.entries(meta.messages ?? {}).map(
    ([messageId, text]) => `  * ${messageId} - ${text}`,
  );
  const description = meta.docs?.description;
  return [
    `### ${id}`,
    ...(description === undefined ? [] : [`${description}.`]),
    '',
    `* Setting - ${settingOf(rules?.[`magicians/${id}`])}`,
    `* Options - ${options}`,
    `* Fix - ${meta.fixable ? `the rule fixes the ${meta.fixable}` : 'none'}`,
    `* Full description - {@link "lint/rules/${id}"!${name} | ${name}}`,
    ...(messages.length === 0 ? [] : ['* Messages:', ...messages]),
  ].join('\n');
}

/**
 * The entry of the override `override`: the files it names, and each setting it gives them. An
 * override that sets no rule has none.
 */
function overrideEntries(override: OxlintOverride): string[] {
  const files = override.files.map((glob) => `\`${glob}\``).join(', ');
  const rules = Object.entries(override.rules ?? {}).map(
    ([id, rule]) => `  * \`${id}\` - ${settingOf(rule)}`,
  );
  return rules.length === 0 ? [] : [[`* ${files}:`, ...rules].join('\n')];
}

/** What `lint` turns on of Oxlint's rules: each category that `categories` leaves on, by name. */
function turnedOn(categories: OxlintConfig['categories']): string {
  const names = Object.entries(categories ?? {})
    .filter(([, level]) => !OFF.has(level))
    .map(([name]) => name);
  return names.length === 0
    ? "sets some of Oxlint's rules"
    : `turns on Oxlint's ${names.join(' and ')} categories, and sets some rules of its own`;
}

/**
 * The rules page, as Markdown for TypeDoc's project documents. It lists the rules of the
 * `magicians` plugin, `rules`, from each one's `meta`, with its setting in `printed`. Then it lists
 * each other rule that `printed` turns on, with its setting, and each override of `printed`.
 * `printed` is `lint` as Oxlint resolves it, with each rule of its categories named.
 */
export function rulesPage(rules: Record<string, Rule>, printed: OxlintConfig): string {
  const ids = Object.keys(rules).toSorted();
  const others = Object.entries(printed.rules ?? {})
    .filter(([id]) => !id.startsWith('magicians/'))
    .toSorted(([a], [b]) => a.localeCompare(b));
  return [
    '---',
    `title: ${RULES_TITLE}`,
    '---',
    `# ${RULES_TITLE}`,
    "`lint`, from `@magicians/config/lint`, turns on each rule below. Each rule gives its setting in `lint`. `vp run docs:reference` writes this page from each rule's `meta` and from `lint` as Oxlint resolves it.",
    '',
    "## The magicians plugin's rules",
    "The `magicians` plugin, from `@magicians/config/lint/plugin`, holds The Trunk's own rules. Each rule's full description, with its examples, is in its reference.",
    '',
    ...ids.map((id) => `${pluginEntry(id, rules[id]!, printed.rules)}\n`),
    "## Oxlint's rules",
    `\`lint\` ${turnedOn(printed.categories)}. [Oxlint's rules](https://oxc.rs/docs/guide/usage/linter/rules.html) give each rule's full description. Each rule here gives its setting.`,
    '',
    ...others.map(([id, rule]) => `* \`${id}\` - ${settingOf(rule)}`),
    '',
    '## Settings for some files',
    'Each override gives the files that it names a setting of its own.',
    '',
    ...(printed.overrides ?? []).flatMap(overrideEntries),
    '',
  ].join('\n');
}
