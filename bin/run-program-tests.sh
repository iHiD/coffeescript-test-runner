#!/usr/bin/env bash

# Synopsis:
# Test bin/build-program.sh and bin/run-program.sh with the programs in
# program-tests, and a stand-in for the caller on the other end of the two
# named pipes.

# Output:
# One line per test, and the differences for each test that fails.

# Example:
# ./bin/run-program-tests.sh

set -uo pipefail

# bin/run-program.sh sends this line before the program starts.
launched=$'@launched\ttests.results_per_test\ttests.task_ids\tprograms.stdout\tprograms.executed_lines\tprograms.structured_errors\tprograms.stdout_per_line\n'
exit_code=0

function fail {
  echo "${1}: failed"
  shift
  printf '%s\n' "$@"
  exit_code=1
}

# Each program is built in a copy of its folder, so the tests write nothing
# outside the temporary directory.
maze_dir="$(mktemp -d)"
cp program-tests/maze/* "${maze_dir}"
broken_dir="$(mktemp -d)"
cp program-tests/does-not-compile/* "${broken_dir}"

# Runs the built program in program_dir (the maze unless it is set), answers
# each call with the next argument (or "ok" once they run out), and compares
# the calls, the output and the exit code. The expected output is a pattern,
# so "*" stands for any text.
function check {
  local name="${1}" expected_calls="${2}" expected_output="${3}" expected_exit_code="${4}"
  shift 4
  local work_dir line calls="" output actual_exit_code
  work_dir="$(mktemp -d)"
  mkfifo "${work_dir}/calls" "${work_dir}/replies"

  INTEROP_CALLS="${work_dir}/calls" INTEROP_REPLIES="${work_dir}/replies" \
    bin/run-program.sh "${program_dir:-${maze_dir}}" > "${work_dir}/output" 2>&1 &
  local pid=$!

  exec 3< "${work_dir}/calls" 4> "${work_dir}/replies"
  while IFS= read -r line <&3; do
    calls+="${line}"$'\n'
    [[ "${line}" == @* ]] && continue
    printf '%b\n' "${1:-ok}" >&4
    shift || true
  done
  exec 3<&- 4>&-

  wait "${pid}"
  actual_exit_code=$?
  output="$(cat "${work_dir}/output")"

  if [[ "${calls}" == "${expected_calls}" && "${output}" == ${expected_output} && "${actual_exit_code}" == "${expected_exit_code}" ]]; then
    echo "${name}: passed"
  else
    fail "${name}" \
      "calls: expected $(printf '%q' "${expected_calls}"), got $(printf '%q' "${calls}")" \
      "output: expected $(printf '%q' "${expected_output}"), got $(printf '%q' "${output}")" \
      "exit code: expected ${expected_exit_code}, got ${actual_exit_code}"
  fi
}

name="a program builds with no output"
build_output="$(bin/build-program.sh "${maze_dir}" 2>&1)"
build_exit_code=$?
if [[ "${build_exit_code}" == 0 && -z "${build_output}" && -f "${maze_dir}/main.js" ]]; then
  echo "${name}: passed"
else
  fail "${name}" "exit code: ${build_exit_code}" "output: ${build_output}"
fi

# The library sends program_started as main.js loads it, more than 10 frames
# below main.coffee's, and a stack holds 10 frames, so that call has line 0.
check "calls carry their lines and replies reach the program" \
  "${launched}"$'@line_started\t1\nprogram_started\t0\n@line_started\t3\nmove\t3\n@line_started\t4\ncan_move\t4\n@line_started\t5\nturn_left\t5\n@line_started\t9\n@stdout_written\t9\tfinished\\n\n@line_started\t10\n' "" 3 \
  'ok' 'ok' 'ok\ttrue' 'ok'

check "a false reply takes the other branch" \
  "${launched}"$'@line_started\t1\nprogram_started\t0\n@line_started\t3\nmove\t3\n@line_started\t4\ncan_move\t4\n@line_started\t7\nturn_right\t7\n@line_started\t9\n@stdout_written\t9\tfinished\\n\n@line_started\t10\n' "" 3 \
  'ok' 'ok' 'ok\tfalse' 'ok'

check "an error reply stops the program with exit code 1" \
  "${launched}"$'@line_started\t1\nprogram_started\t0\n@line_started\t3\nmove\t3\n' "" 1 \
  'ok' 'error\tYou walked into a wall'

check "a done reply stops the program with exit code 0" \
  "${launched}"$'@line_started\t1\nprogram_started\t0\n@line_started\t3\nmove\t3\n' "" 0 \
  'ok' 'done'

lines_dir="$(mktemp -d)"
cp program-tests/lines/* "${lines_dir}"
bin/build-program.sh "${lines_dir}" > /dev/null
program_dir="${lines_dir}" check "each line that runs and each variable it changes are sent" \
  "${launched}"$'@line_started\t1\nprogram_started\t0\n@line_started\t3\n@line_started\t10\n@line_started\t4\n@variable_changed\t4\ttimes\t2\n@variable_changed\t4\tdone\t0\n@line_started\t5\n@line_started\t6\nmove\t6\n@line_started\t7\n@variable_changed\t7\tdone\t1\n@line_started\t5\n@line_started\t6\nmove\t6\n@line_started\t7\n@variable_changed\t7\tdone\t2\n@line_started\t5\n@line_started\t8\n@variable_changed\t10\twalked\t2\n@line_started\t11\n@variable_changed\t11\ti\t1\n@line_started\t12\nturn_left\t12\n@line_started\t11\n@variable_changed\t11\ti\t2\n@line_started\t12\nturn_left\t12\n@line_started\t11\n@variable_changed\t11\ti\t3\n@line_started\t13\ncan_move\t13\nturn_right\t13\n@line_started\t14\n@stdout_written\t14\twalked 2\\n\n' "" 0 \
  'ok' 'ok' 'ok' 'ok' 'ok' 'ok\tfalse' 'ok'

# The trace stops after 10,000 lines, and the program carries on.
name="the lines stop being sent after 10,000"
limit_dir="$(mktemp -d)"
cp program-tests/line-limit/* "${limit_dir}"
bin/build-program.sh "${limit_dir}" > /dev/null
work_dir="$(mktemp -d)"
mkfifo "${work_dir}/calls" "${work_dir}/replies"
INTEROP_CALLS="${work_dir}/calls" INTEROP_REPLIES="${work_dir}/replies" \
  bin/run-program.sh "${limit_dir}" > /dev/null 2>&1 &
pid=$!
received=()
exec 3< "${work_dir}/calls" 4> "${work_dir}/replies"
while IFS= read -r line <&3; do
  received+=("${line}")
  [[ "${line}" == @* ]] || printf 'ok\n' >&4
done
exec 3<&- 4>&-
wait "${pid}"
started="$(printf '%s\n' "${received[@]}" | grep -c '^@line_started')"
ending="${received[*]: -2}"
if [[ "${started}" == 10000 && "${ending}" == $'@lines_stopped\t3 move\t5' ]]; then
  echo "${name}: passed"
else
  fail "${name}" "expected 10000 lines, then the stop on line 3 and a move, got ${started} lines, then $(printf '%q' "${ending}")"
fi

error_dir="$(mktemp -d)"
cp program-tests/runtime-error/* "${error_dir}"
bin/build-program.sh "${error_dir}" > /dev/null
program_dir="${error_dir}" check "an error that nothing catches is sent with its place and its stack" \
  "${launched}"$'@line_started\t1\nprogram_started\t0\n@line_started\t3\n@line_started\t7\n@line_started\t4\n@variable_changed\t4\tn\t3\nmove\t4\n@line_started\t5\n@error_raised\truntime\t5\tTypeError\tCannot read properties of undefined (reading \'deeper\')\tfile\tmain.coffee\tstart_column\t10\traw\tTypeError: Cannot read properties of undefined (reading \'deeper\')\\n    at boom (main.coffee:5:10)\\n    at Object.<anonymous> (main.coffee:7:1)\\n    at Object.<anonymous> (main.coffee:1:1)\n@error_frame_added\t5\tmain.coffee\tboom\n@error_frame_added\t7\tmain.coffee\t\n' \
  '/main.coffee:5*TypeError: Cannot read properties of undefined*' 1

output_dir="$(mktemp -d)"
cp program-tests/output/* "${output_dir}"
bin/build-program.sh "${output_dir}" > /dev/null
program_dir="${output_dir}" check "each print is sent with its line in place of the output" \
  "${launched}"$'@line_started\t1\nprogram_started\t0\n@line_started\t3\n@line_started\t6\n@stdout_written\t6\tfirst\\n\n@line_started\t7\n@line_started\t4\n@variable_changed\t4\tword\t"hi"\n@stdout_written\t4\tsaid hi\\n\n@line_started\t8\nmove\t8\n@line_started\t9\n@stdout_written\t9\tno line end\n@line_started\t10\n@stdout_written\t10\ttab\\there 2\\n\n' "" 0

# With no calls pipe, nothing reads the trace, so the compiler's own main.js runs.
name="a program runs untraced with no calls pipe"
plain_dir="$(mktemp -d)"
printf 'x = 2\nconsole.log "x is #{x}"\n' > "${plain_dir}/main.coffee"
bin/build-program.sh "${plain_dir}" > /dev/null
plain_output="$(bin/run-program.sh "${plain_dir}" 2>&1)"
plain_exit_code=$?
if [[ "${plain_exit_code}" == 0 && "${plain_output}" == "x is 2" ]]; then
  echo "${name}: passed"
else
  fail "${name}" "exit code: ${plain_exit_code}" "output: ${plain_output}"
fi

name="a compile error names its line and fails the build"
build_output="$(bin/build-program.sh "${broken_dir}" 2>&1)"
build_exit_code=$?
if [[ "${build_exit_code}" != 0 && "${build_output}" == *"main.coffee:3:"* ]]; then
  echo "${name}: passed"
else
  fail "${name}" "exit code: ${build_exit_code}" "output: ${build_output}"
fi

name="a compile error is sent to the caller"
sent="$(mktemp)"
INTEROP_CALLS="${sent}" bin/build-program.sh "${broken_dir}" > /dev/null 2>&1
expected="${launched}"$'@error_raised\tsyntax\t3\tSyntaxError\tunexpected then\tfile\tmain.coffee\tstart_column\t19\tend_line\t3\tend_column\t23\traw\tmain.coffee:3:19: error: unexpected then\\nif steps > 1 then then\\n                  ^^^^'
if [[ "$(cat "${sent}")"$'\n' == "${expected}"$'\n' ]]; then
  echo "${name}: passed"
else
  fail "${name}" "expected $(printf '%q' "${expected}"), got $(printf '%q' "$(cat "${sent}")")"
fi

exit ${exit_code}
