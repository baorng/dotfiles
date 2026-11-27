<script lang="ts">
  import type { WindowChip, WorkspaceDot } from "./view-model";
  import WindowRow from "./WindowRow.svelte";

  let { workspaces, windows }: { workspaces: WorkspaceDot[]; windows: WindowChip[] } = $props();
</script>

<div class="flex-fill anchor-centre-left spacing-10">
  <!-- Hovering the group swaps every dot for its workspace's name. -->
  <div class="fill-flow spacing-5 group-container workspace-group">
    {#each workspaces as workspace (workspace.name)}
      <div
        class={`anchor-centre workspace-container ${
          workspace.focused ? "workspace-active" : ""
        }`}
      >
        <p class="workspace-dot">•</p>
        <p class="workspace-name">{workspace.name}</p>
      </div>
    {/each}
  </div>
  {#if windows.length > 0}
    <WindowRow {windows} />
  {/if}
</div>
