import { defineRule } from 'vite-plus/lint/plugins';
import type { Context, ESTree, Visitor } from 'vite-plus/lint/plugins';
import { addedTo } from './added-to.ts';
import { keyName } from './property-key.ts';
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
  return property.type === 'Property' ? keyName(property.key) : undefined;
}

/**
 * The name of the function that a call names: `locked` in `locked(…)` and in `menu.locked(…)`. It is
 * undefined for any other callee.
 */
function calleeName({ callee }: ESTree.CallExpression): string | undefined {
  if (callee.type === 'Identifier') {
    return callee.name;
  }
  return callee.type === 'MemberExpression' &&
    !callee.computed &&
    callee.property.type === 'Identifier'
    ? callee.property.name
    : undefined;
}

/** Whether a property spreads a call of one of `helpers`, which make an item unavailable. */
function spreadsHelper(
  property: ESTree.ObjectExpression['properties'][number],
  helpers: readonly string[],
): boolean {
  if (property.type !== 'SpreadElement' || property.argument.type !== 'CallExpression') {
    return false;
  }
  const name = calleeName(property.argument);
  return name !== undefined && helpers.includes(name);
}

/** Reports each sublabel, and each description of a menu item that can be turned off. */
function checkMenuItems(context: Context): Visitor {
  const helpers = addedTo([], context.options[0]);
  return {
    ObjectExpression(node) {
      const keys = node.properties.map(keyOf);
      const at = (name: string) => node.properties[keys.indexOf(name)]!;
      if (keys.includes('sublabel')) {
        context.report({ node: at('sublabel'), messageId: 'underName' });
      }
      const off = node.properties.some((each) => turnsOff(each) || spreadsHelper(each, helpers));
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
 * `'aria-disabled': 'true'`, or the spread of a helper that the rule's option names, as in
 * `['error', ['itemUnavailable']]`. The rule knows no helper that the option does not name. A
 * description beside a `disabled` that changes passes. `lint` turns the rule off in tests, which
 * build such items to show they are taken apart.
 * The reason goes in the item's `title`, as its tooltip, or in a native item's `toolTip`.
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
 * const entry = { label: 'Merge', title: why, disabled: true };
 * ```
 */
export const noInlineReasons = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: "Disallow a menu item's reason drawn as text: sublabel, or description",
      url: ruleUrl('no-inline-reasons'),
    },
    schema: [
      {
        type: 'array',
        description: "The project's own helpers that make a menu item unavailable",
        items: { type: 'string' },
        uniqueItems: true,
      },
    ],
    messages: {
      underName:
        "A sublabel prints under the item's name on a Mac. Put the reason in the item's toolTip.",
      underLabel:
        "A disabled item's description prints under its label. Put the reason in its title.",
    },
  },
  create: checkMenuItems,
});
