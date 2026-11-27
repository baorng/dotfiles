<script lang="ts">
  import type { BatteryOutput } from "zebar";

  let { chargePercent, state }: Pick<BatteryOutput, "chargePercent" | "state"> = $props();

  // Zebar's battery library calls "plugged in, but held below full" (charge
  // limit, optimised charging) `unknown`, so anything but discharging means
  // the Mac is on power, as the macOS menu bar shows it.
  let power = $derived(
    state === "charging" ? "charging" : state === "discharging" ? "battery" : "plugged",
  );
  let fill = $derived((19 * Math.min(100, Math.max(0, chargePercent))) / 100);
  let low = $derived(power === "battery" && chargePercent < 20);
</script>

<!-- The macOS menu bar battery shape, in the bar's single-colour icon style. -->
<svg class="battery-icon" class:battery-low={low} viewBox="0 0 27 13" width="22" height="20">
  <rect class="battery-shell" x="0.75" y="0.75" width="22.5" height="11.5" rx="3.5" />
  <path class="battery-nub" d="M24.5 4.25h0.5a1.25 1.25 0 0 1 1.25 1.25v2a1.25 1.25 0 0 1-1.25 1.25h-0.5Z" />
  <rect class="battery-level" x="2.5" y="2.5" width={fill} height="8" rx="1.75" />
  {#if power === "charging"}
    <path class="battery-badge" d="M13.2 1.2 8.4 7.3h3.4l-1 4.5 4.8-6.1h-3.4Z" />
  {:else if power === "plugged"}
    <path
      class="battery-badge"
      d="M10 2.6v1.8H9v2.2a3 3 0 0 0 2.2 2.9v0.9h1.6V9.5A3 3 0 0 0 15 6.6V4.4h-1V2.6h-1.2v1.8h-1.6V2.6Z"
    />
  {/if}
</svg>
