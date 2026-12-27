// bin/run-program.sh loads this with "node --import" before main.js. It puts
// its own write in place of process.stdout.write, so that each console.log,
// and each write to process.stdout, reaches the caller as a stdout_written
// event with the line of main.coffee that printed it, in place of the
// program's output. A subprocess's output still goes to the program's output.

import { openSync, writeSync } from 'node:fs'

const callsPath = process.env.INTEROP_CALLS

const ESCAPES = { '\\': '\\\\', '\t': '\\t', '\n': '\\n', '\r': '\\r' }

// The source maps make the stack's text name lines of main.coffee, as
// "at walk (/main.coffee:5:3)". The frames of the program that it calls are a
// long way down, under console.log's own.
function line() {
  const { stackTraceLimit } = Error
  Error.stackTraceLimit = Infinity
  const stack = new Error().stack ?? ''
  Error.stackTraceLimit = stackTraceLimit

  for (const frame of stack.split('\n')) {
    const match = frame.match(/[\\/]main\.coffee:(\d+):\d+\)?$/)
    if (match) return match[1]
  }
  return ''
}

if (callsPath) {
  const calls = openSync(callsPath, 'w')

  process.stdout.write = function (chunk, encoding, callback) {
    if (typeof encoding === 'function') {
      callback = encoding
      encoding = undefined
    }
    const text =
      typeof chunk === 'string'
        ? chunk
        : Buffer.from(chunk).toString(typeof encoding === 'string' ? encoding : 'utf8')
    if (text !== '') {
      const escaped = text.replace(/[\\\t\n\r]/g, (character) => ESCAPES[character])
      writeSync(calls, `@stdout_written\t${line()}\t${escaped}\n`)
    }
    if (callback) process.nextTick(callback)
    return true
  }
}
