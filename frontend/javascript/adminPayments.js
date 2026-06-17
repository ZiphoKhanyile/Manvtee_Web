/* =============================================
   ManVtee Pictures — adminPayments.js
   Full payment tracking with 40/60 deposit flow
   ============================================= */

const db = window.supabaseClient;

const DEPOSIT_PCT = 0.5;

let allBookings = [];
let allPayments = [];
let currentFilter = 'all';





async function checkAndCompleteBooking(bookingId) {
  const booking  = allBookings.find(b => b.id === bookingId);
  if (!booking) return;

  const fee     = Number(booking.price) || 0;
  /* Re-fetch payments fresh so the one just inserted is included */
  const { data: freshPayments } = await db
    .from('payments')
    .select('amount, status')
    .eq('booking_id', bookingId)
    .eq('status', 'completed');

  const totalPaid = (freshPayments || []).reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

  if (totalPaid >= fee) {
    const { error } = await db
      .from('bookings')
      .update({ status: 'completed' })
      .eq('id', bookingId);

    if (!error) {
      showToast('Booking automatically marked as Completed — fully settled ✓');
    }
  }
}

/* =============================================
   FETCH
   ============================================= */
async function fetchData() {
  const [{ data: bookings, error: bErr }, { data: payments, error: pErr }] = await Promise.all([
    db.from('bookings')
      .select('id, client_name, service_name, session_date, price, status, booking_ref')
      .in('status', ['confirmed', 'completed'])
      .order('session_date', { ascending: false }),
    db.from('payments')
      .select('*')
      .order('created_at', { ascending: false })
  ]);

  if (bErr) { console.error('Bookings fetch error:', bErr); return; }
  if (pErr) { console.error('Payments fetch error:', pErr); return; }

  allBookings = bookings || [];
  allPayments = payments || [];

  renderStats();
  renderTable();
  populateBookingSelect();
}

/* =============================================
   STATS
   ============================================= */
function renderStats() {
  let totalReceived  = 0;
  let totalOutstanding = 0;
  let settled        = 0;
  let depositPending = 0;

  allBookings.forEach(b => {
    const fee          = Number(b.price) || 0;
    const deposit      = Math.round(fee * DEPOSIT_PCT);
    const balance      = fee - deposit;
    const paid         = getPaidAmount(b.id);
    const outstanding  = Math.max(0, fee - paid);

    totalReceived   += paid;
    totalOutstanding += outstanding;

    if (outstanding === 0)   settled++;
    else if (paid < deposit) depositPending++;
  });

  document.getElementById('statTotalReceived').textContent = `R${totalReceived.toLocaleString('en-ZA')}`;
  document.getElementById('statOutstanding').textContent   = `R${totalOutstanding.toLocaleString('en-ZA')}`;
  document.getElementById('statSettled').textContent       = settled;
  document.getElementById('statDepositPending').textContent = depositPending;
}

/* =============================================
   HELPERS
   ============================================= */
function getPaidAmount(bookingId) {
  return allPayments
    .filter(p => p.booking_id === bookingId && p.status === 'completed')
    .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
}

function formatDate(iso) {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-').map(Number);
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return `${d} ${months[m - 1]} ${y}`;
}

/* =============================================
   RENDER TABLE
   ============================================= */
