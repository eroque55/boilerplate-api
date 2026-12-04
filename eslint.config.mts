import js from '@eslint/js';
import vitest from '@vitest/eslint-plugin';
import eslintConfigPrettier from 'eslint-config-prettier/flat';
import { importX } from 'eslint-plugin-import-x';
import preferArrowFunctions from 'eslint-plugin-prefer-arrow-functions';
import eslintPluginPrettierRecommended from 'eslint-plugin-prettier/recommended';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

import localPlugin from './eslint/local-plugin.js';

const restrictedImports = {
  paths: [
    {
      name: 'zod',
      message: 'Please import from @/validation/zod instead',
    },
    {
      name: '@prisma/client',
      message:
        'Please import from @/generated/prisma/client (the generated client) instead',
    },
  ],
  patterns: [
    {
      group: ['../../../*'],
      message:
        'Relative imports with more than 2 levels are not allowed. Use absolute imports instead.',
    },
  ],
};

export default defineConfig([
  globalIgnores([
    'node_modules/*',
    'dist/**',
    'coverage/**',
    'src/generated/**',
  ]),
  {
    linterOptions: {
      reportUnusedDisableDirectives: 'error',
    },
  },
  tseslint.configs.recommended,
  js.configs.recommended,
  eslintPluginPrettierRecommended,
  eslintConfigPrettier,
  importX.flatConfigs.recommended,
  importX.flatConfigs.typescript,
  {
    files: ['**/*.{js,mjs,cjs,ts,mts,cts}'],
    plugins: {
      js,
      'prefer-arrow-functions': preferArrowFunctions,
      local: localPlugin,
    },
    extends: ['js/recommended'],
    languageOptions: {
      globals: {
        ...globals.node,
      },
      parser: tseslint.parser,
      parserOptions: {
        ecmaVersion: 'latest',
        sourceType: 'module',
        projectService: {
          allowDefaultProject: ['*.js', '*.cjs', '*.mjs'],
        },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    settings: {
      'import-x/resolver': {
        typescript: {
          alwaysTryTypes: true,
          project: './tsconfig.json',
        },
        node: {
          extensions: ['.js', '.ts'],
        },
      },
      'import-x/ignore': ['node_modules'],
    },
    rules: {
      // typescript-eslint
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          args: 'all',
          argsIgnorePattern: '^_',
          caughtErrors: 'all',
          caughtErrorsIgnorePattern: '^_',
          destructuredArrayIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          ignoreRestSiblings: true,
        },
      ],
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-var-requires': 'error',
      '@typescript-eslint/consistent-type-definitions': ['error', 'type'],
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
      '@typescript-eslint/await-thenable': 'error',

      // prettier
      'prettier/prettier': 'error',

      // Rules from AGENTS.md that would otherwise live only in prose
      'local/require-disable-description': 'error',

      // prefer-arrow-functions (class methods are untouched: Nest needs them)
      'prefer-arrow-functions/prefer-arrow-functions': [
        'warn',
        {
          classPropertiesAllowed: false,
          disallowPrototype: false,
          returnStyle: 'unchanged',
          singleReturnOnly: false,
        },
      ],

      // import-x
      'import-x/namespace': 'off',
      'import-x/no-cycle': 'error',
      'import-x/no-dynamic-require': 'warn',
      'import-x/extensions': [
        'error',
        'ignorePackages',
        {
          ts: 'never',
        },
      ],
      'import-x/order': [
        'error',
        {
          groups: [
            'builtin',
            'external',
            'internal',
            'parent',
            'sibling',
            'index',
          ],
          pathGroups: [
            {
              pattern: '@/**',
              group: 'internal',
            },
          ],
          pathGroupsExcludedImportTypes: ['builtin'],
          'newlines-between': 'always',
          alphabetize: {
            order: 'asc',
            caseInsensitive: true,
          },
        },
      ],

      // Quality
      curly: ['error', 'all'],
      'no-use-before-define': 'off',
      '@typescript-eslint/no-use-before-define': ['error'],
      'no-console': 'error',
      'no-debugger': 'error',
      'prefer-const': 'error',
      'no-var': 'error',
      'object-shorthand': 'error',
      'prefer-template': 'error',
      'prefer-destructuring': [
        'error',
        {
          array: false,
          object: true,
        },
      ],

      // Performance
      'no-await-in-loop': 'warn',
      'require-await': 'error',

      // Custom boundaries
      'no-restricted-imports': ['error', restrictedImports],
    },
  },
  {
    files: ['src/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: {
      // A file past this size is doing more than one job: split it into
      // services, helpers or schemas before adding to it.
      'max-lines': [
        'error',
        { max: 300, skipBlankLines: true, skipComments: true },
      ],
      // The layers in AGENTS.md: common/ and utils/ have no domain knowledge.
      'import-x/no-restricted-paths': [
        'error',
        {
          zones: [
            {
              target: [
                './src/common',
                './src/utils',
                './src/config',
                './src/constants',
                './src/validation',
                './src/prisma',
              ],
              from: './src/modules',
              message:
                'common/, utils/, config/, constants/, validation/ and prisma/ never import a domain module.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/utils/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          ...restrictedImports,
          patterns: [
            ...restrictedImports.patterns,
            {
              group: ['@nestjs/*', '@/generated/*', '@/prisma/*'],
              message: 'utils/ holds pure helpers: no Nest, no Prisma.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/**/*.controller.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          ...restrictedImports,
          patterns: [
            ...restrictedImports.patterns,
            {
              group: ['@/prisma/*', '@/generated/prisma/client'],
              message:
                'Controllers handle HTTP only. Business rules and Prisma live in the service.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/modules/**/*.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "CallExpression[callee.property.name=/^(json|send)$/][callee.object.callee.property.name='status']",
          message:
            'Never build an error response by hand. Throw an HttpException subclass with a pt-BR message; ProblemDetailsFilter turns it into RFC 9457.',
        },
      ],
    },
  },
  {
    files: ['**/*.test.ts'],
    ...vitest.configs.recommended,
    rules: {
      ...vitest.configs.recommended.rules,
      'vitest/no-disabled-tests': 'warn',
      'vitest/no-focused-tests': 'error',
      'vitest/no-identical-title': 'error',
      'vitest/prefer-to-have-length': 'warn',
      'vitest/valid-expect': 'error',
      // Supertest's `.expect(status)` is an assertion too
      'vitest/expect-expect': [
        'error',
        {
          assertFunctionNames: [
            'expect',
            'request.**.expect',
            'http.**.expect',
          ],
        },
      ],
      '@typescript-eslint/unbound-method': 'off',
    },
  },
  {
    files: ['prisma/seed.ts'],
    rules: {
      'no-console': 'off',
    },
  },
  {
    files: ['**/*.{js,cjs,mjs}'],
    ...tseslint.configs.disableTypeChecked,
  },
  {
    files: ['**/*.config.*', 'eslint/**'],
    rules: {
      '@typescript-eslint/no-require-imports': 'off',
      '@typescript-eslint/no-var-requires': 'off',
      'import-x/no-named-as-default-member': 'off',
      'import-x/order': 'off',
    },
  },
]);
