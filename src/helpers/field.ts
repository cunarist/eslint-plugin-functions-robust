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
