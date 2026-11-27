<script lang="ts">
  import type { WindowChip, WorkspaceDot } from "./view-model";
  import WindowRow from "./WindowRow.svelte";

  let { workspaces, windows }: { workspaces: WorkspaceDot[]; windows: WindowChip[] } = $props();
</script>

<div class="flex-fill anchor-centre-left spacing-10">
  <div class="fill-flow spacing-5 group-container">
    {#each workspaces as workspace (workspace.name)}
      <div
        class={`anchor-centre workspace-container ${
          workspace.focused ? "workspace-active" : ""
        }`}
      >
        <p>•</p>
      </div>
    {/each}
  </div>
  {#if windows.length > 0}
    <WindowRow {windows} />
  {/if}
</div>
