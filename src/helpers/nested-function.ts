import type { TSESTree } from "@typescript-eslint/types";

import { isFunctionLike, thisOwner } from "./arrow.ts";
import type { RobustContext, Scope, ScopeReference } from "./rule.ts";

/** A function written with the `function` keyword. */
export type KeywordFunction = TSESTree.FunctionDeclaration | TSESTree.FunctionExpression;

/**
 * Whether the function is written with the `function` keyword where another
 * rule does not already own it. A method, getter, setter or constructor is a
 * `FunctionExpression` too, but has no `function` keyword. A function as an
 * object literal value belongs to `object-function-style`, and one as a class
 * field value to `no-function-class-field`. A generator has no arrow form.
 */
function isOwnKeywordFunction(node: KeywordFunction): boolean {
  if (node.generator) {
    return false;
  }
  const { parent } = node;
  return !(
    node.type === "FunctionExpression" &&
    (parent.type === "MethodDefinition" ||
      parent.type === "TSAbstractMethodDefinition" ||
      parent.type === "PropertyDefinition" ||
      parent.type === "AccessorProperty" ||
      parent.type === "Property") &&
    parent.value === node
  );
}

/** Whether the node sits in the body of some function, at any depth. */
function isInFunctionBody(node: TSESTree.Node): boolean {
  let child: TSESTree.Node = node;
  for (let current: TSESTree.Node | undefined = node.parent; current; current = current.parent) {
    if (isFunctionLike(current) && current.body === child) {
      return true;
    }
    child = current;
  }
  return false;
}

/** Whether the function is a `function` declaration or expression nested in a function body. */
export function isNestedKeywordFunction(node: KeywordFunction): boolean {
  return isOwnKeywordFunction(node) && isInFunctionBody(node);
}

/** Whether the scope belongs to a function that has its own `arguments`, not an arrow. */
function opensOwnFrame(scope: Scope): boolean {
  return scope.type === "function" && scope.block.type !== "ArrowFunctionExpression";
}

/**
 * Whether the reference reads `arguments`, or calls `eval` directly, which can
 * read the function's own `this`, `arguments` and `new.target`.
 */
function readsFrame({ identifier }: ScopeReference): boolean {
  if (identifier.type !== "Identifier") {
    return false;
  }
  const { parent } = identifier;
  return (
    identifier.name === "arguments" ||
    (identifier.name === "eval" &&
      parent?.type === "CallExpression" &&
      parent.callee === identifier)
  );
}

/** Whether code in the scope, or in a nested scope sharing its frame, reads `arguments` or calls `eval`. */
function readsArguments(scope: Scope): boolean {
  return (
    scope.references.some(readsFrame) ||
    scope.childScopes.some((child) => !opensOwnFrame(child) && readsArguments(child))
  );
}

/**
 * Whether the function reads its own `arguments`, directly or through a nested
 * arrow, or calls `eval` directly. Each reference is placed by the scope it is written in, not by what
 * it resolves to, because a scope manager resolves `arguments` in a parameter
 * default to the outer function. Without a scope manager the answer is
 * unknown, so it counts as a use.
 */
export function usesOwnArguments(context: RobustContext, node: KeywordFunction): boolean {
  const scope = context.sourceCode.scopeManager?.acquire(node, true);
  return !scope || readsArguments(scope);
}

/** Keeps the function when it is a `function` nested in a function body. */
export type CollectFunction = (node: KeywordFunction) => void;

/** Records that the function owning this `this` or `new.target` reads its own frame. */
export type MarkFrame = (node: TSESTree.Node) => void;

/** A nested function, with whether it reads its own `this` or `new.target`. */
export interface NestedFunctionEntry {
  node: KeywordFunction;
  ownFrame: boolean;
}

/** Lists each nested function. */
export type ListEntries = () => NestedFunctionEntry[];

/** The nested functions in a file, gathered while it is walked. */
export interface NestedFunctions {
  /** Keeps the function when it is a `function` nested in a function body. */
  collect: CollectFunction;
  /** Records that the function owning this `this` or `new.target` reads its own frame. */
  markFrame: MarkFrame;
  /** Each nested function, with whether it reads its own `this` or `new.target`. */
  entries: ListEntries;
}

/** Gathers the nested functions of a file and which of them read their own `this` or `new.target`. */
export function trackNestedFunctions(): NestedFunctions {
  const functions: KeywordFunction[] = [];
  const framed = new Set<TSESTree.Node>();
  return {
    collect: (node) => {
      if (isNestedKeywordFunction(node)) {
        functions.push(node);
      }
    },
    markFrame: (node) => {
      const owner = thisOwner(node);
      if (owner) {
        framed.add(owner);
      }
    },
    entries: () => functions.map((node) => ({ node, ownFrame: framed.has(node) })),
  };
}
