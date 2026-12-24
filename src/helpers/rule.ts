import type {
  LanguageOptions,
  RuleContext,
  RuleDefinition,
  RuleDefinitionTypeOptions,
  RuleVisitor,
  TextSourceCode,
} from "@eslint/core";
import type { TSESTree } from "@typescript-eslint/types";

/** One use of a variable, as both hosts' scope managers record it. */
export interface ScopeReference {
  identifier: TSESTree.Node;
  /** Whether the use assigns to the variable. */
  isWrite: () => boolean;
}

/** The scope a variable is declared in, e.g. `module` or `function`. */
export interface Scope {
  type: string;
  /** Whether code in the scope runs in strict mode. */
  isStrict: boolean;
  /** The node that opens the scope. */
  block: TSESTree.Node;
  /** Every reference written directly in the scope. */
  references: ScopeReference[];
  /** The scopes nested directly in this one. */
  childScopes: Scope[];
}

/** A host's global scope, whose `through` lists every reference left unresolved. */
export interface GlobalScope {
  through: ScopeReference[];
}

/** A host's scope analysis, as far as the rules read it. */
export interface ScopeManager {
  globalScope: GlobalScope | null;
  /** The scope the node opens, the innermost one when `inner` is set, or `null`. */
  acquire: (node: TSESTree.Node, inner?: boolean) => Scope | null;
}

/** A declared name with every place it is declared and used. */
export interface ScopeVariable {
  name: string;
  scope: Scope;
  identifiers: TSESTree.Identifier[];
  references: ScopeReference[];
}

/**
 * The source code both hosts hand a TypeScript rule: its text, plus the scope
 * lookup ESLint and Oxlint each implement on it.
 */
export interface RobustSourceCode extends TextSourceCode {
  scopeManager: ScopeManager | null;
  getDeclaredVariables: (node: TSESTree.Node) => ScopeVariable[];
  getAllComments: () => TSESTree.Comment[];
  getText: (node?: TSESTree.Node) => string;
}

/** The context a rule's `create` receives. */
export type RobustContext = RuleContext<{
  LangOptions: LanguageOptions;
  Code: RobustSourceCode;
  RuleOptions: never[];
  Node: TSESTree.Node;
  MessageIds: string;
}>;

/**
 * The type parameters of every rule in this package: ESLint's defaults, except
 * that a report points at a TypeScript-ESTree node.
 *
 * `Visitor` stays ESLint's loose `RuleVisitor`, so each visitor annotates its
 * node parameter itself. The type-aware `no-unsafe-*` lint rules in
 * `vite.config.ts` catch a parameter left as `any`.
 */
export interface RobustRuleBaseTypes extends RuleDefinitionTypeOptions {
  LangOptions: LanguageOptions;
  Code: RobustSourceCode;
  Visitor: RuleVisitor;
  Node: TSESTree.Node;
  MessageIds: string;
  ExtRuleDocs: unknown;
}

/** The type parameters of a rule in this package that takes no options. */
export interface RobustRuleTypes extends RobustRuleBaseTypes {
  RuleOptions: never[];
}

/** A rule in this package, in ESLint's standard `create` form. */
export type RobustRule = RuleDefinition<RobustRuleTypes>;
