import type { TSESTree } from "@typescript-eslint/types";

import { docsUrl, type RobustRule } from "#helpers";

/** The method name the rule watches. */
const REMOVER = "removeEventListener";

/** The name a call is made through, for `removeEventListener(...)` and `x.removeEventListener(...)`. */
function calleeName(callee: TSESTree.Node): string | null {
  if (callee.type === "Identifier") {
    return callee.name;
  }
  if (callee.type !== "MemberExpression") {
    return null;
  }
  if (!callee.computed && callee.property.type === "Identifier") {
    return callee.property.name;
  }
  if (
    callee.computed &&
    callee.property.type === "Literal" &&
    typeof callee.property.value === "string"
  ) {
    return callee.property.value;
  }
  return null;
}

/** The expression with an optional chain wrapper, as in `a?.bind(b)`, taken off. */
function unwrapChain(node: TSESTree.Node): TSESTree.Node {
  return node.type === "ChainExpression" ? node.expression : node;
}

/** Whether the node is a call of some `.bind(...)`, which makes a new function. */
function isBindCall(node: TSESTree.Node): boolean {
  if (node.type !== "CallExpression") {
    return false;
  }
  const { callee } = node;
  return (
    callee.type === "MemberExpression" &&
    !callee.computed &&
    callee.property.type === "Identifier" &&
    callee.property.name === "bind"
  );
}

/** Whether the listener is made on the spot, so no other call can hold the same one. */
function makesNewFunction(node: TSESTree.Node): boolean {
  const listener = unwrapChain(node);
  return (
    listener.type === "FunctionExpression" ||
    listener.type === "ArrowFunctionExpression" ||
    isBindCall(listener)
  );
}

/**
 * `no-bind-in-listener-removal` - disallows a `.bind(...)` call or an inline
 * function as the listener of `removeEventListener`.
 *
 * Every `.bind(...)` call and every function expression makes a new function,
 * and `removeEventListener` only removes the very function it was given to
 * `addEventListener`. The call does nothing and the listener leaks. Bind once,
 * store the result, and pass that, or give `addEventListener` an
 * `AbortController` signal and call `abort()`.
 *
 * Has no fix, since where to store the bound function is a design choice.
 */
export const noBindInListenerRemovalRule: RobustRule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow `.bind(...)` calls and inline functions as the listener of `removeEventListener`, since each makes a new function and the listener is never removed",
      url: docsUrl("no-bind-in-listener-removal"),
    },
    schema: [],
    messages: {
      "new-function":
        "This listener is a new function on every call, so it never matches the one that was added and is never removed. Bind once, for example in the constructor, store the bound function and pass that to both `addEventListener` and `removeEventListener`. Or pass an `AbortController` signal to `addEventListener` and call `abort()`.",
    },
  },
  create: (context) => ({
    CallExpression: (node: TSESTree.CallExpression): void => {
      if (calleeName(node.callee) !== REMOVER) {
        return;
      }
      const listener = node.arguments[1];
      if (listener !== undefined && makesNewFunction(listener)) {
        context.report({ node: listener, messageId: "new-function" });
      }
    },
  }),
};
