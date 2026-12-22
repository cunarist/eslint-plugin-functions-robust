import type { TSESTree } from "@typescript-eslint/types";

import { docsUrl, type RobustRule } from "#helpers";

/** An assignment to a member of `this`, as in `this.x`, `this.#x` or `this[x]`. */
type ThisMemberAssignment = TSESTree.AssignmentExpression & {
  left: TSESTree.MemberExpression & { object: TSESTree.ThisExpression };
};

/** Whether the assignment writes to a member of `this`. */
function isThisMemberAssignment(node: TSESTree.AssignmentExpression): node is ThisMemberAssignment {
  return node.left.type === "MemberExpression" && node.left.object.type === "ThisExpression";
}

/** Whether the node is a function written out in place, which is created again on every run. */
function isFunctionValue(node: TSESTree.Node): boolean {
  return node.type === "ArrowFunctionExpression" || node.type === "FunctionExpression";
}

/**
 * `no-function-this-assignment` - a member of `this` may not be assigned an
 * arrow function or a function expression, `this.run = () => {}`.
 *
 * It is the same per-instance closure as an arrow class field, only moved into
 * the constructor or another function. Each instance gets its own function,
 * which costs memory and construction time, while a method is written once on
 * the prototype and shared. It also sidesteps `arrow-in-function-body` and
 * `no-function-class-field`.
 *
 * Any operator counts, such as `=` or `??=`, anywhere in the code. A `.bind(...)`
 * call is allowed, since `this.run = this.run.bind(this)` is the sanctioned way
 * to get a stable bound reference. Other values are allowed too. There is no autofix.
 */
export const noFunctionThisAssignmentRule: RobustRule = {
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow assigning an arrow function or function expression to a member of `this`, since each instance gets its own function while a method is shared on the prototype",
      url: docsUrl("no-function-this-assignment"),
    },
    schema: [],
    messages: {
      assignment:
        "A function assigned to `this` is created again for every instance. Write a method instead, and if a stable bound reference is truly needed, store `this.method.bind(this)`.",
    },
  },
  create: (context) => ({
    AssignmentExpression: (node: TSESTree.AssignmentExpression): void => {
      if (isThisMemberAssignment(node) && isFunctionValue(node.right)) {
        context.report({ node: node.right, messageId: "assignment" });
      }
    },
  }),
};
