const { defineConfig, globalIgnores } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");

module.exports = defineConfig([
  expoConfig,
  globalIgnores([
    "dist/*",
    ".expo/*",
    "src/api/schema.d.ts",
    "playwright-report/*",
    "test-results/*",
    ".claude/**",
  ]),
]);
