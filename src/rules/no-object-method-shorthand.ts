import type { RuleFixer, RuleTextEdit } from "@eslint/core";
import type { TSESTree } from "@typescript-eslint/types";

import {
  docsUrl,
  functionParts,
  isPropertyName,
  type RobustContext,
  type RobustRule,
  thisOwner,
} from "#helpers";

/** An object property whose value is a function expression, shorthand or not. */
type FunctionProperty = TSESTree.Property & { value: TSESTree.FunctionExpression };

/** Which of its owner's own bindings a function body reads. */
interface Usage {
  /** `this` or a `this` parameter. */
  self: Set<TSESTree.Node>;
  /** `super`, which only a method can use. */
  parent: Set<TSESTree.Node>;
  /** `arguments` or `new.target`, which an arrow takes from its surroundings. */
  frame: Set<TSESTree.Node>;
}

/** Whether the property holds a function expression that is not an allowed generator. */
function isDisallowedFunction(node: TSESTree.Property): node is FunctionProperty {
  return (
    node.kind === "init" &&
    node.value.type === "FunctionExpression" &&
    (node.method || !node.value.generator)
  );
}

/** Whether the function names its `this` in a parameter, as in `run(this: Host)`. */
function declaresThis(property: FunctionProperty): boolean {
  const [first] = property.value.params;
  return first?.type === "Identifier" && first.name === "this";
}

/** The property `name: <form>` that stands in for the function. */
function rewrite(
  context: RobustContext,
  property: FunctionProperty,
  form: "arrow" | "generator",
): RuleFixer | null {
  const source = context.sourceCode;
  const parts = functionParts(source, property, property.value);
  if (parts === null) {
    return null;
  }
  const key = source.getText(property.key);
  const name = property.computed ? `[${key}]` : key;
  const head = `${parts.typeParameters}(${parts.params})${parts.returnType}`;
  const text =
    form === "arrow"
      ? `${name}: ${parts.asyncKeyword}${head} => ${parts.body}`
      : `${name}: ${parts.asyncKeyword}function* ${head} ${parts.body}`;
  return (fixer): RuleTextEdit => fixer.replaceText(property, text);
}

/** Records that the node reads a binding of the function or field that owns it. */
function mark(node: TSESTree.Node, marks: Set<TSESTree.Node>): void {
  const owner = thisOwner(node);
  if (owner) {
    marks.add(owner);
  }
}

/** The report for one function property, with a fix where the rewrite keeps its meaning. */
function reportFunction(context: RobustContext, property: FunctionProperty, usage: Usage): void {
  const { value } = property;
  const node = property.key;
  if (usage.parent.has(value)) {
    context.report({ node, messageId: "needs-class" });
    return;
  }
  if (value.generator) {
    const fix = rewrite(context, property, "generator");
    context.report({ node, messageId: "generator", ...(fix ? { fix } : {}) });
    return;
  }
  if (usage.self.has(value) || declaresThis(property)) {
    context.report({ node, messageId: "uses-this" });
    return;
  }
  if (usage.frame.has(value) || value.id !== null) {
    context.report({ node, messageId: "needs-class" });
    return;
  }
  const fix = rewrite(context, property, "arrow");
  context.report({ node, messageId: "arrow", ...(fix ? { fix } : {}) });
}

/**
 * `no-object-method-shorthand` - in an object literal, a function property may
 * only be an arrow or a generator function expression.
 *
 * Method shorthand, `{ run() {} }`, and `{ run: function () {} }` become an
 * arrow property, `{ run: () => {} }`, when the body does not use `this`,
 * `super`, `arguments`, or `new.target`. Otherwise they are reported without a
 * fix, since an arrow cannot do that. A class or a variable the function closes
 * over does. A generator, `{ *items() {} }`, becomes `{ items: function* () {} }`.
 * A getter or setter is always reported, since an object literal has no form
 * for it.
 *
 * Turn off `object-shorthand` in ESLint core and Oxlint, which asks for the
 * opposite.
 */
export const noObjectMethodShorthandRule: RobustRule = {
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow method shorthand, function expressions, and accessors in object literals in favor of arrows and generators",
      url: docsUrl("no-object-method-shorthand"),
    },
    fixable: "code",
    schema: [],
    messages: {
      arrow: "Write this function as an arrow function property, `name: () => {}`.",
      "uses-this":
        "This function uses `this`, which an arrow cannot bind. If you need a function that binds `this` to the object on call, use class syntax instead.",
      "needs-class":
        "An arrow cannot do what this function does with `super`, `arguments`, `new.target`, or its own name. Use a class, or close over a variable instead.",
      generator:
        "Write this generator as a function property, `name: function* () {}`, instead of method shorthand.",
      accessor: "Object literals may not have getters or setters. Use a class instead.",
    },
  },
  create: (context) => {
    const methods: FunctionProperty[] = [];
    const usage: Usage = { self: new Set(), parent: new Set(), frame: new Set() };
    return {
      Property: (node: TSESTree.Property): void => {
        if (node.kind === "get" || node.kind === "set") {
          context.report({ node: node.key, messageId: "accessor" });
        } else if (isDisallowedFunction(node)) {
          methods.push(node);
        }
      },
      ThisExpression: (node: TSESTree.ThisExpression): void => {
        mark(node, usage.self);
      },
      Super: (node: TSESTree.Super): void => {
        mark(node, usage.parent);
      },
      MetaProperty: (node: TSESTree.MetaProperty): void => {
        if (node.meta.name === "new") {
          mark(node, usage.frame);
        }
      },
      Identifier: (node: TSESTree.Identifier): void => {
        if (node.name === "arguments" && !isPropertyName(node)) {
          mark(node, usage.frame);
        }
      },
      "Program:exit": (): void => {
        for (const method of methods) {
          reportFunction(context, method, usage);
        }
      },
    };
  },
};
