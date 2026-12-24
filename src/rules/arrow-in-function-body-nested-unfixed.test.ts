import { testRule } from "#testing";

import { arrowInFunctionBodyRule } from "./arrow-in-function-body.ts";

// The cases for a function nested in a function body that are reported without
// a fix. The arrow cases live in
// arrow-in-function-body.test.ts, split only to keep each file short.

const FUNCTION = { messageId: "function" };

const OWN_FRAME = { messageId: "function-own-frame" };

testRule("arrow-in-function-body", arrowInFunctionBodyRule, {
  valid: [],
  invalid: [
    // reports a nested function that uses its own this, arguments or new.target without a fix
    {
      code: "function outer() { function inner() { return this; } return inner; }",
      errors: [OWN_FRAME],
    },
    {
      code: "function outer() { function inner() { return () => this.x; } return inner; }",
      errors: [OWN_FRAME],
    },
    {
      code: "function outer() { function inner() { return () => () => arguments[0]; } return inner; }",
      errors: [OWN_FRAME],
    },
    {
      code: "function outer() { function inner() { return arguments.length; } return inner; }",
      errors: [OWN_FRAME],
    },
    {
      code: "function outer() { function Inner() { return new.target; } return Inner; }",
      errors: [OWN_FRAME],
    },
    {
      code: "function outer() { function inner(a = this) { return a; } return inner; }",
      errors: [OWN_FRAME],
    },
    {
      code: "function outer() { function inner(a = () => arguments) { return a; } return inner; }",
      errors: [OWN_FRAME],
    },
    {
      code: "function outer() { return [1].map(function () { return this; }); }",
      errors: [OWN_FRAME],
    },

    // fixes a function whose arguments is only a property name or belongs to a nested function
    {
      code: "function outer() { function inner(o: { arguments: number }) { return o.arguments; } return inner; }",
      output:
        "function outer() { const inner = (o: { arguments: number }) => { return o.arguments; }; return inner; }",
      errors: [FUNCTION],
    },

    // reports a nested function referenced before its declaration without a fix
    { code: "function outer() { inner(); function inner() {} }", errors: [FUNCTION] },
    { code: "function outer() { return inner; function inner() {} }", errors: [FUNCTION] },
    {
      code: "function outer() { const a = () => b(); function b() {} return a; }",
      errors: [FUNCTION],
    },
    {
      code: "function outer() { function a() { return b(); } function b() { return 1; } return a(); }",
      output:
        "function outer() { const a = () => { return b(); }; function b() { return 1; } return a(); }",
      errors: [FUNCTION, FUNCTION],
    },

    // reports a nested function a hoisted declaration may call before it is defined
    {
      code: "function outer() { return run(); function helper() { return 1; } function run() { return helper(); } }",
      errors: [FUNCTION, FUNCTION],
    },

    // reports a function in a switch case, where a jump to a later case skips it
    {
      code: '"use strict";\nfunction a(x: number) { switch (x) { case 1: function g() { return 1; } break; case 2: return g(); } }',
      errors: [FUNCTION],
    },

    // reports a function that calls eval directly, which reads its own frame
    {
      code: "function outer() { return function () { return eval('this'); }; }",
      errors: [OWN_FRAME],
    },
    {
      code: "function outer() { return function () { return () => eval('x'); }; }",
      errors: [OWN_FRAME],
    },

    // reports an anonymous function stored in a variable used as a constructor
    {
      code: "function outer() { const C = function () {}; C.prototype.x = 1; return new C(); }",
      errors: [FUNCTION],
    },

    // reports a nested function an arrow cannot stand in for without a fix
    { code: "function outer() { function inner() {} inner = other; }", errors: [FUNCTION] },
    { code: "function outer() { function Inner() {} return new Inner(); }", errors: [FUNCTION] },
    {
      code: "function outer() { function Inner() {} return Inner.prototype; }",
      errors: [FUNCTION],
    },
    {
      code: "function outer() { function Inner() {} return x instanceof Inner; }",
      errors: [FUNCTION],
    },
    {
      code: "function outer() { function inner() {} function inner() {} }",
      errors: [FUNCTION, FUNCTION],
    },
    {
      code: "function outer(this: Host) { function inner(this: Host) {} return inner; }",
      errors: [FUNCTION],
    },
    {
      code: "function outer() { function check(x: unknown): asserts x is string {} return check; }",
      errors: [FUNCTION],
    },
    {
      code: "function outer() { function inner(/* keep */ a) {} return inner; }",
      errors: [FUNCTION],
    },
    { code: "function outer() { label: function inner() {} }", errors: [FUNCTION] },
    {
      code: "function outer() { function pick<T>(items: T[]): T { return items[0]; } return pick; }",
      filename: "example.tsx",
      errors: [FUNCTION],
    },

    // reports TypeScript overloads of a nested function without a fix, signatures are not reported
    {
      code: "function outer() { function f(a: string): void; function f(a: number): void; function f(a: unknown) {} return f; }",
      errors: [FUNCTION],
    },

    // reports a named nested function expression without a fix
    {
      code: "function outer() { return [1].map(function add(x) { return x; }); }",
      errors: [FUNCTION],
    },
    {
      code: "function outer() { return function fact(n: number): number { return n < 2 ? 1 : fact(n - 1); }; }",
      errors: [FUNCTION],
    },

    // reports a nested function expression where an arrow needs parentheses without a fix
    { code: "function outer() { (function () {})(); }", errors: [FUNCTION] },
    { code: "function outer() { return fallback || function () {}; }", errors: [FUNCTION] },
    { code: "function outer() { return (function () {}).call(null); }", errors: [FUNCTION] },
    { code: "function outer() { return function () {} as Fn; }", errors: [FUNCTION] },

    // reports a function nested in a class field or static block inside a function
    {
      code: "function outer() { return class { x = [1].map(function (y) { return y; }); }; }",
      output: "function outer() { return class { x = [1].map((y) => { return y; }); }; }",
      errors: [FUNCTION],
    },
    {
      code: "function outer() { return class { static { function f() {} f(); } }; }",
      output: "function outer() { return class { static { const f = () => {}; f(); } }; }",
      errors: [FUNCTION],
    },
  ],
});
