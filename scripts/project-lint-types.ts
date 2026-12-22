/**
 * Types shared by the `project` plugin's rules in `project-lint-*.ts`.
 *
 * @module
 */

import type { Position, RuleDefinition } from "@eslint/core";
import type { TSESTree } from "@typescript-eslint/types";

import type { RobustRuleBaseTypes, RobustSourceCode } from "#helpers";

/**
 * The published rules' source code, plus the comment list and the index to
 * position lookup both hosts provide.
 */
export interface ProjectSourceCode extends RobustSourceCode {
  getAllComments: () => TSESTree.Comment[];
  getLocFromIndex: (index: number) => Position;
}

/** The published rules' type parameters, with comments readable. */
export interface ProjectRuleBaseTypes extends RobustRuleBaseTypes {
  Code: ProjectSourceCode;
}

/** The type parameters of a repo-local rule that takes no options. */
export interface ProjectRuleTypes extends ProjectRuleBaseTypes {
  RuleOptions: never[];
}

/** A repo-local rule, in ESLint's standard `create` form. */
export type ProjectRule = RuleDefinition<ProjectRuleTypes>;
