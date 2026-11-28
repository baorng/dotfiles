<script lang="ts">
  import type { WeatherOutput } from "zebar";
  import SystemIcon from "./icons/SystemIcon.svelte";
  import WeatherIcon from "./icons/WeatherIcon.svelte";
  import {
    getNotchCssVariables,
    getWeatherName,
    type MonitorLike,
  } from "./view-model";

  let {
    clock,
    nativeMonitor,
    weather,
  }: {
    clock: string;
    nativeMonitor?: MonitorLike;
    weather?: WeatherOutput;
  } = $props();

  let notchStyle = $derived(getNotchCssVariables(nativeMonitor));
</script>

<div class="centre-split" style={notchStyle}>
  {#if weather}
    <div class="center-widget split-left-widget group-container anchor-centre extra-padding">
      <WeatherIcon status={weather.status} />
      <p class="pad-5-lr">{getWeatherName(weather.status)}</p>
    </div>
  {/if}

  <div class="center-widget split-right-widget group-container anchor-centre extra-padding">
    <SystemIcon name="clock" />
    <p class="pad-5-lr">{clock}</p>
  </div>
</div>
