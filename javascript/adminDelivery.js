// =============================================
//  ManVtee Pictures — adminDelivery.js
//  Client gallery delivery — Supabase connected
// =============================================

const db = window.supabaseClient;
window.SUPABASE_URL = 'https://mniwnbwqqosozclxssus.supabase.co';

let deliveries    = [];   // from deliveries table
let bookingsCache = [];   // completed bookings for the dropdown
let currentFilter = 'all';

// =============================================
//  INIT
// =============================================
async function init() {
  await Promise.all([loadDeliveries(), loadCompletedBookings()]);
  bindModal();
  bindFilters();
}

// =============================================
//  LOAD DELIVERIES
// =============================================
async function loadDeliveries() {
  const list = document.getElementById('deliveryList');
  list.innerHTML = '<p class="loading-msg">Loading deliveries…</p>';

  const { data, error } = await db
    .from('deliveries')
    .select(`
      id,
      client_name,
      gallery_url,
      password,
      expires_at,
      is_sent,
      sent_at,
      created_at,
      booking_id,
      bookings ( service_name, client_email )
    `)
    .order('created_at', { ascending: false });

  if (error) {
    list.innerHTML = `<p class="error-msg">Failed to load: ${error.message}</p>`;
    return;
  }

  deliveries = (data || []).map(d => ({
    ...d,
    // derive a status from is_sent flag
    status: d.is_sent ? 'delivered' : (d.bookings ? 'ready' : 'processing'),
  }));

  renderList();
}

// =============================================
//  LOAD COMPLETED BOOKINGS for dropdown
// =============================================
async function loadCompletedBookings() {
  const { data, error } = await db
    .from('bookings')
    .select('id, client_name, service_name, session_date')
    .eq('status', 'completed')
    .order('session_date', { ascending: false });

  if (!error && data) bookingsCache = data;

  const sel = document.getElementById('bookingSelect');
  bookingsCache.forEach(b => {
    const opt = document.createElement('option');
    opt.value       = b.id;
    opt.textContent = `${b.client_name} — ${b.service_name} (${b.session_date})`;
    sel.appendChild(opt);
  });
}

// =============================================
//  RENDER LIST
// =============================================
function renderList() {
  const list = document.getElementById('deliveryList');
  list.innerHTML = '';

  if (deliveries.length === 0) {
    list.innerHTML = '<p class="empty-msg">No deliveries yet. Click <strong>New Delivery</strong> to get started.</p>';
    return;
  }

  deliveries.forEach(d => renderCard(d));
  applyFilter(currentFilter);
}

function renderCard(d) {
  const list     = document.getElementById('deliveryList');
  const service  = d.bookings?.service_name || '—';
  const email    = d.bookings?.client_email  || '';
  const code     = d.id.slice(0, 8).toUpperCase();
  const status   = d.status;

  // Expiry check
  let expiryHtml = '';
  if (d.expires_at) {
    const expired = new Date(d.expires_at) < new Date();
    expiryHtml = `<span class="delivery-expiry${expired ? ' expired' : ''}">
      ${expired ? '⚠ Expired' : 'Expires'} ${d.expires_at}
    </span>`;
  }

  const card = document.createElement('div');
  card.className   = 'delivery-card';
  card.dataset.id  = d.id;
  card.dataset.status = status;

  card.innerHTML = `
    <div class="delivery-info">
      <p class="delivery-service">${escHtml(service)}</p>
      <p class="delivery-client">${escHtml(d.client_name)}${email ? ' · ' + escHtml(email) : ''}</p>
      <div class="delivery-meta">
        <span class="delivery-code">Code: ${code}</span>
        <span class="delivery-url"><a href="${escHtml(d.gallery_url)}" target="_blank" rel="noopener">${escHtml(d.gallery_url)}</a></span>
        ${d.password ? `<span class="delivery-expiry">🔒 ${escHtml(d.password)}</span>` : ''}
        ${expiryHtml}
      </div>
    </div>

    <div class="delivery-controls">
      <span class="delivery-status-label status-${status}">${capitalise(status)}</span>

      <div class="status-select-wrap">
        <select class="status-select" data-id="${d.id}">
          <option value="processing" ${status === 'processing' ? 'selected' : ''}>Processing</option>
          <option value="ready"      ${status === 'ready'      ? 'selected' : ''}>Ready</option>
          <option value="delivered"  ${status === 'delivered'  ? 'selected' : ''}>Delivered</option>
        </select>
        <svg class="select-chevron" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9"/></svg>
      </div>

      <button class="delete-btn" data-id="${d.id}" title="Delete">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <polyline points="3 6 5 6 21 6"/>
          <path d="M19 6l-1 14H6L5 6"/>
          <path d="M10 11v6"/><path d="M14 11v6"/>
          <path d="M9 6V4h6v2"/>
        </svg>
      </button>
    </div>
  `;

  /* Status change */
  card.querySelector('.status-select').addEventListener('change', async (e) => {
    await updateStatus(d.id, e.target.value, card);
  });

  /* Delete */
  card.querySelector('.delete-btn').addEventListener('click', () => deleteDelivery(d.id, card));

  list.appendChild(card);
}

