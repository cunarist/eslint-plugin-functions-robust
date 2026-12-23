import { testRule } from "#testing";

import { restrictedTypesRule } from "./project-lint-source.ts";

const READONLY = { messageId: "readonly" };

testRule("restricted-types", restrictedTypesRule, {
  valid: [
    "const a: string[] = [];",
    "const m: Map<string, number> = new Map();",
    "const s: Set<string> = new Set();",
    "const a = ['x'] as const;",
    "type ReadonlyThing = string; const a: ReadonlyThing = '';",
    "const a: Foo.ReadonlySet = x;",
  ],
  invalid: [
    { code: "class A { readonly x = 1; }", errors: [READONLY] },
    { code: "interface A { readonly x: number; }", errors: [READONLY] },
    { code: "const a: readonly string[] = [];", errors: [READONLY] },
    { code: "type M = { readonly [K in 'a']: number };", errors: [READONLY] },
    { code: "const a: ReadonlyArray<string> = [];", errors: [READONLY] },
    { code: "const m: ReadonlyMap<string, number> = new Map();", errors: [READONLY] },
    { code: "const s: ReadonlySet<string> = new Set();", errors: [READONLY] },
  ],
});
