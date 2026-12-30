/**
 * `eslint-plugin-functions-robust` - one way to write each kind of function.
 *
 * One plugin, namespace `functions-robust`, so a rule id reads
 * `functions-robust/arrow-in-function-body`. The plugin is the only export; its
 * `all` config, at `plugin.configs`, turns on every rule.
 *
 * @module
 */

import type { ConfigObject, Plugin } from "@eslint/core";

import { rules } from "#rules";

/** The prefix of every rule id, as ESLint derives it from the package name. */
const NAMESPACE = "functions-robust";

/** The flat configs at `plugin.configs`. */
interface FunctionsRobustConfigs {
  all: ConfigObject;
}

type PluginMeta = Plugin["meta"];
type PluginRules = Plugin["rules"];

/** The plugin, with its configs known by name. */
interface FunctionsRobustPlugin {
  meta?: PluginMeta;
  rules?: PluginRules;
  configs: FunctionsRobustConfigs;
}

/** The plugin before its configs exist, which each config refers back to. */
const basePlugin: Plugin = {
  meta: {
    // Written out rather than imported from `package.json`, so the source has
    // only `.ts` imports. A release bumps both; `tests/package-meta.test.ts`
    // fails if they drift apart.
    name: "eslint-plugin-functions-robust",
    version: "0.4.0",
    namespace: NAMESPACE,
  },
  rules: Object.fromEntries(rules),
};

/** The flat config that loads the plugin and turns every rule on. */
function allConfig(): ConfigObject {
  const ruleLevels: Record<string, "error"> = {};
  for (const id of rules.keys()) {
    ruleLevels[`${NAMESPACE}/${id}`] = "error";
  }
  return {
    name: `${NAMESPACE}/all`,
    plugins: Object.fromEntries([[NAMESPACE, basePlugin]]),
    rules: ruleLevels,
  };
}

/**
 * The plugin, for ESLint `plugins` or Oxlint `jsPlugins`, and the package's
 * only export. `all` turns on every rule, so a new rule joins it by itself.
 */
const plugin: FunctionsRobustPlugin = Object.assign(basePlugin, {
  configs: { all: allConfig() },
});

export default plugin;
