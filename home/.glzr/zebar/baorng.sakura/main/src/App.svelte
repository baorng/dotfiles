<script lang="ts">
  import { currentMonitor, getCurrentWindow } from "@tauri-apps/api/window";
  import { onMount } from "svelte";
  import type { WeatherOutput } from "zebar";
  import CenterWidgets from "./lib/CenterWidgets.svelte";
  import { markPainted } from "./lib/perf";
  import { type SystemStats as Stats, watchSystemStats, watchWeather } from "./lib/providers";
  import { watchRift } from "./lib/rift";
  import SystemStats from "./lib/SystemStats.svelte";
  import {
    type MonitorLike,
    type RiftState,
    type WindowChip,
    type WorkspaceDot,
    riftWindowRow,
    riftWorkspaceDots,
    toLogicalMonitor,
  } from "./lib/view-model";
  import { readCachedWeather, writeCachedWeather } from "./lib/weather-cache";
  import WorkspaceList from "./lib/WorkspaceList.svelte";

  let stats = $state.raw<Stats>({});
  let weather = $state.raw<WeatherOutput | undefined>(readCachedWeather() ?? undefined);
  let clock = $state(formatClock(new Date()));
  let nativeMonitor = $state.raw<MonitorLike>();
  let workspaces = $state.raw<WorkspaceDot[]>();
  let windows = $state.raw<WindowChip[]>([]);

  // "Fri 27 Nov 16:51", in the system's locale.
  function formatClock(now: Date): string {
    const part = (options: Intl.DateTimeFormatOptions) => now.toLocaleString(undefined, options);
    return `${part({ weekday: "short" })} ${now.getDate()} ${part({ month: "short" })} ${part({
      hour: "numeric",
      minute: "2-digit",
    })}`;
  }

  onMount(() => {
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const updateTheme = () => document.body.classList.toggle("light", !mediaQuery.matches);
    updateTheme();
    mediaQuery.addEventListener("change", updateTheme);

    // Ticks on each minute boundary rather than polling.
    let clockTimer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const now = new Date();
      clock = formatClock(now);
      clockTimer = setTimeout(tick, 60_000 - (now.getTime() % 60_000) + 50);
    };
    tick();

    let rift: RiftState | undefined;
    let shown = "";
    // Many Rift updates change nothing this bar shows (another display, a
    // window title), so only real differences reach the page.
    const render = () => {
      if (!rift) return;
      const nextWorkspaces = riftWorkspaceDots(rift, nativeMonitor);
      const nextWindows = riftWindowRow(rift, nativeMonitor);
      const signature = JSON.stringify([nextWorkspaces, nextWindows]);
      if (signature === shown) return;
      shown = signature;
      workspaces = nextWorkspaces;
      windows = nextWindows;
      markPainted(nextWorkspaces.find((workspace) => workspace.focused)?.name);
    };

    const updateNativeMonitor = async () => {
      try {
        nativeMonitor = toLogicalMonitor(await currentMonitor());
        render();
      } catch (error) {
        console.error("Failed to read Zebar monitor:", error);
      }
    };
    void updateNativeMonitor();
    const tauriWindow = getCurrentWindow();
    const unlistenMoved = tauriWindow.onMoved(updateNativeMonitor);
    const unlistenResized = tauriWindow.onResized(updateNativeMonitor);

    watchRift((state) => {
      rift = state;
      render();
    });
    watchSystemStats((next) => (stats = next));
    watchWeather((next) => {
      weather = next;
      writeCachedWeather(next);
    });

    return () => {
      clearTimeout(clockTimer);
      mediaQuery.removeEventListener("change", updateTheme);
      void unlistenMoved.then((unlisten) => unlisten());
      void unlistenResized.then((unlisten) => unlisten());
    };
  });
</script>

<div class="app">
  <div class="bar-row fill-flow direction-horizontal relative-x pad-5 spacing-10">
    {#if workspaces}
      <WorkspaceList {workspaces} {windows} />
    {:else}
      <div class="flex-fill anchor-centre-left"></div>
    {/if}

    <CenterWidgets {nativeMonitor} {weather} {clock} />
    <SystemStats {...stats} />
  </div>
</div>
