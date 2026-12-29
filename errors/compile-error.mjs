// bin/build-program.sh runs this when the compiler fails. It compiles
// main.coffee again with the compiler's own functions, and if main.coffee
// has the error, it sends it to the caller on the calls pipe.
//
//   node errors/compile-error.mjs <program folder>

import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'

const FILE = 'main.coffee'
const coffee = createRequire(import.meta.url)('coffeescript')
const calls = process.env.INTEROP_CALLS

function escape(field) {
  return String(field)
    .replace(/\\/g, '\\\\')
    .replace(/\t/g, '\\t')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
}

const source = readFileSync(join(process.argv[2], FILE), 'utf8')
try {
  coffee.compile(source, { filename: FILE })
} catch (error) {
  const place = error.location
  if (calls && place) {
    // The compiler counts lines and columns from 0, and its last column is
    // the last character of the error, where the event's is the one after it.
    const fields = [
      'syntax',
      place.first_line + 1,
      error.name,
      error.message,
      'file',
      FILE,
      'start_column',
      place.first_column + 1,
      'end_line',
      (place.last_line ?? place.first_line) + 1,
      'end_column',
      (place.last_column ?? place.first_column) + 2,
      'raw',
      error.toString(),
    ]
    writeFileSync(calls, ['@error_raised', ...fields.map(escape)].join('\t') + '\n', { flag: 'a' })
  }
}
