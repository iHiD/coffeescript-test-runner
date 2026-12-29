fs = require 'fs'

calls = fs.openSync process.env.INTEROP_CALLS, 'w'
replies = fs.openSync process.env.INTEROP_REPLIES, 'r'
byte = Buffer.alloc 1

readReply = ->
  bytes = []
  while fs.readSync(replies, byte, 0, 1, null) is 1 and byte[0] isnt 10
    bytes.push byte[0]
  Buffer.from(bytes).toString()

# Node runs the compiled main.js with its source map, so the stack names lines of main.coffee.
studentLine = ->
  for frame in (new Error().stack ? '').split '\n'
    match = frame.match /[\\/]main\.coffee:(\d+):\d+\)?$/
    return Number match[1] if match
  0

exports.exec = (name, args...) ->
  fs.writeSync calls, [name, studentLine(), args...].join('\t') + '\n'

  reply = readReply()
  tab = reply.indexOf '\t'
  status = if tab is -1 then reply else reply.slice 0, tab
  process.exit 0 if status is 'done'
  process.exit 1 if status isnt 'ok'
  if tab is -1 then '' else reply.slice tab + 1

exports.exec 'program_started'
