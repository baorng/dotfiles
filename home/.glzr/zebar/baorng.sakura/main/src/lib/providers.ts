import type { AudioOutput, BatteryOutput, CpuOutput, MemoryOutput, WeatherOutput } from "zebar";
import { listenProvider } from "./zebar";

export type SystemStats = {
  audio?: AudioOutput;
  battery?: BatteryOutput;
  cpu?: CpuOutput;
  memory?: MemoryOutput;
};

/**
 * Streams Zebar's system providers. Each reading only reaches `onChange` when
 * a number the bar shows has moved, so idle polling repaints nothing.
 */
export function watchSystemStats(onChange: (stats: SystemStats) => void): void {
  const stats: SystemStats = {};
  const shown: Record<string, string> = {};

  const watch = <K extends keyof SystemStats>(
    key: K,
    config: { type: K; refreshInterval?: number },
    visible: (output: NonNullable<SystemStats[K]>) => unknown[],
  ) =>
    listenProvider<NonNullable<SystemStats[K]>>(config, (output) => {
      const signature = JSON.stringify(visible(output));
      if (shown[key] === signature) return;
      shown[key] = signature;
      stats[key] = output;
      onChange({ ...stats });
    });

  void watch("audio", { type: "audio" }, (audio) => [
    audio.defaultPlaybackDevice?.volume,
    audio.defaultPlaybackDevice?.isMuted,
  ]);
  void watch("cpu", { type: "cpu", refreshInterval: 5000 }, (cpu) => [Math.round(cpu.usage)]);
  void watch("memory", { type: "memory", refreshInterval: 5000 }, (memory) => [
    Math.round(memory.usage),
  ]);
  // Frequent enough that plugging in shows up promptly; repaints only on change.
  void watch("battery", { type: "battery", refreshInterval: 10_000 }, (battery) => [
    Math.round(battery.chargePercent),
    battery.state,
  ]);
}

/** Streams the weather; Zebar finds the location by IP and refreshes hourly. */
export function watchWeather(onChange: (weather: WeatherOutput) => void): void {
  void listenProvider<WeatherOutput>({ type: "weather", refreshInterval: 3_600_000 }, onChange);
}
