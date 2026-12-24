/**
 * The `project` plugin's rules that read a file's raw text, comments and modifiers:
 * `prefer-ascii`, `no-disable-comments` and `restricted-types`.
 *
 * @module
 */

import type { TSESTree } from "@typescript-eslint/types";

import type { ProjectRule } from "./project-lint-types.ts";

/** The highest code point `prefer-ascii` lets through, U+007F. */
const MAX_ASCII_CODE_POINT: number = 127;

/** A comment that turns lint rules off or back on, in ESLint or Oxlint form. */
const DIRECTIVE_PATTERN: RegExp = /^\s*(?:eslint|oxlint)-(?:disable|enable)/u;

/** This rule's own name, which a directive may not use to silence it. */
const RULE_NAME: string = "no-disable-comments";

/**
 * `no-disable-comments` - rejects every `eslint-disable*`, `eslint-enable*`,
 * `oxlint-disable*`, and `oxlint-enable*` comment, line or block. Oxlint has
 * no `noInlineConfig` and no `eslint-comments` rules, so this repo bans them
 * itself: when a rule fires, fix the source.
 *
 * A directive can silence the report on itself, so two built-in checks close
 * the gaps: `unicorn/no-abusive-eslint-disable` fails one that names no rule,
 * and this rule skips one that names it, which then silences nothing and fails
 * `reportUnusedDisableDirectives` in `vite.config.ts`.
 */
export const noDisableCommentsRule: ProjectRule = {
  meta: {
    type: "problem",
    docs: { description: "Disallow lint disable and enable comments" },
    schema: [],
    messages: { directive: "Lint disable comments are not allowed; fix the source." },
  },
  create: (context) => ({
    Program: (_node: TSESTree.Program): void => {
      for (const comment of context.sourceCode.getAllComments()) {
        if (DIRECTIVE_PATTERN.test(comment.value) && !comment.value.includes(RULE_NAME)) {
          context.report({ loc: comment.loc, messageId: "directive" });
        }
      }
    },
  }),
};

/** The collection types that `restricted-types` bans, for `T[]`, `Map` and `Set`. */
const READONLY_COLLECTIONS: Set<string> = new Set<string>([
  "ReadonlyArray",
  "ReadonlyMap",
  "ReadonlySet",
]);

/** Whether a name is one of the banned collection types. */
function isReadonlyCollection(name: string): boolean {
  return READONLY_COLLECTIONS.has(name);
}

/** Whether a node is `globalThis`. */
function isGlobalThis(node: TSESTree.Node): boolean {
  return node.type === "Identifier" && node.name === "globalThis";
}

/** Whether a type reference's name is a banned type, bare or on `globalThis`. */
function isBannedTypeName(typeName: TSESTree.EntityName): boolean {
  if (typeName.type === "Identifier") {
    return isReadonlyCollection(typeName.name);
  }
  return (
    typeName.type === "TSQualifiedName" &&
    isGlobalThis(typeName.left) &&
    isReadonlyCollection(typeName.right.name)
  );
}

/** Whether an `extends` or `implements` expression is a banned type, bare or on `globalThis`. */
function isBannedHeritage(expression: TSESTree.Expression): boolean {
  if (expression.type === "Identifier") {
    return isReadonlyCollection(expression.name);
  }
  return (
    expression.type === "MemberExpression" &&
    isGlobalThis(expression.object) &&
    expression.property.type === "Identifier" &&
    isReadonlyCollection(expression.property.name)
  );
}

/** A node that carries a `readonly` modifier. */
type ReadonlyModifierNode =
  | TSESTree.PropertyDefinition
  | TSESTree.TSAbstractPropertyDefinition
  | TSESTree.TSIndexSignature
  | TSESTree.TSParameterProperty
  | TSESTree.TSPropertySignature;

/**
 * `restricted-types` - bans the TypeScript `readonly` modifier and the
 * `readonly` type operator (`readonly T[]`), and the `ReadonlyArray`,
 * `ReadonlyMap` and `ReadonlySet` types, also as `globalThis.X` or in an
 * `extends` or `implements` clause.
 */
export const restrictedTypesRule: ProjectRule = {
  meta: {
    type: "suggestion",
    docs: { description: "Disallow the readonly keyword and the Readonly collection types" },
    schema: [],
    messages: {
      readonly: "Do not use the readonly keyword or ReadonlyArray, ReadonlyMap and ReadonlySet.",
    },
  },
  create: (context) => {
    const checkModifier = (node: ReadonlyModifierNode): void => {
      if (node.readonly) {
        context.report({ node, messageId: "readonly" });
      }
    };
    const checkHeritage = (
      node: TSESTree.TSInterfaceHeritage | TSESTree.TSClassImplements,
    ): void => {
      if (isBannedHeritage(node.expression)) {
        context.report({ node, messageId: "readonly" });
      }
    };
    return {
      PropertyDefinition: checkModifier,
      TSAbstractPropertyDefinition: checkModifier,
      TSIndexSignature: checkModifier,
      TSParameterProperty: checkModifier,
      TSPropertySignature: checkModifier,
      TSMappedType: (node: TSESTree.TSMappedType): void => {
        if (node.readonly === true || node.readonly === "+") {
          context.report({ node, messageId: "readonly" });
        }
      },
      TSTypeOperator: (node: TSESTree.TSTypeOperator): void => {
        if (node.operator === "readonly") {
          context.report({ node, messageId: "readonly" });
        }
      },
      TSTypeReference: (node: TSESTree.TSTypeReference): void => {
        if (isBannedTypeName(node.typeName)) {
          context.report({ node, messageId: "readonly" });
        }
      },
      TSInterfaceHeritage: checkHeritage,
      TSClassImplements: checkHeritage,
    };
  },
};

/**
 * `prefer-ascii` - every character of the source is ASCII, as Deno's
 * `prefer-ascii` required. A file is exempted only through an entry in
 * `projectOverrides` in `project-lint.ts`; this repo has none.
 */
export const preferAsciiRule: ProjectRule = {
  meta: {
    type: "suggestion",
    docs: { description: "Require the source to be ASCII" },
    schema: [],
    messages: {
      nonAscii: "Non-ASCII character '{{character}}' (U+{{codePoint}}) is not allowed.",
    },
  },
  create: (context) => ({
    Program: (_node: TSESTree.Program): void => {
      const { sourceCode } = context;
      let index: number = 0;
      for (const character of sourceCode.text) {
        const codePoint: number = character.codePointAt(0) ?? 0;
        if (codePoint > MAX_ASCII_CODE_POINT) {
          context.report({
            loc: {
              start: sourceCode.getLocFromIndex(index),
              end: sourceCode.getLocFromIndex(index + character.length),
            },
            messageId: "nonAscii",
            data: { character, codePoint: codePoint.toString(16).toUpperCase().padStart(4, "0") },
          });
        }
        index += character.length;
      }
    },
  }),
};
