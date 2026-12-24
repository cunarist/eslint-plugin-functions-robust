/**
 * The arrow fixes for a function nested in a function body, and the checks
 * that decide whether an arrow keeps its meaning.
 */

import type { TSESTree } from "@typescript-eslint/types";

import { functionParts, isFunctionLike, type FunctionParts } from "./arrow.ts";
import type { KeywordFunction } from "./nested-function.ts";
import type { RobustContext, ScopeReference } from "./rule.ts";

/** Whether two plain parameters share a name, which sloppy code allows and an arrow does not. */
function hasDuplicateParams(node: KeywordFunction): boolean {
  const names = node.params.flatMap((param) => (param.type === "Identifier" ? [param.name] : []));
  return new Set(names).size !== names.length;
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
  if (
    declaresThis(node) ||
    assertsReturn(node) ||
    typeParametersReadAsJsx(context, node) ||
    hasDuplicateParams(node)
  ) {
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

/** Whether the expression initializes a variable that is used as a constructor. */
function constructedThroughDeclarator(
  context: RobustContext,
  node: TSESTree.FunctionExpression,
): boolean {
  const { parent } = node;
  return (
    parent.type === "VariableDeclarator" &&
    context.sourceCode
      .getDeclaredVariables(parent)
      .some((variable) => variable.references.some(needsConstructor))
  );
}

/**
 * The arrow that stands in for an anonymous function expression, or `null`.
 * A named one keeps no fix, since its name is its own binding and its `name`.
 */
export function expressionArrowText(
  context: RobustContext,
  node: TSESTree.FunctionExpression,
): string | null {
  if (node.id || !acceptsArrow(node) || constructedThroughDeclarator(context, node)) {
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

/**
 * Whether the reference sits in another function declaration nested in the
 * same scope, which is hoisted and can run before the declaration even when
 * written after it.
 */
function inOtherDeclaration(
  { identifier }: ScopeReference,
  declaration: TSESTree.FunctionDeclaration,
): boolean {
  for (let current = identifier.parent; current; current = current.parent) {
    // Reaching a node around the declaration means the walk left every
    // function between the reference and the declaration's own scope.
    if (current.range[0] <= declaration.range[0] && current.range[1] >= declaration.range[1]) {
      return false;
    }
    if (current.type === "FunctionDeclaration") {
      return true;
    }
  }
  return false;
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
 * where a `const` cannot stand. A switch case is left out, since a jump to a
 * later case skips the declaration while the name stays in scope. Takes the parent alone, since the parser types
 * a declaration's parent as module level only, though one can sit in any block.
 */
function enclosingStatements(parent: TSESTree.Node): TSESTree.Statement[] | null {
  if (parent.type === "BlockStatement" || parent.type === "StaticBlock") {
    return parent.body;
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
      !inOtherDeclaration(reference, declaration) &&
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
