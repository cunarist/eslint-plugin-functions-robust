import type { RuleFixer, RuleTextEdit } from "@eslint/core";
import type { TSESTree } from "@typescript-eslint/types";

import {
  type RobustRule,
  type RobustContext,
  docsUrl,
  functionParts,
  isPlainField,
  methodText,
  runsAtLoad,
  trackReassignedFields,
  isAllowedArrow,
  isPropertyName,
  visitArrowsBorrowingThis,
  type KeywordFunction,
  trackNestedFunctions,
  usesOwnArguments,
  declarationArrowText,
  expressionArrowText,
} from "#helpers";

/** Whether `const name = () => ...` can become a declaration without changing behavior. */
function isHoistable(context: RobustContext, declarator: TSESTree.VariableDeclarator): boolean {
  const declaration = declarator.parent;
  if (
    declaration.type !== "VariableDeclaration" ||
    declaration.kind !== "const" ||
    declaration.declarations.length !== 1 ||
    declarator.id.type !== "Identifier" ||
    declarator.id.typeAnnotation
  ) {
    return false;
  }
  const outer = declaration.parent;
  const atModuleLevel =
    outer.type === "Program" ||
    (outer.type === "ExportNamedDeclaration" && outer.parent.type === "Program");
  if (!atModuleLevel) {
    return false;
  }
  // A call before the declaration that runs at load would now succeed instead of throwing.
  return context.sourceCode
    .getDeclaredVariables(declarator)
    .flatMap((variable) => variable.references)
    .every(
      ({ identifier }) => identifier.range[0] >= declaration.range[0] || !runsAtLoad(identifier),
    );
}

/** The declaration `function name() {...}` that stands in for the `const`, or `null`. */
function declarationFix(
  context: RobustContext,
  arrow: TSESTree.ArrowFunctionExpression,
): RuleFixer | null {
  const declarator = arrow.parent;
  if (declarator.type !== "VariableDeclarator" || declarator.init !== arrow) {
    return null;
  }
  if (!isHoistable(context, declarator) || declarator.id.type !== "Identifier") {
    return null;
  }
  const declaration = declarator.parent;
  const target =
    declaration.parent.type === "ExportNamedDeclaration" ? declaration.parent : declaration;
  const parts = functionParts(context.sourceCode, target, arrow);
  if (parts === null) {
    return null;
  }
  const exported = target === declaration ? "" : "export ";
  const text = `${exported}${parts.asyncKeyword}function ${declarator.id.name}${parts.typeParameters}(${parts.params})${parts.returnType} ${parts.body}`;
  return (fixer): RuleTextEdit => fixer.replaceText(target, text);
}

/** The method that stands in for an arrow class field, or `null`. */
function fieldFix(
  context: RobustContext,
  arrow: TSESTree.ArrowFunctionExpression,
  isReassigned: (field: TSESTree.PropertyDefinition) => boolean,
): RuleFixer | null {
  const field = arrow.parent;
  if (
    field.type !== "PropertyDefinition" ||
    field.value !== arrow ||
    !isPlainField(field) ||
    isReassigned(field)
  ) {
    return null;
  }
  const parts = functionParts(context.sourceCode, field, arrow);
  if (parts === null) {
    return null;
  }
  const text = methodText(context.sourceCode, field, parts, false);
  return (fixer): RuleTextEdit => fixer.replaceText(field, text);
}

/** Reports a `function` nested in a function body, with an arrow fix where it keeps its meaning. */
function reportNestedFunction(
  context: RobustContext,
  node: KeywordFunction,
  ownFrame: boolean,
): void {
  if (ownFrame || usesOwnArguments(context, node)) {
    context.report({ node, messageId: "function-own-frame" });
    return;
  }
  const text =
    node.type === "FunctionDeclaration"
      ? declarationArrowText(context, node)
      : expressionArrowText(context, node);
  const fix: RuleFixer | null =
    text === null ? null : (fixer): RuleTextEdit => fixer.replaceText(node, text);
  context.report({ node, messageId: "function", ...(fix ? { fix } : {}) });
}

