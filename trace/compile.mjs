// The Dockerfile runs this once, as it builds the image. It writes a .mjs file
// next to each .mts file in this folder, with the types taken out, so that
// Node loads the tracer without stripping its types again for every build
// and every run of a program.
//
// usage: node trace/compile.mjs

import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const folder = dirname(fileURLToPath(import.meta.url))

for (const file of readdirSync(folder, { recursive: true })) {
  if (!file.endsWith('.mts') || file.endsWith('.d.mts')) continue
  const path = join(folder, file)
  const code = stripTypeScriptTypes(readFileSync(path, 'utf8'))
    // An import of './pipe.mts' becomes an import of './pipe.mjs'.
    .replace(/(from\s+["']\.{1,2}\/[^"']+)\.mts(["'])/g, '$1.mjs$2')
  writeFileSync(path.replace(/\.mts$/, '.mjs'), code)
}
