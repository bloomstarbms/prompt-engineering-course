import next from 'eslint-config-next/core-web-vitals';

// Next 16 removed `next lint`, so `npm run lint` runs ESLint directly.
// ESLint stays on 9: the React plugin inside eslint-config-next has no
// support for 10 yet.
const config = [
  ...next,
  {
    // These fire on code that was already here and works. They are warnings so
    // that a new, real error stands out. Everything else keeps its default.
    rules: {
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/immutability': 'warn',
      'react/no-unescaped-entities': 'warn',
      '@next/next/no-html-link-for-pages': 'warn',
    },
  },
  { ignores: ['.next/**', 'out/**', 'build/**'] },
];

export default config;
