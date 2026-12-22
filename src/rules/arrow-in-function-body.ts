import path from "node:path";

import type { RuleFixer, RuleTextEdit } from "@eslint/core";
import type { TSESTree } from "@typescript-eslint/types";
import picomatch from "picomatch";

import {
  type RobustRule,
  type RobustContext,
  docsUrl,
  type FunctionParts,
  functionParts,
  runsAtLoad,
  isAllowedArrow,
  isPropertyName,
  visitArrowsBorrowingThis,
} from "#helpers";

/** Whether the linted file matches one of the `ignore` globs. */
function isIgnored(context: RobustContext): boolean {
  const globs = context.options[0]?.ignore ?? [];
  if (globs.length === 0) {
    return false;
  }
  const relativePath = path.relative(context.cwd, context.filename).split(path.sep).join("/");
  return picomatch.isMatch(relativePath, globs, { dot: true });
}

/** A class field `name = () => ...` written as the method `name() {...}`. */
function methodText(
  context: RobustContext,
  field: TSESTree.PropertyDefinition,
  parts: FunctionParts,
): string {
  const source = context.sourceCode;
  const head = source.text.slice(field.range[0], field.key.range[0]);
  const name = source.getText(field.key);
  return `${head}${parts.asyncKeyword}${name}${parts.typeParameters}(${parts.params})${parts.returnType} ${parts.body}`;
}

/** Whether the field is a plain `name = () => ...`, which a method can stand in for. */
function isPlainField(field: TSESTree.PropertyDefinition): boolean {
  return (
    !field.computed &&
    !field.readonly &&
    !field.optional &&
    !field.definite &&
    !field.declare &&
    !field.typeAnnotation &&
    field.decorators.length === 0
  );
}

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
): RuleFixer | null {
  const field = arrow.parent;
  if (field.type !== "PropertyDefinition" || field.value !== arrow || !isPlainField(field)) {
    return null;
  }
  const parts = functionParts(context.sourceCode, field, arrow);
  if (parts === null) {
    return null;
  }
  const text = methodText(context, field, parts);
  return (fixer): RuleTextEdit => fixer.replaceText(field, text);
}

/**
 * `arrow-in-function-body` - allows an arrow function only where a closure is
 * wanted.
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
 * Fixes a field that does not use `this` into a method, and a module-level
 * `const f = () => ...` into a function declaration when no code that runs at
 * load calls `f` before it. Reports everything else without a fix.
 */
export const arrowInFunctionBodyRule: RobustRule = {
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow arrow class fields and arrow declarations, since an arrow class field creates a closure per instance while a method is shared on the prototype",
      url: docsUrl("arrow-in-function-body"),
    },
    fixable: "code",
    schema: [
      {
        type: "object",
        properties: {
          ignore: { type: "array", items: { type: "string" }, uniqueItems: true },
        },
        additionalProperties: false,
      },
    ],
    defaultOptions: [{ ignore: [] }],
    messages: {
      arrow:
        "Arrow functions are only allowed in function bodies, as call arguments, as parameter defaults, and as object properties, and never in class fields. Write a function declaration or a method instead, and call `.bind(this)` explicitly if a bound `this` is truly needed.",
    },
  },
  create: (context) => {
    if (isIgnored(context)) {
      return {};
    }
    const arrows: TSESTree.ArrowFunctionExpression[] = [];
    const borrowers = new Set<TSESTree.Node>();
    const borrowThis = (node: TSESTree.Node): void => {
      visitArrowsBorrowingThis(node, (arrow) => {
        borrowers.add(arrow);
      });
    };
    return {
      ArrowFunctionExpression: (node: TSESTree.ArrowFunctionExpression): void => {
        arrows.push(node);
      },
      ThisExpression: borrowThis,
      Super: borrowThis,
      MetaProperty: borrowThis,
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
            : (fieldFix(context, arrow) ?? declarationFix(context, arrow));
          context.report({ node: arrow, messageId: "arrow", ...(fix ? { fix } : {}) });
        }
      },
    };
  },
};
