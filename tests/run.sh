#!/bin/bash
# Runs a test in a headless nested GNOME Shell: tests/run.sh [painting] [runner options]
set -eu
HERE=$(cd "$(dirname "$0")" && pwd)
NAME=${1:-painting}; [ $# -gt 0 ] && shift
DIR=${DIR:-/tmp/claude-$(id -u)/draw-on-gnome-tests/$NAME}
exec "${NESTED_TEST:-$HOME/.claude/skills/gnome-extensions/nested-test/nested-test.sh}" \
    --dir "$DIR" --script "$HERE/$NAME.js" --ext "$(dirname "$HERE")" "$@"
