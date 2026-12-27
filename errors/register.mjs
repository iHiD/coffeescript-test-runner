// bin/run-program.sh loads this file with "node --import" before main.js. If
// the program stops with an error that nothing catches, it sends the error to
// the caller on the calls pipe. Node still prints the error and exits with code 1.

import { closeSync, openSync, writeSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const FILE = 'main.coffee'
const calls = process.env.INTEROP_CALLS
const path = process.argv[1] && resolve(process.argv[1])

function escape(field) {
  return String(field)
    .replace(/\\/g, '\\\\')
    .replace(/\t/g, '\\t')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
}

function send(fd, name, ...fields) {
  writeSync(fd, [`@${name}`, ...fields.map(escape)].join('\t') + '\n')
}

// The source maps make a frame name main.coffee, as "at walk (/main.coffee:5:3)",
// or "at Object.<anonymous> (/main.coffee:7:1)" at the top level.
function places(stack) {
  const found = []
  for (const row of stack.split('\n')) {
    const frame = row.match(/^\s+at (?:(.+?) \()?(.+):(\d+):(\d+)\)?$/)
    if (!frame || !/(^|[\\/])main\.coffee$/.test(frame[2])) continue
    const name = (frame[1] ?? '')
      .replace(/^(async |new )/, '')
      .replace(/^Object\./, '')
      .replace(/^<anonymous>$/, '')
    found.push({ line: Number(frame[3]), column: Number(frame[4]), name })
  }
  return found
}

// Node's text for the error, without the folder the program is in and
// without Node's own frames.
function raw(stack, folder) {
  return stack
    .split('\n')
    .filter((row) => !/^\s+at .*\bnode:/.test(row))
    .join('\n')
    .replaceAll(pathToFileURL(folder).href + '/', '')
    .replaceAll(folder + '/', '')
    .replace(/(\(|at )\/(\w[\w.-]*\.coffee:)/g, '$1$2')
}

function report(error) {
  if (!calls || !path) return
  const thrown = error instanceof Error ? error : null
  const stack = thrown?.stack ?? ''
  const found = places(stack)
  // The compiler wraps the program in a function, and the outermost frame is
  // the call of that function, which isn't a place in the student's code.
  if (found.length > 1 && found[found.length - 1].name === '') found.pop()
  const message = thrown ? thrown.message : String(error)
  const text = thrown ? raw(stack, dirname(path)) : `Uncaught ${message}`
  const fd = openSync(calls, 'w')
  send(
    fd,
    'error_raised',
    'runtime',
    found[0]?.line ?? '',
    thrown?.name ?? '',
    message,
    'file',
    FILE,
    ...(found.length > 0 ? ['start_column', found[0].column] : []),
    'raw',
    text
  )
  for (const place of found) {
    send(fd, 'error_frame_added', place.line, FILE, place.name)
  }
  closeSync(fd)
}

// The monitor sees the error before Node prints it, and leaves Node to
// handle it as it would without this file.
process.on('uncaughtExceptionMonitor', report)