// =============================================
//  UPDATE STATUS
// =============================================
async function updateStatus(id, newStatus, card) {
  const isSent = newStatus === 'delivered';
  const sentAt = isSent ? new Date().toISOString() : null;

  const { error } = await db
    .from('deliveries')
    .update({ is_sent: isSent, sent_at: sentAt })
    .eq('id', id);

  if (error) { showToast('Update failed: ' + error.message, 'error'); return; }

  // Send email when marked as Delivered
  if (isSent) {
    const delivery = deliveries.find(d => d.id === id);
    const email    = delivery?.bookings?.client_email;

    if (email) {
      showToast('Sending email…');
      const { data: { session } } = await db.auth.getSession();

      const res = await fetch(
        `${window.SUPABASE_URL}/functions/v1/send-delivery-email`,
        {
          method:  'POST',
          headers: {
            'Content-Type':  'application/json',
            'Authorization': `Bearer ${session?.access_token}`,
          },
          body: JSON.stringify({
            client_name:  delivery.client_name,
            client_email: email,
            service_name: delivery.bookings?.service_name || 'your session',
            gallery_url:  delivery.gallery_url,
            password:     delivery.password  || null,
            expires_at:   delivery.expires_at || null,
          }),
        }
      );

      const result = await res.json();
      if (!res.ok) {
        showToast('Email failed: ' + (result.error?.message || 'unknown error'), 'error');
      } else {
        showToast('Gallery emailed to client ✓');
      }
    } else {
      showToast('Status updated (no email on file for this client).');
    }
  } else {
    showToast('Status updated.');
  }

  // Update local state + DOM
  const item = deliveries.find(d => d.id === id);
  if (item) item.status = newStatus;
  card.dataset.status = newStatus;
  card.querySelector('.delivery-status-label').className = `delivery-status-label status-${newStatus}`;
  card.querySelector('.delivery-status-label').textContent = capitalise(newStatus);
  applyFilter(currentFilter);
}

// =============================================
//  DELETE
// =============================================
async function deleteDelivery(id, card) {
  if (!confirm('Delete this delivery record?')) return;

  const { error } = await db.from('deliveries').delete().eq('id', id);
  if (error) { showToast('Delete failed: ' + error.message, 'error'); return; }

  deliveries = deliveries.filter(d => d.id !== id);
  card.remove();

  if (deliveries.length === 0) {
    document.getElementById('deliveryList').innerHTML =
      '<p class="empty-msg">No deliveries yet. Click <strong>New Delivery</strong> to get started.</p>';
  }

  showToast('Delivery deleted.');
}

// =============================================
//  FILTERS
// =============================================
function bindFilters() {
  document.getElementById('statusFilter').addEventListener('change', () => applyFilters());
  document.getElementById('periodFilter').addEventListener('change', () => applyFilters());
}

