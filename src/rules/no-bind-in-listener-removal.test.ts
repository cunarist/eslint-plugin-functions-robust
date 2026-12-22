import { spanOf, testRule } from "#testing";

import { noBindInListenerRemovalRule } from "./no-bind-in-listener-removal.ts";

const NEW_FUNCTION = { messageId: "new-function" };

const bindCode =
  "class A { #handle() {} stop() { window.removeEventListener('scroll', this.#handle.bind(this)); } }";

testRule("no-bind-in-listener-removal", noBindInListenerRemovalRule, {
  valid: [
    // allows a stored reference
    "window.removeEventListener('scroll', onScroll);",
    "el.removeEventListener('click', handlers.click);",
    "class A { #handle() {} #bound = this.#handle.bind(this); stop() { window.removeEventListener('scroll', this.#bound); } }",
    "class A { stop() { window.removeEventListener('scroll', this.bound); } }",
    "removeEventListener('scroll', onScroll);",
    "el?.removeEventListener('scroll', onScroll);",

    // allows binding or an inline function when the listener is added, since only removal matters
    "class A { #handle() {} start() { window.addEventListener('scroll', this.#handle.bind(this)); } }",
    "window.addEventListener('scroll', () => 1);",
    "window.addEventListener('scroll', handler, { signal: controller.signal });",

    // allows aborting through a signal
    "const controller = new AbortController(); el.addEventListener('click', onClick, { signal: controller.signal }); controller.abort();",

    // allows a call with no listener argument or other method names
    "el.removeEventListener('scroll');",
    "el.removeEventListener();",
    "el.removeListener('scroll', () => 1);",
    "emitter.off('scroll', handler.bind(this));",
    "el.bind(this);",
    "el.removeEventListener('scroll', handler, bind(this));",

    // allows a bind call that is not on the listener position
    "el.removeEventListener(handler.bind(this), onScroll);",
  ],
  invalid: [
    // reports a bind call
    {
      code: bindCode,
      errors: [{ ...NEW_FUNCTION, ...spanOf(bindCode, "this.#handle.bind(this)") }],
    },
    {
      code: "el.removeEventListener('click', handler.bind(null, 1));",
      errors: [NEW_FUNCTION],
    },
    {
      code: "removeEventListener('click', handler.bind(this));",
      errors: [NEW_FUNCTION],
    },
    {
      code: "el['removeEventListener']('click', handler.bind(this));",
      errors: [NEW_FUNCTION],
    },
    {
      code: "el.removeEventListener('click', handler.bind(this), { capture: true });",
      errors: [NEW_FUNCTION],
    },
    {
      code: "el.removeEventListener('click', handler?.bind(this));",
      errors: [NEW_FUNCTION],
    },

    // reports an inline arrow or function expression
    {
      code: "el.removeEventListener('click', () => 1);",
      errors: [NEW_FUNCTION],
    },
    {
      code: "el.removeEventListener('click', function () { return 1; });",
      errors: [NEW_FUNCTION],
    },
    {
      code: "el.removeEventListener('click', async (event) => { await run(event); });",
      errors: [NEW_FUNCTION],
    },

    // reports an optional call
    {
      code: "el?.removeEventListener('click', handler.bind(this));",
      errors: [NEW_FUNCTION],
    },
    {
      code: "el.removeEventListener?.('click', () => 1);",
      errors: [NEW_FUNCTION],
    },
  ],
});
