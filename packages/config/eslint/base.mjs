import tseslint from 'typescript-eslint';

export function createBaseConfig(tsconfigRootDir) {
  return tseslint.config(
    {
      ignores: ['**/dist/**', '**/.next/**', '**/node_modules/**', '**/coverage/**'],
    },
    ...tseslint.configs.recommended,
    {
      languageOptions: {
        parserOptions: {
          tsconfigRootDir,
        },
      },
      rules: {
        '@typescript-eslint/no-unused-vars': [
          'error',
          { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
        ],
        '@typescript-eslint/no-explicit-any': 'warn',
      },
    },
  );
}