/**
 * `arrow-in-function-body` - allows an arrow function only where a closure is
 * wanted, and requires one for a function nested in a function body.
 *
 * An arrow is allowed inside a function body, as a call argument, as a
 * parameter default, and as an object literal property value. It is never
 * allowed in a class field initializer, call arguments included, and a
 * declaration such as `const f = () => ...` or `export default () => ...` has a
 * function declaration for that.
 *
 * An arrow class field makes a new closure for every instance, which costs
 * memory and construction time, while a method is written once on the
 * prototype. An arrow field also cannot be overridden through `super` and does
 * not show up on the prototype.
 *
 * A `function` declaration or expression nested in any function body, at any
 * depth, is reported too, since a closure is an arrow. A generator has no
 * arrow form, and a method of a class written inside a function is still a
 * method, so both are allowed.
 *
 * Fixes a field that does not use `this` into a method, unless the class assigns
 * to it as `this.name` or `this.#name`, and a module-level
 * `const f = () => ...` into a function declaration when no code that runs at
 * load calls `f` before it. Fixes a nested `function f() {}` into
 * `const f = () => {}` and an anonymous nested function expression into an
 * arrow, unless it uses its own `this`, `arguments` or `new.target`, or `f` is
 * used before its declaration, assigned, or used as a constructor. Reports
 * everything else without a fix.
 */
export const arrowInFunctionBodyRule: RobustRule = {
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow arrow class fields and arrow declarations, and require arrows for functions nested in a function body, since an arrow class field creates a closure per instance while a method is shared on the prototype",
      url: docsUrl("arrow-in-function-body"),
    },
    fixable: "code",
    schema: [],
    messages: {
      arrow:
        "Arrow functions are only allowed in function bodies, as call arguments, as parameter defaults, and as object properties, and never in class fields. Write a function declaration or a method instead, and call `.bind(this)` explicitly if a bound `this` is truly needed.",
      function:
        "A function nested in a function body must be an arrow function. Write `const name = () => {}` instead of `function name() {}`, and an arrow instead of a function expression.",
      "function-own-frame":
        "A function nested in a function body must be an arrow function, but this one uses its own `this`, `arguments` or `new.target`, which an arrow cannot have. Pass the value in as a parameter, with a rest parameter in place of `arguments`.",
    },
  },
  create: (context) => {
    const arrows: TSESTree.ArrowFunctionExpression[] = [];
    const nested = trackNestedFunctions();
    const borrowers = new Set<TSESTree.Node>();
    const reassigned = trackReassignedFields();
    const borrowThis = (node: TSESTree.Node): void => {
      visitArrowsBorrowingThis(node, (arrow) => {
        borrowers.add(arrow);
      });
    };
    return {
      ...reassigned.visitors,
      ArrowFunctionExpression: (node: TSESTree.ArrowFunctionExpression): void => {
        arrows.push(node);
      },
      FunctionDeclaration: nested.collect,
      FunctionExpression: nested.collect,
      ThisExpression: (node: TSESTree.ThisExpression): void => {
        borrowThis(node);
        nested.markFrame(node);
      },
      Super: borrowThis,
      MetaProperty: (node: TSESTree.MetaProperty): void => {
        borrowThis(node);
        if (node.meta.name === "new") {
          nested.markFrame(node);
        }
      },
      Identifier: (node: TSESTree.Identifier): void => {
        if (node.name === "arguments" && !isPropertyName(node)) {
          borrowThis(node);
        }
      },
      "Program:exit": (): void => {
        for (const arrow of arrows) {
          if (isAllowedArrow(arrow)) {
            continue;
          }
          const fix = borrowers.has(arrow)
            ? null
            : (fieldFix(context, arrow, reassigned.isReassigned) ?? declarationFix(context, arrow));
          context.report({ node: arrow, messageId: "arrow", ...(fix ? { fix } : {}) });
        }
        for (const { node, ownFrame } of nested.entries()) {
          reportNestedFunction(context, node, ownFrame);
        }
      },
    };
  },
};
