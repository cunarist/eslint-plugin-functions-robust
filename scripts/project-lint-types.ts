/**
 * Types shared by the `project` plugin's rules in `project-lint-*.ts`.
 *
 * @module
 */

import type { Position, RuleDefinition } from "@eslint/core";
import type { TSESTree } from "@typescript-eslint/types";

import type { RobustRuleBaseTypes, RobustSourceCode } from "#helpers";

/** Lists every comment in the file. */
export type GetAllComments = () => TSESTree.Comment[];

/** Maps an index in the source text to its position. */
export type GetLocFromIndex = (index: number) => Position;

/**
 * The published rules' source code, plus the comment list and the index to
 * position lookup both hosts provide.
 */
export interface ProjectSourceCode extends RobustSourceCode {
  getAllComments: GetAllComments;
  getLocFromIndex: GetLocFromIndex;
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
