# functions-robust/no-function-this-assignment

📝 Disallow assigning an arrow function or function expression to a member of `this`, since each instance gets its own function while a method is shared on the prototype.

💼 This rule is enabled in the 🧩 `all` [config](https://github.com/cunarist/eslint-plugin-functions-robust#configs-and-rules).

<!-- end auto-generated rule header -->

## Rule Details

A member of `this` may not be assigned an arrow function or a function expression, as in `this.run = () => {}` or `this.run = function () {}`. The member can be `this.x`, `this.#x` or `this[x]`, the operator can be `=` or any other such as `??=`, and the assignment can sit anywhere, in a constructor, a method or a nested function. There is no autofix.

### Why assigning a function to this is bad

It is the same per-instance closure as an arrow class field, only moved out of the field and into the constructor or another function. Each instance gets its own function, so construction does more work and every instance holds more memory. A method lives once on the prototype and every instance shares it.

It also sidesteps `arrow-in-function-body` and `no-function-class-field`, which only look at function bodies and class fields.

```ts
// Incorrect
class Button {
  count = 0;
  constructor() {
    this.handle = () => {
      this.count++;
    };
    this.load = function () {
      return this.count;
    };
  }
}

// Correct
class Button {
  count = 0;
  handle(): void {
    this.count++;
  }
  load(): number {
    return this.count;
  }
}
```

### The bind-once pattern is allowed

When a stable bound reference is truly needed, for example to pass a method to `removeEventListener`, store `this.method.bind(this)`. An explicit `.bind(...)` call is the sanctioned way to get one, so the rule does not report it. Members assigned values that are not functions are not reported either.

```ts
// Correct
class Button {
  constructor() {
    this.onClick = this.onClick.bind(this);
  }
  onClick(): void {}
}
```

## When Not To Use It

Turn it off if you want each instance to own a function it builds itself, for example one that closes over constructor arguments.
