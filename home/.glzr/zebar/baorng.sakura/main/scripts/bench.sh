#!/bin/sh
# Scores the bar against a perf build (`VITE_PERF=1 bun run build`, then
# relaunch it): flips between the current workspace and an empty one, then
# reads when the bar painted each switch.
#
#   latency   ms from asking Rift to switch to the bar showing it
#   paints    bar updates per switch; more than 1 is wasted work
#   spawns    processes the bar started per switch
#   startup   ms from the bar's page loading to its first Rift paint
#   memory    MB of Zebar, its web view and its helper processes
set -eu

RIFT=/opt/homebrew/bin/rift-cli
ROUNDS=${ROUNDS:-15}
now() { /usr/bin/perl -MTime::HiRes=time -e 'printf "%d", time * 1000'; }

workspaces=$("$RIFT" query workspaces)
origin=$(echo "$workspaces" | /usr/bin/jq -r 'to_entries[] | select(.value.is_active) | "\(.key) \(.value.name)"' | head -1)
target=$(echo "$workspaces" | /usr/bin/jq -r 'to_entries[] | select(.value.window_count == 0 and (.value.is_active | not)) | "\(.key) \(.value.name)"' | head -1)
[ -n "$target" ] || { echo "needs an empty workspace" >&2; exit 1; }

switches=""
i=0
while [ "$i" -lt "$ROUNDS" ]; do
  for ws in "$target" "$origin"; do
    switches="$switches $(now):${ws#* }"
    "$RIFT" execute workspace switch "${ws%% *}" >/dev/null
    sleep 0.4
  done
  i=$((i + 1))
done
# The bar flushes its log once updates go quiet.
sleep 3

# The startup entry is logged when the bar launches, before this run.
log=$(/usr/bin/log show --last 30m --style compact --predicate 'process == "logger"' |
  /usr/bin/grep -oE '(start|paint)=[^ ]+' || true)

zebar=$(/usr/bin/pgrep -x zebar | head -1)
memory=$(/bin/ps -axo pid=,rss=,lstart=,command= | /usr/bin/perl -e '
  my ($zebar) = @ARGV; my ($t0, $kb);
  my @rows = map { [split " ", $_, 8] } <STDIN>;
  use Time::Local;
  my %mon = (Jan=>0,Feb=>1,Mar=>2,Apr=>3,May=>4,Jun=>5,Jul=>6,Aug=>7,Sep=>8,Oct=>9,Nov=>10,Dec=>11);
  sub started { my @r = @{$_[0]}; my ($h,$m,$s) = split /:/, $r[5]; timelocal($s,$m,$h,$r[4],$mon{$r[3]},$r[6]) }
  for (@rows) { $t0 = started($_) if $_->[0] == $zebar }
  for (@rows) {
    my $cmd = $_->[7];
    $kb += $_->[1] if $_->[0] == $zebar
      || $cmd =~ /rift-cli subscribe/
      || ($cmd =~ m{WebKit\.framework/.*/XPCServices/com\.apple\.WebKit\.(WebContent|Networking|GPU)\.xpc/}
          && abs(started($_) - $t0) <= 10);
  }
  printf "%.0f", $kb / 1024;
' "$zebar")

echo "$switches" | /usr/bin/perl -e '
  my @switches = map { [split /:/] } split " ", <STDIN>;
  my (@paints, $startup);
  for (split /\n/, $ARGV[0]) {
    if (/^start=(\d+)/) { $startup = $1 } elsif (/^paint=(\d+):([^:]+):(\d+)/) { push @paints, [$1, $2, $3] }
  }
  # Each log line is its own process, so lines can land out of order.
  @paints = sort { $a->[0] <=> $b->[0] || $a->[2] <=> $b->[2] } @paints;
  my @lat;
  for my $s (@switches) {
    my ($p) = grep { $_->[0] >= $s->[0] && $_->[1] eq $s->[1] } @paints;
    next unless $p;
    push @lat, $p->[0] - $s->[0];
  }
  my @window = grep { $_->[0] >= $switches[0][0] } @paints;
  die "no paints logged: is a perf build running?\n" unless @lat && @window;
  my @before = grep { $_->[0] < $switches[0][0] } @paints;
  my $spawns = $window[-1][2] - (@before ? $before[-1][2] : 0);
  @lat = sort { $a <=> $b } @lat;
  my $n = @switches;
  printf "latency   median %d ms, p90 %d ms, max %d ms (%d/%d switches seen)\n",
    $lat[$#lat / 2], $lat[int($#lat * 0.9)], $lat[-1], scalar @lat, $n;
  printf "paints    %.1f per switch\n", @window / $n;
  printf "spawns    %.1f per switch\n", $spawns / $n;
  printf "startup   %s ms\n", $startup // "n/a (relaunch the bar before benchmarking)";
  printf "memory    %s MB\n", $ARGV[1];
' "$log" "$memory"
