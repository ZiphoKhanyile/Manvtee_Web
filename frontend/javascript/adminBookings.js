/* =============================================
   ManVtee Pictures — adminBookings.js
   Fully connected to Supabase.

   EMAIL FLOWS (via EmailJS):
   1. On page load → owner alert for every NEW (pending) booking
      that hasn't been notified yet  [one-time, tracked in sessionStorage]
   2. Status → confirmed  → send confirmation email to client
   3. Status → completed  → open delivery modal, send gallery email to client
   4. Status → cancelled  → send cancellation notice to client
   ============================================= */

/* ---- Wait for Supabase ---- */
const db = window.supabaseClient;


/* =============================================
   EMAILJS CONFIG
   These must match what's set in book.html.
   ============================================= */
const EJ_SERVICE  = window.EMAILJS_SERVICE_ID  || 'YOUR_SERVICE_ID';
const EJ_TEMPLATE = window.EMAILJS_TEMPLATE_ID || 'YOUR_TEMPLATE_ID';

/* ---- State ---- */
let allBookings   = [];
let currentFilter = 'all';

/* ---- Badge map ---- */
const badgeMap = {
  confirmed: 'badge-confirmed',
  pending:   'badge-pending',
  completed: 'badge-completed',
  cancelled: 'badge-cancelled',
};

function capitalize(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }

function formatDate(iso) {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-').map(Number);
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return `${d} ${months[m - 1]} ${y}`;
}

/* =============================================
   FETCH BOOKINGS FROM SUPABASE
   ============================================= */
async function fetchBookings() {
  const { data, error } = await db
    .from('bookings')
    .select('id, client_name, client_email, service_name, session_date, session_time, location, price, status, notes, booking_ref, created_at')
    .order('session_date', { ascending: false });

  if (error) { console.error('Fetch error:', error); return; }
  allBookings = data || [];
  renderTable(currentFilter);
  checkNewBookingAlerts();
}

/* =============================================
   RENDER TABLE
   ============================================= */
function renderTable(filter) {
  currentFilter = filter;
  const tbody = document.getElementById('bookingsTableBody');
  tbody.innerHTML = '';

  const filtered = filter === 'all'
    ? allBookings
    : allBookings.filter(b => b.status === filter);

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;padding:40px;opacity:.35;font-size:12px;letter-spacing:.06em;">NO BOOKINGS FOUND</td></tr>`;
    return;
  }

filtered.forEach(b => {
    const tr = document.createElement('tr');
    tr.className = 'booking-tr';
    tr.dataset.id = b.id;

    const ref      = b.booking_ref || '—';
    const price    = b.price ? `R${Number(b.price).toLocaleString('en-ZA')}` : '—';
    const isLocked = b.status === 'completed';
    const isCancelled = b.status === 'cancelled';

    /* Status control — locked view for completed, dropdown for others */
    let statusControl;
    if (isLocked) {
      statusControl = `
        <div style="display:flex;align-items:center;gap:8px;">
          <span class="badge badge-completed">Completed</span>
          <span style="font-size:10px;color:rgba(255,255,255,.25);letter-spacing:.04em;">AUTO</span>
        </div>`;
    } else if (isCancelled) {
      statusControl = `
        <div style="display:flex;align-items:center;gap:8px;">
          <span class="badge badge-cancelled">Cancelled</span>
        </div>`;
    } else {
      statusControl = `
        <div class="status-select-wrap">
          <select class="status-select" data-id="${b.id}">
            <option value="pending"   ${b.status === 'pending'   ? 'selected' : ''}>Pending</option>
            <option value="confirmed" ${b.status === 'confirmed' ? 'selected' : ''}>Confirmed</option>
            <option value="cancelled">Cancelled</option>
          </select>
          <svg class="select-chevron" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9"/></svg>
        </div>`;
    }

    tr.innerHTML = `
      <td>
        <p class="client-name">${b.client_name || '—'}</p>
        <p class="client-email">${b.client_email || '—'}</p>
      </td>
      <td>
        <p style="font-weight:500;color:var(--white);">${b.service_name || '—'}</p>
        <p style="font-size:11px;color:rgba(255,255,255,.35);">${formatDate(b.session_date)} ${b.session_time ? '@ ' + b.session_time : ''}</p>
      </td>
      <td style="font-size:11px;color:rgba(255,255,255,.4);letter-spacing:.04em;">${ref}</td>
      <td class="amount-cell">${price}</td>
      <td><span class="badge ${badgeMap[b.status] || ''}">${capitalize(b.status)}</span></td>
      <td>${statusControl}</td>
    `;

    tbody.appendChild(tr);
  });

  /* Attach change listeners */
  document.querySelectorAll('.status-select').forEach(sel => {
    sel.addEventListener('change', e => handleStatusChange(e.target));
  });
}

