(function () {
  const { esc, toast } = window.SevaUI;

  async function initGoogleSignIn({ buttonId, roleGetter, onSuccess }) {
    const btn = document.getElementById(buttonId);
    if (!btn) return;

    let cfg = { configured: false, client_id: null, mode: 'dev_sandbox' };
    try {
      cfg = await window.SevaAPI.get('/api/auth/google-config');
    } catch {}

    btn.addEventListener('click', () => {
      const role = typeof roleGetter === 'function' ? roleGetter() : 'donor';

      if (cfg.configured && cfg.client_id) {
        // Live Google Identity Services OAuth 2.0 flow
        const loadAndPrompt = () => {
          window.google.accounts.id.initialize({
            client_id: cfg.client_id,
            callback: async (response) => {
              try {
                const res = await window.SevaAPI.post('/api/auth/google', {
                  credential: response.credential,
                  role
                });
                window.SevaAPI.setSession(res.token, res.user);
                toast(`Signed in with Google as ${res.user.name}`);
                if (typeof onSuccess === 'function') onSuccess(res);
              } catch (err) {
                toast(err.message, 'error');
              }
            }
          });
          window.google.accounts.id.prompt();
        };

        if (window.google?.accounts?.id) {
          loadAndPrompt();
        } else {
          const s = document.createElement('script');
          s.src = 'https://accounts.google.com/gsi/client';
          s.async = true;
          s.onload = loadAndPrompt;
          s.onerror = () => toast('Unable to load Google Identity Services.', 'error');
          document.head.appendChild(s);
        }
        return;
      }

      // Clean Dev OAuth Sandbox modal when GOOGLE_CLIENT_ID is not yet set in .env
      openGoogleSandboxModal(role, onSuccess);
    });
  }

  function openGoogleSandboxModal(defaultRole, onSuccess) {
    let existing = document.getElementById('google-oauth-modal');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.id = 'google-oauth-modal';
    modal.className = 'modal-backdrop';
    modal.innerHTML = `
      <div class="modal-dialog" style="max-width:460px;">
        <div class="flex-between mb-2">
          <div class="flex gap-sm" style="align-items:center;">
            <img src="/assets/google-g.svg" alt="Google" width="28" height="28" />
            <h3 style="margin:0;">Continue with Google</h3>
          </div>
          <button type="button" class="btn btn-sm btn-outline" id="g-close-btn">Close</button>
        </div>
        <div class="alert alert-info text-xs mb-2">
          <strong>OAuth Mode:</strong> Live Google Sign-In activates automatically once <code>GOOGLE_CLIENT_ID</code> is set in <code>.env</code>. In local dev mode, choose or enter your Google account below to test Google authentication.
        </div>
        <form id="g-sandbox-form">
          <div class="form-group">
            <label for="g-email">Google Email Address *</label>
            <input id="g-email" class="form-control" type="email" value="ananya.google@gmail.com" required />
          </div>
          <div class="form-group">
            <label for="g-name">Google Profile Name *</label>
            <input id="g-name" class="form-control" type="text" value="Ananya Sharma" required />
          </div>
          <div class="grid grid-2">
            <div class="form-group">
              <label for="g-role">Account Role</label>
              <select id="g-role" class="form-control">
                <option value="donor" ${defaultRole === 'donor' ? 'selected' : ''}>Donor / Citizen</option>
                <option value="volunteer" ${defaultRole === 'volunteer' ? 'selected' : ''}>Volunteer</option>
                <option value="beneficiary" ${defaultRole === 'beneficiary' ? 'selected' : ''}>Beneficiary</option>
                <option value="ngo_admin" ${defaultRole === 'ngo_admin' ? 'selected' : ''}>NGO Admin</option>
              </select>
            </div>
            <div class="form-group">
              <label for="g-state">State / UT</label>
              <select id="g-state" class="form-control"></select>
            </div>
          </div>
          <button type="submit" class="btn btn-primary" style="width:100%;">Authorize & Continue with Google →</button>
        </form>
      </div>
    `;
    document.body.appendChild(modal);

    if (window.SevaStates) {
      window.SevaStates.populateStateSelect('g-state', { placeholder: 'Select State / UT' });
    }

    modal.querySelector('#g-close-btn').addEventListener('click', () => modal.remove());
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.remove(); });

    modal.querySelector('#g-sandbox-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await window.SevaAPI.post('/api/auth/google', {
          email: modal.querySelector('#g-email').value,
          name: modal.querySelector('#g-name').value,
          role: modal.querySelector('#g-role').value,
          state: modal.querySelector('#g-state').value
        });
        window.SevaAPI.setSession(res.token, res.user);
        modal.remove();
        toast(`Signed in via Google as ${esc(res.user.name)}`);
        if (typeof onSuccess === 'function') onSuccess(res);
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }

  window.SevaGoogleAuth = { initGoogleSignIn };
})();