function applyFilters() {
  const status = document.getElementById('statusFilter').value;
  const period = document.getElementById('periodFilter').value;

  const now   = new Date();
  const start = getPeriodStart(period, now);

  document.querySelectorAll('.delivery-card').forEach(card => {
    const d           = deliveries.find(d => d.id === card.dataset.id);
    const statusMatch = status === 'all' || card.dataset.status === status;
    const dateMatch   = period === 'all' || (d && new Date(d.created_at) >= start);
    card.classList.toggle('hidden', !(statusMatch && dateMatch));
  });
}

function getPeriodStart(period, now) {
  const d = new Date(now);
  switch (period) {
    case 'day':
      d.setHours(0, 0, 0, 0);
      return d;
    case 'week':
      d.setDate(d.getDate() - d.getDay());
      d.setHours(0, 0, 0, 0);
      return d;
    case 'month':
      return new Date(d.getFullYear(), d.getMonth(), 1);
    case 'year':
      return new Date(d.getFullYear(), 0, 1);
    default:
      return new Date(0);
  }
}

// =============================================
//  MODAL — CREATE DELIVERY
// =============================================
function bindModal() {
  const modal    = document.getElementById('deliveryModal');
  const openBtn  = document.getElementById('openModalBtn');
  const closeBtn = document.getElementById('closeModalBtn');
  const form     = document.getElementById('deliveryForm');
  const nextYear = new Date();
nextYear.setFullYear(nextYear.getFullYear() + 1);
document.getElementById('expiresAt').value = nextYear.toISOString().split('T')[0];

  openBtn.addEventListener('click',  () => modal.classList.add('active'));
  closeBtn.addEventListener('click', () => closeModal(modal, form));
  modal.addEventListener('click', e => { if (e.target === modal) closeModal(modal, form); });

  form.addEventListener('submit', async e => {
    e.preventDefault();
    await handleCreate(form, modal);
  });
}

function closeModal(modal, form) {
  modal.classList.remove('active');
  form.reset();
  // Reset booking dropdown (keep options)
  document.getElementById('bookingSelect').value = '';
}

async function handleCreate(form, modal) {
  const bookingId  = document.getElementById('bookingSelect').value;
  const galleryUrl = document.getElementById('galleryUrl').value.trim();
  const password   = document.getElementById('galleryPassword').value.trim() || null;
  const expiresAt  = document.getElementById('expiresAt').value || null;
  const submitBtn  = document.getElementById('submitBtn');

  if (!bookingId || !galleryUrl) {
    showToast('Please select a booking and enter a gallery URL.', 'error');
    return;
  }

  // Get client name from cached bookings
  const booking = bookingsCache.find(b => b.id === bookingId);
  const clientName = booking?.client_name || 'Client';

  submitBtn.disabled    = true;
  submitBtn.textContent = 'Creating…';

  const { data, error } = await db
    .from('deliveries')
    .insert({
      booking_id:  bookingId,
      client_name: clientName,
      gallery_url: galleryUrl,
      password:    password,
      expires_at:  expiresAt,
      is_sent:     false,
    })
    .select(`
      id, client_name, gallery_url, password, expires_at, is_sent, sent_at, created_at, booking_id,
      bookings ( service_name, client_email )
    `)
    .single();

  submitBtn.disabled    = false;
  submitBtn.textContent = 'Create Delivery';

  if (error) { showToast('Failed: ' + error.message, 'error'); return; }

  const newItem = { ...data, status: 'ready' };
  deliveries.unshift(newItem);

  // Remove empty state if present
  const empty = document.querySelector('.empty-msg');
  if (empty) empty.remove();

  renderCard(newItem);
  applyFilter(currentFilter);
  closeModal(modal, form);
  showToast('Delivery created!');
}

// =============================================
//  TOAST
// =============================================
function showToast(msg, type = 'success') {
  let t = document.getElementById('toast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'toast';
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.className   = `toast toast-${type} show`;
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.remove('show'), 3000);
}

// =============================================
//  UTILS
// =============================================
function capitalise(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }
function escHtml(s)     { return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

// ---- GO ----
init();