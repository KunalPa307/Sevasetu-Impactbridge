(function () {
  function updateOnlineState() {
    const banner = document.getElementById('offline-banner');
    if (banner) {
      banner.classList.toggle('hidden', navigator.onLine);
    }
    if (navigator.onLine && window.SevaAPI) {
      window.SevaAPI.syncOfflineQueue().then((res) => {
        if (res.synced > 0) {
          window.SevaUI?.toast(`Synced ${res.synced} pending offline submission(s).`);
        }
      }).catch(() => {});
    }
  }

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', async () => {
      try {
        // Purge any legacy v1-v6 caches so updated UI/scripts appear immediately
        if ('caches' in window) {
          const keys = await caches.keys();
          await Promise.all(
            keys
              .filter((k) => k.startsWith('sevasetu-impactbridge-') && k !== 'sevasetu-impactbridge-v20')
              .map((k) => caches.delete(k))
          );
        }

        let refreshing = false;
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          if (refreshing) return;
          refreshing = true;
          window.location.reload();
        });

        const reg = await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' });
        reg.update().catch(() => {});
      } catch {}
    });
  }

  window.addEventListener('online', updateOnlineState);
  window.addEventListener('offline', updateOnlineState);
  document.addEventListener('DOMContentLoaded', updateOnlineState);
})();
