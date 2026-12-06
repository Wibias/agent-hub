const nodeFiles = ['**/*.mjs', '**/*.js', '**/*.cjs'];

export default [
  { ignores: ['**/node_modules/**', 'skills/design-with-ai/internal/**'] },
  {
    files: nodeFiles,
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
    rules: {
      'no-unreachable': 'error',
      'no-dupe-keys': 'error',
      'no-unsafe-finally': 'error',
    },
  },
  { files: ['**/*.cjs'], languageOptions: { sourceType: 'commonjs' } },
];
