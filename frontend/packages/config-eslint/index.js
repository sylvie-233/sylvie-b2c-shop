import js from '@eslint/js';
import eslintConfigPrettier from 'eslint-config-prettier';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/**
 * 禁止引入成套组件库 / 第三方图标库。
 * 铁律：基础与业务组件全部自研，统一放在 @sylvie/ui；图标使用 @sylvie/ui 的 Icon。
 * 无 UI 工具库（react-hook-form、zod、@tanstack/*、zustand 等）不受限制。
 */
export const FORBIDDEN_UI_MESSAGE =
  '禁止引入成套 UI 组件库或第三方图标库；请使用 @sylvie/ui 自研组件与 Icon。';

export const forbiddenUiImports = [
  'antd',
  '@ant-design/icons',
  '@ant-design/cssinjs',
  'tdesign-react',
  'tdesign-mobile-react',
  'element-plus',
  'vant',
  'weui',
  'shadcn-ui',
  '@arco-design/web-react',
  '@arco-design/web-vue',
  '@mui/material',
  '@mui/icons-material',
  '@mui/lab',
  '@mui/system',
  '@mui/styles',
  '@chakra-ui/react',
  '@mantine/core',
  '@nextui-org/react',
  '@heroui/react',
  'react-bootstrap',
  'semantic-ui-react',
  'native-base',
  'daisyui',
  'lucide-react',
  'react-icons',
  '@heroicons/react',
  '@tabler/icons-react',
  '@phosphor-icons/react',
  'phosphor-react',
];

export const forbiddenUiImportPatterns = [
  '@ant-design/*',
  '@arco-design/*',
  '@mui/*',
  '@radix-ui/*',
  '@chakra-ui/*',
  '@mantine/*',
  '@nextui-org/*',
  '@heroui/*',
  '@tdesign/*',
  'tdesign-*',
  'shadcn-*',
  '@tabler/icons-*',
  '@phosphor-icons/*',
];

const config = tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/.next/**',
      '**/dist/**',
      '**/out/**',
      '**/build/**',
      '**/coverage/**',
      '**/.turbo/**',
      '**/next-env.d.ts',
      '**/*.tsbuildinfo',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: {
        ...globals.browser,
        ...globals.node,
        ...globals.es2022,
      },
    },
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: forbiddenUiImports,
          patterns: [
            {
              group: forbiddenUiImportPatterns,
              message: FORBIDDEN_UI_MESSAGE,
            },
          ],
        },
      ],
      '@typescript-eslint/no-unused-vars': [
        'warn',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
        },
      ],
    },
  },
  {
    files: ['**/*.{ts,mts,cts,tsx}'],
    rules: {
      '@typescript-eslint/consistent-type-imports': [
        'warn',
        { prefer: 'type-imports', fixStyle: 'inline-type-imports' },
      ],
    },
  },
  eslintConfigPrettier,
);

export default config;
