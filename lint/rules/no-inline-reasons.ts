import { defineRule } from 'vite-plus/lint/plugins';
import type { Context, ESTree, Visitor } from 'vite-plus/lint/plugins';
import { ruleUrl } from '../rule-url.ts';

/** What makes an item, in an object literal, always unavailable: a literal true. */
const OFF = new Set(['disabled', 'aria-disabled']);

/** Whether a property turns its item off for good: `disabled: true`, or `'aria-disabled': 'true'`. */
function turnsOff(property: ESTree.ObjectExpression['properties'][number]) {
  const key = keyOf(property);
  if (key === undefined || !OFF.has(key) || property.type !== 'Property') {
    return false;
  }
  const { value } = property;
  return value.type === 'Literal' && (value.value === true || value.value === 'true');
}

/** A property's name, written as `name`, `'name'` or `['name']`. */
function keyOf(property: ESTree.ObjectExpression['properties'][number]): string | undefined {
  if (property.type !== 'Property') {
    return undefined;
  }
  const { key } = property;
  if (key.type === 'Identifier') {
    return key.name;
  }
  return key.type === 'Literal' && typeof key.value === 'string' ? key.value : undefined;
}

/** Whether a property spreads `itemUnavailable(…)`, which makes an item unavailable. */
const spreadsUnavailable = (property: ESTree.ObjectExpression['properties'][number]) =>
  property.type === 'SpreadElement' &&
  property.argument.type === 'CallExpression' &&
  property.argument.callee.type === 'Identifier' &&
  property.argument.callee.name === 'itemUnavailable';

/** Reports each sublabel, and each description of a menu item that can be turned off, outside a test. */
function checkMenuItems(context: Context): Visitor {
  if (context.filename.endsWith('.test.ts')) {
    return {};
  }
  return {
    ObjectExpression(node) {
      const keys = node.properties.map(keyOf);
      const at = (name: string) => node.properties[keys.indexOf(name)]!;
      if (keys.includes('sublabel')) {
        context.report({ node: at('sublabel'), messageId: 'underName' });
      }
      const off = node.properties.some((each) => turnsOff(each) || spreadsUnavailable(each));
      if (keys.includes('description') && off) {
        context.report({ node: at('description'), messageId: 'underLabel' });
      }
    },
  };
}

/**
 * A disabled control never prints its reason inline. So no object literal gives a native menu item
 * a `sublabel`, which a Mac draws under its name. And none gives an item that is off a
 * `description`, which Nuxt UI draws under its label. An item is off with `disabled: true`,
 * `'aria-disabled': 'true'`, or `itemUnavailable`. A description beside a `disabled` that changes
 * passes. The rule leaves out test files, which build such items to show they are taken apart. The
 * reason goes in the item's `title`, as its tooltip, or in a native item's `toolTip`.
 *
 * @example
 * Fails:
 * ```ts
 * const item = { label: 'Start', enabled: false, sublabel: why };
 * const entry = { label: 'Merge', disabled: true, description: 'Commit first' };
 * ```
 * Passes:
 * ```ts
 * const item = { label: 'Start', enabled: false, toolTip: why };
 * const entry = { label: 'Merge', title: why, ...itemUnavailable(why, run) };
 * ```
 */
export const noInlineReasons = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: "Disallow a menu item's reason drawn as text: sublabel, or description",
      url: ruleUrl('no-inline-reasons'),
    },
    schema: [],
    messages: {
      underName:
        "A sublabel prints under the item's name on a Mac. Put the reason in toolTip (withReason).",
      underLabel:
        "A disabled item's description prints under its label. Put the reason in its title, as itemUnavailable does.",
    },
  },
  create: checkMenuItems,
});