/* =============================================
   HANDLE STATUS CHANGE
   ============================================= */
async function handleStatusChange(selectEl) {
  const id        = selectEl.dataset.id;
  const newStatus = selectEl.value;
  const booking   = allBookings.find(b => String(b.id) === String(id));
  if (!booking) return;

  const oldStatus = booking.status;
  if (oldStatus === newStatus) return;

  /* Optimistic UI update */
  booking.status = newStatus;
  renderTable(currentFilter);

  /* Persist to Supabase */
  const { error } = await db
    .from('bookings')
    .update({ status: newStatus })
    .eq('id', id);

  if (error) {
    console.error('Status update failed:', error);
    booking.status = oldStatus; /* rollback */
    renderTable(currentFilter);
    showToast('Failed to update status. Try again.', 'error');
    return;
  }

  /* ---- Trigger email based on new status ---- */
  if (newStatus === 'confirmed') {
    await sendConfirmationEmail(booking);
    showToast(`Confirmation email sent to ${booking.client_email}`);
  } else if (newStatus === 'completed') {
    openDeliveryModal(booking);
  } else if (newStatus === 'cancelled') {
    await sendCancellationEmail(booking);
    showToast(`Cancellation notice sent to ${booking.client_email}`);
  }
}

/* =============================================
   NEW BOOKING ALERT TO OWNER
   Fires once per session for each unseen pending booking
   ============================================= */
function checkNewBookingAlerts() {
  const seen  = JSON.parse(sessionStorage.getItem('mvt_seen_bookings') || '[]');
  const fresh = allBookings.filter(b => b.status === 'pending' && !seen.includes(b.id));
  if (fresh.length === 0) return;

  fresh.forEach(b => {
    sendOwnerAlert(b);
    seen.push(b.id);
  });
  sessionStorage.setItem('mvt_seen_bookings', JSON.stringify(seen));
}

/* =============================================
   EMAIL BUILDERS
   ============================================= */

/* ---- Shared header/footer wrapper ---- */
function emailWrap(innerHtml, title) {
  return `<!DOCTYPE html><html><head><meta charset="UTF-8"/></head>
<body style="margin:0;padding:0;background:#0d0d0d;font-family:'Helvetica Neue',Arial,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#0d0d0d;padding:40px 20px;">
<tr><td align="center">
<table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;">
  <tr><td style="background:#111;border:1px solid rgba(212,175,55,.2);padding:40px 48px 32px;text-align:center;">
    <p style="margin:0 0 4px;font-size:11px;letter-spacing:.18em;color:rgba(212,175,55,.7);text-transform:uppercase;">ManVtee Pictures</p>
    <h1 style="margin:10px 0 0;font-size:24px;font-weight:300;color:#f0ede8;letter-spacing:.04em;">${title}</h1>
    <div style="margin:18px auto 0;width:40px;height:1px;background:rgba(212,175,55,.4);"></div>
  </td></tr>
  ${innerHtml}
  <tr><td style="background:#0f0f0f;border:1px solid rgba(212,175,55,.2);border-top:none;padding:18px 48px;text-align:center;">
    <p style="margin:0;font-size:10px;color:rgba(255,255,255,.2);letter-spacing:.06em;">© 2026 ManVtee Pictures. All rights reserved.</p>
  </td></tr>
</table>
</td></tr></table></body></html>`;
}

