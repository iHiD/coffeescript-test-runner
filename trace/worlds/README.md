# Copies from the worlds repo

`instrument.mts`, `tracer.mts` and `inspect.mts` are copies of `playground/javascript/instrument.ts`, `tracer.ts` and `inspect.ts` in https://github.com/exercism/worlds, at commit `65b62a9`.
The page uses them to trace JavaScript, and this runner uses them to trace the JavaScript that the CoffeeScript compiler makes.
They came here through https://github.com/iHiD/typescript-test-runner, branch `executed-lines`, which uses them for TypeScript.
`acorn/` is the copy of Acorn 8.19.2 from the worlds repo's `playground/vendor/acorn`, unchanged, with its licence.

The copies differ from the originals in these ways, so that Node can run them with its type stripping, and so that they can trace compiled code:

- Each import names its file with the extension.
- `instrument.mts` reads the program as a module, and reports no line for an `import`.
- `tracer.mts` imports `Session` from `../pipe.mts`, which sends the events on the calls pipe.
- `tracer.mts` declares its fields in the class body, because Node can't remove a constructor's parameter properties.
- `instrument` takes options: whether to read the code as a script, a function that gives each statement's line (or none, for a statement that reports no line), and the only names that count as variables.
  It also returns the text it inserted and where, so `../register.mts` can move the source map's columns.
- A `for` loop whose start assigns to variables, as in CoffeeScript's `for (i = j = 1; ...)`, counts those variables as the loop's own, so a change to them belongs to the loop's line.

Formatting is left as in the worlds repo, so that a diff against the originals shows only these changes.
