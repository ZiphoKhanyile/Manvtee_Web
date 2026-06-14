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

  /* Add logout button to sidebar */
  const sidebar = document.querySelector('.sidebar-nav');
  if (sidebar) {
    const logoutBtn = document.createElement('button');
    logoutBtn.textContent = 'Sign Out';
    logoutBtn.style.cssText = `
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
    logoutBtn.addEventListener('mouseenter', () => {
      logoutBtn.style.borderColor = 'rgba(200,60,60,0.4)';
      logoutBtn.style.color = 'rgba(200,60,60,0.8)';
    });
    logoutBtn.addEventListener('mouseleave', () => {
      logoutBtn.style.borderColor = 'rgba(255,255,255,0.08)';
      logoutBtn.style.color = 'rgba(255,255,255,0.3)';
    });
    logoutBtn.addEventListener('click', async () => {
      await db.auth.signOut();
      sessionStorage.removeItem('mvt_face_auth');
      window.location.href = 'adminLogin.html';
    });
    sidebar.parentElement.appendChild(logoutBtn);
  }
})();