{ move, canMove, turnLeft, turnRight } = require './maze'

move()
if canMove()
  turnLeft()
else
  turnRight()

console.log 'finished'
process.exit 3
