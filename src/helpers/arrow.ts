import type { TSESTree } from "@typescript-eslint/types";

import type { RobustSourceCode } from "./rule.ts";

/** Any node that owns a body and a parameter list. */
export type FunctionLike =
  | TSESTree.ArrowFunctionExpression
  | TSESTree.FunctionDeclaration
  | TSESTree.FunctionExpression;

/** Whether a node is a function declaration, function expression, or arrow. */
export function isFunctionLike(node: TSESTree.Node): node is FunctionLike {
  return (
    node.type === "ArrowFunctionExpression" ||
    node.type === "FunctionDeclaration" ||
    node.type === "FunctionExpression"
  );
}

/** Whether the node is a parameter pattern wrapper that can hold a default value. */
function isPatternPart(node: TSESTree.Node): boolean {
  return (
    node.type === "AssignmentPattern" ||
    node.type === "ObjectPattern" ||
    node.type === "ArrayPattern" ||
    node.type === "RestElement" ||
    node.type === "Property"
  );
}

/** Whether a pattern node is, or sits inside, a parameter of a function. */
function isParameterPart(node: TSESTree.Node): boolean {
  const { parent } = node;
  if (parent === undefined) {
    return false;
  }
  if (isFunctionLike(parent)) {
    return parent.params.some((param) => param === node);
  }
  return isPatternPart(parent) && isParameterPart(parent);
}

/** Whether the arrow is the default value of a function parameter. */
function isDefaultParameter(arrow: TSESTree.ArrowFunctionExpression): boolean {
  const { parent } = arrow;
  return parent.type === "AssignmentPattern" && parent.right === arrow && isParameterPart(parent);
}

/** Whether the arrow is passed directly as an argument of a call or `new`. */
function isCallArgument(arrow: TSESTree.ArrowFunctionExpression): boolean {
  const { parent } = arrow;
  return (
    (parent.type === "CallExpression" || parent.type === "NewExpression") &&
    parent.arguments.includes(arrow)
  );
}

/** Whether the arrow is the value of a property in an object literal. */
function isObjectPropertyValue(arrow: TSESTree.ArrowFunctionExpression): boolean {
  const { parent } = arrow;
  return (
    parent.type === "Property" &&
    parent.value === arrow &&
    parent.parent.type === "ObjectExpression"
  );
}

/**
 * Whether `child` is the value of a class field or accessor. A decorator or a
 * computed key hangs off the same node but runs once per class, in the scope
 * around the class, so it does not count.
 */
function isFieldValue(node: TSESTree.Node, child: TSESTree.Node): boolean {
  return (
    (node.type === "PropertyDefinition" || node.type === "AccessorProperty") && node.value === child
  );
}

/**
 * Whether the arrow is written in a class field initializer, outside any
 * function that initializer contains. Each instance runs it again.
 */
function isInFieldInitializer(arrow: TSESTree.ArrowFunctionExpression): boolean {
  let child: TSESTree.Node = arrow;
  for (let current: TSESTree.Node | undefined = arrow.parent; current; current = current.parent) {
    if (isFunctionLike(current)) {
      return false;
    }
    if (isFieldValue(current, child)) {
      return true;
    }
    child = current;
  }
  return false;
}

/**
 * Whether an arrow is allowed. Inside a class field initializer none is. An
 * arrow in a function body is, when the nearest function is not an arrow or
 * is itself an allowed arrow. Elsewhere an arrow is allowed as a call
 * argument, as a parameter default, and as an object literal property value.
 */
export function isAllowedArrow(arrow: TSESTree.ArrowFunctionExpression): boolean {
  if (isInFieldInitializer(arrow)) {
    return false;
  }
  let child: TSESTree.Node = arrow;
  for (let current: TSESTree.Node | undefined = arrow.parent; current; current = current.parent) {
    if (isFunctionLike(current) && current.body === child) {
      return current.type === "ArrowFunctionExpression" ? isAllowedArrow(current) : true;
    }
    if (isFunctionLike(current)) {
      break;
    }
    child = current;
  }
  return isCallArgument(arrow) || isDefaultParameter(arrow) || isObjectPropertyValue(arrow);
}

/** Receives each arrow passed on the way up. */
export type VisitArrow = (arrow: TSESTree.ArrowFunctionExpression) => void;

/**
 * The nearest enclosing node that gives `this` its meaning, passing through
 * arrows, which borrow it. Every arrow passed on the way is handed to `visit`.
 */
export function visitArrowsBorrowingThis(node: TSESTree.Node, visit: VisitArrow): void {
  let child: TSESTree.Node = node;
  for (let current: TSESTree.Node | undefined = node.parent; current; current = current.parent) {
    if (current.type === "ArrowFunctionExpression") {
      visit(current);
    } else if (
      current.type === "FunctionDeclaration" ||
      current.type === "FunctionExpression" ||
      current.type === "StaticBlock" ||
      isFieldValue(current, child)
    ) {
      return;
    }
    child = current;
  }
}

/** Whether a reference runs while the module loads, before any function is called. */
export function runsAtLoad(node: TSESTree.Node): boolean {
  for (let current: TSESTree.Node | undefined = node.parent; current; current = current.parent) {
    if (isFunctionLike(current)) {
      return false;
    }
  }
  return true;
}

/** The pieces of a function, written out so another form can reassemble them. */
export interface FunctionParts {
  asyncKeyword: string;
  typeParameters: string;
  params: string;
  returnType: string;
  body: string;
}

/**
 * The function's parts, or `null` when a comment inside `outer` but outside the
 * function's body would be lost by rewriting it.
 */
export function functionParts(
  source: RobustSourceCode,
  outer: TSESTree.Node,
  arrow: FunctionLike,
): FunctionParts | null {
  const { body } = arrow;
  const lost = source
    .getAllComments()
    .some(
      (comment) =>
        comment.range[0] >= outer.range[0] &&
        comment.range[1] <= outer.range[1] &&
        !(comment.range[0] >= body.range[0] && comment.range[1] <= body.range[1]),
    );
  if (lost) {
    return null;
  }
  const bodyText = source.getText(body);
  return {
    asyncKeyword: arrow.async ? "async " : "",
    typeParameters: arrow.typeParameters ? source.getText(arrow.typeParameters) : "",
    params: arrow.params.map((param) => source.getText(param)).join(", "),
    returnType: arrow.returnType ? `: ${source.getText(arrow.returnType.typeAnnotation)}` : "",
    body: body.type === "BlockStatement" ? bodyText : `{ return ${bodyText}; }`,
  };
}

/**
 * The nearest function, field value, or block that gives `this` its meaning. A
 * decorator or computed key of a field does not count, only the field's value.
 */
export function thisOwner(node: TSESTree.Node): TSESTree.Node | null {
  let child: TSESTree.Node = node;
  for (let current: TSESTree.Node | undefined = node.parent; current; current = current.parent) {
    if (
      current.type === "FunctionDeclaration" ||
      current.type === "FunctionExpression" ||
      current.type === "StaticBlock" ||
      isFieldValue(current, child)
    ) {
      return current;
    }
    child = current;
  }
  return null;
}

/** Whether an identifier only names a member, as in `object.arguments`. */
export function isPropertyName(node: TSESTree.Identifier): boolean {
  const { parent } = node;
  return (
    (parent.type === "MemberExpression" && parent.property === node && !parent.computed) ||
    (parent.type === "Property" && parent.key === node && !parent.computed)
  );
}
