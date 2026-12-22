import { spanOf, testRule } from "#testing";

import { noFunctionClassFieldRule } from "./no-function-class-field.ts";

const FIELD = { messageId: "field" };

const fieldCode = "class A {\n  handle = function () { return 1; };\n}";

testRule("no-function-class-field", noFunctionClassFieldRule, {
  valid: [
    // allows methods, getters, and setters
    "class A { run() { return 1; } }",
    "class A { *items() { yield 1; } }",
    "class A { async run() { return 1; } }",
    "class A { get v() { return 1; } set v(x: number) { use(x); } }",

    // leaves arrow fields to arrow-in-function-body
    "class A { run = () => 1; }",
    "class A { accessor run = () => 1; }",

    // allows other field values
    "class A { x = 1; y; z = compute(); }",
    "class A { x = { run: function () { return 1; } }; }",
    "class A { x = [function () { return 1; }]; }",
    "class A { x = make(function () { return 1; }); }",

    // allows a function expression outside a class field
    "const f = function () { return 1; };",
    "const o = { run: function () { return 1; } };",
    "class A { m() { return function () { return 1; }; } }",
    "class A { static { const f = function () { return 1; }; } }",
  ],
  invalid: [
    // rejects a function expression field, highlighting the function
    {
      code: fieldCode,
      output: "class A {\n  handle() { return 1; }\n}",
      errors: [{ ...FIELD, ...spanOf(fieldCode, "function () { return 1; }") }],
    },

    // fixes into a method, keeping modifiers, parameters, types, and async
    {
      code: "class A { run = function (a: number, b = 2) { return a + b; }; }",
      output: "class A { run(a: number, b = 2) { return a + b; } }",
      errors: [FIELD],
    },
    {
      code: "class A { run = async function () { return 1; }; }",
      output: "class A { async run() { return 1; } }",
      errors: [FIELD],
    },
    {
      code: "class A { items = function* () { yield 1; }; }",
      output: "class A { *items() { yield 1; } }",
      errors: [FIELD],
    },
    {
      code: "class A { items = async function* () { yield 1; }; }",
      output: "class A { async *items() { yield 1; } }",
      errors: [FIELD],
    },
    {
      code: "class A { static run = function () { return 1; }; }",
      output: "class A { static run() { return 1; } }",
      errors: [FIELD],
    },
    {
      code: "class A { private run = function (): number { return 1; }; }",
      output: "class A { private run(): number { return 1; } }",
      errors: [FIELD],
    },
    {
      code: "class A { run = function <T>(x: T): T { return x; }; }",
      output: "class A { run<T>(x: T): T { return x; } }",
      errors: [FIELD],
    },
    {
      code: "class A { #run = function () { return 1; }; }",
      output: "class A { #run() { return 1; } }",
      errors: [FIELD],
    },
    {
      code: "class A { 'a-b' = function () { return 1; }; }",
      output: "class A { 'a-b'() { return 1; } }",
      errors: [FIELD],
    },

    // fixes a function that uses this, since a method binds it the same way
    {
      code: "class A { run = function () { return this.x; }; }",
      output: "class A { run() { return this.x; } }",
      errors: [FIELD],
    },
    {
      code: "class A { run = function () { return [1].map((x) => this.x + x); }; }",
      output: "class A { run() { return [1].map((x) => this.x + x); } }",
      errors: [FIELD],
    },

    // fixes when arguments or new.target belong to a nested function
    {
      code: "class A { run = function () { return function () { return arguments; }; }; }",
      output: "class A { run() { return function () { return arguments; }; } }",
      errors: [FIELD],
    },
    {
      code: "class A { run = function () { return { arguments: 1 }.arguments; }; }",
      output: "class A { run() { return { arguments: 1 }.arguments; } }",
      errors: [FIELD],
    },

    // reports without a fix when arguments or new.target is used
    { code: "class A { run = function () { return arguments.length; }; }", errors: [FIELD] },
    {
      code: "class A { run = function () { return [1].map(() => arguments[0]); }; }",
      errors: [FIELD],
    },
    { code: "class A { run = function () { return new.target; }; }", errors: [FIELD] },

    // fixes a field when only another member is assigned
    {
      code: "class A { #other = 0; save = function () { return 1; }; reset() { this.other = 2; this.#other = 3; } }",
      output:
        "class A { #other = 0; save() { return 1; } reset() { this.other = 2; this.#other = 3; } }",
      errors: [FIELD],
    },

    // reports without a fix for a field the class assigns to
    {
      code: "class A { save = function () { return 1; }; reset() { this.save = other; } }",
      errors: [FIELD],
    },
    {
      code: "class A { save = function () { return 1; }; reset() { this.save ??= other; } }",
      errors: [FIELD],
    },
    {
      code: "class A { save = function () { return 1; }; reset() { this.save += 1; } }",
      errors: [FIELD],
    },
    {
      code: "class A { save = function () { return 1; }; reset() { this.save--; } }",
      errors: [FIELD],
    },
    {
      code: "class A { save = function () { return 1; }; reset() { [this.save] = list; } }",
      errors: [FIELD],
    },
    {
      code: "class A { save = function () { return 1; }; reset() { this['save'] = other; } }",
      errors: [FIELD],
    },
    {
      code: "class A { #save = function () { return 1; }; reset() { this.#save = other; } }",
      errors: [FIELD],
    },

    // reports without a fix for a named function
    { code: "class A { run = function walk() { return 1; }; }", errors: [FIELD] },

    // reports without a fix for a field a method cannot stand in for
    { code: "class A { [key] = function () { return 1; }; }", errors: [FIELD] },
    { code: "class A { readonly run = function () { return 1; }; }", errors: [FIELD] },
    { code: "class A { run? = function () { return 1; }; }", errors: [FIELD] },
    { code: "class A { run: () => number = function () { return 1; }; }", errors: [FIELD] },
    { code: "class A { @bound run = function () { return 1; }; }", errors: [FIELD] },
    { code: "class A { accessor run = function () { return 1; }; }", errors: [FIELD] },
    { code: "class A { static accessor run = function () { return 1; }; }", errors: [FIELD] },

    // reports without a fix when a comment would be lost
    { code: "class A { run /* note */ = function () { return 1; }; }", errors: [FIELD] },

    // reports every field
    {
      code: "class A { a = function () {}; b = function () {}; }",
      output: "class A { a() {} b() {} }",
      errors: [FIELD, FIELD],
    },
  ],
});
