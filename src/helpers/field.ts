import type { RuleVisitor } from "@eslint/core";
import type { TSESTree } from "@typescript-eslint/types";

import type { FunctionParts } from "./arrow.ts";
import type { RobustSourceCode } from "./rule.ts";

/** Whether the field is plain, with nothing a method could not carry over. */
export function isPlainField(field: TSESTree.PropertyDefinition): boolean {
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

/**
 * The method that stands in for a class field, such as `name() {...}`, with the
 * field's modifiers kept and a `*` before the name when the function is a generator.
 */
export function methodText(
  source: RobustSourceCode,
  field: TSESTree.PropertyDefinition,
  parts: FunctionParts,
  generator: boolean,
): string {
  const head = source.text.slice(field.range[0], field.key.range[0]);
  const name = source.getText(field.key);
  const star = generator ? "*" : "";
  return `${head}${parts.asyncKeyword}${star}${name}${parts.typeParameters}(${parts.params})${parts.returnType} ${parts.body}`;
}

/** The name a field is written under, `save` or `#save`, or `null` when it is not statically known. */
function memberName(key: TSESTree.Node, computed: boolean): string | null {
  if (key.type === "PrivateIdentifier") {
    return `#${key.name}`;
  }
  if (!computed && key.type === "Identifier") {
    return key.name;
  }
  if (key.type === "Literal" && typeof key.value === "string") {
    return key.value;
  }
  if (key.type === "TemplateLiteral" && key.expressions.length === 0) {
    return key.quasis[0]?.value.cooked ?? null;
  }
  return null;
}

/** The expression an assignment writes to, without a TypeScript wrapper such as `!` or `as`. */
function unwrapTarget(node: TSESTree.Node): TSESTree.Node {
  if (
    node.type === "TSNonNullExpression" ||
    node.type === "TSAsExpression" ||
    node.type === "TSSatisfiesExpression" ||
    node.type === "TSTypeAssertion"
  ) {
    return unwrapTarget(node.expression);
  }
  return node;
}

/** Every `this.<name>` an assignment target writes to, looking inside destructuring patterns. */
function assignedThisMembers(target: TSESTree.Node, names: string[]): void {
  const node = unwrapTarget(target);
  switch (node.type) {
    case "MemberExpression": {
      if (node.object.type === "ThisExpression") {
        const name = memberName(node.property, node.computed);
        if (name !== null) {
          names.push(name);
        }
      }
      break;
    }
    case "ArrayPattern": {
      for (const element of node.elements) {
        if (element) {
          assignedThisMembers(element, names);
        }
      }
      break;
    }
    case "ObjectPattern": {
      for (const property of node.properties) {
        assignedThisMembers(property.type === "Property" ? property.value : property, names);
      }
      break;
    }
    case "RestElement": {
      assignedThisMembers(node.argument, names);
      break;
    }
    case "AssignmentPattern": {
      assignedThisMembers(node.left, names);
      break;
    }
    default:
  }
}

/** Tells whether a class body assigns to a field's `this.<name>`. */
export type IsReassigned = (field: TSESTree.PropertyDefinition) => boolean;

/** The names `this.<name>` is assigned to in a class body, kept per class body. */
export interface ReassignedFields {
  /** Visitors that a rule merges into its own, which record every assignment to `this.<name>`. */
  visitors: RuleVisitor;
  /** Whether the class body assigns to `this.<name>` or `this.#<name>` for the field's name. */
  isReassigned: IsReassigned;
}

/**
 * Tracks assignments to `this.<name>` and `this.#<name>` inside each class
 * body, through `=`, compound assignment, `++` and `--`, destructuring targets,
 * and `for ... in/of` heads. A method cannot be assigned to, so a field written
 * this way must stay a field.
 */
export function trackReassignedFields(): ReassignedFields {
  const assigned = new Map<TSESTree.Node, Set<string>>();
  const record = (target: TSESTree.Node): void => {
    const names: string[] = [];
    assignedThisMembers(target, names);
    if (names.length === 0) {
      return;
    }
    // `this` may belong to a nested function, so every enclosing class counts.
    for (let node: TSESTree.Node | undefined = target.parent; node; node = node.parent) {
      if (node.type === "ClassBody") {
        const set = assigned.get(node) ?? new Set<string>();
        for (const name of names) {
          set.add(name);
        }
        assigned.set(node, set);
      }
    }
  };
  const visitLoop = (node: TSESTree.ForInStatement | TSESTree.ForOfStatement): void => {
    if (node.left.type !== "VariableDeclaration") {
      record(node.left);
    }
  };
  return {
    visitors: {
      AssignmentExpression: (node: TSESTree.AssignmentExpression): void => {
        record(node.left);
      },
      UpdateExpression: (node: TSESTree.UpdateExpression): void => {
        record(node.argument);
      },
      ForInStatement: visitLoop,
      ForOfStatement: visitLoop,
    },
    isReassigned: (field) => {
      const name = memberName(field.key, field.computed);
      return name !== null && (assigned.get(field.parent)?.has(name) ?? false);
    },
  };
}
