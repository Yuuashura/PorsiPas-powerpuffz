import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

const keepOut = (...folders) => ({
  "no-restricted-imports": ["error", { patterns: folders.map((folder) => `**/${folder}/**`) }],
});

export default tseslint.config(
  { ignores: ["dist", "coverage"] },
  js.configs.recommended,
  tseslint.configs.recommended,
  { languageOptions: { globals: { ...globals.browser, ...globals.node } } },
  { files: ["src/**/*.{ts,tsx}"], ...reactHooks.configs.flat.recommended },
  // Small functions with few branches stay easy to explain.
  {
    rules: {
      complexity: ["error", 10],
      "max-depth": ["error", 3],
      "max-lines-per-function": ["error", { max: 50, skipBlankLines: true, skipComments: true }],
      "no-nested-ternary": "error",
    },
  },
  // Business rules in shared/ know neither the browser nor the server, and the two bakery modes never reach into each other.
  { files: ["shared/**"], rules: keepOut("src", "server") },
  { files: ["src/**"], rules: keepOut("server") },
  { files: ["server/**"], rules: keepOut("src") },
  // Shared helpers and components serve every feature, so they depend on none of them.
  { files: ["src/lib/**"], rules: keepOut("server", "components", "features") },
  { files: ["src/components/**"], rules: keepOut("server", "features") },
  { files: ["server/activity/**"], rules: keepOut("src", "access") },
  { files: ["src/features/planning-flow/**"], rules: keepOut("server", "shift-flow") },
  { files: ["src/features/shift-flow/**"], rules: keepOut("server", "planning-flow") },
  // What stands directly in server/ serves both modes. Only the API joins them.
  { files: ["server/*.ts"], ignores: ["server/api.ts"], rules: keepOut("src", "planning-flow", "shift-flow") },
  { files: ["server/planning-flow/**"], rules: keepOut("src", "shift-flow") },
  { files: ["server/shift-flow/**"], rules: keepOut("src", "planning-flow") },
);
