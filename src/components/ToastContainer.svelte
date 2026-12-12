<script lang="ts">
  import { AlertCircle, CheckCircle2, Info, X } from 'lucide-svelte'
  import { toast } from '../lib/stores/toast.svelte'
</script>

{#if toast.items.length > 0}
  <div class="toast-stack" role="status" aria-live="polite">
    {#each toast.items as item (item.id)}
      <div class="toast-item glass-panel {item.type}">
        <span class="toast-icon">
          {#if item.type === 'success'}
            <CheckCircle2 size={17} />
          {:else if item.type === 'error'}
            <AlertCircle size={17} />
          {:else}
            <Info size={17} />
          {/if}
        </span>
        <span class="toast-msg">{item.message}</span>
        <button
          type="button"
          class="toast-close"
          onclick={() => toast.dismiss(item.id)}
          aria-label="关闭通知"
        >
          <X size={14} />
        </button>
      </div>
    {/each}
  </div>
{/if}

<style>
  .toast-stack {
    position: fixed;
    top: 18px;
    right: 18px;
    z-index: 90;
    display: flex;
    flex-direction: column;
    gap: 8px;
    max-width: min(360px, calc(100vw - 36px));
  }

  .toast-item {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 11px 14px;
    border-radius: 14px;
    font-size: 13px;
    font-weight: 500;
    background: var(--glass-bg-strong);
    box-shadow: var(--shadow-lg);
  }

  .toast-icon {
    display: inline-flex;
    flex-shrink: 0;
  }

  .toast-item.success .toast-icon {
    color: var(--success);
  }

  .toast-item.error .toast-icon {
    color: var(--danger);
  }

  .toast-item.info .toast-icon {
    color: var(--accent);
  }

  .toast-msg {
    flex: 1;
    line-height: 1.4;
  }

  .toast-close {
    color: var(--text-muted);
    padding: 4px;
    border-radius: 6px;
  }

  .toast-close:hover {
    background: rgba(15, 23, 42, 0.06);
    color: var(--text-primary);
  }
</style>
