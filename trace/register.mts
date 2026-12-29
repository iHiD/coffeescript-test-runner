// bin/run-program.sh loads this file with "node --import" before main.js,
// when a caller reads the calls pipe. bin/build-program.sh has already
// rewritten main.js with trace/rewrite.mts, and the rewritten code calls the
// tracer set up here, which sends each line on the calls pipe.

import { Session } from './pipe.mts'
import { HOOK } from './worlds/instrument.mts'
import { Tracer } from './worlds/tracer.mts'

const calls = process.env.INTEROP_CALLS

if (calls) {
  // The caller stops a program that runs too long, so the tracer never does.
  Object.assign(globalThis, { [HOOK]: new Tracer(new Session(calls), Infinity) })
}
