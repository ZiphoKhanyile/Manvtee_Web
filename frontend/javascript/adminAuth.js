/* =============================================
   ManVtee Pictures — adminAuth.js
   Guards all admin pages — redirects to login
   if no active session
   ============================================= */

(async () => {
  /* Don't run on login or enrol pages */
  const page = window.location.pathname;
  if (page.includes('adminLogin') || page.includes('adminEnroll')) return;

  /* Wait for supabase to be ready */
  let attempts = 0;
  while (!window.supabaseClient && attempts < 20) {
    await new Promise(res => setTimeout(res, 100));
    attempts++;
  }

  const db = window.supabaseClient;
  if (!db) { window.location.href = 'adminLogin.html'; return; }

  /* Give Supabase a moment to restore session from localStorage */
  await new Promise(res => setTimeout(res, 300));

  const { data: { session } } = await db.auth.getSession();
  const faceAuth = sessionStorage.getItem('mvt_face_auth');

  if (!session && !faceAuth) {
    window.location.href = 'adminLogin.html';
    return;
  }

  /* Add logout — nav item on mobile, button below sidebar on desktop */
  const sidebar = document.querySelector('.sidebar-nav');
  if (sidebar) {

    async function doLogout() {
      await db.auth.signOut();
      sessionStorage.removeItem('mvt_face_auth');
      window.location.href = 'adminLogin.html';
    }

    /* Mobile — icon in bottom nav */
    const mobileLogout = document.createElement('a');
    mobileLogout.className = 'nav-item mvt-logout-mobile';
    mobileLogout.href = '#';
    mobileLogout.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
        <polyline points="16 17 21 12 16 7"/>
        <line x1="21" y1="12" x2="9" y2="12"/>
      </svg>
      Sign Out`;
    mobileLogout.style.color = 'rgba(200,60,60,0.7)';
    mobileLogout.addEventListener('click', async e => { e.preventDefault(); await doLogout(); });
    sidebar.appendChild(mobileLogout);

    /* Desktop — button below sidebar nav */
    const desktopLogout = document.createElement('button');
    desktopLogout.className = 'mvt-logout-desktop';
    desktopLogout.textContent = 'Sign Out';
    desktopLogout.style.cssText = `
      background: transparent;
      border: 1px solid rgba(255,255,255,0.08);
      color: rgba(255,255,255,0.3);
      font-family: 'Montserrat', sans-serif;
      font-size: 11px;
      letter-spacing: 0.08em;
      padding: 10px 16px;
      cursor: pointer;
      width: calc(100% - 32px);
      margin: 16px;
      transition: all 0.2s;
      text-align: left;
    `;
    desktopLogout.addEventListener('mouseenter', () => {
      desktopLogout.style.borderColor = 'rgba(200,60,60,0.4)';
      desktopLogout.style.color = 'rgba(200,60,60,0.8)';
    });
    desktopLogout.addEventListener('mouseleave', () => {
      desktopLogout.style.borderColor = 'rgba(255,255,255,0.08)';
      desktopLogout.style.color = 'rgba(255,255,255,0.3)';
    });
    desktopLogout.addEventListener('click', async () => await doLogout());
    sidebar.parentElement.appendChild(desktopLogout);
  }
})();