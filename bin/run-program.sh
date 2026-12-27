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
    printf '@launched\ttests.results_per_test\ttests.task_ids\tprograms.stdout\tprograms.stdout_per_line\n' >&9
fi

input_dir="${1%/}"
stdout_per_line="$(cd "$(dirname "$0")/.." && pwd)/stdout/stdout-per-line.mjs"

cd "${input_dir}" || exit 1

# The source maps make an error's stack name the line of the .coffee file.
# stdout/stdout-per-line.mjs sends each print to the caller with its line.
exec node --enable-source-maps --import "${stdout_per_line}" main.js
