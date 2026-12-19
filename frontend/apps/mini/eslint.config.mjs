import baseConfig from '@sylvie/config-eslint';

export default [
  {
    ignores: ['miniprogram/types/api-schema.d.ts', 'miniprogram_npm/**', 'node_modules/**'],
  },
  ...baseConfig,
  {
    files: ['**/*.ts'],
    languageOptions: {
      globals: {
        wx: 'readonly',
        App: 'readonly',
        Page: 'readonly',
        Component: 'readonly',
        Behavior: 'readonly',
        getApp: 'readonly',
        getCurrentPages: 'readonly',
      },
    },
  },
];