/* ---- Session detail rows ---- */
function sessionRows(b) {
  return `
    <tr><td style="padding:10px 16px;font-size:13px;color:rgba(255,255,255,.45);border-bottom:1px solid rgba(255,255,255,.06);width:40%;">Service</td>
        <td style="padding:10px 16px;font-size:13px;color:#f0ede8;font-weight:500;border-bottom:1px solid rgba(255,255,255,.06);">${b.service_name}</td></tr>
    <tr><td style="padding:10px 16px;font-size:13px;color:rgba(255,255,255,.45);border-bottom:1px solid rgba(255,255,255,.06);">Date</td>
        <td style="padding:10px 16px;font-size:13px;color:#f0ede8;border-bottom:1px solid rgba(255,255,255,.06);">${formatDate(b.session_date)}</td></tr>
    <tr><td style="padding:10px 16px;font-size:13px;color:rgba(255,255,255,.45);border-bottom:1px solid rgba(255,255,255,.06);">Time</td>
        <td style="padding:10px 16px;font-size:13px;color:#f0ede8;border-bottom:1px solid rgba(255,255,255,.06);">${b.session_time || '—'}</td></tr>
    <tr><td style="padding:10px 16px;font-size:13px;color:rgba(255,255,255,.45);">Location</td>
        <td style="padding:10px 16px;font-size:13px;color:#f0ede8;">${b.location || '—'}</td></tr>`;
}

/* ---- 1. Owner alert — new booking ---- */
function buildOwnerAlertHtml(b) {
  const inner = `
  <tr><td style="background:#161616;border-left:1px solid rgba(212,175,55,.2);border-right:1px solid rgba(212,175,55,.2);padding:28px 48px;">
    <p style="margin:0 0 6px;font-size:13px;color:rgba(255,255,255,.6);line-height:1.8;">
      A new booking request has been received and is awaiting payment confirmation.
    </p>
  </td></tr>
  <tr><td style="background:#111;border-left:1px solid rgba(212,175,55,.2);border-right:1px solid rgba(212,175,55,.2);padding:28px 48px;">
    <p style="margin:0 0 14px;font-size:10px;letter-spacing:.14em;color:rgba(255,255,255,.3);text-transform:uppercase;">Client</p>
    <p style="margin:0 0 4px;font-size:16px;font-weight:500;color:#f0ede8;">${b.client_name}</p>
    <p style="margin:0 0 2px;font-size:13px;color:rgba(255,255,255,.5);">${b.client_email}</p>
    <p style="margin:0;font-size:13px;color:rgba(255,255,255,.5);">${b.client_phone || ''}</p>
  </td></tr>
  <tr><td style="background:#161616;border-left:1px solid rgba(212,175,55,.2);border-right:1px solid rgba(212,175,55,.2);padding:28px 48px;">
    <p style="margin:0 0 14px;font-size:10px;letter-spacing:.14em;color:rgba(255,255,255,.3);text-transform:uppercase;">Session Details</p>
    <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">${sessionRows(b)}</table>
  </td></tr>
  <tr><td style="background:#111;border-left:1px solid rgba(212,175,55,.2);border-right:1px solid rgba(212,175,55,.2);padding:20px 48px;">
    <table width="100%" cellpadding="0" cellspacing="0">
      <tr>
        <td style="font-size:12px;color:rgba(255,255,255,.4);text-transform:uppercase;letter-spacing:.1em;">Amount</td>
        <td align="right" style="font-size:22px;font-weight:600;color:#d4af37;">R${Number(b.price).toLocaleString('en-ZA')}</td>
      </tr>
    </table>
  </td></tr>
  <tr><td style="background:#161616;border-left:1px solid rgba(212,175,55,.2);border-right:1px solid rgba(212,175,55,.2);padding:20px 48px;">
    <p style="margin:0;font-size:12px;color:rgba(255,255,255,.4);line-height:1.8;">
      Ref: <strong style="color:#d4af37;">${b.booking_ref || '—'}</strong> &nbsp;|&nbsp; Log in to your admin panel to update the booking status once payment is received.
    </p>
  </td></tr>`;
  return emailWrap(inner, 'New Booking Request');
}

