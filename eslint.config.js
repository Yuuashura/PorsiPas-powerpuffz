import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

const keepOut = (...folders) => ({
  "no-restricted-imports": ["error", { patterns: folders.map((folder) => `**/${folder}/**`) }],
});

export default tseslint.config(
  { ignores: ["dist", "coverage", ".porsipas-db"] },
  js.configs.recommended,
  tseslint.configs.recommended,
  { languageOptions: { globals: { ...globals.browser, ...globals.node } } },
  {
    files: ["src/**/*.{ts,tsx}"],
    plugins: { "react-hooks": reactHooks },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",
    },
  },
  // Business rules in shared/ know neither the browser nor the server, and the two bakery modes never reach into each other.
  { files: ["shared/**"], rules: keepOut("src", "server") },
  { files: ["src/**"], rules: keepOut("server") },
  { files: ["server/**"], rules: keepOut("src") },
  { files: ["src/features/planning-flow/**"], rules: keepOut("server", "shift-flow") },
  { files: ["src/features/shift-flow/**"], rules: keepOut("server", "planning-flow") },
  { files: ["server/planning-flow/**"], rules: keepOut("src", "shift-flow") },
  { files: ["server/shift-flow/**"], rules: keepOut("src", "planning-flow") },
);
