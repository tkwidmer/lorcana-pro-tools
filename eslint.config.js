import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist', 'discord-bot', '.claude']),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: {
      // eslint-plugin-react-hooks v7 correctness rules. The handful of existing
      // violations are either fixed or carry a documented inline disable
      // (legitimate fetch-on-mount / external-sync effects and a relative-date
      // clock read), so these run at error level to catch new regressions.
      'react-hooks/set-state-in-effect': 'error',
      'react-hooks/purity': 'error',
      'react-hooks/immutability': 'error',
    },
  },
  {
    files: ['api/**/*.ts'],
    extends: [js.configs.recommended, tseslint.configs.recommended],
    languageOptions: { globals: globals.node },
    rules: {
      // Upstream JSON (Play Hub, Metafy, Discord) is read as `any` throughout
      // api/: the shapes are undocumented and not ours to declare.
      '@typescript-eslint/no-explicit-any': 'off',
      // `({ until: _until, ...q }) => q` drops a key; the unused name is the point.
      '@typescript-eslint/no-unused-vars': ['error', { ignoreRestSiblings: true }],
    },
  },
  {
    files: ['mcp-server/**/*.js'],
    languageOptions: { globals: globals.node },
  },
])
