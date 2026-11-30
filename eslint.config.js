// ESLint flat config (SPEC §4.5).
import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig([
  // `**/.wrangler`: wrangler dev writes its build cache to worker/.wrangler/.
  globalIgnores(['dist', '**/.wrangler', 'private', 'worker/worker-configuration.d.ts']),

  // Plain JS/MJS files (configs, scripts/) run in Node.
  {
    files: ['**/*.{js,mjs}'],
    extends: [js.configs.recommended],
    languageOptions: { globals: globals.node },
  },

  // TypeScript, with type information from the tsconfig projects.
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommendedTypeChecked,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
      jsxA11y.flatConfigs.recommended,
    ],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      // Scrollable text boxes (<pre role="region" aria-label=…>) must be focusable for keyboard
      // scrolling; allow tabIndex on labelled regions.
      'jsx-a11y/no-noninteractive-tabindex': ['error', { tags: [], roles: ['tabpanel', 'region'] }],
      'no-console': 'error',
      'no-restricted-syntax': [
        'error',
        {
          selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
          message: 'Render text as React children instead.',
        },
        {
          selector: "AssignmentExpression[left.property.name='innerHTML']",
          message: 'Do not write HTML strings into the DOM.',
        },
      ],
    },
  },

  // Frontend code must not pull in Worker code or the Anthropic SDK (keeps keys and SDKs server-side).
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['@anthropic-ai/sdk', '@anthropic-ai/sdk/*'], message: 'Worker only.' },
            { group: ['**/worker', '**/worker/**'], message: 'src/ must not import from worker/.' },
          ],
        },
      ],
    },
  },

  // The Worker may log warnings and errors (metadata only, never document content).
  {
    files: ['worker/src/**/*.ts'],
    rules: { 'no-console': ['error', { allow: ['warn', 'error'] }] },
  },

  // Must stay last: turns off rules that conflict with Prettier.
  prettier,
]);
