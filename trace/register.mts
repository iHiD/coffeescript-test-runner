// Node loads this file before the student's program, when bin/run-program.sh
// passes it to --import. It rewrites main.js, which the CoffeeScript compiler
// made from main.coffee, as Node loads it, so that the program reports each
// line of main.coffee it runs and each variable a line changes.

import { readFileSync } from 'node:fs'
import { createRequire, registerHooks } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { Session } from './pipe.mts'
import { decode, encode, shift, sourceLine } from './source-map.mts'
import { HOOK, instrument } from './worlds/instrument.mts'
import { Tracer } from './worlds/tracer.mts'

const calls = process.env.INTEROP_CALLS
const main = process.argv[1] && pathToFileURL(resolve(process.argv[1])).href

// The names in main.coffee. The compiler adds variables of its own, such as a
// loop's counter, and those aren't the student's.
function namesIn(source: string): Set<string> {
  const coffee = createRequire(import.meta.url)('coffeescript')
  const tokens: [string, string][] = coffee.tokens(source)
  return new Set(tokens.filter(([tag]) => tag === 'IDENTIFIER').map(([, name]) => name))
}

function trace(code: string, folder: string): string | null {
  const map = JSON.parse(readFileSync(join(folder, 'main.js.map'), 'utf8'))
  const names = namesIn(readFileSync(join(folder, 'main.coffee'), 'utf8'))
  const lines = decode(map.mappings)

  const instrumented = instrument(code, {
    sourceType: 'script',
    names,
    lineOf(node) {
      // The compiler declares each function's variables at its top, and wraps
      // the program in a function. Neither is a line of main.coffee.
      if (node.type === 'VariableDeclaration' && node.declarations.every((each: any) => !each.init)) return null
      if (node.type === 'ExpressionStatement' && node.expression.type === 'CallExpression') {
        const callee = node.expression.callee
        if (callee.type === 'MemberExpression' && callee.object.type === 'FunctionExpression') return null
      }
      return sourceLine(lines, node.loc.start.line, node.loc.start.column)
    },
  })
  if ('problem' in instrumented) return null

  // The insertions add no lines, so the map only needs its columns moved.
  const offsets = [0]
  for (let at = code.indexOf('\n'); at !== -1; at = code.indexOf('\n', at + 1)) offsets.push(at + 1)
  map.mappings = encode(shift(lines, instrumented.insertions, offsets))
  const inline = Buffer.from(JSON.stringify(map)).toString('base64')
  return (
    instrumented.code.replace(/\/\/# sourceMappingURL=.*$/m, '') +
    `\n//# sourceMappingURL=data:application/json;charset=utf-8;base64,${inline}\n`
  )
}

if (calls && main) {
  // The caller stops a program that runs too long, so the tracer never does.
  Object.assign(globalThis, { [HOOK]: new Tracer(new Session(calls), Infinity) })

  registerHooks({
    load(url, context, nextLoad) {
      const loaded = nextLoad(url, context)
      if (url !== main) return loaded
      let traced: string | null = null
      try {
        traced = trace(String(loaded.source), dirname(fileURLToPath(url)))
      } catch {
        // Without its map or its source, the program runs untraced.
      }
      if (traced === null) return loaded
      return { format: 'commonjs', source: traced, shortCircuit: true }
    },
  })
}
