const { defineConfig, globalIgnores } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");

// Style keys whose value must come from the theme tokens (docs/design/tokens.md).
const SIZE_KEYS =
  "^(padding|margin|gap|rowGap|columnGap|top|left|right|bottom|start|end|width|height|min(Width|Height)|max(Width|Height)|fontSize|lineHeight|letterSpacing|opacity|elevation|border(.*)Radius|border(.*)Width|padding[A-Z].*|margin[A-Z].*)$";
const COLOR_LITERAL = "^(#[0-9a-fA-F]{3,8}|(rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch)\\(.*)$";
const NAMED_COLOR_KEYS = "^(color|.*Color)$";

const styleLiteralRules = [
  {
    // padding: 12, width: 200, opacity: 0.5 ... (0 and borderWidth: 1 are allowed)
    selector: `Property[key.name=/${SIZE_KEYS}/][value.type='Literal'][value.raw=/^[0-9.]/][value.value!=0]:not([key.name=/^border(.*)Width$/][value.value=1])`,
    message:
      "Style sizes, spacing, radius, font and opacity come from the theme tokens (src/theme). Allowed literals: 0 and border widths of 1.",
  },
  {
    selector: `Property[key.name=/${SIZE_KEYS}/][value.type='UnaryExpression'][value.argument.type='Literal']`,
    message: "Style sizes and spacing come from the theme tokens (src/theme), not number literals.",
  },
  {
    selector: `Literal[value=/${COLOR_LITERAL}/]`,
    message: "Colours come from the theme tokens (src/theme), not colour literals.",
  },
  {
    selector: `Property[key.name=/${NAMED_COLOR_KEYS}/][value.type='Literal'][value.value=/^(?!transparent$)[a-zA-Z]+$/]`,
    message: "Colours come from the theme tokens (src/theme), not named colours.",
  },
];

// The API problem error has one home: setup/apiProblem (tests included).
const PROBLEM_NAMES = "^(ApiProblemError|isNetworkError|traceIdOf)$";
const PROBLEM_HOME = (node) =>
  `${node}[source.value!="@/features/setup/apiProblem"][source.value!="./apiProblem"]`;
const problemErrorImportRules = [
  {
    selector: `${PROBLEM_HOME("ImportDeclaration")} > ImportSpecifier[imported.name=/${PROBLEM_NAMES}/]`,
    message:
      "Import ApiProblemError, isNetworkError and traceIdOf from @/features/setup/apiProblem only.",
  },
  {
    selector: `${PROBLEM_HOME("ExportNamedDeclaration")} > ExportSpecifier[local.name=/${PROBLEM_NAMES}/]`,
    message: "Do not re-export the API problem error: import it from @/features/setup/apiProblem.",
  },
];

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
  {
    files: ["src/**/*.{ts,tsx,js,jsx}", "app/**/*.{ts,tsx,js,jsx}", "e2e/**/*.ts"],
    rules: { "no-restricted-syntax": ["error", ...problemErrorImportRules] },
  },
  {
    // Style literals: app code only, tests and the theme itself excluded.
    files: ["src/**/*.{ts,tsx,js,jsx}", "app/**/*.{ts,tsx,js,jsx}"],
    ignores: ["src/theme/**", "src/test/**", "**/*.test.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": ["error", ...styleLiteralRules, ...problemErrorImportRules],
    },
  },
]);
