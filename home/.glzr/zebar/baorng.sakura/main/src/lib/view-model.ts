import type { WeatherStatus } from "zebar";
import { SCREEN_SAFE_AREAS } from "../screen-safe-areas";

const NOTCHED_MACBOOK_MONITOR_NAMES = /built.?in|color lcd|liquid retina|retina|macbook/i;
const NOTCHED_MACBOOK_ASPECT_MIN = 1.52;
const NOTCHED_MACBOOK_ASPECT_MAX = 1.56;
const NOTCHED_MACBOOK_MIN_WIDTH = 1300;
const NOTCHED_MACBOOK_MAX_WIDTH = 3600;
const NOTCH_MARGIN = 6;

type Rect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

type ScreenSafeArea = {
  name: string;
  frame: Rect;
  auxiliaryTopLeftArea: Rect | null;
  auxiliaryTopRightArea: Rect | null;
};

export type MonitorLike = {
  name?: string | null;
  deviceName?: string | null;
  scaleFactor?: number | null;
  x?: number | null;
  position?: { x?: number | null } | null;
  width?: number | null;
  height?: number | null;
  size?: {
    width?: number | null;
    height?: number | null;
  } | null;
};

const WEATHER_MAP_NAME: Record<WeatherStatus, string> = {
  cloudy_day: "Cloudy Day",
  cloudy_night: "Cloudy Night",
  heavy_rain_day: "Rainy Day",
  heavy_rain_night: "Rainy Night",
  light_rain_day: "Slightly Rainy Day",
  light_rain_night: "Slightly Rainy Night",
  snow_day: "Snowy Day",
  snow_night: "Snowy Night",
  thunder_day: "Stormy Day",
  thunder_night: "Stormy Night",
  clear_day: "Clear Day",
  clear_night: "Clear Night",
};

export type WorkspaceDot = {
  name: string;
  focused: boolean;
};

export type RiftWindow = {
  id: { pid: number; idx: number };
  app_name: string;
  bundle_id?: string | null;
  is_focused: boolean;
  layout_position?: { column: number; row: number } | null;
};

export type RiftWorkspace = {
  name: string;
  is_active: boolean;
  window_count: number;
  display_uuid?: string | null;
  layout_mode?: string | null;
  windows?: RiftWindow[];
};

export type WindowChip = {
  key: string;
  name: string;
  bundleId: string | undefined;
  focused: boolean;
};

export type RiftDisplay = {
  uuid: string;
  name?: string | null;
  frame: { origin: { x: number }; size: { width: number } };
};

export type RiftState = {
  workspaces: RiftWorkspace[];
  displays: RiftDisplay[];
};

// Rift keeps every configured workspace alive, so empty hidden ones are
// dropped. Each bar shows its own monitor's
// workspaces, or all of them when the monitor cannot be matched to a display.
export function riftWorkspaceDots(
  state: RiftState,
  monitor: MonitorLike | undefined,
): WorkspaceDot[] {
  const display = findRiftDisplay(state.displays, monitor);

  return state.workspaces
    .filter((workspace) => !display || workspace.display_uuid === display.uuid)
    .filter((workspace) => workspace.is_active || workspace.window_count > 0)
    .map((workspace) => ({ name: workspace.name, focused: workspace.is_active }));
}

// A scrolling workspace keeps some windows off-screen, so its bar lists them
// all, left to right. Other layouts already show every window.
export function riftWindowRow(state: RiftState, monitor: MonitorLike | undefined): WindowChip[] {
  const display = findRiftDisplay(state.displays, monitor);
  const workspace = state.workspaces.find(
    (workspace) => workspace.is_active && workspace.display_uuid === display?.uuid,
  );
  if (!display || workspace?.layout_mode !== "scrolling") return [];

  const position = (window: RiftWindow) => window.layout_position ?? { column: 0, row: 0 };

  return [...(workspace.windows ?? [])]
    .sort(
      (a, b) => position(a).column - position(b).column || position(a).row - position(b).row,
    )
    .map((window) => ({
      key: `${window.id.pid}:${window.id.idx}`,
      name: window.app_name,
      bundleId: window.bundle_id ?? undefined,
      focused: window.is_focused,
    }));
}

