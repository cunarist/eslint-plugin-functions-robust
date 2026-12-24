# eslint-plugin-functions-robust

Three ways to write the same function. Arrow class fields that quietly bind
`this`. Object literals that mix `run() {}`, `run: function () {}`, and
getters. Every file ends up with its own mix.

This plugin for [ESLint](https://eslint.org) and
[Oxlint](https://oxc.rs/docs/guide/usage/linter) gives each kind of function
one place to live. Declarations and methods for things with a name, arrows for
callbacks and object properties.

```ts
// Before
const double = (n: number): number => n * 2;
class Button {
  handle = () => this.count++;
}
const fmt = {
  format(n: number) {
    return `${n}`;
  },
  parse: function (s: string) {
    return Number(s);
  },
};

// After
function double(n: number): number {
  return n * 2;
}
class Button {
  handle(): void {
    this.count++;
  }
}
const fmt = {
  format: (n: number) => `${n}`,
  parse: (s: string) => Number(s),
};
```

## Install

```sh
vp add -D eslint-plugin-functions-robust
```

Requires Node.js 22.18+.

## Usage

ESLint 9+ flat config, with
[typescript-eslint](https://typescript-eslint.io)'s parser (a `.ts` config
needs [jiti](https://github.com/unjs/jiti)):

```sh
vp add -D eslint typescript-eslint jiti eslint-plugin-functions-robust
```

```ts
// eslint.config.ts
import plugin from "eslint-plugin-functions-robust";
import { parser } from "typescript-eslint";

export default [{ files: ["**/*.ts"], languageOptions: { parser } }, plugin.configs.all];
```

Oxlint, through [Vite+](https://viteplus.dev):

```ts
// vite.config.ts
import plugin from "eslint-plugin-functions-robust";
import { defineConfig } from "vite-plus";

export default defineConfig({
  lint: {
    jsPlugins: ["eslint-plugin-functions-robust"],
    rules: plugin.configs.all.rules,
  },
});
```

Rule ids use the `functions-robust/` prefix, e.g.
`functions-robust/arrow-in-function-body`. Turn off `object-shorthand`, which
asks for the opposite of `object-function-style`.

## Configs and rules

`all` turns every rule on as `"error"`, including rules added in later
releases.

<!-- prettier-ignore-start -->
<!-- begin auto-generated rules list -->

💼 [Configurations](https://github.com/cunarist/eslint-plugin-functions-robust#configs-and-rules) enabled in.\
🧩 Set in the `all` [configuration](https://github.com/cunarist/eslint-plugin-functions-robust#configs-and-rules).\
🔧 Automatically fixable by the [`--fix` CLI option](https://eslint.org/docs/user-guide/command-line-interface#--fix).

| Name                                                                     | Description                                                                                                                                                                                                         | 💼 | 🔧 |
| :----------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :- | :- |
| [arrow-in-function-body](docs/rules/arrow-in-function-body.md)           | Disallow arrow class fields and arrow declarations, and require arrows for functions nested in a function body, since an arrow class field creates a closure per instance while a method is shared on the prototype | 🧩 | 🔧 |
| [no-bind-in-listener-removal](docs/rules/no-bind-in-listener-removal.md) | Disallow `.bind(...)` calls and inline functions as the listener of `removeEventListener`, since each makes a new function and the listener is never removed                                                        | 🧩 |    |
| [no-function-class-field](docs/rules/no-function-class-field.md)         | Disallow function expression class fields, since each instance gets its own function while a method is shared on the prototype                                                                                      | 🧩 | 🔧 |
| [no-function-this-assignment](docs/rules/no-function-this-assignment.md) | Disallow assigning an arrow function or function expression to a member of `this`, since each instance gets its own function while a method is shared on the prototype                                              | 🧩 |    |
| [object-function-style](docs/rules/object-function-style.md)             | Disallow method shorthand, function expressions, and accessors in object literals in favor of arrows and generators                                                                                                 | 🧩 | 🔧 |

<!-- end auto-generated rules list -->
<!-- prettier-ignore-end -->

## License

MIT
