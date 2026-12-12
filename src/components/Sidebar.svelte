<script lang="ts">
  import {
    Activity,
    Disc3,
    Image as ImageIcon,
    Library,
    ListMusic,
    Moon,
    Music2,
    Radio,
    Sun,
    Upload,
  } from 'lucide-svelte'
  import { player } from '../lib/stores/player.svelte'
  import { router } from '../lib/stores/router.svelte'
  import { theme } from '../lib/stores/theme.svelte'
  import type { RouteId } from '../lib/types'

  const navItems: Array<{ id: RouteId; label: string; shortLabel: string }> = [
    { id: 'now-playing', label: '正在播放', shortLabel: '播放' },
    { id: 'library', label: '音乐曲库', shortLabel: '曲库' },
    { id: 'playlists', label: '歌单', shortLabel: '歌单' },
    { id: 'cd', label: 'CD 光驱', shortLabel: 'CD' },
    { id: 'upload', label: '上传音乐', shortLabel: '上传' },
    { id: 'backgrounds', label: '氛围背景', shortLabel: '背景' },
    { id: 'system', label: '系统状态', shortLabel: '系统' },
  ]

  let wsLabel = $derived(
    player.wsStatus === 'connected'
      ? '已连接服务'
      : player.wsStatus === 'connecting'
        ? '连接中...'
        : '连接已断开',
  )
</script>

<aside class="sidebar glass-panel">
  <div class="brand">
    <div class="brand-logo">
      <Music2 size={20} strokeWidth={2.2} />
    </div>
    <div>
      <div class="brand-title">Music Center</div>
      <div class="brand-sub">高解析音乐中心</div>
    </div>
  </div>

  <nav class="nav-list" aria-label="主导航">
    {#each navItems as item (item.id)}
      <button
        type="button"
        class="nav-item"
        class:active={router.current === item.id}
        onclick={() => router.navigate(item.id)}
      >
        <span class="nav-icon">
          {#if item.id === 'now-playing'}
            <Radio size={18} />
          {:else if item.id === 'library'}
            <Library size={18} />
          {:else if item.id === 'playlists'}
            <ListMusic size={18} />
          {:else if item.id === 'cd'}
            <Disc3 size={18} />
          {:else if item.id === 'upload'}
            <Upload size={18} />
          {:else if item.id === 'backgrounds'}
            <ImageIcon size={18} />
          {:else}
            <Activity size={18} />
          {/if}
        </span>
        <span class="nav-label">{item.label}</span>
        {#if item.id === 'cd' && player.cdStatus.hasAudio}
          <span class="cd-dot" title="已检测到音频 CD"></span>
        {/if}
      </button>
    {/each}
  </nav>

  <div class="sidebar-footer">
    <button
      type="button"
      class="ws-pill"
      onclick={() => player.reconnect()}
      title="点击重新连接播放服务"
    >
      <span
        class="status-dot"
        class:ok={player.wsStatus === 'connected'}
        class:warn={player.wsStatus === 'connecting'}
      ></span>
      <span>{wsLabel}</span>
    </button>
    <button
      type="button"
      class="theme-toggle-btn"
      onclick={() => theme.toggleDarkMode()}
      title={theme.isDark ? '切换到浅色主题' : '切换到深色主题'}
      aria-label="切换明暗主题"
    >
      {#if theme.isDark}
        <Sun size={16} />
      {:else}
        <Moon size={16} />
      {/if}
    </button>
  </div>
</aside>

<nav class="mobile-nav glass-panel" aria-label="移动端导航">
  {#each navItems as item (item.id)}
    <button
      type="button"
      class="mobile-nav-item"
      class:active={router.current === item.id}
      onclick={() => router.navigate(item.id)}
    >
      {#if item.id === 'now-playing'}
        <Radio size={18} />
      {:else if item.id === 'library'}
        <Library size={18} />
      {:else if item.id === 'playlists'}
        <ListMusic size={18} />
      {:else if item.id === 'cd'}
        <Disc3 size={18} />
      {:else if item.id === 'upload'}
        <Upload size={18} />
      {:else if item.id === 'backgrounds'}
        <ImageIcon size={18} />
      {:else}
        <Activity size={18} />
      {/if}
      <span>{item.shortLabel}</span>
    </button>
  {/each}
</nav>

<style>
  .sidebar {
    width: var(--sidebar-width);
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
    padding: 20px 14px;
    border-radius: var(--radius-lg);
    margin: 14px 0 14px 14px;
    z-index: 2;
  }

  .brand {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 4px 8px 20px;
  }

  .brand-logo {
    width: 38px;
    height: 38px;
    border-radius: 12px;
    background: linear-gradient(135deg, #4f46e5, #7c3aed);
    color: #ffffff;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 6px 16px rgba(79, 70, 229, 0.3);
  }

  .brand-title {
    font-size: 16px;
    font-weight: 700;
    letter-spacing: -0.02em;
    color: var(--text-primary);
  }

  .brand-sub {
    font-size: 11px;
    color: var(--text-muted);
    margin-top: 2px;
  }

  .nav-list {
    display: flex;
    flex-direction: column;
    gap: 4px;
    flex: 1;
  }

  .nav-item {
    display: flex;
    align-items: center;
    gap: 11px;
    padding: 10px 12px;
    border-radius: 12px;
    font-size: 14px;
    font-weight: 500;
    color: var(--text-secondary);
    transition:
      background 0.16s ease,
      color 0.16s ease;
    text-align: left;
  }

  .nav-item:hover {
    background: var(--surface-hover);
    color: var(--text-primary);
  }

  .nav-item.active {
    background: var(--accent-soft);
    color: var(--accent);
    font-weight: 600;
  }

  .nav-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .nav-label {
    flex: 1;
  }

  .cd-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--success);
    box-shadow: 0 0 0 3px var(--success-soft);
  }

  .sidebar-footer {
    padding-top: 12px;
    border-top: 1px solid var(--border-subtle);
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .ws-pill {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 10px;
    border-radius: 10px;
    font-size: 12px;
    color: var(--text-secondary);
    background: var(--surface-subtle);
    border: 1px solid var(--border-subtle);
    transition: background 0.16s ease;
  }

  .ws-pill:hover {
    background: var(--surface-input-focus);
  }

  .theme-toggle-btn {
    width: 34px;
    height: 34px;
    border-radius: 10px;
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--text-secondary);
    background: var(--surface-subtle);
    border: 1px solid var(--border-subtle);
    transition:
      background 0.16s ease,
      color 0.16s ease;
  }

  .theme-toggle-btn:hover {
    background: var(--surface-input-focus);
    color: var(--accent);
  }

  .status-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--danger);
    flex-shrink: 0;
  }

  .status-dot.ok {
    background: var(--success);
  }

  .status-dot.warn {
    background: var(--warning);
  }

  .mobile-nav {
    display: none;
  }

  @media (max-width: 860px) {
    .sidebar {
      display: none;
    }

    .mobile-nav {
      display: grid;
      grid-template-columns: repeat(7, 1fr);
      position: fixed;
      left: 10px;
      right: 10px;
      bottom: 8px;
      padding: 6px 4px;
      border-radius: 16px;
      z-index: 30;
    }

    .mobile-nav-item {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 3px;
      padding: 6px 2px;
      border-radius: 10px;
      font-size: 11px;
      color: var(--text-secondary);
    }

    .mobile-nav-item.active {
      color: var(--accent);
      background: var(--accent-soft);
      font-weight: 600;
    }
  }
</style>
