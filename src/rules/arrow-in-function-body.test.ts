import { spanOf, testRule } from "#testing";

import { arrowInFunctionBodyRule } from "./arrow-in-function-body.ts";

const ARROW = { messageId: "arrow" };

const scrollCode = "class A {\n  #update() {}\n  #onScroll = debounce(() => this.#update());\n}";

const fieldCode = "class A {\n  handle = () => 1;\n}";

testRule("arrow-in-function-body", arrowInFunctionBodyRule, {
  valid: [
    // allows an arrow inside a function declaration, expression, or arrow
    "function run() { return [1].map((x) => x + 1); }",
    "const run = function () { return [1].map((x) => x + 1); };",
    "function run() { const add = (a: number) => a + 1; return add(1); }",
    "function run() { return () => () => 1; }",

    // allows an arrow inside a method, constructor, getter, or setter
    "class A { m() { return [1].map((x) => x); } }",
    "class A { constructor() { this.x = [1].map((x) => x); } }",
    "class A { get v() { return [1].map((x) => x); } }",
    "class A { set v(value: number) { [value].forEach((x) => x); } }",
    "class A { static m() { return [1].map((x) => x); } }",
    "const o = { m() { return [1].map((x) => x); } };",

    // allows an arrow inside a function that is itself inside a field
    "class A { x = function () { return [1].map((y) => y); }; }",
    "class A { static { (function () { [1].map((x) => x); })(); } }",

    // allows an arrow passed directly as a call argument, at module level
    "setup(() => 1);",
    "describe('x', () => { it('y', () => { expect(1); }); });",
    "const ids = xs.map((x) => x.id);",
    "new Promise((resolve) => resolve(1));",
    "export default define(() => 1);",
    "setup(() => [1].map((x) => x));",
    "class A { static { setup(() => 1); } }",

    // allows an arrow as a parameter default
    "function f(cb = () => 1) { return cb; }",
    "const o = { m(cb = () => 1) { return cb; } };",
    "function f() { return (cb = () => 1) => cb; }",
    "function f({ cb = () => 1 } = {}) { return cb; }",
    "function f([cb = () => 1]: (() => number)[]) { return cb; }",
    "class A { m(cb = () => 1) { return cb; } }",

    // allows an arrow as an object literal property value at any level
    "const o = { fmt: (a: number) => a };",
    "export default { greet: () => 'Hi', nested: { x: () => 1 } };",
    "function f() { return { fmt: (a: number) => a }; }",
    "setup({ onClick: () => 1 });",
    "class A { m() { return { fmt: () => 1 }; } }",

    // allows an arrow in a decorator's object argument, which runs once per class
    "class A { @property({ hasChanged: (a, b) => a !== b }) accessor x = 1; }",

    // allows an arrow as a direct decorator call argument
    "class A { @dec(() => 1) x = 1; }",

    // allows an arrow in a computed key's call argument
    "class A { [make(() => 1)] = 2; }",

    // allows module code with no arrows
    "function f() { return 1; }\nclass A { m() { return 1; } }",
  ],
  invalid: [
    // rejects a module-level arrow declaration, highlighting the arrow only
    {
      code: "const f = () => { return this; };",
      errors: [
        { ...ARROW, ...spanOf("const f = () => { return this; };", "() => { return this; }") },
      ],
    },
    {
      code: "const f = (a: number, b: number) => a + b;",
      output: "function f(a: number, b: number) { return a + b; }",
      errors: [ARROW],
    },
    { code: "export default () => 1;", errors: [ARROW] },
    { code: "var f = () => 1;", errors: [ARROW] },
    { code: "const { f = () => 1 } = options;", errors: [ARROW] },
    { code: "const [f = () => 1] = list;", errors: [ARROW] },
    { code: "(() => 1)();", errors: [ARROW] },
    { code: "const x = cond ? () => 1 : () => 2;", errors: [ARROW, ARROW] },
    { code: "const list = [() => 1];", errors: [ARROW] },

    // rejects an arrow class field, including a call argument or object value in it
    { code: "class A { x = () => this; }", errors: [ARROW] },
    { code: "class A { static x = () => this; }", errors: [ARROW] },
    { code: "class A { x = [1].map((y) => y); }", errors: [ARROW] },
    { code: "class A { x = { f: () => 1 }; }", errors: [ARROW] },
    {
      code: scrollCode,
      errors: [{ ...ARROW, ...spanOf(scrollCode, "() => this.#update()") }],
    },
    { code: "class A { accessor x = () => 1; }", errors: [ARROW] },

    // rejects an arrow in a call argument that sits in an arrow in a field
    { code: "class A { x = debounce(() => [1].map((y) => y)); }", errors: [ARROW, ARROW] },

    // rejects a private field whose call argument is an array callback
    { code: "class A { #ids = this.items.map((x) => x.id); }", errors: [ARROW] },

    // rejects an arrow in a decorator of a class that sits in an arrow field
    { code: "class A { x = class { @dec(() => 1) y = 2; }; }", errors: [ARROW] },

    // rejects an arrow wrapping a class whose decorator uses this, since the arrow lends this
    { code: "const f = () => class { @dec(this.x) y = 1; };", errors: [ARROW] },

    // rejects an arrow in a class static block that is not a call argument
    { code: "class A { static { const f = () => 1; use(f); } }", errors: [ARROW] },

    // rejects an arrow nested in an arrow that is itself not allowed
    {
      code: "const f = () => () => 1;",
      output: "function f() { return () => 1; }",
      errors: [ARROW, ARROW],
    },

    // fixes an arrow class field that does not use this into a method
    {
      code: fieldCode,
      output: "class A {\n  handle() { return 1; }\n}",
      errors: [{ ...ARROW, ...spanOf(fieldCode, "() => 1") }],
    },
    {
      code: "class A { handle = (a: number, b = 2): number => { return a + b; }; }",
      output: "class A { handle(a: number, b = 2): number { return a + b; } }",
      errors: [ARROW],
    },
    {
      code: "class A { handle = async (id: string) => await load(id); }",
      output: "class A { async handle(id: string) { return await load(id); } }",
      errors: [ARROW],
    },
    {
      code: "class A { handle = <T,>(value: T): T => value; }",
      output: "class A { handle<T,>(value: T): T { return value; } }",
      errors: [ARROW],
    },
    {
      code: "class A { handle = x => ({ x }); }",
      output: "class A { handle(x) { return { x }; } }",
      errors: [ARROW],
    },
    {
      code: "class A { static helper = () => 1; }",
      output: "class A { static helper() { return 1; } }",
      errors: [ARROW],
    },
    {
      code: "class A { private static helper = (): number => 1; #own = () => 2; }",
      output: "class A { private static helper(): number { return 1; } #own() { return 2; } }",
      errors: [ARROW, ARROW],
    },
    {
      code: "class A { handle = () => { return () => 1; }; }",
      output: "class A { handle() { return () => 1; } }",
      errors: [ARROW, ARROW],
    },

    // fixes a field when only another member is assigned
    {
      code: "class A { #other = 0; save = () => 1; reset() { this.other = 2; this.#other = 3; } }",
      output:
        "class A { #other = 0; save() { return 1; } reset() { this.other = 2; this.#other = 3; } }",
      errors: [ARROW],
    },

    // reports a field the class assigns to without a fix, since a method cannot be assigned
    {
      code: "class A { save = () => 1; reset() { this.save = () => 2; } }",
      errors: [ARROW],
    },
    { code: "class A { save = () => 1; reset() { this.save ??= other; } }", errors: [ARROW] },
    { code: "class A { save = () => 1; reset() { this.save += 1; } }", errors: [ARROW] },
    { code: "class A { save = () => 1; reset() { this.save++; } }", errors: [ARROW] },
    { code: "class A { save = () => 1; reset() { [this.save] = list; } }", errors: [ARROW] },
    { code: "class A { save = () => 1; reset() { ({ a: this.save } = obj); } }", errors: [ARROW] },
    { code: "class A { save = () => 1; reset() { ({ ...this.save } = obj); } }", errors: [ARROW] },
    { code: "class A { save = () => 1; reset() { for (this.save of list) {} } }", errors: [ARROW] },
    { code: "class A { save = () => 1; reset() { this['save'] = other; } }", errors: [ARROW] },
    {
      code: "class A { save = () => 1; reset() { (this.save as any) = other; } }",
      errors: [ARROW],
    },
    { code: "class A { #save = () => 1; reset() { this.#save = other; } }", errors: [ARROW] },
    { code: "class A { #save = () => 1; reset() { [this.#save] = list; } }", errors: [ARROW] },

    // reports an arrow class field that uses this, super, or arguments without a fix
    { code: "class A { x = 1; handle = () => this.x; }", errors: [ARROW] },
    { code: "class A { handle = () => () => this.x; }", errors: [ARROW, ARROW] },
    { code: "class A extends B { handle = () => super.handle(); }", errors: [ARROW] },

    // reports an arrow class field a method cannot stand in for without a fix
    { code: "class A { handle: () => number = () => 1; }", errors: [ARROW] },
    { code: "class A { readonly handle = () => 1; }", errors: [ARROW] },
    { code: "class A { ['handle'] = () => 1; }", errors: [ARROW] },
    { code: "class A { handle = /* keep */ () => 1; }", errors: [ARROW] },
    { code: "class A { handle = () => /* keep */ 1; }", errors: [ARROW] },
    { code: "class A { @bind handle = () => 1; }", errors: [ARROW] },

    // fixes a module-level const arrow into a function declaration
    {
      code: "const double = (n: number): number => n * 2;",
      output: "function double(n: number): number { return n * 2; }",
      errors: [ARROW],
    },
    {
      code: "export const load = async (id: string) => {\n  return fetch(id);\n};",
      output: "export async function load(id: string) {\n  return fetch(id);\n}",
      errors: [ARROW],
    },
    {
      code: "const pick = <T,>(items: T[]) => items[0];",
      output: "function pick<T,>(items: T[]) { return items[0]; }",
      errors: [ARROW],
    },
    {
      code: "function main() { return helper(); }\nconst helper = () => 1;",
      output: "function main() { return helper(); }\nfunction helper() { return 1; }",
      errors: [ARROW],
    },
    {
      code: "const fact = (n: number): number => (n < 2 ? 1 : n * fact(n - 1));",
      output: "function fact(n: number): number { return n < 2 ? 1 : n * fact(n - 1); }",
      errors: [ARROW],
    },

    // reports a module-level const arrow that hoisting would change without a fix
    { code: "run();\nconst run = () => 1;", errors: [ARROW] },
    { code: "const seed = run();\nconst run = () => 1;", errors: [ARROW] },
    { code: "class A { static x = run(); }\nconst run = () => 1;", errors: [ARROW] },
    { code: "const read = () => this;", errors: [ARROW] },
    { code: "const read = () => arguments[0];", errors: [ARROW] },
    { code: "const read = (): number => import.meta.x;", errors: [ARROW] },
    { code: "let f = () => 1;", errors: [ARROW] },
    { code: "const f = () => 1, g = () => 2;", errors: [ARROW, ARROW] },
    { code: "const f: Fn = () => 1;", errors: [ARROW] },
    { code: "const f = /* keep */ () => 1;", errors: [ARROW] },

    // reports a const arrow that is not at module level without a fix
    { code: "if (ok) { const f = () => 1; use(f); }", errors: [ARROW] },
    { code: "namespace N { export const f = () => 1; }", errors: [ARROW] },
  ],
});
