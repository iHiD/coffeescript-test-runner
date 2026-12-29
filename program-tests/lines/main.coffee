{ move, canMove, turnLeft, turnRight } = require './maze'

stepAhead = (times) ->
  done = 0
  while done < times
    move()
    done += 1
  done

walked = stepAhead 2
for i in [1..2]
  turnLeft()
if canMove() then move() else turnRight()
console.log "walked #{walked}"
