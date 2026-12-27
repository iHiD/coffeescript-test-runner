// Reads and writes the mappings of a version 3 source map, such as the
// main.js.map that the CoffeeScript compiler writes next to main.js.

// One mapping: a column of the JavaScript, and the place in main.coffee it
// came from. The source fields are missing for a column that came from nowhere.
export type Segment = number[]

const DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

// Each line of the JavaScript, with its segments in column order. The
// numbers are absolute, though the map stores each as a change from the last.
export function decode(mappings: string): Segment[][] {
  const lines: Segment[][] = []
  const last = [0, 0, 0, 0, 0]
  for (const text of mappings.split(';')) {
    const line: Segment[] = []
    last[0] = 0
    for (const part of text.split(',')) {
      if (part === '') continue
      const segment: Segment = []
      let value = 0
      let shift = 0
      for (const character of part) {
        const digit = DIGITS.indexOf(character)
        value += (digit & 31) << shift
        if (digit & 32) {
          shift += 5
          continue
        }
        const field = segment.length
        last[field] += value & 1 ? -(value >>> 1) : value >>> 1
        segment.push(last[field])
        value = 0
        shift = 0
      }
      line.push(segment)
    }
    lines.push(line)
  }
  return lines
}

export function encode(lines: Segment[][]): string {
  const last = [0, 0, 0, 0, 0]
  return lines
    .map((line) => {
      last[0] = 0
      return line
        .map((segment) =>
          segment
            .map((value, field) => {
              let change = value - last[field]
              last[field] = value
              let vlq = change < 0 ? (-change << 1) | 1 : change << 1
              let text = ''
              do {
                let digit = vlq & 31
                vlq >>>= 5
                if (vlq > 0) digit |= 32
                text += DIGITS[digit]
              } while (vlq > 0)
              return text
            })
            .join('')
        )
        .join(',')
    })
    .join(';')
}

// The line of main.coffee, counted from 1, that a column of the JavaScript
// came from. A column takes the place of the segment it is in, and a column
// before the first segment of its line takes that segment's place. A line
// with no segments takes the place of the last segment before it.
export function sourceLine(lines: Segment[][], line: number, column: number): number | null {
  const segments = (lines[line - 1] ?? []).filter((segment) => segment.length >= 4)
  if (segments.length === 0) {
    for (let before = line - 2; before >= 0; before--) {
      const earlier = lines[before].filter((segment) => segment.length >= 4)
      if (earlier.length > 0) return earlier[earlier.length - 1][2] + 1
    }
    return null
  }
  let found = segments[0]
  for (const segment of segments) {
    if (segment[0] > column) break
    found = segment
  }
  return found[2] + 1
}

// Moves each segment along by the text inserted before it on its line, so the
// map still fits the code once the insertions are made. offsets[n] is where
// line n + 1 of the code starts.
export function shift(lines: Segment[][], insertions: { at: number; text: string }[], offsets: number[]): Segment[][] {
  return lines.map((segments, index) => {
    const start = offsets[index] ?? Infinity
    const end = offsets[index + 1] ?? Infinity
    const here = insertions.filter((insertion) => insertion.at >= start && insertion.at < end)
    return segments.map(([column, ...rest]) => {
      let moved = column
      for (const insertion of here) if (insertion.at - start <= column) moved += insertion.text.length
      return [moved, ...rest]
    })
  })
}
