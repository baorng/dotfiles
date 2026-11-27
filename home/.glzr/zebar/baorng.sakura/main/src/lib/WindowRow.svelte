<script lang="ts">
  import { loadAppIcon } from "./app-icons";
  import type { WindowChip } from "./view-model";

  let { windows }: { windows: WindowChip[] } = $props();
  let icons = $state<Record<string, string>>({});

  $effect(() => {
    for (const { bundleId } of windows) {
      if (!bundleId || icons[bundleId]) continue;
      void loadAppIcon(bundleId).then((icon) => {
        if (icon) icons[bundleId] = icon;
      });
    }
  });
</script>

<div class="fill-flow spacing-5 group-container window-row">
  {#each windows as window (window.key)}
    {@const icon = window.bundleId && icons[window.bundleId]}
    <div
      class="anchor-centre window-chip"
      class:window-focused={window.focused}
      title={window.name}
    >
      {#if icon}
        <img src={icon} alt={window.name} />
      {:else}
        <p>{window.name}</p>
      {/if}
    </div>
  {/each}
</div>
