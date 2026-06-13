/* =============================================
   ManVtee Pictures — adminClients.js
   Fully connected to Supabase with filters
   ============================================= */

const db = window.supabaseClient;

let allClients     = [];
let currentFilter  = 'all';
let searchTerm     = '';

/* =============================================
   FETCH FROM SUPABASE
   ============================================= */
async function fetchClients() {
  const { data, error } = await db
    .from('clients')
    .select('id, full_name, email, phone, source, notes, created_at')
    .order('created_at', { ascending: false });

  if (error) { console.error('Clients fetch error:', error); return; }
  allClients = data || [];
  renderClients();
}

/* =============================================
   FILTER + SEARCH LOGIC
   ============================================= */
function getFiltered() {
  const now       = new Date();
  const weekAgo   = new Date(now); weekAgo.setDate(now.getDate() - 7);
  const monthAgo  = new Date(now); monthAgo.setMonth(now.getMonth() - 1);

  return allClients.filter(c => {
    const created = new Date(c.created_at);

    /* Time / source filter */
    if (currentFilter === 'this-week'  && created < weekAgo)  return false;
    if (currentFilter === 'this-month' && created < monthAgo) return false;
    if (['Website','Referral','Social Media','Walk-in','Other'].includes(currentFilter)) {
      if (c.source !== currentFilter) return false;
    }

    /* Search */
    if (searchTerm) {
      const q = searchTerm.toLowerCase();
      const matches =
        (c.full_name || '').toLowerCase().includes(q) ||
        (c.email     || '').toLowerCase().includes(q) ||
        (c.phone     || '').includes(q);
      if (!matches) return false;
    }

    return true;
  });
}

/* =============================================
   RENDER
   ============================================= */
function renderClients() {
  const list     = document.getElementById('clientsList');
  const subtitle = document.getElementById('clientsSubtitle');
  const filtered = getFiltered();

  subtitle.textContent = `${filtered.length} of ${allClients.length} clients`;

  if (filtered.length === 0) {
    list.innerHTML = '<div class="empty-state">No clients found.</div>';
    return;
  }

  list.innerHTML = filtered.map(c => {
    const meta    = [c.email, c.phone].filter(Boolean).join(' · ');
    const date    = new Date(c.created_at).toLocaleDateString('en-ZA', { day:'numeric', month:'short', year:'numeric' });
    const source  = c.source || 'Website';

    return `
      <div class="client-row" data-id="${c.id}">
        <div class="client-avatar">${(c.full_name || '?')[0].toUpperCase()}</div>
        <div class="client-info">
          <p class="client-name">${c.full_name || '—'}</p>
          <p class="client-meta">${meta || '—'}</p>
        </div>
        <div class="client-right">
          <span class="client-source">${source}</span>
          <span class="client-date">${date}</span>
        </div>
        <button class="btn-delete" data-id="${c.id}" title="Delete client">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <polyline points="3 6 5 6 21 6"/>
            <path d="M19 6l-1 14H6L5 6"/>
            <path d="M10 11v6"/><path d="M14 11v6"/>
            <path d="M9 6V4h6v2"/>
          </svg>
        </button>
      </div>`;
  }).join('');

  /* Delete listeners */
  list.querySelectorAll('.btn-delete').forEach(btn => {
    btn.addEventListener('click', () => deleteClient(btn.dataset.id));
  });
}

/* =============================================
   DELETE CLIENT
   ============================================= */
async function deleteClient(id) {
  if (!confirm('Delete this client? This cannot be undone.')) return;

  const { error } = await db.from('clients').delete().eq('id', id);
  if (error) { console.error('Delete error:', error); return; }
  allClients = allClients.filter(c => c.id !== id);
  renderClients();
}

/* =============================================
   ADD CLIENT MODAL
   ============================================= */
const modalOverlay = document.getElementById('modalOverlay');
const openModalBtn = document.getElementById('openModalBtn');
const closeModalBtn = document.getElementById('closeModalBtn');
const saveClientBtn = document.getElementById('saveClientBtn');

openModalBtn.addEventListener('click',  () => modalOverlay.classList.add('active'));
closeModalBtn.addEventListener('click', () => modalOverlay.classList.remove('active'));
modalOverlay.addEventListener('click',  e => { if (e.target === modalOverlay) modalOverlay.classList.remove('active'); });

saveClientBtn.addEventListener('click', async () => {
  const name  = document.getElementById('newName').value.trim();
  const email = document.getElementById('newEmail').value.trim();
  const phone = document.getElementById('newPhone').value.trim();

  if (!name) { document.getElementById('newName').style.borderColor = 'rgba(200,60,60,.6)'; return; }

  const { data, error } = await db.from('clients').insert({
    full_name: name,
    email:     email || null,
    phone:     phone || null,
    source:    'Other'
  }).select().single();

  if (error) { console.error('Add client error:', error); return; }

  allClients.unshift(data);
  renderClients();
  modalOverlay.classList.remove('active');
  document.getElementById('newName').value  = '';
  document.getElementById('newEmail').value = '';
  document.getElementById('newPhone').value = '';
});

/* =============================================
   FILTER TABS
   ============================================= */
document.querySelectorAll('.filter-tab').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.filter-tab').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentFilter = btn.dataset.filter;
    renderClients();
  });
});

/* =============================================
   SEARCH
   ============================================= */
document.getElementById('clientSearch').addEventListener('input', e => {
  searchTerm = e.target.value.trim();
  renderClients();
});

/* =============================================
   INIT
   ============================================= */
fetchClients();