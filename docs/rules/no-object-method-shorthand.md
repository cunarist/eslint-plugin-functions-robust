# functions-robust/no-object-method-shorthand

📝 Disallow method shorthand, function expressions, and accessors in object literals in favor of arrows and generators.

💼 This rule is enabled in the 🧩 `all` [config](https://github.com/cunarist/eslint-plugin-functions-robust#configs-and-rules).

🔧 This rule is automatically fixable by the [`--fix` CLI option](https://eslint.org/docs/latest/user-guide/command-line-interface#--fix).

<!-- end auto-generated rule header -->

## Rule Details

In an object literal, a function property may only be an arrow or a generator function expression. Everything else is reported.

| Written as                            | Becomes                  | Autofix                                                            |
| :------------------------------------ | :----------------------- | :----------------------------------------------------------------- |
| `run() {}` or `run: function () {}`   | `run: () => {}`          | when the body has no `this`, `super`, `arguments`, or `new.target` |
| `*items() {}` or `async *items() {}`  | `items: function* () {}` | when the body has no `super`                                       |
| `get value() {}` or `set value(v) {}` | a class                  | never                                                              |

A function expression with its own name, `run: function walk() {}`, is reported without a fix too, since the name may be used inside it. A generator written as `items: function* () {}` is already allowed.

### Functions that use `this`

An arrow cannot bind `this`, and a function property in an object literal is not a good place for it either. If you need a function that binds `this` to the object on call, use class syntax instead. The same goes for `super`, `arguments`, and `new.target`. When the function only needs a value from around it, close over a variable instead.

```ts
// Incorrect, reported with no fix
const counter = {
  count: 0,
  increment() {
    this.count++;
  },
};

// Correct
class Counter {
  count = 0;
  increment(): void {
    this.count++;
  }
}

// Correct, closing over a variable
let count = 0;
const counter = { increment: () => count++ };
```

### Other examples

```ts
// Incorrect
const formatter = {
  format(value: number) {
    return String(value);
  },
  parse: function (text: string) {
    return Number(text);
  },
  *[Symbol.iterator]() {
    yield 1;
  },
  get size() {
    return 1;
  },
};

// Correct
const formatter = {
  format: (value: number) => String(value),
  parse: (text: string) => Number(text),
  [Symbol.iterator]: function* () {
    yield 1;
  },
};
```

A getter or setter has no form in an object literal, so it is reported with no fix. Use a class.

## Conflict with `object-shorthand`

Turn off the core `object-shorthand` rule in ESLint, and its equivalent in Oxlint, which has the same name. That rule asks for method shorthand, the opposite of this one, so the two fight over every method.

```ts
export default [{ rules: { "object-shorthand": "off" } }];
```

## When Not To Use It

Turn it off if you want method shorthand in object literals, and keep `object-shorthand` on instead.
