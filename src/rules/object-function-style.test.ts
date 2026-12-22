import { spanOf, testRule } from "#testing";

import { objectFunctionStyleRule } from "./object-function-style.ts";

const ARROW = { messageId: "arrow" };
const USES_THIS = { messageId: "uses-this" };
const NEEDS_CLASS = { messageId: "needs-class" };
const GENERATOR = { messageId: "generator" };
const ACCESSOR = { messageId: "accessor" };

const methodCode = "const o = { run() { return 1; } };";

testRule("object-function-style", objectFunctionStyleRule, {
  valid: [
    // allows an arrow property
    "const o = { run: () => 1 };",
    "const o = { run: async () => 1 };",

    // allows a generator function expression property
    "const o = { [Symbol.iterator]: function* () { yield 1; } };",
    "const o = { items: async function* () { yield 1; } };",
    "const o = { items: function* named() { yield 1; } };",

    // allows other properties
    "const o = { run };",
    "const o = { run: 1, [key]: 2 };",
    "const o = { ...rest };",
    "const o = { run: handler };",

    // allows methods, accessors, and generators in classes, which are not object literals
    "class A { run() { return 1; } }",
    "const C = class { run() { return 1; } };",
    "class A { get value() { return 1; } set value(v: number) { use(v); } }",
    "class A { *items() { yield 1; } }",

    // allows a function expression outside an object literal property
    "const f = function () { return this; };",
    "use(function () { return 1; });",
  ],
  invalid: [
    // rejects method shorthand, highlighting the name only
    {
      code: methodCode,
      output: "const o = { run: () => { return 1; } };",
      errors: [{ ...ARROW, ...spanOf(methodCode, "run") }],
    },

    // fixes method shorthand into an arrow property, with parameters, types, and generics
    {
      code: "const o = { async load(id: string): Promise<number> { return 1; } };",
      output: "const o = { load: async (id: string): Promise<number> => { return 1; } };",
      errors: [ARROW],
    },
    {
      code: "const o = { pick<T>(items: T[], index = 0): T { return items[index]; } };",
      output: "const o = { pick: <T>(items: T[], index = 0): T => { return items[index]; } };",
      errors: [ARROW],
    },
    {
      code: "const o = { empty() {} };",
      output: "const o = { empty: () => {} };",
      errors: [ARROW],
    },
    {
      code: "const o = { [key]() { return 1; } };",
      output: "const o = { [key]: () => { return 1; } };",
      errors: [ARROW],
    },
    {
      code: "const o = { 'a-b'() { return 1; } };",
      output: "const o = { 'a-b': () => { return 1; } };",
      errors: [ARROW],
    },
    {
      code: "const o = { a() { return 1; }, b: { c() { return 2; } } };",
      output: "const o = { a: () => { return 1; }, b: { c: () => { return 2; } } };",
      errors: [ARROW, ARROW],
    },
    {
      code: "const o = { run() { return function () { return this.x; }; } };",
      output: "const o = { run: () => { return function () { return this.x; }; } };",
      errors: [ARROW],
    },
    {
      code: "const o = { run() { class A { m() { return this.x; } } return A; } };",
      output: "const o = { run: () => { class A { m() { return this.x; } } return A; } };",
      errors: [ARROW],
    },
    {
      code: "const o = { run(x: Args) { return x.arguments; } };",
      output: "const o = { run: (x: Args) => { return x.arguments; } };",
      errors: [ARROW],
    },
    {
      code: "const o = { /* keep */ run() { return 1; } };",
      output: "const o = { /* keep */ run: () => { return 1; } };",
      errors: [ARROW],
    },

    // fixes a function expression property into an arrow property
    {
      code: "const o = { run: function () { return 1; } };",
      output: "const o = { run: () => { return 1; } };",
      errors: [ARROW],
    },
    {
      code: "const o = { load: async function (id: string): Promise<number> { return 1; } };",
      output: "const o = { load: async (id: string): Promise<number> => { return 1; } };",
      errors: [ARROW],
    },
    {
      code: "const o = { [key]: function (a: number) { return a; } };",
      output: "const o = { [key]: (a: number) => { return a; } };",
      errors: [ARROW],
    },

    // reports without a fix a function that uses this, telling people to use a class
    { code: "const o = { run() { return this.x; } };", errors: [USES_THIS] },
    { code: "const o = { run() { return [1].map((x) => this.add(x)); } };", errors: [USES_THIS] },
    { code: "const o = { async run() { return this.fetch(); } };", errors: [USES_THIS] },
    { code: "const o = { run(this: Host) { return 1; } };", errors: [USES_THIS] },

    // reports a this in a class field's computed key, which belongs to the function, not the field
    { code: "const o = { run() { class A { [this.k] = 1; } return A; } };", errors: [USES_THIS] },

    // reports without a fix a function that uses arguments or new.target
    { code: "const o = { run() { return arguments[0]; } };", errors: [NEEDS_CLASS] },
    { code: "const o = { run() { return () => arguments.length; } };", errors: [NEEDS_CLASS] },
    { code: "const o = { run() { return new.target; } };", errors: [NEEDS_CLASS] },
    { code: "const o = { run: function () { return this.x; } };", errors: [USES_THIS] },
    { code: "const o = { run: function () { return arguments[0]; } };", errors: [NEEDS_CLASS] },
    { code: "const o = { run: function () { return new.target; } };", errors: [NEEDS_CLASS] },
    { code: "const o = { handleEvent(event: Event) { this.x = event; } };", errors: [USES_THIS] },

    // reports a method that uses super without a fix
    {
      code: "const o = { __proto__: base, run() { return super.run(); } };",
      errors: [NEEDS_CLASS],
    },
    { code: "const o = { run() { return () => super.run(); } };", errors: [NEEDS_CLASS] },
    { code: "const o = { *items() { yield super.items(); } };", errors: [NEEDS_CLASS] },

    // reports a named function expression property without a fix, since its name may be used
    {
      code: "const o = { run: function walk(n: number): number { return n ? walk(n - 1) : 0; } };",
      errors: [NEEDS_CLASS],
    },

    // reports without a fix when a comment would be lost
    { code: "const o = { run /* keep */() { return 1; } };", errors: [ARROW] },
    { code: "const o = { run: function () /* keep */ { return 1; } };", errors: [ARROW] },

    // fixes generator shorthand into a function expression property
    {
      code: "const o = { *items() { yield 1; } };",
      output: "const o = { items: function* () { yield 1; } };",
      errors: [GENERATOR],
    },
    {
      code: "const o = { *[Symbol.iterator]() { yield 1; } };",
      output: "const o = { [Symbol.iterator]: function* () { yield 1; } };",
      errors: [GENERATOR],
    },
    {
      code: "const o = { async *items(n: number) { yield n; } };",
      output: "const o = { items: async function* (n: number) { yield n; } };",
      errors: [GENERATOR],
    },
    {
      code: "const o = { *items() { yield this.x; } };",
      output: "const o = { items: function* () { yield this.x; } };",
      errors: [GENERATOR],
    },

    // reports every getter and setter without a fix
    {
      code: "const o = { get value() { return 1; } };",
      errors: [{ ...ACCESSOR, ...spanOf("const o = { get value() { return 1; } };", "value") }],
    },
    { code: "const o = { set value(v: number) { use(v); } };", errors: [ACCESSOR] },
    {
      code: "const o = { get value() { return this.x; }, set value(v: number) { this.x = v; } };",
      errors: [ACCESSOR, ACCESSOR],
    },
    { code: "const o = { get [key]() { return 1; } };", errors: [ACCESSOR] },
    { code: "const o = { get value() { return super.value; } };", errors: [ACCESSOR] },
  ],
});
