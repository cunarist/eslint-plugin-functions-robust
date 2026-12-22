# functions-robust/no-bind-in-listener-removal

📝 Disallow `.bind(...)` calls and inline functions as the listener of `removeEventListener`, since each makes a new function and the listener is never removed.

💼 This rule is enabled in the 🧩 `all` [config](https://github.com/cunarist/eslint-plugin-functions-robust#configs-and-rules).

<!-- end auto-generated rule header -->

## Rule Details

`removeEventListener` only removes the very function that was given to `addEventListener`. A `.bind(...)` call and an inline function each make a new function every time they run, so the one passed to `removeEventListener` never matches. The call does nothing and the listener stays attached.

Reported, as the listener argument of a `removeEventListener` call on any receiver, including `?.` calls

- a `.bind(...)` call, such as `handler.bind(this)` or `handler.bind(null, x)`
- an inline arrow function or function expression

Allowed

- a stored reference, such as `onScroll` or `this.#bound`
- a `.bind(...)` call or an inline function in `addEventListener`, since only the removal has to match

```ts
// Incorrect
class Panel {
  #handleScroll() {}
  start() {
    window.addEventListener("scroll", this.#handleScroll.bind(this));
  }
  stop() {
    window.removeEventListener("scroll", this.#handleScroll.bind(this));
  }
}

// Correct, bind once and store it
class Panel {
  #onScroll: () => void;
  #handleScroll() {}
  constructor() {
    this.#onScroll = this.#handleScroll.bind(this);
  }
  start() {
    window.addEventListener("scroll", this.#onScroll);
  }
  stop() {
    window.removeEventListener("scroll", this.#onScroll);
  }
}

// Correct, remove through an AbortController signal
class Panel {
  #controller = new AbortController();
  #handleScroll() {}
  start() {
    window.addEventListener("scroll", this.#handleScroll.bind(this), {
      signal: this.#controller.signal,
    });
  }
  stop() {
    this.#controller.abort();
  }
}
```

There is no autofix, since where the bound function is stored is a design choice.

## When Not To Use It

Turn it off for a `removeEventListener` that is not the DOM method and takes a function on purpose. To skip whole files, use the flat config `files` and `ignores` keys.