/* ---- 2. Confirmation email to client ---- */
function buildConfirmationHtml(b) {
  const inner = `
  <tr><td style="background:#161616;border-left:1px solid rgba(212,175,55,.2);border-right:1px solid rgba(212,175,55,.2);padding:28px 48px;">
    <p style="margin:0;font-size:14px;font-weight:300;color:rgba(255,255,255,.75);line-height:1.8;">
      Dear <strong style="color:#f0ede8;">${b.client_name}</strong>,<br/>
      Great news — your payment has been received and your session is now <strong style="color:#d4af37;">officially confirmed</strong>. We are looking forward to working with you!
    </p>
  </td></tr>
  <tr><td style="background:#111;border-left:1px solid rgba(212,175,55,.2);border-right:1px solid rgba(212,175,55,.2);padding:28px 48px;">
    <p style="margin:0 0 14px;font-size:10px;letter-spacing:.14em;color:rgba(255,255,255,.3);text-transform:uppercase;">Your Session</p>
    <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">${sessionRows(b)}</table>
  </td></tr>
  <tr><td style="background:#161616;border-left:1px solid rgba(212,175,55,.2);border-right:1px solid rgba(212,175,55,.2);padding:28px 48px;">
    <p style="margin:0 0 10px;font-size:10px;letter-spacing:.14em;color:rgba(255,255,255,.3);text-transform:uppercase;">What to expect</p>
    <p style="margin:0;font-size:13px;color:rgba(255,255,255,.6);line-height:1.9;">
      📅 You will receive a reminder the day before your session.<br/>
      👗 Please come dressed and ready — we will make magic happen.<br/>
      📸 Your edited gallery will be delivered within the agreed turnaround time.<br/>
      📞 If you need to make any changes, please contact us as soon as possible.
    </p>
  </td></tr>
  <tr><td style="background:#111;border-left:1px solid rgba(212,175,55,.2);border-right:1px solid rgba(212,175,55,.2);padding:20px 48px;">
    <p style="margin:0;font-size:13px;color:rgba(255,255,255,.5);line-height:1.8;">
      Questions? Reach us at
      <a href="mailto:bookings@manvteepictures.co.za" style="color:#d4af37;text-decoration:none;">bookings@manvteepictures.co.za</a>
      or WhatsApp <a href="https://wa.me/27XXXXXXXXX" style="color:#d4af37;text-decoration:none;">+27 XX XXX XXXX</a>
    </p>
  </td></tr>`;
  return emailWrap(inner, 'Your Session is Confirmed ✓');
}

