<script lang="ts">
  import {
    Activity,
    Cpu,
    HardDrive,
    Radio,
    RefreshCw,
    Server,
  } from 'lucide-svelte'
  import { onMount } from 'svelte'
  import { formatBytes, formatUptime } from '../lib/format'
  import { library } from '../lib/stores/library.svelte'
  import { player } from '../lib/stores/player.svelte'
  import { system } from '../lib/stores/system.svelte'

  onMount(() => {
    void system.load()
  })

  let usedBytes = $derived.by(() => {
    if (!system.info) return 0
    return Math.max(0, system.info.storage.total - system.info.storage.free)
  })

  let usedPercent = $derived.by(() => {
    if (!system.info || system.info.storage.total <= 0) return 0
    return Math.min(100, Math.round((usedBytes / system.info.storage.total) * 100))
  })
</script>

<div class="system-view">
  <div class="page-header">
    <div>
      <h1 class="page-title">系统状态</h1>
      <p class="page-subtitle">服务端健康检查、运行环境、磁盘空间与实时通信状态</p>
    </div>

    <div class="header-actions">
      <button
        type="button"
        class="btn btn-secondary"
        onclick={() => player.syncState()}
      >
        <Radio size={15} />
        <span>同步播控状态</span>
      </button>
      <button
        type="button"
        class="btn btn-primary"
        disabled={system.loading}
        onclick={() => system.load()}
      >
        <RefreshCw size={15} class={system.loading ? 'spin' : ''} />
        <span>刷新状态</span>
      </button>
    </div>
  </div>

  <div class="system-scroll">
    <div class="cards-grid">
    <div class="stat-card glass-card">
      <div class="stat-head">
        <span class="stat-icon ok"><Activity size={18} /></span>
        <span class="stat-title">服务健康</span>
      </div>
      <div class="stat-value">
        {#if system.health?.status === 'ok'}
          <span class="badge badge-success">运行正常 (OK)</span>
        {:else}
          <span class="badge badge-warning">检测中 / 离线</span>
        {/if}
      </div>
      <div class="stat-sub">
        已持续运行：{system.health ? formatUptime(system.health.uptime) : '--'}
      </div>
    </div>

    <div class="stat-card glass-card">
      <div class="stat-head">
        <span class="stat-icon"><Server size={18} /></span>
        <span class="stat-title">服务端版本</span>
      </div>
      <div class="stat-value">
        {system.info ? `${system.info.package.name} v${system.info.package.version}` : '--'}
      </div>
      <div class="stat-sub">
        曲库总量：{library.tracks.length} 首歌曲
      </div>
    </div>

    <div class="stat-card glass-card">
      <div class="stat-head">
        <span class="stat-icon"><Cpu size={18} /></span>
        <span class="stat-title">运行平台</span>
      </div>
      <div class="stat-value">
        {system.info ? `${system.info.os.platform} / ${system.info.os.arch}` : '--'}
      </div>
      <div class="stat-sub">
        WebSocket：{player.wsStatus === 'connected' ? '已连接' : player.wsStatus === 'connecting' ? '连接中' : '已断开'}
      </div>
    </div>
  </div>

  <div class="storage-card glass-card">
    <div class="storage-header">
      <div class="storage-title">
        <HardDrive size={18} />
        <span>存储目录空间</span>
      </div>
      {#if system.info}
        <span class="badge badge-accent">已使用 {usedPercent}%</span>
      {/if}
    </div>

    {#if system.info}
      <div class="progress-track">
        <div
          class="progress-fill"
          class:warn={usedPercent >= 85}
          style="width: {usedPercent}%"
        ></div>
      </div>

      <div class="storage-metrics">
        <div>
          <span class="metric-label">已用空间</span>
          <strong>{formatBytes(usedBytes)}</strong>
        </div>
        <div>
          <span class="metric-label">剩余可用</span>
          <strong>{formatBytes(system.info.storage.free)}</strong>
        </div>
        <div>
          <span class="metric-label">文件系统总容量</span>
          <strong>{formatBytes(system.info.storage.total)}</strong>
        </div>
      </div>
    {:else}
      <p class="storage-empty">暂未获取到存储空间信息。</p>
    {/if}
  </div>
  </div>
</div>

<style>
  .system-view {
    flex: 1;
    height: 100%;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .system-scroll {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding-right: 4px;
  }

  .header-actions {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }

  .cards-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 14px;
  }

  .stat-card {
    padding: 20px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .stat-head {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .stat-icon {
    width: 34px;
    height: 34px;
    border-radius: 10px;
    background: var(--accent-soft);
    color: var(--accent);
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .stat-icon.ok {
    background: var(--success-soft);
    color: var(--success);
  }

  .stat-title {
    font-size: 13px;
    font-weight: 600;
    color: var(--text-secondary);
  }

  .stat-value {
    font-size: 18px;
    font-weight: 700;
    color: var(--text-primary);
  }

  .stat-sub {
    font-size: 12px;
    color: var(--text-muted);
  }

  .storage-card {
    padding: 22px;
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .storage-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .storage-title {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 15px;
    font-weight: 600;
  }

  .progress-track {
    width: 100%;
    height: 12px;
    border-radius: 999px;
    background: rgba(15, 23, 42, 0.08);
    overflow: hidden;
  }

  .progress-fill {
    height: 100%;
    border-radius: 999px;
    background: linear-gradient(90deg, #4f46e5, #818cf8);
    transition: width 0.35s ease;
  }

  .progress-fill.warn {
    background: linear-gradient(90deg, #d97706, #ef4444);
  }

  .storage-metrics {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 14px;
  }

  .storage-metrics > div {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .metric-label {
    font-size: 12px;
    color: var(--text-muted);
  }

  .storage-metrics strong {
    font-size: 16px;
    color: var(--text-primary);
  }

  .storage-empty {
    margin: 0;
    font-size: 13px;
    color: var(--text-muted);
  }

  @media (max-width: 980px) {
    .system-view {
      height: auto;
    }

    .system-scroll {
      overflow: visible;
      padding-right: 0;
    }
  }

  @media (max-width: 820px) {
    .cards-grid,
    .storage-metrics {
      grid-template-columns: 1fr;
    }
  }
</style>
