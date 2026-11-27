#!/bin/sh
# Cycles the focused container: side by side -> rows -> accordion -> side by side.
# Rift only has separate orientation and stack toggles.

set -eu

RIFT=/opt/homebrew/bin/rift-cli

# Kind of the container holding the selection, or of the root when the
# selection is the root itself.
kind() {
  "$RIFT" query layout | /usr/bin/jq -r '
    .container_tree as $root
    | first($root | .. | objects
        | select(.node_type == "container" and any(.children[]?; .is_selected))
        | .layout_kind)
      // $root.layout_kind'
}

run() {
  "$RIFT" execute layout "$1" >/dev/null
}

# A workspace whose whole layout is an accordion has no container to toggle,
# so it re-enters the cycle as a tiling workspace, side by side.
if [ "$("$RIFT" query layout | /usr/bin/jq -r .mode)" = stack ]; then
  "$RIFT" execute workspace set-layout traditional >/dev/null
  exit
fi

case "$(kind)" in
  horizontal) run toggle-orientation ;;
  vertical) run toggle-stack ;;
  *_stack)
    # Unstacking restores whichever split came before, which may be rows.
    run toggle-stack
    [ "$(kind)" = horizontal ] || run toggle-orientation
    ;;
esac
