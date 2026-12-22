# functions-robust/no-function-class-field

📝 Disallow function expression class fields, since each instance gets its own function while a method is shared on the prototype.

💼 This rule is enabled in the 🧩 `all` [config](https://github.com/cunarist/eslint-plugin-functions-robust#configs-and-rules).

🔧 This rule is automatically fixable by the [`--fix` CLI option](https://eslint.org/docs/latest/user-guide/command-line-interface#--fix).

<!-- end auto-generated rule header -->

## Rule Details

A class field may not hold a function expression, as in `run = function () {}`. This includes generator and async function expressions, and static fields and `accessor` fields. Arrow fields are left to `arrow-in-function-body`.

### Why function expression fields are bad

A function expression field is slower and heavier than a method. Each instance gets its own function for every such field, so construction does more work and every instance holds more memory. A method lives once on the prototype and every instance shares it.

A method also takes `this` from the call, exactly as a function expression does, so nothing is lost by the change.

```ts
// Incorrect
class Button {
  count = 0;
  handle = function () {
    this.count++;
  };
  items = function* () {
    yield 1;
  };
  load = async function () {
    return 1;
  };
}

// Correct
class Button {
  count = 0;
  handle(): void {
    this.count++;
  }
  *items(): Generator<number> {
    yield 1;
  }
  async load(): Promise<number> {
    return 1;
  }
}
```

### Autofix

The field becomes a method when it is plain, which means it is not computed, readonly, optional, typed, decorated or an `accessor`. The function must have no name, and its body must not use `arguments` or `new.target`. A comment between the field and its body also stops the fix. Everything else is reported without a fix.

| Written as                                                      | Becomes           |
| :-------------------------------------------------------------- | :---------------- |
| `run = function () {}`                                          | `run() {}`        |
| `run = async function () {}`                                    | `async run() {}`  |
| `items = function* () {}`                                       | `*items() {}`     |
| `static run = function () {}`                                   | `static run() {}` |
| `run = function walk() {}` or `run = function () { arguments }` | reported, no fix  |

## When Not To Use It

Turn it off if you want each instance to own its function, for example so that it can be reassigned per instance.
