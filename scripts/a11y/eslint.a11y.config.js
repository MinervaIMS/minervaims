// =====================================================================
// The accessibility code checker (Step 131, decision D12).
// ---------------------------------------------------------------------
// The rules of eslint-plugin-jsx-a11y, every one as a warning, over the
// site's own components (the kit in src/components/ui is shadcn's and is
// checked through the pages that use it). It is run in Claude Code before
// each delivery and by the GitHub checks (.github/workflows/checks.yml),
// never by Lovable: the plugin is installed only for the run
// (`npm install --no-save eslint-plugin-jsx-a11y`), so the site's own
// packages and lockfiles do not change.
//
//   npx eslint --no-inline-config -c scripts/a11y/eslint.a11y.config.js src
//
// The full page scans (axe) are scripts/a11y-scan.test.mjs.
// =====================================================================
import tseslint from 'typescript-eslint';
import jsxA11y from 'eslint-plugin-jsx-a11y';

const recommended = jsxA11y.flatConfigs?.recommended?.rules ?? jsxA11y.configs?.recommended?.rules ?? {};

export default tseslint.config(
  { ignores: ['dist/**', 'node_modules/**', 'supabase/**', 'src/components/ui/**'] },
  {
    files: ['src/**/*.tsx'],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    plugins: { 'jsx-a11y': jsxA11y },
    // The comments in the code name rules of the main lint config; this
    // checker is run with --no-inline-config and reads none of them.
    linterOptions: { reportUnusedDisableDirectives: 'off' },
    // The recommended set as it is, every error turned into a warning.
    rules: Object.fromEntries(Object.entries(recommended).map(([rule, level]) => {
      const head = Array.isArray(level) ? level[0] : level;
      if (head === 'off' || head === 0) return [rule, 'off'];
      return [rule, Array.isArray(level) ? ['warn', ...level.slice(1)] : 'warn'];
    })),
  },
);