/* ---- 3. Delivery email to client ---- */
function buildDeliveryHtml(b, galleryLink, message) {
  const inner = `
  <tr><td style="background:#161616;border-left:1px solid rgba(212,175,55,.2);border-right:1px solid rgba(212,175,55,.2);padding:28px 48px;">
    <p style="margin:0;font-size:14px;font-weight:300;color:rgba(255,255,255,.75);line-height:1.8;">
      Dear <strong style="color:#f0ede8;">${b.client_name}</strong>,<br/>
      Your gallery is ready! It has been a pleasure capturing your moments. Click the button below to access your photos.
    </p>
  </td></tr>
  <tr><td style="background:#111;border-left:1px solid rgba(212,175,55,.2);border-right:1px solid rgba(212,175,55,.2);padding:28px 48px;text-align:center;">
    <a href="${galleryLink}" style="display:inline-block;background:#d4af37;color:#0a0a0a;font-family:'Helvetica Neue',Arial,sans-serif;font-size:12px;font-weight:700;letter-spacing:.14em;text-decoration:none;padding:16px 40px;border-radius:2px;">
      VIEW YOUR GALLERY
    </a>
    <p style="margin:16px 0 0;font-size:11px;color:rgba(255,255,255,.3);">
      Or copy this link: <span style="color:#d4af37;">${galleryLink}</span>
    </p>
  </td></tr>
  ${message ? `
  <tr><td style="background:#161616;border-left:1px solid rgba(212,175,55,.2);border-right:1px solid rgba(212,175,55,.2);padding:24px 48px;">
    <p style="margin:0;font-size:13px;color:rgba(255,255,255,.6);line-height:1.8;font-style:italic;">"${message}"</p>
  </td></tr>` : ''}
  <tr><td style="background:#111;border-left:1px solid rgba(212,175,55,.2);border-right:1px solid rgba(212,175,55,.2);padding:24px 48px;">
    <p style="margin:0 0 8px;font-size:10px;letter-spacing:.14em;color:rgba(255,255,255,.3);text-transform:uppercase;">Session</p>
    <p style="margin:0;font-size:13px;color:rgba(255,255,255,.55);">${b.service_name} &nbsp;·&nbsp; ${formatDate(b.session_date)}</p>
  </td></tr>
  <tr><td style="background:#161616;border-left:1px solid rgba(212,175,55,.2);border-right:1px solid rgba(212,175,55,.2);padding:24px 48px;">
    <p style="margin:0;font-size:13px;color:rgba(255,255,255,.5);line-height:1.8;">
      We would love to hear your feedback and see you again soon!<br/>
      <a href="mailto:bookings@manvteepictures.co.za" style="color:#d4af37;text-decoration:none;">bookings@manvteepictures.co.za</a>
    </p>
  </td></tr>`;
  return emailWrap(inner, 'Your Photos Are Ready 🎉');
}

/* ---- 4. Cancellation email to client ---- */
function buildCancellationHtml(b) {
  const inner = `
  <tr><td style="background:#161616;border-left:1px solid rgba(212,175,55,.2);border-right:1px solid rgba(212,175,55,.2);padding:28px 48px;">
    <p style="margin:0;font-size:14px;font-weight:300;color:rgba(255,255,255,.75);line-height:1.8;">
      Dear <strong style="color:#f0ede8;">${b.client_name}</strong>,<br/>
      We regret to inform you that your booking has been cancelled. Please contact us directly if you believe this is an error or to discuss rescheduling.
    </p>
  </td></tr>
  <tr><td style="background:#111;border-left:1px solid rgba(212,175,55,.2);border-right:1px solid rgba(212,175,55,.2);padding:28px 48px;">
    <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">${sessionRows(b)}</table>
  </td></tr>
  <tr><td style="background:#161616;border-left:1px solid rgba(212,175,55,.2);border-right:1px solid rgba(212,175,55,.2);padding:24px 48px;">
    <p style="margin:0;font-size:13px;color:rgba(255,255,255,.5);line-height:1.8;">
      To reschedule or enquire about a refund, please contact us:<br/>
      <a href="mailto:bookings@manvteepictures.co.za" style="color:#d4af37;text-decoration:none;">bookings@manvteepictures.co.za</a>
      &nbsp;·&nbsp;
      <a href="https://wa.me/27XXXXXXXXX" style="color:#d4af37;text-decoration:none;">WhatsApp</a>
    </p>
  </td></tr>`;
  return emailWrap(inner, 'Booking Cancelled');
}

/* =============================================
   SEND EMAIL HELPERS
   ============================================= */
async function sendEmail(toEmail, toName, subject, htmlBody, plainText) {
  if (typeof emailjs === 'undefined') {
    console.warn('EmailJS not loaded');
    return;
  }
  try {
    await emailjs.send(EJ_SERVICE, EJ_TEMPLATE, {
      to_email:  toEmail,
      to_name:   toName,
      subject,
      html_body: htmlBody,
      message:   plainText || subject,
    });
  } catch (err) {
    console.error('EmailJS error:', err);
  }
}

