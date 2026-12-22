# functions-robust/arrow-in-function-body

📝 Disallow arrow class fields and arrow declarations, since an arrow class field creates a closure per instance while a method is shared on the prototype.

💼 This rule is enabled in the 🧩 `all` [config](https://github.com/cunarist/eslint-plugin-functions-robust#configs-and-rules).

🔧 This rule is automatically fixable by the [`--fix` CLI option](https://eslint.org/docs/latest/user-guide/command-line-interface#--fix).

<!-- end auto-generated rule header -->

## Rule Details

An arrow function is allowed where a closure is wanted, and nowhere else.

Allowed

- inside a function body, whether a declaration, an expression, a method, a constructor, a getter, a setter, or an arrow that is itself allowed
- as a call argument, such as `describe("x", () => {})` or `xs.map((x) => x.id)`
- as a parameter default, such as `function f(cb = () => {})`
- as an object literal property value, such as `{ fmt: (a) => a }`, at any level

Reported

- a module-level declaration such as `const f = () => {}` or `export default () => {}`
- any arrow in a class field initializer, including a call argument or an object property value there

### Why arrow class fields are bad

An arrow class field is slower and heavier than a method. Each instance gets its own closure for every arrow field, so construction does more work and every instance holds more memory. A method lives once on the prototype and every instance shares it.

Arrow fields also cannot be overridden and called through `super`, because there is no method on the prototype to reach. They do not show up on the prototype either, which breaks tools that read it.

Lit calls template listeners such as `@click=${this.handle}` with `this` already set to the host, so a plain method works there with no arrow field.

```ts
// Incorrect
class Button extends LitElement {
  handle = () => this.count++;
  #onScroll = debounce(() => this.#update());
}

const double = (n: number): number => n * 2;
export default () => 1;

// Correct
class Button extends LitElement {
  handle(): void {
    this.count++;
  }
  constructor() {
    super();
    this.#onScroll = debounce(this.#update.bind(this));
  }
}

function double(n: number): number {
  return n * 2;
}
describe("button", () => {});
const o = { fmt: (a: number) => a };
```

When a bound `this` is truly needed, call `.bind(this)` explicitly where the function is passed.

### Autofix

- An arrow class field that does not use `this`, `super`, or `arguments` becomes a method.
- A module-level `const f = () => ...` becomes `function f() {...}` when no code that runs at load calls `f` before it, since a function declaration is hoisted and a `const` is not.

Everything else is reported with no fix.

## Options

`ignore` is an array of file globs, relative to the working directory, for files the rule skips, such as translation tables. The default is `[]`, so every file is checked, test files included.

```ts
export default [
  {
    rules: {
      "functions-robust/arrow-in-function-body": ["error", { ignore: ["src/translations/**"] }],
    },
  },
];
```

## When Not To Use It

Turn it off for code that is mostly data of arrows, such as a translations table, or use `ignore`.
