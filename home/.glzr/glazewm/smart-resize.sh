#!/bin/sh
# AeroSpace-style `resize smart`: grow/shrink the focused window along its
# parent's tiling direction. GlazeWM lacks this natively (glzr-io/glazewm#545).
# Usage: smart-resize.sh <amount>, or AMOUNT=<amount> smart-resize.sh
# (the env form is for shell-exec, which can't pass args through `sh -c`).

set -eu

# GlazeWM launches this without the login shell's PATH.
glazewm=/Applications/GlazeWM.app/Contents/MacOS/glazewm
amount=${1:-${AMOUNT:?usage: smart-resize.sh <amount>, e.g. +2%}}

# The top-level tilingDirection is the direction container's, i.e. the parent.
direction=$("$glazewm" query tiling-direction |
  grep -o '"tilingDirection":"[a-z]*"' | head -n 1 | cut -d '"' -f 4)

case $direction in
  vertical) axis=height ;;
  *) axis=width ;;
esac

exec "$glazewm" command resize "--$axis" "$amount"
