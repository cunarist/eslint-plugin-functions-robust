---
name: add-lint-rule
description: Add a rule to this plugin, with the files to create, dual ESLint and Oxlint tests, registration, and docs regeneration
---

Add a rule only when the user asked for it. A rule only this repo needs for
itself goes in `scripts/project-lint.ts` instead, with no tests.

For a rule id `my-rule` in kebab-case, do these steps.

1. Create `src/rules/my-rule.ts` exporting `myRuleRule` typed `RobustRule`.
   Use the standard `meta` and `create(context)` form. Start
   `meta.docs.description` with Disallow, Require, or Enforce, with no period,
   and set `meta.docs.url` to `docsUrl("my-rule")`. Annotate every visitor's
   node parameter. Add a fix only when it keeps behavior.
2. Create `src/rules/my-rule.test.ts` with one `testRule` call from `#testing`.
   Cover valid and invalid cases and assert `output` for every fix.
3. Register the rule in `src/rules/index.ts`. The `all` config picks it up.
4. Update `tests/configs.test.ts`, which pins the rule list.
5. Write `docs/rules/my-rule.md` with Rule Details, examples, Options if any,
   and When Not To Use It.
6. Run `vp pack && vp run docs` to write the doc header and the README list.
7. Run `vp check`, `vp test`, `vp pack` and `vp run docs --check`. The repo
   lints itself with the new rule, so fix every hit in the source, never with
   disable comments.