async function sendOwnerAlert(b) {
  const OWNER_EMAIL = window.OWNER_EMAIL || 'bookings@manvteepictures.co.za';
  await sendEmail(
    OWNER_EMAIL,
    'ManVtee Admin',
    `New Booking: ${b.client_name} — ${b.service_name} (${formatDate(b.session_date)})`,
    buildOwnerAlertHtml(b),
    `New booking from ${b.client_name} for ${b.service_name} on ${formatDate(b.session_date)}. Ref: ${b.booking_ref || '—'}`
  );
}

async function sendConfirmationEmail(b) {
  await sendEmail(
    b.client_email,
    b.client_name,
    `Your session is confirmed — ManVtee Pictures`,
    buildConfirmationHtml(b),
    `Hi ${b.client_name}, your ${b.service_name} session on ${formatDate(b.session_date)} is confirmed. See you then!`
  );
}

async function sendCancellationEmail(b) {
  await sendEmail(
    b.client_email,
    b.client_name,
    `Booking cancellation — ManVtee Pictures`,
    buildCancellationHtml(b),
    `Hi ${b.client_name}, unfortunately your booking for ${b.service_name} on ${formatDate(b.session_date)} has been cancelled. Please contact us to discuss.`
  );
}

async function sendDeliveryEmail(b, galleryLink, message) {
  await sendEmail(
    b.client_email,
    b.client_name,
    `Your photos are ready — ManVtee Pictures`,
    buildDeliveryHtml(b, galleryLink, message),
    `Hi ${b.client_name}, your gallery is ready! View your photos here: ${galleryLink}`
  );
}

/* =============================================
   DELIVERY MODAL
   Shown when status is set to "completed"
   Admin pastes gallery link + optional note
   ============================================= */
function injectDeliveryModal() {
  const modal = document.createElement('div');
  modal.id = 'deliveryModal';
  modal.innerHTML = `
    <div class="dm-backdrop"></div>
    <div class="dm-box">
      <p class="dm-eyebrow">DELIVER GALLERY</p>
      <h3 class="dm-title">Send Photos to Client</h3>
      <div class="dm-field">
        <label class="dm-label">Gallery Link *</label>
        <input type="url" id="dmLink" class="dm-input" placeholder="https://gallery.manvteepictures.co.za/…" />
      </div>
      <div class="dm-field">
        <label class="dm-label">Personal Message <span style="opacity:.4;">(optional)</span></label>
        <textarea id="dmMessage" class="dm-input dm-textarea" placeholder="It was a pleasure working with you…"></textarea>
      </div>
      <div class="dm-actions">
        <button class="dm-skip" id="dmSkip">Skip Email</button>
        <button class="dm-send" id="dmSend">Send Gallery Email</button>
      </div>
    </div>`;
  document.body.appendChild(modal);

  const style = document.createElement('style');
  style.textContent = `
    #deliveryModal { display:none; position:fixed; inset:0; z-index:9999; align-items:center; justify-content:center; }
    #deliveryModal.dm-open { display:flex; }
    .dm-backdrop { position:absolute; inset:0; background:rgba(0,0,0,.65); backdrop-filter:blur(4px); }
    .dm-box { position:relative; background:#161616; border:1px solid rgba(212,175,55,.25); padding:2.4rem 2.6rem 2rem; max-width:460px; width:92%; animation:dmUp .25s ease; }
    .dm-eyebrow { font-size:10px;letter-spacing:.16em;color:rgba(212,175,55,.6);text-transform:uppercase;margin:0 0 8px; }
    .dm-title { font-family:var(--font-disp);font-size:1.3rem;color:#f0ede8;font-weight:400;margin:0 0 1.6rem; }
    .dm-field { margin-bottom:1rem; }
    .dm-label { display:block;font-size:10px;letter-spacing:.1em;color:rgba(255,255,255,.35);text-transform:uppercase;margin-bottom:6px; }
    .dm-input { width:100%;background:#1a1a1a;border:1px solid rgba(255,255,255,.1);color:rgba(255,255,255,.8);font-family:var(--font-body);font-size:13px;padding:12px 14px;outline:none;transition:border-color .2s;border-radius:0; }
    .dm-input:focus { border-color:rgba(212,175,55,.4); }
    .dm-textarea { min-height:90px;resize:vertical;line-height:1.7; }
    .dm-actions { display:flex;gap:10px;margin-top:1.4rem;justify-content:flex-end; }
    .dm-skip { background:transparent;border:1px solid rgba(255,255,255,.12);color:rgba(255,255,255,.45);font-family:var(--font-body);font-size:11px;letter-spacing:.08em;padding:10px 20px;cursor:pointer;transition:all .2s; }
    .dm-skip:hover { border-color:rgba(255,255,255,.3);color:rgba(255,255,255,.7); }
    .dm-send { background:#d4af37;border:none;color:#0a0a0a;font-family:var(--font-body);font-size:11px;font-weight:700;letter-spacing:.12em;padding:10px 24px;cursor:pointer;transition:opacity .2s; }
    .dm-send:hover { opacity:.85; }
    @keyframes dmUp { from{transform:translateY(16px);opacity:0} to{transform:translateY(0);opacity:1} }
  `;
  document.head.appendChild(style);
}

