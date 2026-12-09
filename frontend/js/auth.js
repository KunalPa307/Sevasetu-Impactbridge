(function () {
  const ROLE_DASHBOARDS = {
    ngo_admin: '/pages/dashboard-ngo.html',
    donor: '/pages/dashboard-donor.html',
    volunteer: '/pages/dashboard-volunteer.html',
    beneficiary: '/pages/dashboard-beneficiary.html',
    super_admin: '/pages/dashboard-admin.html'
  };

  function getDashboardPath(role) {
    return ROLE_DASHBOARDS[role] || '/pages/dashboard-donor.html';
  }

  async function fetchCurrentUser() {
    if (!window.SevaAPI.getToken()) return null;
    try {
      const data = await window.SevaAPI.get('/api/auth/me');
      window.SevaAPI.setSession(null, data.user);
      return data;
    } catch {
      window.SevaAPI.clearSession();
      return null;
    }
  }

  async function requirePageAuth(allowedRoles = []) {
    const session = await fetchCurrentUser();
    if (!session || !session.user) {
      const next = encodeURIComponent(window.location.pathname + window.location.search);
      window.location.href = `/pages/login.html?next=${next}`;
      return null;
    }
    if (allowedRoles.length && !allowedRoles.includes(session.user.role)) {
      window.SevaUI?.toast('Access restricted to your role dashboard.', 'warning');
      window.location.href = getDashboardPath(session.user.role);
      return null;
    }
    return session;
  }

  async function logout() {
    try { await window.SevaAPI.post('/api/auth/logout', {}); } catch {}
    window.SevaAPI.clearSession();
    window.location.href = '/pages/login.html';
  }

  window.SevaAuth = {
    ROLE_DASHBOARDS,
    getDashboardPath,
    fetchCurrentUser,
    requirePageAuth,
    logout
  };
})();
