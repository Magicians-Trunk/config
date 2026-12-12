import type { OxfmtConfig } from 'vite-plus/fmt';

/** Oxfmt settings, to spread into `fmt` in a `vite.config.ts`. */
export const fmt = {
  singleQuote: true,
  trailingComma: 'all',
  printWidth: 100,
  sortPackageJson: false,
  ignorePatterns: [
    'pnpm-lock.yaml',
    'pnpm-workspace.yaml',
    // Ignores every Markdown file.
    '**/*.md',
    '**/dist/**',
    '**/coverage/**',
    '**/.nuxt/**',
    '**/.output/**',
  ],
} satisfies OxfmtConfig;
