#!/usr/bin/env bash

# Synopsis:
# Compile a program to JavaScript, once, so that run-program.sh can run it many times.

# Arguments:
# $1: absolute path to the folder that holds main.coffee

# Output:
# Writes a .js file and its source map next to each .coffee file in the folder.
# Then rewrites main.js so that it reports each line it runs, and keeps the
# compiler's main.js as main.untraced.js (see trace/rewrite.mts).
# Exits with the compiler's exit code.

# Example:
# ./bin/build-program.sh /absolute/path/to/program/folder/

if [ -z "$1" ]; then
    echo "usage: ./bin/build-program.sh /absolute/path/to/program/folder/"
    exit 1
fi

if [ -n "${INTEROP_CALLS:-}" ]; then
    printf '@launched\ttests.results_per_test\ttests.task_ids\tprograms.stdout\tprograms.executed_lines\tprograms.structured_errors\tprograms.stdout_per_line\n' > "${INTEROP_CALLS}"
fi

input_dir="${1%/}"
runner_dir="$(dirname "$(dirname "$(realpath "$0")")")"

cd "${input_dir}" || exit 1

node --import "${runner_dir}/trace/rewrite.mjs" "${runner_dir}/node_modules/coffeescript/bin/coffee" --compile --map .
exit_code=$?

# errors/compile-error.mjs sends the error to the caller as data.
if (( exit_code != 0 )) && [ -n "${INTEROP_CALLS:-}" ]; then
    node "${runner_dir}/errors/compile-error.mjs" "${input_dir}"
fi
exit "${exit_code}"
