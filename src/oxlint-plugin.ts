import { definePlugin } from 'vite-plus/lint/plugins';
import { noAppServerImports } from './no-app-server-imports.ts';
import { noBlockArrowConsts } from './no-block-arrow-consts.ts';
import { noCrossBoundaryImports } from './no-cross-boundary-imports.ts';
import { noInlineBlockCallbacks } from './no-inline-block-callbacks.ts';
import { noInlineReasons } from './no-inline-reasons.ts';
import { noMagicNumbers } from './no-magic-numbers.ts';
import { noRaisedTimeouts } from './no-raised-timeouts.ts';
import { noProductComparisons } from './no-product-comparisons.ts';
import { noSelfContainerQueries } from './no-self-container-queries.ts';
import { sharedThroughAlias } from './shared-through-alias.ts';
import { titledButtons } from './titled-buttons.ts';

/**
 * Each rule of the plugin, by the name its module gives it, so the reference has a page for each.
 * The plugin names them `magicians/<rule>`.
 */
export {
  noAppServerImports,
  noBlockArrowConsts,
  noCrossBoundaryImports,
  noInlineBlockCallbacks,
  noInlineReasons,
  noMagicNumbers,
  noRaisedTimeouts,
  noProductComparisons,
  noSelfContainerQueries,
  sharedThroughAlias,
  titledButtons,
};

/** The `magicians` Oxlint plugin. */
export default definePlugin({
  meta: { name: 'magicians' },
  rules: {
    'no-app-server-imports': noAppServerImports,
    'no-block-arrow-consts': noBlockArrowConsts,
    'no-cross-boundary-imports': noCrossBoundaryImports,
    'no-inline-block-callbacks': noInlineBlockCallbacks,
    'no-inline-reasons': noInlineReasons,
    'no-magic-numbers': noMagicNumbers,
    'no-raised-timeouts': noRaisedTimeouts,
    'no-product-comparisons': noProductComparisons,
    'no-self-container-queries': noSelfContainerQueries,
    'shared-through-alias': sharedThroughAlias,
    'titled-buttons': titledButtons,
  },
});
