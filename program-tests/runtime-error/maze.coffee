Interop = require './interop'

exports.move = ->
  Interop.exec 'move'
  return

exports.turnLeft = ->
  Interop.exec 'turn_left'
  return

exports.turnRight = ->
  Interop.exec 'turn_right'
  return

exports.canMove = ->
  (Interop.exec 'can_move') is 'true'
