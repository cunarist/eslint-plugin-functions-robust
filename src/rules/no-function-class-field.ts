import type { RuleFixer, RuleTextEdit } from "@eslint/core";
import type { TSESTree } from "@typescript-eslint/types";

import {
  docsUrl,
  functionParts,
  isPlainField,
  isPropertyName,
  methodText,
  type RobustContext,
  type RobustRule,
  thisOwner,
  trackReassignedFields,
} from "#helpers";

/** A class field or accessor field. */
type ClassField = TSESTree.PropertyDefinition | TSESTree.AccessorProperty;

/** A class field whose value is a function expression. */
type FunctionField = ClassField & { value: TSESTree.FunctionExpression };

/** Whether the field holds a function expression, which each instance would get anew. */
function isFunctionField(node: ClassField): node is FunctionField {
  return node.value?.type === "FunctionExpression";
}

/** The method that stands in for the field, or `null` when the rewrite could change its meaning. */
function methodFix(
  context: RobustContext,
  field: FunctionField,
  framed: Set<TSESTree.Node>,
  isReassigned: (field: TSESTree.PropertyDefinition) => boolean,
): RuleFixer | null {
  const { value } = field;
  if (
    field.type !== "PropertyDefinition" ||
    !isPlainField(field) ||
    isReassigned(field) ||
    value.id !== null ||
    framed.has(value)
  ) {
    return null;
  }
  const parts = functionParts(context.sourceCode, field, value);
  if (parts === null) {
    return null;
  }
  const text = methodText(context.sourceCode, field, parts, value.generator);
  return (fixer): RuleTextEdit => fixer.replaceText(field, text);
}

/**
 * `no-function-class-field` - a class field may not hold a function
 * expression, `run = function () {}`.
 *
 * Each instance gets its own function for every such field, which costs memory
 * and construction time, while a method is written once on the prototype and
 * shared. Arrow class fields are left to `arrow-in-function-body`.
 *
 * Fixes a plain field into a method, `run() {}`, `*items() {}` or
 * `async run() {}`, when the function has no name, its body does not use
 * `arguments` or `new.target`, and the class never assigns to `this.run`. `this` is fine, since a function expression
 * and a method both take it from the call. Anything else, including a static,
 * computed, readonly, optional, typed, decorated or `accessor`
 * field, is reported without a fix.
 */
export const noFunctionClassFieldRule: RobustRule = {
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow function expression class fields, since each instance gets its own function while a method is shared on the prototype",
      url: docsUrl("no-function-class-field"),
    },
    fixable: "code",
    schema: [],
    messages: {
      field:
        "A function expression in a class field is created again for every instance. Write a method instead, which is shared on the prototype.",
    },
  },
  create: (context) => {
    const fields: FunctionField[] = [];
    const framed = new Set<TSESTree.Node>();
    const reassigned = trackReassignedFields();
    const markFrame = (node: TSESTree.Node): void => {
      const owner = thisOwner(node);
      if (owner) {
        framed.add(owner);
      }
    };
    const collect = (node: ClassField): void => {
      if (isFunctionField(node)) {
        fields.push(node);
      }
    };
    return {
      ...reassigned.visitors,
      PropertyDefinition: collect,
      AccessorProperty: collect,
      MetaProperty: (node: TSESTree.MetaProperty): void => {
        if (node.meta.name === "new") {
          markFrame(node);
        }
      },
      Identifier: (node: TSESTree.Identifier): void => {
        if (node.name === "arguments" && !isPropertyName(node)) {
          markFrame(node);
        }
      },
      "Program:exit": (): void => {
        for (const field of fields) {
          const fix = methodFix(context, field, framed, reassigned.isReassigned);
          context.report({ node: field.value, messageId: "field", ...(fix ? { fix } : {}) });
        }
      },
    };
  },
};