function renderTable() {
  const tbody = document.getElementById('paymentsTableBody');
  tbody.innerHTML = '';

  let rows = allBookings.map(b => {
    const fee        = Number(b.price) || 0;
    const deposit    = Math.round(fee * DEPOSIT_PCT);
    const balance    = fee - deposit;
    const paid       = getPaidAmount(b.id);
    const outstanding = Math.max(0, fee - paid);
    const isSettled  = outstanding === 0;
    const hasDeposit = paid >= deposit;

    return { b, fee, deposit, balance, paid, outstanding, isSettled, hasDeposit };
  });

  /* Apply filter */
  if (currentFilter === 'deposit')     rows = rows.filter(r => !r.hasDeposit);
  if (currentFilter === 'final')       rows = rows.filter(r => r.hasDeposit && !r.isSettled);
  if (currentFilter === 'outstanding') rows = rows.filter(r => !r.isSettled);

  if (rows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:40px;opacity:.35;font-size:12px;letter-spacing:.06em;">NO PAYMENTS FOUND</td></tr>`;
    return;
  }

  rows.forEach(({ b, fee, deposit, balance, paid, outstanding, isSettled, hasDeposit }) => {
    const tr = document.createElement('tr');
    tr.className = 'booking-tr';

    /* Payment method from latest payment record */
    const latestPayment = allPayments.find(p => p.booking_id === b.id);
    const method = latestPayment?.method || '—';

    /* Status badge */
    let statusLabel, statusClass;
    if (isSettled) {
      statusLabel = 'Fully Settled'; statusClass = 'badge-confirmed';
    } else if (hasDeposit) {
      statusLabel = 'Balance Due'; statusClass = 'badge-pending';
    } else {
      statusLabel = 'Deposit Due'; statusClass = 'badge-cancelled';
    }

    /* Action button */
    let actionBtn = '';
    if (!isSettled) {
      const btnLabel = hasDeposit ? 'Record Final Payment' : 'Record Deposit';
      actionBtn = `<button class="pay-btn" data-id="${b.id}" data-fee="${fee}" data-paid="${paid}" data-has-deposit="${hasDeposit}">${btnLabel}</button>`;
    } else {
      actionBtn = `<span style="color:rgba(255,255,255,.25);font-size:11px;">✓ Settled</span>`;
    }

    tr.innerHTML = `
      <td>
        <p class="client-name">${b.client_name}</p>
        <p class="client-email">${b.service_name} · ${formatDate(b.session_date)}</p>
        <p class="client-email" style="color:rgba(224,168,34,.5);">${b.booking_ref || '—'}</p>
      </td>
      <td class="amount-cell">R${fee.toLocaleString('en-ZA')}</td>
      <td>
        <span style="color:${paid >= deposit ? '#4caf50' : 'rgba(255,255,255,.35)'};">
          R${deposit.toLocaleString('en-ZA')}
          ${paid >= deposit ? ' ✓' : ' pending'}
        </span>
      </td>
      <td>
        <span style="color:${isSettled ? '#4caf50' : outstanding > 0 ? '#e0a822' : 'rgba(255,255,255,.35)'};">
          R${outstanding.toLocaleString('en-ZA')}
          ${isSettled ? ' ✓' : ''}
        </span>
      </td>
      <td style="font-size:12px;color:rgba(255,255,255,.5);">${method}</td>
      <td><span class="badge ${statusClass}">${statusLabel}</span></td>
      <td>${actionBtn}</td>
    `;

    tbody.appendChild(tr);
  });

  /* Action button listeners */
  tbody.querySelectorAll('.pay-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const bookingId  = btn.dataset.id;
      const fee        = Number(btn.dataset.fee);
      const paid       = Number(btn.dataset.paid);
      const hasDeposit = btn.dataset.hasDeposit === 'true';
      openModal(bookingId, fee, paid, hasDeposit);
    });
  });
}

/* =============================================
   MODAL
   ============================================= */
const modal         = document.getElementById('paymentModal');
const openModalBtn  = document.getElementById('openModalBtn');
const closeModalBtn = document.getElementById('closeModalBtn');
const closeModalBtn2 = document.getElementById('closeModalBtn2');
const saveBtn       = document.getElementById('savePaymentBtn');
const pmBooking     = document.getElementById('pmBookingSelect');
const pmType        = document.getElementById('pmType');
const pmAmount      = document.getElementById('pmAmount');
const pmMethod      = document.getElementById('pmMethod');
const pmNotes       = document.getElementById('pmNotes');

function openModal(bookingId, fee, paid, hasDeposit) {
  modal.classList.add('active');
  pmBooking.value = bookingId || '';
  pmType.value    = hasDeposit ? 'final' : 'deposit';
  pmMethod.value  = 'EFT';
  pmNotes.value   = '';
  autoFillAmount();
}

openModalBtn.addEventListener('click', () => {
  modal.classList.add('active');
  pmBooking.value = '';
  pmType.value    = 'deposit';
  pmAmount.value  = '';
  pmNotes.value   = '';
});

