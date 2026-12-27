{ move } = require './maze'

say = (word) ->
  console.log "said #{word}"

console.log 'first'
say 'hi'
move()
process.stdout.write 'no line end'
console.log 'tab\there', 2