let _deliveryBooking = null;

function openDeliveryModal(booking) {
  _deliveryBooking = booking;
  document.getElementById('dmLink').value    = '';
  document.getElementById('dmMessage').value = '';
  document.getElementById('deliveryModal').classList.add('dm-open');
}

function closeDeliveryModal() {
  document.getElementById('deliveryModal').classList.remove('dm-open');
  _deliveryBooking = null;
}

document.addEventListener('click', async e => {
  if (e.target.id === 'dmSend') {
    const link = document.getElementById('dmLink').value.trim();
    if (!link) { document.getElementById('dmLink').style.borderColor = 'rgba(200,60,60,.6)'; return; }
    const msg  = document.getElementById('dmMessage').value.trim();
    closeDeliveryModal();
    await sendDeliveryEmail(_deliveryBooking, link, msg);
    showToast(`Gallery link sent to ${_deliveryBooking?.client_email}`);
  }
  if (e.target.id === 'dmSkip' || e.target.classList.contains('dm-backdrop')) {
    closeDeliveryModal();
    showToast('Status updated. No email sent.', 'info');
  }
});

/* =============================================
   TOAST NOTIFICATION
   ============================================= */
function injectToast() {
  const t = document.createElement('div');
  t.id = 'adminToast';
  document.body.appendChild(t);
  const s = document.createElement('style');
  s.textContent = `
    #adminToast { position:fixed;bottom:28px;right:28px;z-index:99999;display:flex;flex-direction:column;gap:8px;pointer-events:none; }
    .toast-item { background:#1e1e1e;border:1px solid rgba(212,175,55,.25);color:rgba(255,255,255,.8);font-family:var(--font-body);font-size:12px;padding:12px 18px;min-width:240px;animation:toastIn .3s ease;border-left:3px solid #d4af37; }
    .toast-item.error { border-left-color:#c84040; }
    .toast-item.info  { border-left-color:rgba(255,255,255,.2); }
    .toast-item.out   { animation:toastOut .3s ease forwards; }
    @keyframes toastIn  { from{opacity:0;transform:translateX(20px)} to{opacity:1;transform:translateX(0)} }
    @keyframes toastOut { from{opacity:1;transform:translateX(0)} to{opacity:0;transform:translateX(20px)} }
  `;
  document.head.appendChild(s);
}

function showToast(msg, type = 'success') {
  const container = document.getElementById('adminToast');
  const item = document.createElement('div');
  item.className = `toast-item ${type}`;
  item.textContent = msg;
  container.appendChild(item);
  setTimeout(() => {
    item.classList.add('out');
    setTimeout(() => item.remove(), 320);
  }, 4000);
}

/* =============================================
   FILTER TABS
   ============================================= */
document.querySelectorAll('.filter-tab').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.filter-tab').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    renderTable(btn.dataset.filter);
  });
});

/* =============================================
   INIT
   ============================================= */
injectDeliveryModal();
injectToast();
fetchBookings();