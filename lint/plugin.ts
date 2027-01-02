import { definePlugin } from 'vite-plus/lint/plugins';
import { noAppServerImports } from './rules/no-app-server-imports.ts';
import { noAttributions } from './rules/no-attributions.ts';
import { noBlockArrowConsts } from './rules/no-block-arrow-consts.ts';
import { noCrossBoundaryImports } from './rules/no-cross-boundary-imports.ts';
import { noFileNamesAsText } from './rules/no-file-names-as-text.ts';
import { noImportTypesFrom } from './rules/no-import-types-from.ts';
import { noInlineBlockCallbacks } from './rules/no-inline-block-callbacks.ts';
import { noInlineReasons } from './rules/no-inline-reasons.ts';
import { noMagicNumbers } from './rules/no-magic-numbers.ts';
import { noMissingImports } from './rules/no-missing-imports.ts';
import { noRaisedTimeouts } from './rules/no-raised-timeouts.ts';
import { noOwnControls } from './rules/no-own-controls.ts';
import { noProductComparisons } from './rules/no-product-comparisons.ts';
import { noSelfContainerQueries } from './rules/no-self-container-queries.ts';
import { sharedThroughAlias } from './rules/shared-through-alias.ts';
import { titledButtons } from './rules/titled-buttons.ts';

/** The `magicians` Oxlint plugin. */
export default definePlugin({
  meta: { name: 'magicians' },
  rules: {
    'no-app-server-imports': noAppServerImports,
    'no-attributions': noAttributions,
    'no-block-arrow-consts': noBlockArrowConsts,
    'no-cross-boundary-imports': noCrossBoundaryImports,
    'no-file-names-as-text': noFileNamesAsText,
    'no-import-types-from': noImportTypesFrom,
    'no-inline-block-callbacks': noInlineBlockCallbacks,
    'no-inline-reasons': noInlineReasons,
    'no-magic-numbers': noMagicNumbers,
    'no-missing-imports': noMissingImports,
    'no-raised-timeouts': noRaisedTimeouts,
    'no-own-controls': noOwnControls,
    'no-product-comparisons': noProductComparisons,
    'no-self-container-queries': noSelfContainerQueries,
    'shared-through-alias': sharedThroughAlias,
    'titled-buttons': titledButtons,
  },
});
