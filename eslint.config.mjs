import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';

export default tseslint.config(
  {
    ignores: ['dist/**', 'node_modules/**', 'coverage/**', 'playwright-report/**', 'test-results/**', 'scripts/**'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.ts', 'tests/**/*.ts'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: {
        ...globals.browser,
      },
    },
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  {
    files: ['src/core/**/*.ts'],
    languageOptions: {
      globals: {},
    },
    rules: {
      'no-restricted-globals': [
        'error',
        {
          name: 'window',
          message: 'src/core must remain 100% browser-free.',
        },
        {
          name: 'document',
          message: 'src/core must remain 100% DOM-free.',
        },
        {
          name: 'localStorage',
          message: 'src/core must remain storage-free.',
        },
        {
          name: 'sessionStorage',
          message: 'src/core must remain storage-free.',
        },
        {
          name: 'navigator',
          message: 'src/core must remain browser-free.',
        },
        {
          name: 'requestAnimationFrame',
          message: 'src/core must remain independent of browser animation frames.',
        },
        {
          name: 'cancelAnimationFrame',
          message: 'src/core must remain independent of browser animation frames.',
        },
        {
          name: 'AudioContext',
          message: 'src/core must remain audio-free.',
        },
        {
          name: 'HTMLCanvasElement',
          message: 'src/core must remain Canvas-free.',
        },
        {
          name: 'CanvasRenderingContext2D',
          message: 'src/core must remain Canvas-free.',
        },
      ],
    },
  },
);
