import { spanOf, testRule } from "#testing";

import { noFunctionThisAssignmentRule } from "./no-function-this-assignment.ts";

const ASSIGNMENT = { messageId: "assignment" };

const constructorCode = "class A {\n  constructor() {\n    this.run = () => 1;\n  }\n}";

testRule("no-function-this-assignment", noFunctionThisAssignmentRule, {
  valid: [
    // allows the bind-once pattern
    "class A { constructor() { this.onX = this.onX.bind(this); } }",
    "class A { #onX() {} constructor() { this.#onX = this.#onX.bind(this); } }",
    "class A { constructor() { this[name] = this[name].bind(this); } }",
    "class A { constructor() { this.onX = other.onX.bind(this, 1); } }",
    "class A { constructor() { this.onX ??= this.onX.bind(this); } }",

    // allows this members assigned other values
    "class A { constructor() { this.x = 1; this.y = compute(); this.z = { a: 1 }; } }",
    "class A { constructor() { this.x = make(() => 1); } }",
    "class A { constructor() { this.x = [() => 1]; } }",
    "class A { constructor() { this.x = { run: () => 1 }; } }",
    "class A { constructor() { this.x = other.run; } }",

    // allows functions assigned to something other than a member of this
    "class A { constructor() { const run = () => 1; run.x = function () {}; } }",
    "class A { constructor() { other.run = () => 1; } }",
    "class A { constructor() { this.a.run = () => 1; } }",
    "class A { constructor() { run = () => 1; } }",

    // allows a function this assignment does not make
    "class A { run() { return 1; } }",
    "class A { m() { const f = () => this; return f; } }",
    "const o = { m() { return this; } };",
  ],
  invalid: [
    // rejects an arrow in a constructor, highlighting the function
    {
      code: constructorCode,
      errors: [{ ...ASSIGNMENT, ...spanOf(constructorCode, "() => 1") }],
    },

    // rejects a function expression, including async and generator ones
    {
      code: "class A { constructor() { this.run = function () { return 1; }; } }",
      errors: [ASSIGNMENT],
    },
    {
      code: "class A { constructor() { this.run = async () => 1; } }",
      errors: [ASSIGNMENT],
    },
    {
      code: "class A { constructor() { this.items = function* () { yield 1; }; } }",
      errors: [ASSIGNMENT],
    },
    {
      code: "class A { constructor() { this.load = async function () { return 1; }; } }",
      errors: [ASSIGNMENT],
    },
    {
      code: "class A { constructor() { this.run = function walk() { return 1; }; } }",
      errors: [ASSIGNMENT],
    },

    // rejects private and computed members
    { code: "class A { constructor() { this.#run = () => 1; } #run; }", errors: [ASSIGNMENT] },
    { code: "class A { constructor() { this[name] = () => 1; } }", errors: [ASSIGNMENT] },
    { code: "class A { constructor() { this['a-b'] = () => 1; } }", errors: [ASSIGNMENT] },

    // rejects any assignment operator
    { code: "class A { constructor() { this.run ??= () => 1; } }", errors: [ASSIGNMENT] },
    { code: "class A { constructor() { this.run ||= () => 1; } }", errors: [ASSIGNMENT] },
    { code: "class A { constructor() { this.run &&= () => 1; } }", errors: [ASSIGNMENT] },

    // rejects it anywhere, in methods, nested functions, and plain functions
    { code: "class A { m() { this.run = () => 1; } }", errors: [ASSIGNMENT] },
    { code: "class A { m() { return () => { this.run = () => 1; }; } }", errors: [ASSIGNMENT] },
    { code: "function f() { this.run = () => 1; }", errors: [ASSIGNMENT] },
    { code: "const o = { m() { this.run = () => 1; } };", errors: [ASSIGNMENT] },
    { code: "this.run = () => 1;", errors: [ASSIGNMENT] },

    // rejects a function in a chained assignment
    { code: "class A { constructor() { this.a = this.b = () => 1; } }", errors: [ASSIGNMENT] },

    // reports every assignment
    {
      code: "class A { constructor() { this.a = () => 1; this.b = function () {}; } }",
      errors: [ASSIGNMENT, ASSIGNMENT],
    },
  ],
});
