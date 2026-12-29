// bin/build-program.sh loads this file with "node --import" before the
// CoffeeScript compiler, in the program's folder. Once the compiler has made
// main.js from main.coffee, and exits with code 0, this file rewrites main.js
// so that the program reports each line of main.coffee it runs and each
// variable a line changes. It keeps the compiler's main.js as
// main.untraced.js, which bin/run-program.sh runs when nothing reads the calls
// pipe. Rewriting in the compiler's process saves starting Node and loading
// the compiler a second time.

import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { decode, encode, shift, sourceLine } from './source-map.mts'
import { instrument } from './worlds/instrument.mts'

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

function rewrite(folder: string): void {
  const main = join(folder, 'main.js')
  const traced = trace(readFileSync(main, 'utf8'), folder)
  if (traced === null) return
  renameSync(main, join(folder, 'main.untraced.js'))
  writeFileSync(main, traced)
}

process.once('exit', (code) => {
  if (code !== 0) return
  try {
    rewrite(process.cwd())
  } catch {
    // Without its map or its source, the program runs untraced.
  }
})
