import type { TSESTree } from "@typescript-eslint/types";

import { functionParts, isFunctionLike, thisOwner, type FunctionParts } from "./arrow.ts";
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

/** Whether code in the scope, or in a nested scope sharing its `arguments`, reads `arguments`. */
function readsArguments(scope: Scope): boolean {
  return (
    scope.references.some(
      ({ identifier }) => identifier.type === "Identifier" && identifier.name === "arguments",
    ) || scope.childScopes.some((child) => !opensOwnFrame(child) && readsArguments(child))
  );
}

/**
 * Whether the function reads its own `arguments`, directly or through a nested
 * arrow. Each reference is placed by the scope it is written in, not by what
 * it resolves to, because a scope manager resolves `arguments` in a parameter
 * default to the outer function. Without a scope manager the answer is
 * unknown, so it counts as a use.
 */
export function usesOwnArguments(context: RobustContext, node: KeywordFunction): boolean {
  const scope = context.sourceCode.scopeManager?.acquire(node, true);
  return !scope || readsArguments(scope);
}

/** Whether the function names its `this` in a parameter, as in `run(this: Host)`. */
function declaresThis(node: KeywordFunction): boolean {
  const [first] = node.params;
  return first?.type === "Identifier" && first.name === "this";
}

/**
 * Whether the return type is an assertion, `asserts x`. TypeScript only accepts
 * a call to an assertion function whose name has an explicit type, which a
 * `const` holding an arrow lacks.
 */
function assertsReturn(node: KeywordFunction): boolean {
  const annotation = node.returnType?.typeAnnotation;
  return annotation?.type === "TSTypePredicate" && annotation.asserts;
}

/**
 * Whether type parameters would be read as JSX once written before an arrow.
 * Only a `.ts`, `.mts` or `.cts` file is known to have no JSX.
 */
function typeParametersReadAsJsx(context: RobustContext, node: KeywordFunction): boolean {
  if (!node.typeParameters) {
    return false;
  }
  const { filename } = context;
  return ![".ts", ".mts", ".cts"].some((extension) => filename.endsWith(extension));
}

/** The arrow `async <T>(a): R => {...}` written out from the function's parts. */
function arrowText(parts: FunctionParts): string {
  return `${parts.asyncKeyword}${parts.typeParameters}(${parts.params})${parts.returnType} => ${parts.body}`;
}

/**
 * The function's parts when an arrow can stand in for it, or `null`. The
 * caller has already ruled out its own `this`, `arguments` and `new.target`.
 */
function arrowParts(
  context: RobustContext,
  outer: TSESTree.Node,
  node: KeywordFunction,
): FunctionParts | null {
  if (declaresThis(node) || assertsReturn(node) || typeParametersReadAsJsx(context, node)) {
    return null;
  }
  return functionParts(context.sourceCode, outer, node);
}

/**
 * Whether an arrow fits where the function expression stands without
 * parentheses, since an arrow binds looser than a function expression.
 */
function acceptsArrow(node: TSESTree.FunctionExpression): boolean {
  const { parent } = node;
  switch (parent.type) {
    case "CallExpression":
    case "NewExpression": {
      return parent.arguments.includes(node);
    }
    case "VariableDeclarator": {
      return parent.init === node;
    }
    case "AssignmentExpression":
    case "AssignmentPattern": {
      return parent.right === node;
    }
    case "ConditionalExpression": {
      return parent.test !== node;
    }
    case "ArrayExpression":
    case "ReturnStatement":
    case "ArrowFunctionExpression": {
      return true;
    }
    default: {
      return false;
    }
  }
}

/**
 * The arrow that stands in for an anonymous function expression, or `null`.
 * A named one keeps no fix, since its name is its own binding and its `name`.
 */
export function expressionArrowText(
  context: RobustContext,
  node: TSESTree.FunctionExpression,
): string | null {
  if (node.id || !acceptsArrow(node)) {
    return null;
  }
  const parts = arrowParts(context, node, node);
  return parts === null ? null : arrowText(parts);
}

/** Whether a use of the function needs it to be a constructor, as `new f`, `f.prototype` or `x instanceof f`. */
function needsConstructor({ identifier }: ScopeReference): boolean {
  const { parent } = identifier;
  if (parent === undefined) {
    return false;
  }
  return (
    (parent.type === "NewExpression" && parent.callee === identifier) ||
    (parent.type === "MemberExpression" &&
      parent.object === identifier &&
      !parent.computed &&
      parent.property.type === "Identifier" &&
      parent.property.name === "prototype") ||
    (parent.type === "BinaryExpression" &&
      parent.operator === "instanceof" &&
      parent.right === identifier)
  );
}

/** Whether a statement list holds a TypeScript overload signature for the name. */
function hasOverloads(statements: TSESTree.Statement[], name: string): boolean {
  return statements.some(
    (statement) => statement.type === "TSDeclareFunction" && statement.id?.name === name,
  );
}

/** Whether the node is the body block of a function. */
function isFunctionBody(node: TSESTree.Node): boolean {
  const { parent } = node;
  return parent !== undefined && isFunctionLike(parent) && parent.body === node;
}

/**
 * The statements a declaration with this parent sits in directly, or `null`
 * where a `const` cannot stand. Takes the parent alone, since the parser types
 * a declaration's parent as module level only, though one can sit in any block.
 */
function enclosingStatements(parent: TSESTree.Node): TSESTree.Statement[] | null {
  if (parent.type === "BlockStatement" || parent.type === "StaticBlock") {
    return parent.body;
  }
  if (parent.type === "SwitchCase") {
    return parent.consequent;
  }
  return null;
}

/**
 * Whether `const name = ...` keeps the declaration's meaning. The name must be
 * declared once, never assigned, never used as a constructor, and never
 * referenced before the declaration, since a function declaration is hoisted
 * and a `const` is not. Outside strict mode, a declaration in a nested block
 * is also visible to the whole function, so only one directly in a function
 * body is safe there.
 */
function keepsBinding(context: RobustContext, declaration: TSESTree.FunctionDeclaration): boolean {
  const { id } = declaration;
  const statements = enclosingStatements(declaration.parent);
  if (!id || statements === null || hasOverloads(statements, id.name)) {
    return false;
  }
  const variable = context.sourceCode
    .getDeclaredVariables(declaration)
    .find((candidate) => candidate.name === id.name);
  if (!variable || variable.identifiers.length !== 1) {
    return false;
  }
  if (!variable.scope.isStrict && !isFunctionBody(declaration.parent)) {
    return false;
  }
  return variable.references.every(
    (reference) =>
      reference.identifier.range[0] >= declaration.range[0] &&
      !reference.isWrite() &&
      !needsConstructor(reference),
  );
}

/** The `const name = () => {...};` that stands in for a function declaration, or `null`. */
export function declarationArrowText(
  context: RobustContext,
  declaration: TSESTree.FunctionDeclaration,
): string | null {
  if (!declaration.id || !keepsBinding(context, declaration)) {
    return null;
  }
  const parts = arrowParts(context, declaration, declaration);
  return parts === null ? null : `const ${declaration.id.name} = ${arrowText(parts)};`;
}

/** The nested functions in a file, gathered while it is walked. */
export interface NestedFunctions {
  /** Keeps the function when it is a `function` nested in a function body. */
  collect: (node: KeywordFunction) => void;
  /** Records that the function owning this `this` or `new.target` reads its own frame. */
  markFrame: (node: TSESTree.Node) => void;
  /** Each nested function, with whether it reads its own `this` or `new.target`. */
  entries: () => { node: KeywordFunction; ownFrame: boolean }[];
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
