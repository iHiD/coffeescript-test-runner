{ move } = require './maze'

boom = (n) ->
  move()
  n.nope.deeper

boom 3
