import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

// Talks to Zebar's backend directly. The `zebar` package does the same over
// these commands, but bundles zod, luxon and a GlazeWM client to do it, and
// logs every payload. Matches Zebar 3.3; its types are still used.

export type ShellResult = { code: number | null; stdout: string; stderr: string };

export function shellExec(program: string, args: string[]): Promise<ShellResult> {
  return invoke("shell_exec", { program, args, options: {} });
}

type ShellEvent =
  | { type: "stdout" | "stderr"; data: string }
  | { type: "error"; data: string }
  | { type: "terminated"; data: unknown };

type ShellProcess = { onStdout?: (data: string) => void; onExit?: () => void };
const processes = new Map<number, ShellProcess>();
let shellListener: Promise<unknown> | undefined;

/** Starts a long-running process and returns its pid. */
export async function shellSpawn(
  program: string,
  args: string[],
  handlers: ShellProcess,
): Promise<number> {
  shellListener ??= listen<{ pid: number; event: ShellEvent }>("shell-emit", ({ payload }) => {
    const process = processes.get(payload.pid);
    if (payload.event.type === "stdout") process?.onStdout?.(payload.event.data);
    else if (payload.event.type === "terminated") {
      processes.delete(payload.pid);
      process?.onExit?.();
    }
  });
  await shellListener;
  const pid = await invoke<number>("shell_spawn", { program, args, options: {} });
  processes.set(pid, handlers);
  return pid;
}

/**
 * Kills a process started by any of Zebar's windows. Zebar reports nothing
 * for a process it kills, so `onExit` does not run.
 */
export function shellKill(pid: number): Promise<void> {
  processes.delete(pid);
  return invoke("shell_kill", { pid });
}

type ProviderResult<T> = { configHash: string; result: { output: T } | { error: string } };
const providers = new Map<string, (output: unknown) => void>();
let providerListener: Promise<unknown> | undefined;

/**
 * Streams a system provider's output. `config` must be complete: the backend
 * applies no defaults.
 */
export async function listenProvider<T>(
  config: { type: string } & Record<string, unknown>,
  onOutput: (output: T) => void,
): Promise<void> {
  // Zebar keys providers by this exact serialisation.
  const configHash = JSON.stringify([config], (_, value) =>
    typeof value === "object" ? value : String(value),
  );
  providers.set(configHash, onOutput as (output: unknown) => void);
  providerListener ??= listen<ProviderResult<unknown>>("provider-emit", ({ payload }) => {
    if ("output" in payload.result) providers.get(payload.configHash)?.(payload.result.output);
  });
  await providerListener;
  await invoke("listen_provider", { configHash, config });
}
