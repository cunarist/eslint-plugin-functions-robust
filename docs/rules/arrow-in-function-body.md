# functions-robust/arrow-in-function-body

📝 Disallow arrow class fields and arrow declarations, and require arrows for functions nested in a function body, since an arrow class field creates a closure per instance while a method is shared on the prototype.

💼 This rule is enabled in the 🧩 `all` [config](https://github.com/cunarist/eslint-plugin-functions-robust#configs-and-rules).

🔧 This rule is automatically fixable by the [`--fix` CLI option](https://eslint.org/docs/latest/user-guide/command-line-interface#--fix).

<!-- end auto-generated rule header -->

## Rule Details

An arrow function is allowed where a closure is wanted, and nowhere else. A function nested in a function body is a closure, so it must be an arrow.

Allowed

- inside a function body, whether a declaration, an expression, a method, a constructor, a getter, a setter, or an arrow that is itself allowed
- as a call argument, such as `describe("x", () => {})` or `xs.map((x) => x.id)`
- as a parameter default, such as `function f(cb = () => {})`
- as an object literal property value, such as `{ fmt: (a) => a }`, at any level
- a `function*` generator nested in a function body, since a generator has no arrow form
- a method, getter, setter or constructor of a class written inside a function
- a `function` declaration or expression at module level, or in a parameter default of a module-level function

Reported

- a module-level declaration such as `const f = () => {}` or `export default () => {}`
- any arrow in a class field initializer, including a call argument or an object property value there
- a `function` declaration or function expression nested in any function body, at any depth, whether that body belongs to a declaration, an expression, a method, a constructor, a getter, a setter or an arrow

A function written as an object literal property value is left to [`object-function-style`](object-function-style.md), and one written as a class field value to [`no-function-class-field`](no-function-class-field.md), so each is reported once.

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

### Why nested functions are arrows

A `function` nested in another function is a closure over its surroundings, and an arrow says so. A nested `function` brings its own `this`, `arguments` and `new.target`, which hide the outer ones, and a nested declaration is hoisted, so it can be called before the line that defines it.

```ts
// Incorrect
function render(items: Item[]): string[] {
  function label(item: Item): string {
    return item.name;
  }
  return items.map(function (item) {
    return label(item);
  });
}

// Correct
function render(items: Item[]): string[] {
  const label = (item: Item): string => {
    return item.name;
  };
  return items.map((item) => {
    return label(item);
  });
}
```

A nested function that reads its own `this`, `arguments` or `new.target` cannot become an arrow as it is. Pass the value in as a parameter, with a rest parameter in place of `arguments`.

### Autofix

- An arrow class field that does not use `this`, `super`, or `arguments` becomes a method.
- A module-level `const f = () => ...` becomes `function f() {...}` when no code that runs at load calls `f` before it, since a function declaration is hoisted and a `const` is not.
- A nested `function f() {...}` becomes `const f = () => {...};` and an anonymous nested function expression becomes an arrow, when the function does not use its own `this`, `arguments` or `new.target`, even through a nested arrow. A function that escapes, for example by being returned, is fixed too, so a caller that uses it with `new` must be checked by hand.

A nested function is reported with no fix when

- `f` is referenced before its declaration, or from another nested function declaration that is hoisted and may run first, since a `const` is not hoisted
- `f` sits in a `switch` case, where a jump to a later case skips the declaration
- `f` is assigned, declared twice, has TypeScript overload signatures, or is used as a constructor with `new f`, `f.prototype` or `instanceof f`, and the same goes for a variable an anonymous function expression initializes
- the function calls `eval` directly, which can read its own `this` and `arguments`, or has two parameters with the same name
- the function expression has a name, which is its own binding and its `name`
- an arrow would need parentheses where the function expression stands, such as `a || function () {}`
- the function declares a `this` parameter or an `asserts` return type, or a comment outside its body would be lost

Everything else is reported with no fix.

## When Not To Use It

Turn it off for code that is mostly data of arrows. A translation table written as object property arrows, such as `{ title: () => "Hello" }`, is already allowed, so it needs no exception. To skip whole files, use the flat config `files` and `ignores` keys.
