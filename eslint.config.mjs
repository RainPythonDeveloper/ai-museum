import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Third-party agent skills installed with `npx skills add` (not app code).
    ".agents/**",
    // Parallel agent worktrees (each is its own checkout of this repo).
    ".claude/**",
    // Vendored stageshow kit (MIT, copied unmodified from the skill); its own style trips the React Compiler rules.
    "src/components/stageshow/**",
  ]),
]);

export default eslintConfig;
