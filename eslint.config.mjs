import n from 'eslint-plugin-n';

const nodeFiles = ['**/*.mjs', '**/*.js', '**/*.cjs'];

export default [
  {
    ignores: [
      '**/node_modules/**',
      'skills/design-with-ai/internal/**',
    ],
  },
  {
    files: nodeFiles,
    plugins: { n },
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'module',
    },
    rules: {
      'no-empty': 'error',
      'max-lines': ['error', { max: 300 }],
      'n/no-process-exit': 'error',
    },
  },
  {
    files: ['**/*.cjs'],
    languageOptions: { sourceType: 'commonjs' },
  },
];
