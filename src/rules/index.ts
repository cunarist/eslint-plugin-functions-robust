/**
 * Every rule in the plugin, one file each, registered here by rule id. Which
 * configs turn a rule on is decided in `src/plugin/index.ts`, not here, because
 * a rule can belong to more than one config.
 */

import type { RobustRule } from "#helpers";

import { arrowInFunctionBodyRule } from "./arrow-in-function-body.ts";
import { noObjectMethodShorthandRule } from "./no-object-method-shorthand.ts";

/** Every rule, keyed by rule id, in alphabetical order. */
export const rules: Map<string, RobustRule> = new Map<string, RobustRule>([
  ["arrow-in-function-body", arrowInFunctionBodyRule],
  ["no-object-method-shorthand", noObjectMethodShorthandRule],
]);
