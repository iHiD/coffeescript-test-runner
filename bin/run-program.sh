#!/usr/bin/env bash

# Synopsis:
# Run a program that build-program.sh has compiled, once.

# Arguments:
# $1: absolute path to the folder that holds main.coffee

# Environment:
# INTEROP_CALLS and INTEROP_REPLIES are passed through to the program, if they are set.

# Output:
# The program's own stdout and stderr.
# Exits with the program's exit code.

# Example:
# ./bin/run-program.sh /absolute/path/to/program/folder/

if [ -z "$1" ]; then
    echo "usage: ./bin/run-program.sh /absolute/path/to/program/folder/"
    exit 1
fi

# The program inherits this open end of the calls pipe, so a caller that reads
# the pipe until it closes also reads the program's calls.
if [ -n "${INTEROP_CALLS:-}" ]; then
    exec 9> "${INTEROP_CALLS}"
    printf '@launched\ttests.results_per_test\ttests.task_ids\tprograms.stdout\tprograms.executed_lines\tprograms.structured_errors\tprograms.stdout_per_line\n' >&9
fi

input_dir="${1%/}"
runner_dir="$(cd "$(dirname "$0")/.." && pwd)"

cd "${input_dir}" || exit 1

# The source maps make an error's stack name the line of the .coffee file.
# bin/build-program.sh has rewritten main.js so that it reports each line of
# main.coffee that it runs, and trace/register.mjs sends those lines on the
# calls pipe. With no calls pipe, the compiler's own main.js runs.
# The errors file sends an error that stops the program to the caller.
# stdout/stdout-per-line.mjs sends each print to the caller with its line.
if [ -z "${INTEROP_CALLS:-}" ] && [ -f main.untraced.js ]; then
    exec node --enable-source-maps main.untraced.js
fi
exec node --enable-source-maps \
    --import "${runner_dir}/trace/register.mjs" \
    --import "${runner_dir}/errors/register.mjs" \
    --import "${runner_dir}/stdout/stdout-per-line.mjs" \
    main.js