[closeModalBtn, closeModalBtn2].forEach(btn => {
  btn.addEventListener('click', () => modal.classList.remove('active'));
});
modal.addEventListener('click', e => { if (e.target === modal) modal.classList.remove('active'); });

function autoFillAmount() {
  const bookingId = pmBooking.value;
  const booking   = allBookings.find(b => b.id === bookingId);
  if (!booking) { pmAmount.value = ''; return; }

  const fee     = Number(booking.price) || 0;
  const deposit = Math.round(fee * DEPOSIT_PCT);
  const paid    = getPaidAmount(bookingId);
  const type    = pmType.value;

  if (type === 'deposit') pmAmount.value = deposit;
  else if (type === 'final') pmAmount.value = Math.max(0, fee - paid);
  else if (type === 'full') pmAmount.value = fee;
}

pmBooking.addEventListener('change', autoFillAmount);
pmType.addEventListener('change', autoFillAmount);

function populateBookingSelect() {
  pmBooking.innerHTML = '<option value="">Select a confirmed booking…</option>';

  const unsettled = allBookings.filter(b => {
    const paid = getPaidAmount(b.id);
    const fee  = Number(b.price) || 0;
    return paid < fee;
  });

  if (unsettled.length === 0) {
    const opt = document.createElement('option');
    opt.disabled = true;
    opt.textContent = 'All bookings are fully settled';
    pmBooking.appendChild(opt);
    return;
  }

  unsettled.forEach(b => {
    const paid       = getPaidAmount(b.id);
    const fee        = Number(b.price) || 0;
    const remaining  = fee - paid;
    const opt        = document.createElement('option');
    opt.value        = b.id;
    opt.textContent  = `${b.client_name} — ${b.service_name} (${formatDate(b.session_date)}) · R${remaining.toLocaleString('en-ZA')} remaining`;
    pmBooking.appendChild(opt);
  });
}

saveBtn.addEventListener('click', async () => {
  const bookingId = pmBooking.value;
  const amount    = Number(pmAmount.value);
  const method    = pmMethod.value;
  const notes     = pmNotes.value.trim();
  const booking   = allBookings.find(b => b.id === bookingId);

  if (!bookingId || !amount || !booking) {
    if (!bookingId) pmBooking.style.borderColor = 'rgba(200,60,60,.6)';
    if (!amount)    pmAmount.style.borderColor  = 'rgba(200,60,60,.6)';
    return;
  }

  saveBtn.textContent = 'Saving…';
  saveBtn.disabled    = true;

  const { error } = await db.from('payments').insert({
    booking_id:  bookingId,
    client_name: booking.client_name,
    amount,
    method,
    status:      'completed',
    paid_at:     new Date().toISOString().split('T')[0],
    notes:       notes || null
  });

  if (error) {
    console.error('Payment save error:', error);
    saveBtn.textContent = 'Save Payment';
    saveBtn.disabled    = false;
    return;
  }

  modal.classList.remove('active');
  saveBtn.textContent = 'Save Payment';
  saveBtn.disabled    = false;
  await checkAndCompleteBooking(bookingId);
  await fetchData();
  showToast('Payment recorded successfully.');
});

/* =============================================
   FILTER TABS
   ============================================= */
document.querySelectorAll('.filter-tab').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.filter-tab').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentFilter = btn.dataset.filter;
    renderTable();
  });
});

/* =============================================
   TOAST
   ============================================= */
function showToast(msg) {
  let t = document.getElementById('pmToast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'pmToast';
    t.style.cssText = `position:fixed;bottom:28px;right:28px;z-index:99999;background:#1e1e1e;border:1px solid rgba(212,175,55,.25);border-left:3px solid #d4af37;color:rgba(255,255,255,.8);font-family:var(--font-body);font-size:12px;padding:12px 18px;min-width:220px;transition:opacity .3s;opacity:0;pointer-events:none;`;
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.style.opacity = '1';
  clearTimeout(t._timer);
  t._timer = setTimeout(() => { t.style.opacity = '0'; }, 4000);
}

/* =============================================
   INIT
   ============================================= */
fetchData();