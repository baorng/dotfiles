#!/bin/sh
# Restarts Zebar. Waits for the old instance to exit before relaunching:
# `open -a` only activates an app that is still running, so firing kill and
# open as separate shell-exec commands (which run concurrently) races.

set -eu

/usr/bin/pkill -9 -x zebar || true

i=0
while /usr/bin/pgrep -x zebar >/dev/null; do
  i=$((i + 1))
  if [ "$i" -ge 50 ]; then
    echo "zebar did not exit within 5s" >&2
    exit 1
  fi
  sleep 0.1
done

exec /usr/bin/open -gj -a Zebar
