#!/bin/sh
# Reloads Rift's config and relaunches Zebar, keeping focus where it was.

set -u

RIFT=/opt/homebrew/bin/rift-cli
SUBSCRIBERS='rift-cli subscribe mach'

# Zebar's launch leaves Rift with no focused window, so remember it first.
focused=$("$RIFT" query windows | /usr/bin/jq -c 'first(.[] | select(.is_focused) | .id)')

"$RIFT" execute config reload >/dev/null

# SIGKILL would orphan the bar's event subscribers, so they go first.
/usr/bin/pkill -f "$SUBSCRIBERS"
/usr/bin/pkill -9 -x zebar

# `open -a` only activates an app that is still running.
i=0
while /usr/bin/pgrep -x zebar >/dev/null; do
  i=$((i + 1))
  if [ "$i" -ge 50 ]; then
    echo "zebar did not exit within 5s" >&2
    exit 1
  fi
  sleep 0.1
done

/usr/bin/open -gj -a Zebar

[ -n "$focused" ] || exit 0

# The bar subscribing to Rift is the sign that its windows are up; refocusing
# before then would be undone.
i=0
until /usr/bin/pgrep -f "$SUBSCRIBERS" >/dev/null || [ "$i" -ge 50 ]; do
  i=$((i + 1))
  sleep 0.1
done

"$RIFT" execute window focus --window-id "$focused" >/dev/null
