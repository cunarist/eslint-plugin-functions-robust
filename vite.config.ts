import { defineConfig, type UserConfig } from "vite-plus";

import functionsRobust from "#plugin";

import projectLint, { projectOverrides } from "./scripts/project-lint.ts";

const config: UserConfig = defineConfig({
  lint: {
    plugins: ["typescript", "unicorn", "oxc", "import"],
    // Lints itself from source; `scripts/project-lint.ts` holds the repo's own
    // rule list and repo-only rules, never published.
    jsPlugins: [
      "./src/plugin/index.ts",
      "eslint-plugin-explicit-types",
      "./scripts/project-lint.ts",
    ],
    categories: {
      correctness: "error",
      suspicious: "error",
      pedantic: "error",
      perf: "error",
      style: "error",
      restriction: "error",
    },
    rules: { ...functionsRobust.configs.all.rules, ...projectLint.configs.project.rules },
    overrides: projectOverrides,
    options: {
      typeAware: true,
      typeCheck: true,
      maxWarnings: 0,
      reportUnusedDisableDirectives: "error",
    },
  },
  pack: {
    entry: "src/plugin/index.ts",
    dts: true,
    fixedExtension: false,
  },
});

export default config;
