import { shellExec } from "./zebar";

// Perf builds (`VITE_PERF=1 bun run build`) log when the bar paints each Rift
// update, so scripts/bench.sh can score the time from a workspace switch to the
// bar showing it. Normal builds compile all of this away.
const ENABLED = import.meta.env.VITE_PERF === "1";
// Logging spawns a process, so it waits for a burst of updates to end rather
// than skewing the paints it measures.
const FLUSH_AFTER_MS = 1500;

let spawns = 0;
let started = false;
let entries: string[] = [];
let flushTimer: ReturnType<typeof setTimeout> | undefined;

/** Counts a process the bar starts to stay current. */
export function countSpawn(): void {
  if (ENABLED) spawns++;
}

/** Records the next frame as the bar showing `workspace` as active. */
export function markPainted(workspace: string | undefined): void {
  if (!ENABLED) return;
  requestAnimationFrame(() => {
    if (!started) {
      started = true;
      entries.push(`start=${Math.round(performance.now())}`);
    }
    entries.push(`paint=${Date.now()}:${workspace ?? "-"}:${spawns}`);
    clearTimeout(flushTimer);
    flushTimer = setTimeout(flush, FLUSH_AFTER_MS);
  });
}

function flush(): void {
  const lines = entries;
  entries = [];
  // Short messages, so the unified log never truncates one.
  for (let i = 0; i < lines.length; i += 20) {
    void shellExec("/usr/bin/logger", [
      "-t",
      "zebar-perf",
      lines.slice(i, i + 20).join(" "),
    ]);
  }
}