// Tauri does not always report the display's real name, so fall back to its
// horizontal position and width, which both sides report in logical points.
function findRiftDisplay(
  displays: RiftDisplay[],
  monitor: MonitorLike | undefined,
): RiftDisplay | undefined {
  if (!monitor) return undefined;

  return (
    displays.find((display) => display.name === monitor.name) ??
    displays.find(
      (display) =>
        display.frame.origin.x === monitor.x && display.frame.size.width === monitor.width,
    )
  );
}

export function formatBatteryCharge(chargePercent: number): string {
  return Math.round(chargePercent).toString();
}

export function batteryFillWidth(chargePercent: number): number {
  const clampedCharge = Math.min(100, Math.max(0, chargePercent));
  return 13 * (clampedCharge / 100);
}

export function getWeatherName(weatherStatus: WeatherStatus): string {
  return WEATHER_MAP_NAME[weatherStatus];
}

export function toLogicalMonitor(monitor: MonitorLike | null | undefined): MonitorLike | undefined {
  if (!monitor) return undefined;

  const scaleFactor = Number(monitor.scaleFactor ?? 1);
  const divisor = Number.isFinite(scaleFactor) && scaleFactor > 0 ? scaleFactor : 1;

  return {
    name: monitor.name,
    deviceName: monitor.deviceName,
    x: Number(monitor.x ?? monitor.position?.x) / divisor,
    width: getMonitorWidth(monitor) / divisor,
    height: getMonitorHeight(monitor) / divisor,
  };
}

export function getNotchCssVariables(monitor: MonitorLike | undefined): string | undefined {
  const bounds = getNotchBounds(monitor);
  if (!bounds) return undefined;

  return `--notch-left: ${bounds.left}px; --notch-right: ${bounds.right}px; --notch-margin: ${NOTCH_MARGIN}px;`;
}

export function shouldDodgeNotch(monitor: MonitorLike | undefined): boolean {
  return getNotchBounds(monitor) !== null;
}

function getNotchBounds(monitor: MonitorLike | undefined): { left: number; right: number } | null {
  const screen = getMatchingScreenSafeArea(monitor);
  if (!screen?.auxiliaryTopLeftArea || !screen.auxiliaryTopRightArea) {
    return null;
  }

  const left =
    screen.auxiliaryTopLeftArea.x + screen.auxiliaryTopLeftArea.width - screen.frame.x;
  const right = screen.auxiliaryTopRightArea.x - screen.frame.x;
  if (right <= left) return null;

  return { left, right };
}

function getMatchingScreenSafeArea(
  monitor: MonitorLike | undefined,
): ScreenSafeArea | undefined {
  if (!monitor || !shouldCheckForNotch(monitor)) return undefined;

  const monitorName = getMonitorName(monitor);
  const width = getMonitorWidth(monitor);
  const height = getMonitorHeight(monitor);

  return SCREEN_SAFE_AREAS.find((screen) => {
    const nameMatches = screen.name === monitorName;
    const sizeMatches = screen.frame.width === width && screen.frame.height === height;
    return nameMatches || sizeMatches;
  }) as ScreenSafeArea | undefined;
}

function shouldCheckForNotch(monitor: MonitorLike): boolean {
  if (NOTCHED_MACBOOK_MONITOR_NAMES.test(getMonitorName(monitor))) return true;

  const width = getMonitorWidth(monitor);
  const height = getMonitorHeight(monitor);
  if (!Number.isFinite(width) || !Number.isFinite(height) || height === 0) {
    return false;
  }

  const aspectRatio = width / height;
  return (
    width >= NOTCHED_MACBOOK_MIN_WIDTH &&
    width <= NOTCHED_MACBOOK_MAX_WIDTH &&
    aspectRatio >= NOTCHED_MACBOOK_ASPECT_MIN &&
    aspectRatio <= NOTCHED_MACBOOK_ASPECT_MAX
  );
}

function getMonitorName(monitor: MonitorLike): string {
  return String(monitor.name ?? monitor.deviceName ?? "");
}

function getMonitorWidth(monitor: MonitorLike): number {
  return Number(monitor.width ?? monitor.size?.width);
}

function getMonitorHeight(monitor: MonitorLike): number {
  return Number(monitor.height ?? monitor.size?.height);
}
