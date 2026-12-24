import { spanOf, testRule } from "#testing";

import { arrowInFunctionBodyRule } from "./arrow-in-function-body.ts";

// The cases for a function nested in a function body that get a fix, and the
// allowed ones. The arrow cases live in arrow-in-function-body.test.ts, split
// only to keep each file short.

const FUNCTION = { messageId: "function" };

const OWN_FRAME = { messageId: "function-own-frame" };

const nestedCode =
  "function outer() {\n  function inner() {\n    return 1;\n  }\n  return inner();\n}";

testRule("arrow-in-function-body", arrowInFunctionBodyRule, {
  valid: [
    // allows a function declaration or expression at module level
    "function f() { return 1; }\nconst g = function () { return 2; };",
    "setup(function () { return 1; });",
    "class A { static { function f() {} f(); } }",

    // allows a generator nested in a function body, which has no arrow form
    "function outer() { function* items() { yield 1; } return items(); }",
    "function outer() { return [1].map(function* (x) { yield x; }); }",
    "setup(() => { async function* items() { yield 1; } return items(); });",

    // allows methods, getters, setters and constructors of a class inside a function
    "function outer() { return class { constructor() {} m() {} get v() { return 1; } set v(x) {} static s() {} }; }",
    "function outer() { abstract class A { abstract m(): void; } return A; }",

    // leaves object literal and class field functions to their own rules
    "function outer() { return { m() { return 1; }, f: function () { return 2; } }; }",
    "function outer() { return class { x = function () { return 1; }; }; }",

    // allows TypeScript overload signatures, which have no body
    "declare function f(a: string): void;",
    "function outer() { return 1; }\ndeclare function outer2(): void;",

    // allows a function in a parameter default of a module-level function
    "function f(cb = function () { return 1; }) { return cb; }",
  ],
  invalid: [
    // fixes a function declaration nested in a function body into a const arrow
    {
      code: nestedCode,
      output:
        "function outer() {\n  const inner = () => {\n    return 1;\n  };\n  return inner();\n}",
      errors: [{ ...FUNCTION, ...spanOf(nestedCode, "function inner() {\n    return 1;\n  }") }],
    },
    {
      code: "export default define(() => { function inner(a: number): number { return a; } return inner(1); });",
      output:
        "export default define(() => { const inner = (a: number): number => { return a; }; return inner(1); });",
      errors: [FUNCTION],
    },
    {
      code: "class A { m() { function inner() {} inner(); } }",
      output: "class A { m() { const inner = () => {}; inner(); } }",
      errors: [FUNCTION],
    },
    {
      code: "class A { constructor() { function inner() {} inner(); } }",
      output: "class A { constructor() { const inner = () => {}; inner(); } }",
      errors: [FUNCTION],
    },
    {
      code: "class A { get v() { function inner() { return 1; } return inner(); } }",
      output: "class A { get v() { const inner = () => { return 1; }; return inner(); } }",
      errors: [FUNCTION],
    },
    {
      code: "class A { set v(x: number) { function inner() {} inner(); } }",
      output: "class A { set v(x: number) { const inner = () => {}; inner(); } }",
      errors: [FUNCTION],
    },
    {
      code: "const outer = function () { function inner() {} inner(); };",
      output: "const outer = function () { const inner = () => {}; inner(); };",
      errors: [FUNCTION],
    },
    {
      code: "setup(() => { function inner() {} inner(); });",
      output: "setup(() => { const inner = () => {}; inner(); });",
      errors: [FUNCTION],
    },
    {
      code: '"use strict";\nfunction a() { if (ok) { function b() {} b(); } }',
      output: '"use strict";\nfunction a() { if (ok) { const b = () => {}; b(); } }',
      errors: [FUNCTION],
    },
    {
      code: '"use strict";\nfunction a() { switch (x) { case 1: function b() {} b(); } }',
      output: '"use strict";\nfunction a() { switch (x) { case 1: const b = () => {}; b(); } }',
      errors: [FUNCTION],
    },
    {
      code: "function a() { function b() { function c() {} c(); } b(); }",
      output: "function a() { const b = () => { function c() {} c(); }; b(); }",
      errors: [FUNCTION, FUNCTION],
    },

    // fixes async functions, type parameters, defaults and recursion through the name
    {
      code: "function outer() { async function load(id: string) { return await get(id); } return load('x'); }",
      output:
        "function outer() { const load = async (id: string) => { return await get(id); }; return load('x'); }",
      errors: [FUNCTION],
    },
    {
      code: "function outer() { function pick<T>(items: T[]): T { return items[0]; } return pick([1]); }",
      output:
        "function outer() { const pick = <T>(items: T[]): T => { return items[0]; }; return pick([1]); }",
      errors: [FUNCTION],
    },
    {
      code: "function outer() { function add(a = 1, { b } = { b: 2 }) { return a + b; } return add(); }",
      output:
        "function outer() { const add = (a = 1, { b } = { b: 2 }) => { return a + b; }; return add(); }",
      errors: [FUNCTION],
    },
    {
      code: "function outer() { function fact(n: number): number { return n < 2 ? 1 : n * fact(n - 1); } return fact(5); }",
      output:
        "function outer() { const fact = (n: number): number => { return n < 2 ? 1 : n * fact(n - 1); }; return fact(5); }",
      errors: [FUNCTION],
    },
    {
      code: "function outer() { function isText(x: unknown): x is string { return typeof x === 'string'; } return isText; }",
      output:
        "function outer() { const isText = (x: unknown): x is string => { return typeof x === 'string'; }; return isText; }",
      errors: [FUNCTION],
    },

    // fixes an anonymous nested function expression into an arrow
    {
      code: "function outer() { return [1].map(function (x) { return x + 1; }); }",
      output: "function outer() { return [1].map((x) => { return x + 1; }); }",
      errors: [FUNCTION],
    },
    {
      code: "function outer() { const f = async function (a: number) { return a; }; return f; }",
      output: "function outer() { const f = async (a: number) => { return a; }; return f; }",
      errors: [FUNCTION],
    },
    {
      code: "function outer() { return function () { return 1; }; }",
      output: "function outer() { return () => { return 1; }; }",
      errors: [FUNCTION],
    },
    {
      code: "function outer() { el.onclick = function () {}; }",
      output: "function outer() { el.onclick = () => {}; }",
      errors: [FUNCTION],
    },
    {
      code: "function outer() { return ok ? function () {} : [function () {}]; }",
      output: "function outer() { return ok ? () => {} : [() => {}]; }",
      errors: [FUNCTION, FUNCTION],
    },
    {
      code: "function outer(cb = function () {}) { function inner(a = function () {}) {} inner(); return cb; }",
      output:
        "function outer(cb = function () {}) { const inner = (a = function () {}) => {}; inner(); return cb; }",
      errors: [FUNCTION, FUNCTION],
    },
    {
      code: "function outer() { return () => function () {}; }",
      output: "function outer() { return () => () => {}; }",
      errors: [FUNCTION],
    },

    // a nested arrow that uses this keeps it from the arrow's surroundings, not the inner function
    {
      code: "function outer() { function inner() { return () => 1; } return () => [this, inner]; }",
      output:
        "function outer() { const inner = () => { return () => 1; }; return () => [this, inner]; }",
      errors: [FUNCTION],
    },

    // this inside a nested regular function belongs to that function, so the outer one is fixed
    {
      code: "function outer() { function inner() { return function () { return this; }; } return inner(); }",
      output:
        "function outer() { const inner = () => { return function () { return this; }; }; return inner(); }",
      errors: [FUNCTION, OWN_FRAME],
    },

    // this inside a class inside the function belongs to the class
    {
      code: "function outer() { function inner() { return class { x = this; m() { return this; } }; } return inner(); }",
      output:
        "function outer() { const inner = () => { return class { x = this; m() { return this; } }; }; return inner(); }",
      errors: [FUNCTION],
    },
  ],
});
