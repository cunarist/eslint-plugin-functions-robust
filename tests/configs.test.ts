import { describe, expect, it } from "vite-plus/test";

import plugin from "#plugin";

const NAMESPACE = "functions-robust";

/** Every published rule. A repo-only rule goes in `scripts/project-lint.ts`. */
const PUBLISHED_RULES: string[] = [
  "arrow-in-function-body",
  "no-bind-in-listener-removal",
  "no-function-class-field",
  "no-function-this-assignment",
  "object-function-style",
];

describe("plugin.rules", () => {
  it("holds exactly the published rules", () => {
    expect(Object.keys(plugin.rules ?? {}).toSorted()).toEqual(PUBLISHED_RULES);
  });
});

describe("plugin.configs.all", () => {
  it("turns on every rule in the plugin", () => {
    expect(plugin.configs.all.rules).toEqual(
      Object.fromEntries(PUBLISHED_RULES.map((id) => [`${NAMESPACE}/${id}`, "error"])),
    );
  });
});
