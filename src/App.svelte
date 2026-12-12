<script lang="ts">
  import { onDestroy, onMount } from 'svelte'
  import Backdrop from './components/Backdrop.svelte'
  import PlayerBar from './components/PlayerBar.svelte'
  import QueueDrawer from './components/QueueDrawer.svelte'
  import Sidebar from './components/Sidebar.svelte'
  import ToastContainer from './components/ToastContainer.svelte'
  import { background } from './lib/stores/background.svelte'
  import { library } from './lib/stores/library.svelte'
  import { player } from './lib/stores/player.svelte'
  import { playlists } from './lib/stores/playlist.svelte'
  import { router } from './lib/stores/router.svelte'
  import BackgroundsView from './views/BackgroundsView.svelte'
  import CdView from './views/CdView.svelte'
  import LibraryView from './views/LibraryView.svelte'
  import NowPlayingView from './views/NowPlayingView.svelte'
  import PlaylistsView from './views/PlaylistsView.svelte'
  import SystemView from './views/SystemView.svelte'
  import UploadView from './views/UploadView.svelte'

  function isEditableTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false
    const tag = target.tagName
    return (
      tag === 'INPUT' ||
      tag === 'TEXTAREA' ||
      tag === 'SELECT' ||
      target.isContentEditable
    )
  }

  function handleKeydown(e: KeyboardEvent): void {
    if (isEditableTarget(e.target) || e.metaKey || e.ctrlKey || e.altKey) {
      return
    }
    if (e.code === 'Space') {
      if (player.state.currentTrack) {
        e.preventDefault()
        void player.toggle()
      }
    } else if (e.code === 'ArrowRight' && player.state.currentTrack) {
      e.preventDefault()
      void player.seek(player.state.position + 5)
    } else if (e.code === 'ArrowLeft' && player.state.currentTrack) {
      e.preventDefault()
      void player.seek(Math.max(0, player.state.position - 5))
    } else if (e.code === 'ArrowUp') {
      e.preventDefault()
      void player.setVolume(player.state.volume + 5)
    } else if (e.code === 'ArrowDown') {
      e.preventDefault()
      void player.setVolume(player.state.volume - 5)
    } else if (e.key === 'm' || e.key === 'M') {
      e.preventDefault()
      void player.setMute(!player.state.muted)
    }
  }

  onMount(() => {
    player.init()
    void library.load(true)
    void playlists.load(true)
    void background.load(true)
    window.addEventListener('keydown', handleKeydown)
  })

  onDestroy(() => {
    window.removeEventListener('keydown', handleKeydown)
    player.destroy()
  })
</script>

<Backdrop />

<div class="app-shell">
  <div class="app-body">
    <Sidebar />

    <main class="viewport viewport-locked">
      <div class="viewport-inner">
        {#if router.current === 'now-playing'}
          <NowPlayingView />
        {:else if router.current === 'library'}
          <LibraryView />
        {:else if router.current === 'playlists'}
          <PlaylistsView />
        {:else if router.current === 'cd'}
          <CdView />
        {:else if router.current === 'upload'}
          <UploadView />
        {:else if router.current === 'backgrounds'}
          <BackgroundsView />
        {:else}
          <SystemView />
        {/if}
      </div>
    </main>
  </div>

  <PlayerBar />
</div>

<QueueDrawer />
<ToastContainer />

<style>
  .app-shell {
    position: relative;
    z-index: 1;
    height: 100%;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .app-body {
    flex: 1;
    min-height: 0;
    display: flex;
    overflow: hidden;
  }

  .viewport {
    flex: 1;
    min-width: 0;
    overflow-y: auto;
    padding: 20px 22px;
  }

  .viewport.viewport-locked {
    overflow: hidden;
  }

  .viewport-inner {
    width: 100%;
    max-width: 1680px;
    margin: 0 auto;
    min-height: 100%;
    display: flex;
    flex-direction: column;
  }

  .viewport.viewport-locked .viewport-inner {
    height: 100%;
    min-height: 0;
  }

  @media (max-width: 980px) {
    .viewport.viewport-locked {
      overflow-y: auto;
    }

    .viewport.viewport-locked .viewport-inner {
      height: auto;
      min-height: 100%;
    }
  }

  @media (max-width: 860px) {
    .viewport {
      padding: 14px 12px 18px;
    }
  }
</style>
