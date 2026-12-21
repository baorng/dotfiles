import { getAllWindows, getCurrentWindow } from "@tauri-apps/api/window";
import { countSpawn } from "./perf";
import type { RiftDisplay, RiftState, RiftWorkspace } from "./view-model";
import { shellExec, shellKill, shellSpawn } from "./zebar";

// Zebar is launched outside a login shell, so the Homebrew path is spelled out.
// Every command here must also be allowed in zpack.json.
const RIFT_CLI = "/opt/homebrew/bin/rift-cli";
const PGREP = "/usr/bin/pgrep";
const RETRY_MS = 5000;
const WATCHDOG_MS = 10_000;
// Each window records its subscriber's pid here, under its window label.
const SUBSCRIBER_KEY = "rift-subscriber:";

// Events only say what changed, so these trigger a fresh query. Title,
// selection and stack events change nothing the bar shows.
const REFRESH_ON = new Set([
  "workspace_changed",
  "windows_changed",
  "focused_window_changed",
  "layout_changed",
  "config_changed",
]);

type RiftEvent = { type: string; workspace_name?: string; display_uuid?: string | null };

/** Rift's pid, or "" when it is not running or cannot be checked. */
async function riftPid(): Promise<string> {
  try {
    return (await shellExec(PGREP, ["-o", "-x", "rift"])).stdout.trim();
  } catch {
    return "";
  }
}

/**
 * Zebar leaves a window's processes running after the window is gone, and a
 * reload replaces the window, so each reload would strand one subscriber.
 * The old window can still be closing while its replacement loads, hence
 * this runs repeatedly.
 */
async function killOrphanedSubscribers(): Promise<void> {
  const live = new Set((await getAllWindows()).map((window) => window.label));
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith(SUBSCRIBER_KEY)) continue;
    if (live.has(key.slice(SUBSCRIBER_KEY.length))) continue;
    const pid = Number(localStorage.getItem(key));
    localStorage.removeItem(key);
    if (pid) await shellKill(pid).catch(() => {});
  }
}

/**
 * Reports Rift's workspaces and displays whenever they change.
 *
 * Keeps retrying while Rift is not running, so the bar picks it up whenever
 * it starts.
 */
export function watchRift(onChange: (state: RiftState) => void): void {
  let displays: RiftDisplay[] = [];
  let workspaces: RiftWorkspace[] = [];
  let needDisplays = true;
  let running = false;
  let dirty = false;
  const self = getCurrentWindow().label;
  let subscriber: { pid: number; rift: string } | undefined;

  const forgetSubscriber = () => {
    subscriber = undefined;
    localStorage.removeItem(SUBSCRIBER_KEY + self);
  };

  const query = async <T>(target: string): Promise<T> => {
    countSpawn();
    const result = await shellExec(RIFT_CLI, ["query", target]);
    if (result.code !== 0) throw new Error(result.stderr);
    return JSON.parse(result.stdout);
  };

  // A burst of events (a workspace switch sends several) costs at most one
  // query in flight plus one after it, instead of one per event.
  const refresh = async (): Promise<boolean> => {
    if (running) {
      dirty = true;
      return true;
    }
    running = true;
    try {
      do {
        dirty = false;
        if (needDisplays) {
          displays = await query("displays");
          needDisplays = false;
        }
        workspaces = await query("workspaces");
        onChange({ workspaces, displays });
      } while (dirty);
      return true;
    } catch {
      return false;
    } finally {
      running = false;
    }
  };

  const handle = (event: RiftEvent) => {
    if (!REFRESH_ON.has(event.type)) return;
    if (event.type === "config_changed") needDisplays = true;
    const uuid = event.display_uuid;
    if (uuid && !displays.some((display) => display.uuid === uuid)) needDisplays = true;

    // The switch itself is in the event, so the bar shows it before the
    // query confirms it.
    if (event.type === "workspace_changed" && event.workspace_name) {
      const display =
        uuid ?? workspaces.find((workspace) => workspace.name === event.workspace_name)?.display_uuid;
      workspaces = workspaces.map((workspace) =>
        workspace.display_uuid === display
          ? { ...workspace, is_active: workspace.name === event.workspace_name }
          : workspace,
      );
      onChange({ workspaces, displays });
    }
    void refresh();
  };

  const connect = async () => {
    needDisplays = true;
    const rift = await riftPid();
    if (!(await refresh())) {
      setTimeout(connect, RETRY_MS);
      return;
    }

    let buffered = "";
    countSpawn();
    const pid = await shellSpawn(RIFT_CLI, ["subscribe", "mach", "*"], {
      onStdout: (data) => {
        // One JSON object per line, but output may arrive split or batched,
        // and Zebar may strip the newline from each line it forwards.
        const lines = (buffered + data).split("\n");
        buffered = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            handle(JSON.parse(line));
          } catch {
            // A malformed line only skips that event.
          }
        }
        try {
          if (buffered.trim()) handle(JSON.parse(buffered));
          buffered = "";
        } catch {
          // Not a whole object yet.
        }
      },
      onExit: () => {
        forgetSubscriber();
        setTimeout(connect, RETRY_MS);
      },
    });
    subscriber = { pid, rift };
    localStorage.setItem(SUBSCRIBER_KEY + self, String(pid));
  };

  // The subscriber outlives the Rift it subscribed to and then hears nothing,
  // so a restarted Rift is only noticed by its pid changing.
  const watchdog = async () => {
    await killOrphanedSubscribers().catch(() => {});
    const current = subscriber;
    if (!current) return;
    const rift = await riftPid();
    if (subscriber !== current || rift === current.rift) return;
    forgetSubscriber();
    await shellKill(current.pid).catch(() => {});
    void connect();
  };

  void connect();
  setInterval(watchdog, WATCHDOG_MS);
}
