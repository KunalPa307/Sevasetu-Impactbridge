(function () {
  const TOKEN_KEY = 'sevasetu_token';
  const USER_KEY = 'sevasetu_user';
  const OFFLINE_QUEUE_KEY = 'sevasetu_offline_queue';
  const DRAFT_PREFIX = 'sevasetu_draft_';

  // Scrub any legacy persisted user session/drafts from localStorage so opening the site
  // never shows the previous user's data before fresh login.
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem(OFFLINE_QUEUE_KEY);
    for (let i = localStorage.length - 1; i >= 0; i -= 1) {
      const k = localStorage.key(i);
      if (k && k.startsWith(DRAFT_PREFIX)) localStorage.removeItem(k);
    }
  } catch {}

  function getToken() {
    try {
      return sessionStorage.getItem(TOKEN_KEY) || '';
    } catch {
      return '';
    }
  }

  function setSession(token, user) {
    try {
      if (token) sessionStorage.setItem(TOKEN_KEY, token);
      if (user) sessionStorage.setItem(USER_KEY, JSON.stringify(user));
    } catch {}
  }

  function clearSession() {
    try {
      sessionStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem(USER_KEY);
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
    } catch {}
  }

  function getStoredUser() {
    try {
      if (!getToken()) return null;
      const raw = sessionStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  // Ensure any leftover HTTP-only auth cookie from a prior browser session is cleared on fresh open
  try {
    if (!getToken() && !sessionStorage.getItem('sevasetu_cookie_cleared')) {
      sessionStorage.setItem('sevasetu_cookie_cleared', '1');
      fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => {});
    }
  } catch {}

  async function request(path, options = {}) {
    const headers = Object.assign({}, options.headers || {});
    const token = getToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const isFormData = options.body instanceof FormData;
    if (!isFormData && options.body && typeof options.body === 'object') {
      headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(options.body);
    }

    const res = await fetch(path, { ...options, headers });
    const contentType = res.headers.get('content-type') || '';
    const data = contentType.includes('application/json') ? await res.json() : await res.text();

    if (!res.ok) {
      const msg = (data && data.error) ? data.error : `Request failed (${res.status})`;
      const err = new Error(msg);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  // Non-sensitive form drafts scoped to the active browser tab session only
  function saveDraft(key, payload) {
    try {
      sessionStorage.setItem(DRAFT_PREFIX + key, JSON.stringify({ savedAt: new Date().toISOString(), payload }));
    } catch {}
  }

  function loadDraft(key) {
    try {
      const raw = sessionStorage.getItem(DRAFT_PREFIX + key);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function clearDraft(key) {
    try {
      sessionStorage.removeItem(DRAFT_PREFIX + key);
    } catch {}
  }

  // Offline submission queue scoped to the active browser session
  function queueOfflineAction(action) {
    const q = getOfflineQueue();
    q.push({ ...action, queuedAt: new Date().toISOString() });
    try {
      sessionStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(q));
    } catch {}
  }

  function getOfflineQueue() {
    try {
      return JSON.parse(sessionStorage.getItem(OFFLINE_QUEUE_KEY) || '[]');
    } catch {
      return [];
    }
  }

  async function syncOfflineQueue() {
    if (!navigator.onLine) return { synced: 0, remaining: getOfflineQueue().length };
    const queue = getOfflineQueue();
    if (!queue.length) return { synced: 0, remaining: 0 };

    const remaining = [];
    let synced = 0;
    for (const item of queue) {
      try {
        await request(item.path, { method: item.method || 'POST', body: item.body });
        synced += 1;
      } catch {
        remaining.push(item);
      }
    }
    try {
      sessionStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(remaining));
    } catch {}
    return { synced, remaining: remaining.length };
  }

  window.SevaAPI = {
    getToken,
    setSession,
    clearSession,
    getStoredUser,
    request,
    get: (p) => request(p, { method: 'GET' }),
    post: (p, body) => request(p, { method: 'POST', body }),
    put: (p, body) => request(p, { method: 'PUT', body }),
    del: (p) => request(p, { method: 'DELETE' }),
    saveDraft,
    loadDraft,
    clearDraft,
    queueOfflineAction,
    getOfflineQueue,
    syncOfflineQueue
  };
})();
